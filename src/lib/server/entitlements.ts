import "server-only";

import type { ProductId, PurchaseReceipt } from "@/lib/types";
import { INDIVIDUAL_PRODUCTS, expandGrants, isProductId, priceFor, products } from "@/data/products";
import { getCheckoutSession, isCheckoutId, toKobo, type BachsCheckout } from "./bachs";
import { LEGACY_REFERENCE_RE, fetchLegacyTransaction, legacyEnabled, legacyMetadata } from "./legacy-paystack";

export const APP_TAG = "japaplan";

/** A payment ID JapaPlan can check: a Bachs checkout ID (chk_…) or an older jp_ reference. */
export function isValidReference(ref: unknown): ref is string {
  return isCheckoutId(ref) || (typeof ref === "string" && LEGACY_REFERENCE_RE.test(ref));
}

export interface PlanSnapshot {
  profile: unknown;
  pathwaySlug: string;
}

export type VerifyState = "pending" | "failed" | "expired" | "cancelled" | "refunded" | "invalid" | "not_found" | "mismatch" | "legacy_unavailable";

export type VerifyResult =
  | { ok: true; receipt: PurchaseReceipt; snapshot?: PlanSnapshot }
  | { ok: false; state: VerifyState; message: string };

// Successful verifications are cached per server instance for 10 minutes (a refund can follow later).
const cache = new Map<string, { at: number; receipt: PurchaseReceipt; snapshot?: PlanSnapshot }>();
const CACHE_MS = 10 * 60_000;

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

function creditRefsFrom(meta: Record<string, unknown>): string[] {
  const raw = meta.credited_references;
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(",") : [];
  return list.map((s) => String(s).trim()).filter(isValidReference).slice(0, 3);
}

/** Upgrade credit recorded at checkout: only earlier verified purchases by the same buyer count. */
async function creditedProducts(meta: Record<string, unknown>, productId: ProductId, buyerEmail: string | undefined, depth: number) {
  if (productId !== "bundle" || depth > 0 || !buyerEmail) return [] as ProductId[];
  const out: ProductId[] = [];
  for (const ref of creditRefsFrom(meta)) {
    const r = await verifyReference(ref, depth + 1);
    if (r.ok && r.receipt.email?.toLowerCase() === buyerEmail.toLowerCase() && INDIVIDUAL_PRODUCTS.includes(r.receipt.productId)) out.push(r.receipt.productId);
  }
  return [...new Set(out)];
}

const PAID_CHARGE = new Set(["succeeded", "overpaid"]);
const REFUNDED_CHARGE = new Set(["refunded", "partially_refunded", "auto_refunded"]);

/**
 * Validate a Bachs checkout as a genuine, fully paid JapaPlan purchase:
 * checkout completed, its payment succeeded, NGN, tagged with our app, a known product,
 * and an amount equal to the server-side price for that product (after verified upgrade credit).
 * Pending, failed, expired, cancelled, refunded or underpaid checkouts never unlock anything.
 */
async function validateCheckout(co: BachsCheckout, depth: number): Promise<VerifyResult> {
  const meta = (co.metadata ?? {}) as Record<string, unknown>;
  if (meta.app !== APP_TAG) return { ok: false, state: "invalid", message: "This payment is not a JapaPlan purchase." };
  const productId = meta.product_id;
  if (!isProductId(productId)) return { ok: false, state: "invalid", message: "Unknown product." };
  const charge = co.charge ?? null;
  const chargeStatus = (charge?.status ?? "").toLowerCase();

  if (charge && REFUNDED_CHARGE.has(chargeStatus)) return { ok: false, state: "refunded", message: "This payment was refunded." };
  if (co.status === "expired") return { ok: false, state: "expired", message: "This checkout expired before it was paid." };
  if (co.status === "cancelled") return { ok: false, state: "cancelled", message: "This checkout was cancelled." };
  if (co.status !== "completed") {
    if (chargeStatus === "failed") return { ok: false, state: "failed", message: charge?.failure_message || "The payment failed." };
    return { ok: false, state: "pending", message: "This payment hasn't been confirmed yet." };
  }
  if (!charge || !PAID_CHARGE.has(chargeStatus)) {
    if (chargeStatus === "underpaid") return { ok: false, state: "mismatch", message: "Less than the full amount was received." };
    return { ok: false, state: "pending", message: "This payment hasn't been confirmed yet." };
  }
  if (co.currency !== "NGN" || (charge.currency && charge.currency !== "NGN")) return { ok: false, state: "mismatch", message: "Unexpected currency." };

  const email = co.customer?.email ?? co.customer_details?.email ?? undefined;
  const expectedNgn = priceFor(productId, await creditedProducts(meta, productId, email, depth));
  const amountKobo = toKobo(co.amount);
  const paidKobo = charge.amount_paid != null ? toKobo(charge.amount_paid) : amountKobo;
  // `amount` is the price we set; with customer_bears_fee the fee is added on top of it, so the
  // amount received may be higher but never lower.
  if (expectedNgn <= 0 || amountKobo !== expectedNgn * 100 || paidKobo === null || paidKobo < expectedNgn * 100) {
    console.error(`[bachs] amount mismatch on ${co.checkout_id}: product ${productId}, expected ${expectedNgn}, got ${co.amount}/${charge.amount_paid}`);
    return { ok: false, state: "mismatch", message: "The amount paid does not match the price for this product." };
  }

  const receipt: PurchaseReceipt = {
    reference: co.checkout_id,
    productId,
    amountKobo: expectedNgn * 100,
    currency: "NGN",
    paidAt: co.completed_at ?? charge.completed_at ?? new Date().toISOString(),
    verifiedAt: new Date().toISOString(),
    email,
    grants: products[productId].grants,
  };
  return { ok: true, receipt, snapshot: snapshotFrom(meta) };
}

