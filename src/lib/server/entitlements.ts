import "server-only";

import type { ProductId, PurchaseReceipt } from "@/lib/types";
import { INDIVIDUAL_PRODUCTS, expandGrants, isProductId, priceFor, products } from "@/data/products";
import { getCheckoutSession, parseDecimalToKobo, type BachsCheckoutSession } from "./bachs";
import {
  isPaystackReference,
  paystackConfig,
  verifyPaystackTransaction,
  type PaystackTransaction,
} from "./paystack";
import { isValidReportToken } from "./report-token";
import { isCryptoReference } from "@/data/crypto-registry";
import { getCryptoOrderByReference } from "./crypto-store";

export const APP_TAG = "japaplan";
const BACHS_CHECKOUT_RE = /^chk_[A-Za-z0-9_-]{6,80}$/;

export function isValidBachsCheckoutId(ref: unknown): ref is string {
  return typeof ref === "string" && BACHS_CHECKOUT_RE.test(ref);
}

/** Accepts Bachs (`chk_...`), Paystack (`jp-ps-...` or legacy `jp_...`), and Crypto (`jp-cry-...`) references. */
export function isValidReference(ref: unknown): ref is string {
  return isValidBachsCheckoutId(ref) || isPaystackReference(ref) || isCryptoReference(ref);
}

