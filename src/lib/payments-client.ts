"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { PaymentMethodId } from "@/data/payment-methods";
import type { MigrationProfile, PendingPayment, ProductId, PurchaseReceipt } from "./types";
import type { PremiumReport } from "./report-types";
import { getState, update } from "./storage/local-store";
import { repo } from "./storage/repository";

/**
 * Entitlements are held in memory only and always come from the server, which
 * re-verifies every stored payment ID with Bachs (and legacy Paystack if configured).
 * A local "premium" flag is never trusted.
 */

type EntStatus = "idle" | "loading" | "ready" | "error";
interface EntState {
  status: EntStatus;
  grants: ProductId[];
  receipts: PurchaseReceipt[];
  error?: string;
}

let ent: EntState = { status: "idle", grants: [], receipts: [] };
const listeners = new Set<() => void>();
const setEnt = (next: EntState) => {
  ent = next;
  listeners.forEach((l) => l());
};
const SERVER_ENT: EntState = { status: "idle", grants: [], receipts: [] };

let inflight: Promise<void> | null = null;

function mergeReceipts(incoming: PurchaseReceipt[]) {
  if (!incoming.length) return;
  update((s) => {
    const map = new Map(s.receipts.map((r) => [r.reference, r]));
    for (const r of incoming) map.set(r.reference, r);
    const refs = new Set(incoming.map((r) => r.reference));
    return { ...s, receipts: [...map.values()], pending: s.pending.filter((p) => !refs.has(p.reference)) };
  });
}

async function post<T>(url: string, body: unknown): Promise<{ status: number; data: T }> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  let data: T;
  try {
    data = (await res.json()) as T;
  } catch {
    data = { error: "Unexpected server response." } as T;
  }
  return { status: res.status, data };
}

export function refreshEntitlements(force = false): Promise<void> {
  if (inflight && !force) return inflight;
  const refs = getState().receipts.map((r) => r.reference);
  if (!refs.length) {
    setEnt({ status: "ready", grants: [], receipts: [] });
    return Promise.resolve();
  }
  setEnt({ ...ent, status: "loading" });
  inflight = post<{ receipts?: PurchaseReceipt[]; grants?: ProductId[]; error?: string }>("/api/payments/entitlements", {
    references: refs,
  })
    .then(({ status, data }) => {
      if (status >= 400 || !data.grants) {
        setEnt({ status: "error", grants: [], receipts: [], error: data.error ?? "Could not confirm your purchases." });
        return;
      }
      mergeReceipts(data.receipts ?? []);
      setEnt({ status: "ready", grants: data.grants, receipts: data.receipts ?? [] });
    })
    .catch(() => setEnt({ status: "error", grants: [], receipts: [], error: "You appear to be offline. Purchases can't be confirmed right now." }))
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useEntitlements() {
  const state = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => ent,
    () => SERVER_ENT,
  );
  useEffect(() => {
    if (ent.status === "idle") void refreshEntitlements();
  }, []);
  return {
    ...state,
    has: (p: ProductId) => state.grants.includes(p),
    refresh: () => refreshEntitlements(true),
  };
}

/* ------------------------------ checkout ------------------------------ */

export type CheckoutResult =
  | { kind: "redirect"; resumed?: boolean }
  | { kind: "already-owned"; message: string }
  | { kind: "total-changed"; message: string; priceNgn?: number; feeNgn?: number; totalNgn?: number }
  | { kind: "error"; message: string; code?: string; retryable?: boolean };

export interface AvailableMethod {
  id: PaymentMethodId;
  label: string;
  hint: string;
  feeRate: number;
  feeCapNgn: number | null;
  feeSummary: string;
  mayBePending: boolean;
}

export interface AvailableProvider {
  id: "paystack" | "bachs";
  label: string;
  description: string;
  recommended: boolean;
  available: boolean;
  mode?: "test" | "sandbox" | "live" | null;
  reason?: string | null;
  feeNgn?: number;
  feeSummary?: string;
  methods?: AvailableMethod[];
}

export type MethodsReason =
  | "missing"
  | "invalid_format"
  | "sandbox_in_production"
  | "test_in_production"
  | "invalid_base_url"
  | "mode_mismatch"
  | "rejected"
  | "no_methods"
  | "outage"
  | "unreachable"
  | "unavailable"
  | null;