/** Older purchases (jp_ references), checked read-only. See legacy-paystack.ts. */
async function verifyLegacy(reference: string, depth: number): Promise<VerifyResult> {
  if (!legacyEnabled()) {
    return {
      ok: false,
      state: "legacy_unavailable",
      message: "This is an older JapaPlan payment that we can't re-check automatically any more. Contact us with this reference and we'll restore your access.",
    };
  }
  const tx = await fetchLegacyTransaction(reference);
  if (!tx) return { ok: false, state: "not_found", message: "We couldn't find a JapaPlan payment with that reference." };
  const meta = legacyMetadata(tx.metadata);
  if (tx.status !== "success") return { ok: false, state: "failed", message: "This older payment was not completed." };
  if (meta.app !== APP_TAG || tx.currency !== "NGN") return { ok: false, state: "invalid", message: "This payment is not a JapaPlan purchase." };
  const productId = meta.product_id;
  if (!isProductId(productId)) return { ok: false, state: "invalid", message: "Unknown product." };
  const expected = priceFor(productId, await creditedProducts(meta, productId, tx.customer?.email, depth));
  if (expected <= 0 || tx.amount !== expected * 100) return { ok: false, state: "mismatch", message: "The amount paid does not match the price for this product." };
  return {
    ok: true,
    receipt: {
      reference,
      productId,
      amountKobo: tx.amount,
      currency: "NGN",
      paidAt: tx.paid_at ?? new Date().toISOString(),
      verifiedAt: new Date().toISOString(),
      email: tx.customer?.email,
      grants: products[productId].grants,
    },
    snapshot: snapshotFrom(meta),
  };
}

export async function verifyReference(reference: string, depth = 0): Promise<VerifyResult> {
  if (!isValidReference(reference)) return { ok: false, state: "invalid", message: "That doesn't look like a JapaPlan payment ID." };
  const hit = cache.get(reference);
  if (hit && Date.now() - hit.at < CACHE_MS) return { ok: true, receipt: { ...hit.receipt, verifiedAt: new Date().toISOString() }, snapshot: hit.snapshot };

  let result: VerifyResult;
  if (isCheckoutId(reference)) {
    const res = await getCheckoutSession(reference);
    if (!res.ok) {
      result = res.status === 404 ? { ok: false, state: "not_found", message: "We couldn't find a JapaPlan payment with that ID." } : { ok: false, state: "pending", message: "We couldn't confirm this payment just now." };
    } else {
      result = await validateCheckout(res.body, depth);
    }
  } else {
    result = await verifyLegacy(reference, depth);
  }
  if (result.ok) cache.set(reference, { at: Date.now(), receipt: result.receipt, snapshot: result.snapshot });
  return result;
}

/** Verify up to `max` payment IDs and return the valid receipts plus what they unlock. */
export async function entitlementsFor(references: string[], max = 12) {
  const unique = [...new Set(references.filter(isValidReference))].slice(0, max);
  const results = await Promise.all(unique.map((r) => verifyReference(r)));
  const receipts = results.flatMap((r) => (r.ok ? [r.receipt] : []));
  const grants = expandGrants(receipts.map((r) => r.productId));
  return { receipts, grants };
}

/** Test hook. */
export function clearVerificationCache() {
  cache.clear();
}