export function providerForReference(ref: string): "paystack" | "bachs" | "crypto" | null {
  if (isCryptoReference(ref)) return "crypto";
  if (isValidBachsCheckoutId(ref)) return "bachs";
  if (isPaystackReference(ref)) return "paystack";
  return null;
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
  | "refunded"
  | "invalid"
  | "not_found"
  | "mismatch"
  | "legacy_unavailable";

export type VerifyResult =
  | {
      ok: true;
      receipt: PurchaseReceipt;
      snapshot?: PlanSnapshot;
      reportToken?: string;
      providerMetadata?: Record<string, unknown>;
    }
  | { ok: false; state: VerifyFailureState; message: string };

// Verified completed payments are immutable (unless explicitly evicted on refund), so cache per server instance.
const cache = new Map<
  string,
  {
    receipt: PurchaseReceipt;
    snapshot?: PlanSnapshot;
    reportToken?: string;
    providerMetadata?: Record<string, unknown>;
  }
>();

export function clearVerificationCacheForTests() {
  cache.clear();
}

export function evictVerifiedReferenceFromCache(reference: string) {
  cache.delete(reference.trim());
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
    return { ok: false, state: "pending", message: "Bachs has not confirmed this payment yet." };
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
  if (chargeStatus === "refunded" || chargeStatus === "partially_refunded" || chargeStatus === "auto_refunded") {
    return {
      ok: false,
      state: "refunded",
      message: "This payment was refunded and is no longer unlocked.",
    };
  }
  if (chargeStatus === "failed") {
    return {
      ok: false,
      state: "failed",
      message: charge.failure_message || "The payment failed.",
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
    provider: "bachs",
    productId,
    amountKobo: sessionAmountKobo,
    currency: "NGN",
    paidAt: session.completed_at ?? charge.completed_at ?? new Date().toISOString(),
    verifiedAt: new Date().toISOString(),
    email: buyerEmail,
    grants: products[productId].grants,
  };
  const rawReportToken = typeof meta.report_token === "string" && isValidReportToken(meta.report_token) ? meta.report_token : undefined;
  return {
    ok: true,
    receipt,
    snapshot: snapshotFrom(meta),
    reportToken: rawReportToken,
    providerMetadata: {
      provider: "bachs",
      chargeId: charge.payment_id ?? charge.id ?? null,
      paymentMethod: charge.payment_method ?? session.payment_method ?? null,
      amountPaid: charge.amount_paid ?? charge.amount,
    },
  };
}

/**
 * Validate a Paystack transaction as a genuine JapaPlan purchase:
 *  - `tx.status === "success"` (never pending, ongoing, queued, abandoned, failed, or reversed)
 *  - NGN currency
 *  - `metadata.app === "japaplan"` and valid `metadata.product_id`
 *  - `tx.amount` (in kobo) matches the server expected price (accounting for same-buyer bundle credits)
 */
async function validatePaystackTransaction(tx: PaystackTransaction, depth = 0): Promise<VerifyResult> {
  const status = (tx.status ?? "").toLowerCase();
  if (status === "abandoned") {
    return { ok: false, state: "abandoned", message: "This payment was not completed on Paystack." };
  }
  if (status === "reversed") {
    return { ok: false, state: "refunded", message: "This payment was refunded or reversed and is no longer unlocked." };
  }
  if (status === "failed") {
    return { ok: false, state: "failed", message: tx.gateway_response || "The Paystack payment failed." };
  }
  if (status === "pending" || status === "ongoing" || status === "processing" || status === "queued") {
    return { ok: false, state: "pending", message: "Paystack is still confirming this payment. Please wait before trying again." };
  }
  if (status !== "success") {
    return { ok: false, state: "pending", message: `Payment status: ${tx.status}` };
  }

  const meta = parseMetadata(tx.metadata);
  if (meta.app !== APP_TAG) {
    return { ok: false, state: "invalid", message: "This reference is not a JapaPlan purchase." };
  }
  if ((tx.currency ?? "").toUpperCase() !== "NGN") {
    return { ok: false, state: "mismatch", message: "Unexpected currency." };
  }
  const productId = meta.product_id;
  if (!isProductId(productId)) {
    return { ok: false, state: "invalid", message: "Unknown product." };
  }

  const buyerEmail = typeof tx.customer?.email === "string" && tx.customer.email.trim() ? tx.customer.email.trim().toLowerCase() : undefined;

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
  const txAmount = typeof tx.amount === "number" ? tx.amount : Number(tx.amount);
  if (expectedKobo <= 0 || !Number.isFinite(txAmount) || txAmount !== expectedKobo) {
    return { ok: false, state: "mismatch", message: "The amount paid does not match the price for this product." };
  }

  const receipt: PurchaseReceipt = {
    reference: tx.reference,
    provider: "paystack",
    productId,
    amountKobo: txAmount,
    currency: "NGN",
    paidAt: tx.paid_at ?? new Date().toISOString(),
    verifiedAt: new Date().toISOString(),
    email: buyerEmail,
    grants: products[productId].grants,
  };
  const rawReportToken = typeof meta.report_token === "string" && isValidReportToken(meta.report_token) ? meta.report_token : undefined;
  return {
    ok: true,
    receipt,
    snapshot: snapshotFrom(meta),
    reportToken: rawReportToken,
    providerMetadata: {
      provider: "paystack",
      transactionId: tx.id ?? null,
      channel: tx.channel ?? null,
      gatewayResponse: tx.gateway_response ?? null,
    },
  };
}

export async function verifyReference(reference: string, depth = 0): Promise<VerifyResult> {
  const ref = reference.trim();
  if (!isValidReference(ref)) {
    return { ok: false, state: "invalid", message: "Invalid payment reference format." };
  }
  const hit = cache.get(ref);
  if (hit) {
    return {
      ok: true,
      receipt: { ...hit.receipt, verifiedAt: new Date().toISOString() },
      snapshot: hit.snapshot,
      reportToken: hit.reportToken,
      providerMetadata: hit.providerMetadata,
    };
  }

  if (isCryptoReference(ref)) {
    const order = await getCryptoOrderByReference(ref);
    if (!order) {
      return { ok: false, state: "not_found", message: "We could not find a JapaPlan crypto payment with that reference." };
    }
    if (order.paymentStatus === "verified") {
      const receipt: PurchaseReceipt = {
        reference: order.uniqueReference,
        provider: "crypto",
        productId: "bundle",
        amountKobo: 250,
        currency: "USD",
        paidAt: order.verifiedAt ?? order.updatedAt,
        verifiedAt: new Date().toISOString(),
        email: order.buyerEmail,
        grants: products.bundle.grants,
      };
      const reportToken = order.reportToken && isValidReportToken(order.reportToken) ? order.reportToken : undefined;
      const providerMetadata = {
        provider: "crypto",
        orderId: order.id,
        network: order.network,
        tokenSymbol: order.tokenSymbol,
        transactionHash: order.transactionHash,
        expectedAmountDisplay: order.expectedAmountDisplay,
        expectedCurrency: order.expectedCurrency,
      };
      cache.set(ref, { receipt, reportToken, providerMetadata });
      return { ok: true, receipt, reportToken, providerMetadata };
    }
    if (order.paymentStatus === "refunded") {
      return { ok: false, state: "refunded", message: order.statusReason || "This crypto payment was marked refunded." };
    }
    if (order.paymentStatus === "expired") {
      return { ok: false, state: "expired", message: order.statusReason || "This crypto payment quote has expired." };
    }
    if (order.paymentStatus === "underpaid") {
      return { ok: false, state: "underpaid", message: order.statusReason || "The amount received was less than the required $2.50." };
    }
    if (order.paymentStatus === "failed") {
      return { ok: false, state: "failed", message: order.statusReason || "This crypto payment failed on-chain." };
    }
    return {
      ok: false,
      state: "pending",
      message:
        order.statusReason ||
        (order.paymentStatus === "manual_review" || order.paymentStatus === "overpaid"
          ? "This crypto payment is queued for manual owner review."
          : "Waiting for on-chain confirmation of your crypto payment."),
    };
  }

  if (isPaystackReference(ref)) {
    const psCfg = paystackConfig();
    if (!psCfg.ok) {
      return {
        ok: false,
        state: "legacy_unavailable",
        message: "Paystack verification is not configured on the server right now. Contact us with your payment reference if you need help restoring access.",
      };
    }
    const res = await verifyPaystackTransaction(ref);
    if (!res.ok) {
      if (res.status === 404 || /not found/i.test(res.message)) {
        return { ok: false, state: "not_found", message: "We could not find a JapaPlan payment with that Paystack reference." };
      }
      return { ok: false, state: "pending", message: res.message || "Could not verify payment." };
    }
    const result = await validatePaystackTransaction(res.data, depth);
    if (result.ok) {
      cache.set(ref, {
        receipt: result.receipt,
        snapshot: result.snapshot,
        reportToken: result.reportToken,
        providerMetadata: result.providerMetadata,
      });
    }
    return result;
  }

  const res = await getCheckoutSession(ref);
  if (!res.ok) {
    if (res.status === 404) {
      return { ok: false, state: "not_found", message: "We could not find a JapaPlan payment with that ID." };
    }
    return { ok: false, state: "pending", message: res.error.detail || "Could not verify payment." };
  }

  const result = await validateCheckoutSession(res.data, depth);
  if (result.ok) {
    cache.set(ref, {
      receipt: result.receipt,
      snapshot: result.snapshot,
      reportToken: result.reportToken,
      providerMetadata: result.providerMetadata,
    });
  }
  return result;
}

/** Verify up to `max` references across both providers and return valid receipts plus what they unlock. */
export async function entitlementsFor(references: string[], max = 12) {
  const unique = [...new Set(references.map((r) => r.trim()).filter(isValidReference))].slice(0, max);
  const results = await Promise.all(unique.map((r) => verifyReference(r)));
  const receipts = results.flatMap((r) => (r.ok ? [r.receipt] : []));
  const grants = expandGrants(receipts.map((r) => r.productId));
  return { receipts, grants };
}
