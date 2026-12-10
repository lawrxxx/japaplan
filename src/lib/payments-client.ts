"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { PaymentMethodId } from "@/data/payment-methods";
import type { MigrationProfile, PendingPayment, ProductId, PurchaseReceipt } from "./types";
import type { PremiumReport } from "./report-types";
import { getState, update } from "./storage/local-store";
import { repo } from "./storage/repository";

/**
 * Entitlements are held in memory only and always come from the server, which
 * re-verifies every stored reference with Paystack. A local "premium" flag is never trusted.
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
  | { kind: "redirect" }
  /** In-app bank transfer: show the one-time account Paystack returned. */
  | { kind: "transfer"; pending: PendingPayment }
  /** In-app USSD: show the code Paystack returned. */
  | { kind: "ussd"; pending: PendingPayment }
  | { kind: "already-owned"; message: string }
  /** This email has purchases this browser hasn't restored. creditAvailable: they could get bundle credit. */
  | { kind: "needs-reference"; message: string; creditAvailable: boolean }
  | { kind: "error"; message: string; code?: string; retryable?: boolean };

export interface AvailableMethod {
  id: PaymentMethodId;
  label: string;
  hint: string;
  mayBePending: boolean;
}

export type MethodsReason = "missing" | "public_key" | "invalid_format" | "rejected" | "no_methods" | null;

export interface MethodsInfo {
  configured: boolean;
  /** Why checkout is off, when it is. Never contains a secret. */
  reason?: MethodsReason;
  mode?: "test" | "live" | null;
  methods: AvailableMethod[];
  inApp: { transfer: boolean; ussdBanks: { name: string; type: string }[] };
}

/** Payment methods the server says are enabled, in display order. */
export async function fetchPaymentMethods(): Promise<({ ok: true } & MethodsInfo) | { ok: false; message: string }> {
  try {
    const res = await fetch("/api/payments/methods", { cache: "no-store" });
    if (!res.ok) {
      return {
        ok: false,
        message: res.status >= 500 ? "Our payment service had a temporary problem. Please try again in a moment." : "We couldn't load payment options. Please try again.",
      };
    }
    const data = (await res.json()) as MethodsInfo;
    return {
      ok: true,
      configured: data.configured,
      reason: data.reason ?? null,
      mode: data.mode ?? null,
      methods: data.methods ?? [],
      inApp: data.inApp ?? { transfer: false, ussdBanks: [] },
    };
  } catch {
    return { ok: false, message: "We couldn't load payment options. Check your connection and try again." };
  }
}

interface CheckoutResponse {
  mode?: "transfer" | "ussd" | "redirect";
  reference?: string;
  authorizationUrl?: string;
  amountNgn?: number;
  accountNumber?: string;
  accountName?: string;
  bankName?: string;
  expiresAt?: string;
  displayText?: string;
  ussdCode?: string;
  receipts?: PurchaseReceipt[];
  alreadyOwned?: boolean;
  needsReference?: boolean;
  creditAvailable?: boolean;
  message?: string;
  error?: string;
  code?: string;
  retryable?: boolean;
}

/**
 * Start paying for a product. Bank transfer and USSD go through `/api/payments/charge` (details shown
 * in JapaPlan, with a hosted-page fallback); other methods open Paystack's hosted checkout.
 * The server sets the price — the browser never sends an amount.
 */
export async function startCheckout(
  productId: ProductId,
  email: string,
  opts: { acceptFullPrice?: boolean; method: PaymentMethodId; inApp?: boolean; ussdType?: string },
): Promise<CheckoutResult> {
  const s = getState();
  update((st) => ({ ...st, preferences: { ...st.preferences, email } }));
  // The plan answers travel with the payment so the report can be rebuilt on another device.
  const snapshot = s.profile.updatedAt
    ? { profile: { ...s.profile, fullName: "", occupationTitle: s.profile.occupationTitle ?? "" }, pathwaySlug: s.selectedPathway }
    : null;
  let res: Awaited<ReturnType<typeof post<CheckoutResponse>>>;
  try {
    res = await post(opts.inApp ? "/api/payments/charge" : "/api/payments/initialize", {
      productId,
      email,
      clientId: s.clientId,
      ownedReferences: s.receipts.map((r) => r.reference).slice(0, 12),
      acceptFullPrice: !!opts.acceptFullPrice,
      method: opts.method,
      ...(opts.ussdType ? { ussdType: opts.ussdType } : {}),
      snapshot,
    });
  } catch {
    return { kind: "error", message: "We couldn't reach the payment service. Check your internet connection and try again." };
  }
  const { status, data } = res;

  if (status === 409 && data.needsReference) {
    return { kind: "needs-reference", message: data.message ?? "", creditAvailable: !!data.creditAvailable };
  }
  if (status === 409 && data.alreadyOwned) {
    mergeReceipts(data.receipts ?? []);
    await refreshEntitlements(true);
    return { kind: "already-owned", message: data.message ?? "You already own this." };
  }
  if (status >= 400 || !data.reference) {
    return {
      kind: "error",
      message: data.error ?? (status >= 500 ? "Our payment service had a temporary problem. Nothing was charged. Please try again." : "We couldn't start the payment. Please try again."),
      code: data.code,
      retryable: data.retryable ?? true,
    };
  }
  mergeReceipts(data.receipts ?? []);
  const pending: PendingPayment = {
    reference: data.reference,
    productId,
    email,
    createdAt: new Date().toISOString(),
    method: opts.method,
    amountNgn: data.amountNgn,
    ...(data.mode === "transfer" && data.accountNumber && data.bankName
      ? { transfer: { accountNumber: data.accountNumber, accountName: data.accountName, bankName: data.bankName, expiresAt: data.expiresAt, displayText: data.displayText } }
      : {}),
    ...(data.mode === "ussd" && data.ussdCode ? { ussd: { code: data.ussdCode, displayText: data.displayText } } : {}),
  };
  update((st) => ({ ...st, pending: [...st.pending.filter((p) => p.reference !== pending.reference), pending] }));

  if (pending.transfer) return { kind: "transfer", pending };
  if (pending.ussd) return { kind: "ussd", pending };
  if (!data.authorizationUrl) return { kind: "error", message: data.error ?? "We couldn't start the payment. Please try again." };
  window.location.assign(data.authorizationUrl);
  return { kind: "redirect" };
}