export interface MethodsInfo {
  configured: boolean;
  /** Why checkout is off, when it is. Never contains a secret. */
  reason?: MethodsReason;
  mode?: "sandbox" | "test" | "live" | null;
  methods: AvailableMethod[];
  defaultProvider?: "paystack" | "bachs" | "crypto" | null;
  providers?: AvailableProvider[];
  crypto?: {
    available: boolean;
    globalEnabled: boolean;
    reason: string | null;
    priceUsd: string;
    quoteMinutes: number;
    networks: Array<{
      network: "ethereum" | "solana" | "base" | "bnb";
      name: string;
      chainIdOrCluster: string;
      kind: "evm" | "solana";
      evmChainId?: number;
      evmChainIdHex?: string;
      nativeGasSymbol: string;
      confirmationThreshold: number;
      explorerName: string;
      phantomWalletNote: string;
      feeHint: string;
      tokens: Array<{
        symbol: "USDC" | "USDT";
        standard: string;
        decimals: 6 | 18;
        contractOrMint: string;
        isBridged: boolean;
      }>;
    }>;
  };
}

/** Whether a pending hosted checkout session is still unexpired and can be resumed. */
export function isPendingResumable(p: PendingPayment, nowMs = Date.now()): boolean {
  if (!p.checkoutUrl) return false;
  if (p.expiresAt) {
    const exp = Date.parse(p.expiresAt);
    if (Number.isFinite(exp)) return exp - nowMs > 60_000;
  }
  const created = Date.parse(p.createdAt);
  return Number.isFinite(created) && nowMs - created < 50 * 60_000;
}

/** Payment providers and methods enabled on the server (Paystack + Bachs + Crypto). */
export async function fetchPaymentMethods(): Promise<({ ok: true } & MethodsInfo) | { ok: false; message: string }> {
  try {
    const res = await fetch("/api/payments/methods", { cache: "no-store" });
    if (!res.ok) {
      return {
        ok: false,
        message: res.status >= 500 ? "Our payment service had a temporary problem. Please try again in a moment." : "We could not load payment options. Please try again.",
      };
    }
    const data = (await res.json()) as MethodsInfo;
    return {
      ok: true,
      configured: data.configured,
      reason: data.reason ?? null,
      mode: data.mode ?? null,
      methods: data.methods ?? [],
      defaultProvider: data.defaultProvider ?? (data.methods?.length ? "bachs" : null),
      providers: data.providers ?? [],
      crypto: data.crypto,
    };
  } catch {
    return { ok: false, message: "We could not load payment options. Check your connection and try again." };
  }
}

interface CheckoutResponse {
  provider?: "paystack" | "bachs";
  checkoutId?: string;
  reference?: string;
  checkoutUrl?: string;
  expiresAt?: string | null;
  priceNgn?: number;
  feeNgn?: number;
  totalNgn?: number;
  receipts?: PurchaseReceipt[];
  alreadyOwned?: boolean;
  message?: string;
  error?: string;
  code?: string;
  retryable?: boolean;
}

let lastAttempt: { key: string; attemptId: string } | null = null;

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function createAttemptId(provider: "paystack" | "bachs"): string {
  if (provider === "paystack") {
    // Paystack requires alphanumeric + '-' only (no underscores).
    return `jp-ps-${Date.now().toString(36)}-${randomHex(8)}`;
  }
  return `jp_att_${randomHex(12)}`;
}

/**
 * Start a hosted checkout session on Paystack or Bachs.
 * If an unexpired pending checkout already exists for the same provider, product, method, email and total,
 * reopens the same `checkoutUrl` instead of creating a duplicate session.
 * If a previous attempt timed out or failed over the network, reuses the same `attemptId`
 * so the server checks/replays the original attempt instead of creating a duplicate charge.
 */
