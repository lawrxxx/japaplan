import "server-only";

import type { ProductId, PurchaseReceipt } from "@/lib/types";
import { INDIVIDUAL_PRODUCTS, expandGrants, isProductId, priceFor, products } from "@/data/products";
import { getCheckoutSession, parseDecimalToKobo, type BachsCheckoutSession } from "./bachs";
import { isLegacyPaystackReference, verifyLegacyPaystackReference } from "./legacy-paystack";
import { isValidReportToken } from "./report-token";

export const APP_TAG = "japaplan";
const BACHS_CHECKOUT_RE = /^chk_[A-Za-z0-9_-]{6,80}$/;

export function isValidBachsCheckoutId(ref: unknown): ref is string {
  return typeof ref === "string" && BACHS_CHECKOUT_RE.test(ref);
}

/** Accepts Bachs checkout session IDs (`chk_…`) and legacy Paystack references (`jp_…`). */
export function isValidReference(ref: unknown): ref is string {
  return isValidBachsCheckoutId(ref) || isLegacyPaystackReference(ref);
}

export interface PlanSnapshot {
  profile: unknown;
  pathwaySlug: string;
}

export type VerifyFailureState =
  | "pending"
  | "failed"
  | "expired"
  | "abandoned"
  | "underpaid"
  | "invalid"
  | "not_found"
  | "mismatch"
  | "legacy_unavailable";

export type VerifyResult =
  | { ok: true; receipt: PurchaseReceipt; snapshot?: PlanSnapshot; reportToken?: string }
  | { ok: false; state: VerifyFailureState; message: string };

// Verified completed payments are immutable, so cache them per server instance.
const cache = new Map<string, { receipt: PurchaseReceipt; snapshot?: PlanSnapshot; reportToken?: string }>();

export function clearVerificationCacheForTests() {
  cache.clear();
}

function parseMetadata(m: unknown): Record<string, unknown> {
  if (!m) return {};
  if (typeof m === "string") {
    try {
      const v = JSON.parse(m);
      return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return typeof m === "object" ? (m as Record<string, unknown>) : {};
}

function parseCreditedRefs(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter(isValidReference);
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter(isValidReference);
    } catch {
      return raw
        .split(",")
        .map((s) => s.trim())
        .filter(isValidReference);
    }
  }
  return [];
}

/** The plan answers saved with a payment, so the report can be rebuilt on another device. */
function snapshotFrom(meta: Record<string, unknown>): PlanSnapshot | undefined {
  const raw = meta.plan_snapshot;
  if (typeof raw !== "string" || raw.length > 4000) return undefined;
  try {
    const v = JSON.parse(raw) as PlanSnapshot;
    return v && typeof v === "object" && typeof v.pathwaySlug === "string" ? v : undefined;
  } catch {
    return undefined;
  }
}

function buyerEmailFrom(session: BachsCheckoutSession): string | undefined {
  const email = session.customer_details?.email || session.customer?.email || session.charge?.customer?.email || undefined;
  return typeof email === "string" && email.trim() ? email.trim().toLowerCase() : undefined;
}

/**
 * Validate a Bachs checkout session as a genuine JapaPlan purchase:
 *  - checkout `status === "completed"`
 *  - `charge.status` is `"succeeded"` or `"overpaid"` (never pending, failed, expired, underpaid, or refunded)
 *  - NGN currency on checkout (and charge when present)
 *  - `metadata.app === "japaplan"` and known `metadata.product_id`
 *  - checkout `amount` (in kobo) equals the server price (accounting for same-buyer bundle credits)
 *  - `charge.amount_paid` (when present, else `charge.amount`) is at least that server price
 */