export type VerifyOutcome =
  | { status: "success"; receipt: PurchaseReceipt }
  | { status: "pending" | "failed" | "abandoned" | "invalid" | "not_found" | "mismatch" | "error"; message: string };

/** Plain explanations for each Paystack status. Nothing unlocks unless the status is success. */
const STATUS_TEXT: Partial<Record<VerifyOutcome["status"], string>> = {
  pending: "Paystack hasn't confirmed this payment yet. Bank transfers and USSD can take a few minutes. Your report will unlock once it's confirmed.",
  abandoned: "This payment wasn't completed — it may have been cancelled or the page was closed. If you sent a bank transfer or USSD payment, check again in a few minutes.",
  failed: "The payment failed and your report was not unlocked. If money left your account, your bank will usually reverse it; contact us with the reference if it doesn't.",
  mismatch: "This payment doesn't match the price of the report, so it can't unlock anything. Contact us with the reference.",
};

export async function verifyPayment(reference: string): Promise<VerifyOutcome> {
  try {
    const { data } = await post<{ status: VerifyOutcome["status"]; receipt?: PurchaseReceipt; message?: string; error?: string }>(
      "/api/payments/verify",
      { reference },
    );
    if (data.status === "success" && data.receipt) {
      mergeReceipts([data.receipt]);
      await refreshEntitlements(true);
      return { status: "success", receipt: data.receipt };
    }
    // "abandoned" stays in the pending list: a bank transfer or USSD payment can still arrive later.
    if (data.status === "failed") {
      update((s) => ({ ...s, pending: s.pending.filter((p) => p.reference !== reference) }));
    }
    const st = (data.status as Exclude<VerifyOutcome["status"], "success">) ?? "error";
    return { status: st, message: STATUS_TEXT[st] ?? data.message ?? data.error ?? "Could not verify payment." };
  } catch {
    return { status: "error", message: "Network error while verifying. Your payment reference is saved — try again." };
  }
}

export function dismissPending(reference: string) {
  update((s) => ({ ...s, pending: s.pending.filter((p) => p.reference !== reference) }));
}

export interface PurchaseHint {
  product: string;
  paidAt: string;
  referenceEnding: string;
}

/** Restore access with a payment reference. Also restores saved plan answers if this browser has none. */
export async function restoreWithReference(reference: string): Promise<{ ok: boolean; message: string; restoredAnswers: boolean }> {
  try {
    const { status, data } = await post<{
      receipts?: PurchaseReceipt[];
      snapshot?: { profile: MigrationProfile; pathwaySlug: string } | null;
      message?: string;
      error?: string;
    }>("/api/payments/recover", { reference });
    if (status >= 400) return { ok: false, message: data.error ?? "We couldn't check that reference.", restoredAnswers: false };
    const receipts = data.receipts ?? [];
    if (!receipts.length) return { ok: false, message: data.message ?? "No JapaPlan purchase was found for that reference.", restoredAnswers: false };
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

/** Look up which purchases exist for an email. Returns hints only — access still needs the reference. */
export async function findPurchaseHints(email: string): Promise<{ hints: PurchaseHint[]; message?: string }> {
  try {
    const { status, data } = await post<{ hints?: PurchaseHint[]; error?: string }>("/api/payments/recover", { email });
    if (status >= 400) return { hints: [], message: data.error ?? "We couldn't look that up." };
    return { hints: data.hints ?? [] };
  } catch {
    return { hints: [], message: "Network error. Check your connection and try again." };
  }
}

/* --------------------------- report generation --------------------------- */

export async function generateReport(): Promise<{ ok: true; report: PremiumReport } | { ok: false; message: string }> {
  const s = getState();
  if (!s.receipts.length) return { ok: false, message: "No purchases found on this device." };
  try {
    const { status, data } = await post<{ report?: PremiumReport; error?: string }>("/api/reports/generate", {
      references: s.receipts.map((r) => r.reference).slice(0, 12),
      profile: { ...s.profile, fullName: s.profile.fullName ?? "", occupationTitle: s.profile.occupationTitle ?? "" },
      pathwaySlug: s.selectedPathway,
      calculator: s.calculator,
    });
    if (status >= 400 || !data.report) return { ok: false, message: data.error ?? "Could not generate your report." };
    await repo.saveReport(data.report);
    return { ok: true, report: data.report };
  } catch {
    return { ok: false, message: "Network error. Check your connection and try again." };
  }
}