export async function startCheckout(
  productId: ProductId,
  email: string,
  opts: { provider?: "paystack" | "bachs"; method?: PaymentMethodId; expectedTotalNgn: number; reportToken?: string },
): Promise<CheckoutResult> {
  const s = getState();
  const provider: "paystack" | "bachs" = opts.provider ?? "bachs";
  const normalizedEmail = email.trim().toLowerCase();
  update((st) => ({
    ...st,
    preferences: { ...st.preferences, email: normalizedEmail },
    ...(opts.reportToken ? { latestReportToken: opts.reportToken } : {}),
  }));

  const existing = s.pending.find(
    (p) =>
      (p.provider ?? "bachs") === provider &&
      p.productId === productId &&
      (provider === "paystack" || p.method === opts.method) &&
      p.email.toLowerCase() === normalizedEmail &&
      (p.totalNgn == null || Math.round(p.totalNgn * 100) === Math.round(opts.expectedTotalNgn * 100)) &&
      isPendingResumable(p),
  );
  if (existing?.checkoutUrl) {
    window.location.assign(existing.checkoutUrl);
    return { kind: "redirect", resumed: true };
  }

  const attemptKey = `${provider}:${productId}:${opts.method ?? "default"}:${normalizedEmail}:${Math.round(opts.expectedTotalNgn * 100)}`;
  if (!lastAttempt || lastAttempt.key !== attemptKey) {
    lastAttempt = { key: attemptKey, attemptId: createAttemptId(provider) };
  }
  const attemptId = lastAttempt.attemptId;

  // The plan answers travel with the payment so the report can be rebuilt on another device.
  const snapshot = s.profile.updatedAt
    ? { profile: { ...s.profile, fullName: "", occupationTitle: s.profile.occupationTitle ?? "" }, pathwaySlug: s.selectedPathway }
    : null;

  let res: Awaited<ReturnType<typeof post<CheckoutResponse>>>;
  try {
    res = await post("/api/payments/initialize", {
      provider,
      productId,
      email: normalizedEmail,
      clientId: s.clientId,
      ownedReferences: s.receipts.map((r) => r.reference).slice(0, 12),
      ...(opts.method ? { method: opts.method } : {}),
      expectedTotalNgn: opts.expectedTotalNgn,
      attemptId,
      ...(opts.reportToken || s.latestReportToken ? { reportToken: opts.reportToken || s.latestReportToken } : {}),
      snapshot,
    });
  } catch {
    // Keep lastAttempt intact so retrying after a dropped connection checks/reuses the same reference.
    return {
      kind: "error",
      message: "We could not reach the payment service. Please check your connection, try again, or choose another payment option.",
    };
  }
  const { status, data } = res;

  if (status === 409 && data.alreadyOwned) {
    lastAttempt = null;
    mergeReceipts(data.receipts ?? []);
    await refreshEntitlements(true);
    return { kind: "already-owned", message: data.message ?? "You already own this." };
  }
  if (status === 409 && data.code === "total_changed") {
    lastAttempt = null;
    mergeReceipts(data.receipts ?? []);
    await refreshEntitlements(true);
    return {
      kind: "total-changed",
      message: data.error ?? "The total changed. Review the updated amount and try again.",
      priceNgn: data.priceNgn,
      feeNgn: data.feeNgn,
      totalNgn: data.totalNgn,
    };
  }
  const checkoutId = data.checkoutId || data.reference;
  if (status >= 400 || !checkoutId || !data.checkoutUrl) {
    // Keep attemptId on uncertain timeout/network or pending errors so retries check status first.
    const uncertainOutcome =
      data.code === "bachs_timeout" ||
      data.code === "bachs_unreachable" ||
      data.code === "paystack_timeout" ||
      data.code === "paystack_unreachable" ||
      data.code === "payment_pending";
    if (!uncertainOutcome) lastAttempt = null;
    return {
      kind: "error",
      message:
        data.error ??
        (status >= 500
          ? "We could not start your payment. Please try again or choose another payment option."
          : "We could not start the payment. Please try again."),
      code: data.code,
      retryable: data.retryable ?? true,
    };
  }

  lastAttempt = null;
  mergeReceipts(data.receipts ?? []);
  const pending: PendingPayment = {
    reference: checkoutId,
    provider: data.provider ?? provider,
    productId,
    email: normalizedEmail,
    createdAt: new Date().toISOString(),
    method: provider === "bachs" ? opts.method : "paystack",
    amountNgn: data.priceNgn,
    feeNgn: data.feeNgn,
    totalNgn: data.totalNgn,
    checkoutUrl: data.checkoutUrl,
    expiresAt: data.expiresAt ?? undefined,
  };
  update((st) => ({ ...st, pending: [...st.pending.filter((p) => p.reference !== pending.reference), pending] }));
  window.location.assign(data.checkoutUrl);
  return { kind: "redirect" };
}

export type VerifyOutcome =
  | { status: "success"; receipt: PurchaseReceipt; reportToken?: string | null }
  | {
      status:
        | "pending"
        | "failed"
        | "expired"
        | "abandoned"
        | "underpaid"
        | "refunded"
        | "invalid"
        | "not_found"
        | "mismatch"
        | "legacy_unavailable"
        | "error";
      message: string;
    };

