import "server-only";

import type { ProductId, PurchaseReceipt } from "@/lib/types";
import { INDIVIDUAL_PRODUCTS, expandGrants, isProductId, priceFor, products } from "@/data/products";
import {
  fetchCustomer,
  listSuccessfulTransactions,
  parseMetadata,
  verifyTransaction,
  type PaystackTransaction,
} from "./paystack";

export const APP_TAG = "japaplan";
const REFERENCE_RE = /^jp_[a-z0-9_]{8,80}$/;

export function isValidReference(ref: unknown): ref is string {
  return typeof ref === "string" && REFERENCE_RE.test(ref);
}

export interface PlanSnapshot {
  profile: unknown;
  pathwaySlug: string;
}

export type VerifyResult =
  | { ok: true; receipt: PurchaseReceipt; snapshot?: PlanSnapshot }
  | { ok: false; state: "pending" | "failed" | "abandoned" | "invalid" | "not_found" | "mismatch"; message: string };

// Successful verifications are immutable, so cache them per server instance.
const cache = new Map<string, { receipt: PurchaseReceipt; snapshot?: PlanSnapshot }>();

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

/**
 * Validate a Paystack transaction as a genuine JapaPlan purchase:
 * status success, NGN, tagged with our app, known product, and amount equal to the
 * server-side price for that product (taking verified upgrade credits into account).
 */
async function validateTransaction(tx: PaystackTransaction, depth = 0): Promise<VerifyResult> {
  const meta = parseMetadata(tx.metadata);
  if (tx.status !== "success") {
    const s = tx.status === "abandoned" ? "abandoned" : tx.status === "failed" || tx.status === "reversed" ? "failed" : "pending";
    return { ok: false, state: s, message: tx.gateway_response || `Payment status: ${tx.status}` };
  }
  if (meta.app !== APP_TAG) return { ok: false, state: "invalid", message: "This transaction is not a JapaPlan purchase." };
  if (tx.currency !== "NGN") return { ok: false, state: "mismatch", message: "Unexpected currency." };
  const productId = meta.product_id;
  if (!isProductId(productId)) return { ok: false, state: "invalid", message: "Unknown product." };

  // Recompute the expected charge from the credited references recorded at checkout.
  let credited: ProductId[] = [];
  const creditRefs = Array.isArray(meta.credited_references) ? meta.credited_references.filter(isValidReference) : [];
  if (productId === "bundle" && creditRefs.length && depth === 0) {
    for (const ref of creditRefs.slice(0, 3)) {
      const r = await verifyReference(ref, depth + 1);
      const sameBuyer = r.ok && !!tx.customer?.email && r.receipt.email?.toLowerCase() === tx.customer.email.toLowerCase();
      if (r.ok && sameBuyer && INDIVIDUAL_PRODUCTS.includes(r.receipt.productId)) credited.push(r.receipt.productId);
    }
    credited = [...new Set(credited)];
  }
  const expectedNgn = priceFor(productId, credited);
  if (expectedNgn <= 0 || tx.amount !== expectedNgn * 100) {
    return { ok: false, state: "mismatch", message: "The amount paid does not match the price for this product." };
  }

  const receipt: PurchaseReceipt = {
    reference: tx.reference,
    productId,
    amountKobo: tx.amount,
    currency: "NGN",
    paidAt: tx.paid_at ?? new Date().toISOString(),
    verifiedAt: new Date().toISOString(),
    email: tx.customer?.email,
    grants: products[productId].grants,
  };
  return { ok: true, receipt, snapshot: snapshotFrom(meta) };
}

export async function verifyReference(reference: string, depth = 0): Promise<VerifyResult> {
  if (!isValidReference(reference)) return { ok: false, state: "invalid", message: "Invalid reference format." };
  const hit = cache.get(reference);
  if (hit) return { ok: true, receipt: { ...hit.receipt, verifiedAt: new Date().toISOString() }, snapshot: hit.snapshot };

  const res = await verifyTransaction(reference);
  if (!res.ok || !res.body.data) {
    return { ok: false, state: res.status === 404 || res.status === 400 ? "not_found" : "pending", message: res.body.message || "Could not verify payment." };
  }
  const result = await validateTransaction(res.body.data, depth);
  if (result.ok) cache.set(reference, { receipt: result.receipt, snapshot: result.snapshot });
  return result;
}

/** Verify up to `max` references and return the valid receipts plus what they unlock. */
export async function entitlementsFor(references: string[], max = 12) {
  const unique = [...new Set(references.filter(isValidReference))].slice(0, max);
  const results = await Promise.all(unique.map((r) => verifyReference(r)));
  const receipts = results.flatMap((r) => (r.ok ? [r.receipt] : []));
  const grants = expandGrants(receipts.map((r) => r.productId));
  return { receipts, grants };
}

/**
 * Find previous successful JapaPlan purchases made with an email address.
 * SERVER USE ONLY (duplicate-payment checks and masked hints). Never hand these
 * receipts to the browser: knowing an email address is not proof of purchase.
 */
export async function purchasesForEmail(email: string) {
  const customer = await fetchCustomer(email);
  if (!customer.ok || !customer.body.data) return { receipts: [] as PurchaseReceipt[], grants: [] as ProductId[] };
  const list = await listSuccessfulTransactions(customer.body.data.id);
  const txs = (list.body.data ?? []).filter((t) => parseMetadata(t.metadata).app === APP_TAG);
  const results = await Promise.all(txs.map((t) => verifyReference(t.reference)));
  const receipts = results.flatMap((r) => (r.ok ? [r.receipt] : []));
  return { receipts, grants: expandGrants(receipts.map((r) => r.productId)) };
}