async function validateCheckoutSession(session: BachsCheckoutSession, depth = 0): Promise<VerifyResult> {
  const status = (session.status ?? "").toLowerCase();
  const charge = session.charge ?? null;
  const chargeStatus = (charge?.status ?? "").toLowerCase();

  if (status === "expired") {
    return { ok: false, state: "expired", message: "This checkout session expired before payment was completed." };
  }
  if (status === "cancelled" || status === "canceled") {
    return { ok: false, state: "abandoned", message: "This payment was cancelled before it was completed." };
  }
  if (status === "open") {
    if (chargeStatus === "underpaid") {
      return { ok: false, state: "underpaid", message: "The amount received was less than the total due, so nothing was unlocked." };
    }
    if (chargeStatus === "failed") {
      return { ok: false, state: "failed", message: charge?.failure_message || "The payment attempt failed." };
    }
    return { ok: false, state: "pending", message: "Bachs hasn't confirmed this payment yet." };
  }
  if (status !== "completed") {
    return { ok: false, state: "pending", message: `Checkout status: ${session.status}` };
  }

  // Completed checkout still requires a verified, paid, non-refunded charge.
  if (!charge) {
    return { ok: false, state: "pending", message: "Payment details are still confirming with Bachs." };
  }
  if (chargeStatus === "underpaid") {
    return { ok: false, state: "underpaid", message: "The amount received was less than the total due, so nothing was unlocked." };
  }
  if (chargeStatus === "expired") {
    return { ok: false, state: "expired", message: "This payment expired before funds were received." };
  }
  if (chargeStatus === "cancelled" || chargeStatus === "canceled" || chargeStatus === "incomplete") {
    return { ok: false, state: "abandoned", message: "This payment was not completed." };
  }
  if (chargeStatus === "failed" || chargeStatus === "refunded" || chargeStatus === "partially_refunded" || chargeStatus === "auto_refunded") {
    return {
      ok: false,
      state: "failed",
      message: charge.failure_message || (chargeStatus.includes("refund") ? "This payment was refunded and is no longer unlocked." : "The payment failed."),
    };
  }
  if (chargeStatus !== "succeeded" && chargeStatus !== "overpaid") {
    return { ok: false, state: "pending", message: `Payment status: ${charge.status}` };
  }

  const meta = parseMetadata(session.metadata);
  if (meta.app !== APP_TAG) {
    return { ok: false, state: "invalid", message: "This checkout is not a JapaPlan purchase." };
  }
  if ((session.currency ?? "").toUpperCase() !== "NGN") {
    return { ok: false, state: "mismatch", message: "Unexpected currency." };
  }
  if (charge.currency && charge.currency.toUpperCase() !== "NGN") {
    return { ok: false, state: "mismatch", message: "Unexpected payment currency." };
  }

  const productId = meta.product_id;
  if (!isProductId(productId)) {
    return { ok: false, state: "invalid", message: "Unknown product." };
  }

  const buyerEmail = buyerEmailFrom(session);

  // Recompute expected price from verified credited references belonging to the same buyer email.
  let credited: ProductId[] = [];
  const creditRefs = parseCreditedRefs(meta.credited_references);
  if (productId === "bundle" && creditRefs.length && depth === 0) {
    for (const ref of creditRefs.slice(0, 3)) {
      const r = await verifyReference(ref, depth + 1);
      const sameBuyer = r.ok && !!buyerEmail && r.receipt.email?.toLowerCase() === buyerEmail;
      if (r.ok && sameBuyer && INDIVIDUAL_PRODUCTS.includes(r.receipt.productId)) {
        credited.push(r.receipt.productId);
      }
    }
    credited = [...new Set(credited)];
  }

  const expectedNgn = priceFor(productId, credited);
  const expectedKobo = expectedNgn * 100;
  const sessionAmountKobo = parseDecimalToKobo(session.amount);
  const paidKobo = parseDecimalToKobo(charge.amount_paid ?? charge.amount);

  if (expectedKobo <= 0 || sessionAmountKobo === null || sessionAmountKobo !== expectedKobo) {
    return { ok: false, state: "mismatch", message: "The checkout amount does not match the price for this product." };
  }
  if (paidKobo === null || paidKobo < expectedKobo) {
    return { ok: false, state: "underpaid", message: "The amount paid is less than the price for this product." };
  }

  const receipt: PurchaseReceipt = {
    reference: session.checkout_id,
    productId,
    amountKobo: sessionAmountKobo,
    currency: "NGN",
    paidAt: session.completed_at ?? charge.completed_at ?? new Date().toISOString(),
    verifiedAt: new Date().toISOString(),
    email: buyerEmail,
    grants: products[productId].grants,
  };
  const rawReportToken = typeof meta.report_token === "string" && isValidReportToken(meta.report_token) ? meta.report_token : undefined;
  return { ok: true, receipt, snapshot: snapshotFrom(meta), reportToken: rawReportToken };
}

export async function verifyReference(reference: string, depth = 0): Promise<VerifyResult> {
  const ref = reference.trim();
  if (!isValidReference(ref)) {
    return { ok: false, state: "invalid", message: "Invalid payment ID format." };
  }
  const hit = cache.get(ref);
  if (hit) {
    return { ok: true, receipt: { ...hit.receipt, verifiedAt: new Date().toISOString() }, snapshot: hit.snapshot, reportToken: hit.reportToken };
  }

  if (isLegacyPaystackReference(ref)) {
    const legacy = await verifyLegacyPaystackReference(ref, APP_TAG, depth);
    if (legacy.ok) cache.set(ref, { receipt: legacy.receipt, snapshot: legacy.snapshot });
    return legacy;
  }

  const res = await getCheckoutSession(ref);
  if (!res.ok) {
    if (res.status === 404) {
      return { ok: false, state: "not_found", message: "We couldn't find a JapaPlan payment with that ID." };
    }
    return { ok: false, state: "pending", message: res.error.detail || "Could not verify payment." };
  }

  const result = await validateCheckoutSession(res.data, depth);
  if (result.ok) {
    cache.set(ref, { receipt: result.receipt, snapshot: result.snapshot, reportToken: result.reportToken });
  }
  return result;
}

/** Verify up to `max` references and return the valid receipts plus what they unlock. */
export async function entitlementsFor(references: string[], max = 12) {
  const unique = [...new Set(references.map((r) => r.trim()).filter(isValidReference))].slice(0, max);
  const results = await Promise.all(unique.map((r) => verifyReference(r)));
  const receipts = results.flatMap((r) => (r.ok ? [r.receipt] : []));
  const grants = expandGrants(receipts.map((r) => r.productId));
  return { receipts, grants };
}