/** Plain explanations for each verification status. Nothing unlocks unless status is success. */
const STATUS_TEXT: Partial<Record<VerifyOutcome["status"], string>> = {
  pending: "Your payment is still being confirmed. Please wait before trying again. Your report will unlock once confirmation completes.",
  abandoned: "This payment was not completed. It may have been cancelled or the page was closed. If you sent a bank transfer, check again in a few minutes.",
  expired: "This checkout session expired before payment was completed. If you already sent a transfer, check again in a few minutes, or try another payment option.",
  underpaid: "The amount received was less than the total due, so your report was not unlocked. Contact us with your payment reference if you need help.",
  refunded: "This payment was refunded or reversed, so access is no longer active.",
  failed: "The payment failed and your report was not unlocked. You can try again or choose another payment option.",
  mismatch: "This payment does not match the price of the report, so it cannot unlock anything. Contact us with your payment reference.",
};

export async function verifyPayment(reference: string): Promise<VerifyOutcome> {
  try {
    const { data } = await post<{ status: VerifyOutcome["status"]; receipt?: PurchaseReceipt; reportToken?: string | null; message?: string; error?: string }>(
      "/api/payments/verify",
      { reference },
    );
    if (data.status === "success" && data.receipt) {
      mergeReceipts([data.receipt]);
      await refreshEntitlements(true);
      return { status: "success", receipt: data.receipt, reportToken: data.reportToken ?? null };
    }
    if (data.status === "failed") {
      update((s) => ({ ...s, pending: s.pending.filter((p) => p.reference !== reference) }));
    }
    const st = (data.status as Exclude<VerifyOutcome["status"], "success">) ?? "error";
    return { status: st, message: STATUS_TEXT[st] ?? data.message ?? data.error ?? "Could not verify payment." };
  } catch {
    return { status: "error", message: "Network error while checking your payment. Your payment ID is saved, so please try again." };
  }
}

export function dismissPending(reference: string) {
  update((s) => ({ ...s, pending: s.pending.filter((p) => p.reference !== reference) }));
}

/** Restore access with a payment ID (Bachs `chk_...` or legacy `jp_...`). Also restores saved plan answers if this browser has none. */
export async function restoreWithReference(reference: string): Promise<{ ok: boolean; message: string; restoredAnswers: boolean }> {
  try {
    const { status, data } = await post<{
      receipts?: PurchaseReceipt[];
      snapshot?: { profile: MigrationProfile; pathwaySlug: string } | null;
      message?: string;
      error?: string;
    }>("/api/payments/recover", { reference });
    if (status >= 400) return { ok: false, message: data.error ?? "We could not check that payment ID.", restoredAnswers: false };
    const receipts = data.receipts ?? [];
    if (!receipts.length) return { ok: false, message: data.message ?? "No JapaPlan purchase was found for that payment ID.", restoredAnswers: false };
    mergeReceipts(receipts);
    let restoredAnswers = false;
    if (data.snapshot && !getState().profile.updatedAt) {
      const snap = data.snapshot;
      update((s) => ({ ...s, profile: { ...s.profile, ...snap.profile }, selectedPathway: s.selectedPathway || snap.pathwaySlug }));
      restoredAnswers = true;
    }
    await refreshEntitlements(true);
    return {
      ok: true,
      message: restoredAnswers ? "Purchase restored, along with the answers you gave when you paid." : "Purchase restored on this device.",
      restoredAnswers,
    };
  } catch {
    return { ok: false, message: "Network error. Check your connection and try again.", restoredAnswers: false };
  }
}

/* --------------------------- report generation --------------------------- */

export async function generateReport(reportToken?: string): Promise<{ ok: true; report: PremiumReport } | { ok: false; message: string }> {
  const s = getState();
  if (!s.receipts.length) return { ok: false, message: "No purchases found on this device." };
  try {
    const { status, data } = await post<{ report?: PremiumReport; error?: string }>("/api/reports/generate", {
      references: s.receipts.map((r) => r.reference).slice(0, 12),
      profile: { ...s.profile, fullName: s.profile.fullName ?? "", occupationTitle: s.profile.occupationTitle ?? "" },
      pathwaySlug: s.selectedPathway,
      calculator: s.calculator,
      ...(reportToken || s.latestReportToken ? { reportToken: reportToken || s.latestReportToken } : {}),
    });
    if (status >= 400 || !data.report) return { ok: false, message: data.error ?? "Could not generate your report." };
    await repo.saveReport(data.report);
    return { ok: true, report: data.report };
  } catch {
    return { ok: false, message: "Network error. Check your connection and try again." };
  }
}
