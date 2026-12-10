"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { ProductId, PurchaseReceipt } from "./types";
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
  | { kind: "already-owned"; message: string }
  | { kind: "error"; message: string };

export async function startCheckout(productId: ProductId, email: string): Promise<CheckoutResult> {
  const s = getState();
  update((st) => ({ ...st, preferences: { ...st.preferences, email } }));
  const { status, data } = await post<{
    reference?: string;
    authorizationUrl?: string;
    receipts?: PurchaseReceipt[];
    alreadyOwned?: boolean;
    message?: string;
    error?: string;
  }>("/api/payments/initialize", {
    productId,
    email,
    clientId: s.clientId,
    ownedReferences: s.receipts.map((r) => r.reference),
  });

  if (status === 409 && data.alreadyOwned) {
    mergeReceipts(data.receipts ?? []);
    await refreshEntitlements(true);
    return { kind: "already-owned", message: data.message ?? "You already own this." };
  }
  if (status >= 400 || !data.authorizationUrl || !data.reference) {
    return { kind: "error", message: data.error ?? "Could not start payment. Please try again." };
  }
  mergeReceipts(data.receipts ?? []);
  update((st) => ({
    ...st,
    pending: [
      ...st.pending.filter((p) => p.reference !== data.reference),
      { reference: data.reference!, productId, email, createdAt: new Date().toISOString() },
    ],
  }));
  window.location.assign(data.authorizationUrl);
  return { kind: "redirect" };
}

export type VerifyOutcome =
  | { status: "success"; receipt: PurchaseReceipt }
  | { status: "pending" | "failed" | "abandoned" | "invalid" | "not_found" | "mismatch" | "error"; message: string };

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
    if (data.status === "failed" || data.status === "abandoned") {
      update((s) => ({ ...s, pending: s.pending.filter((p) => p.reference !== reference) }));
    }
    return { status: (data.status as Exclude<VerifyOutcome["status"], "success">) ?? "error", message: data.message ?? data.error ?? "Could not verify payment." };
  } catch {
    return { status: "error", message: "Network error while verifying. Your payment reference is saved — try again." };
  }
}

export function dismissPending(reference: string) {
  update((s) => ({ ...s, pending: s.pending.filter((p) => p.reference !== reference) }));
}

export async function recoverPurchases(input: { email: string } | { reference: string }) {
  const { status, data } = await post<{ receipts?: PurchaseReceipt[]; grants?: ProductId[]; message?: string; error?: string }>(
    "/api/payments/recover",
    input,
  );
  if (status >= 400) return { found: 0, message: data.error ?? "Could not look up purchases." };
  const receipts = data.receipts ?? [];
  mergeReceipts(receipts);
  await refreshEntitlements(true);
  return {
    found: receipts.length,
    message: receipts.length ? `Restored ${receipts.length} purchase(s).` : data.message ?? "No JapaPlan purchases were found.",
  };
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
