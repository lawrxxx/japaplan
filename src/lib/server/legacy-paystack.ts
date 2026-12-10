import "server-only";

import type { ProductId, PurchaseReceipt } from "@/lib/types";
import { INDIVIDUAL_PRODUCTS, isProductId, priceFor, products } from "@/data/products";
import { normaliseSecret } from "./bachs";

export const LEGACY_REFERENCE_RE = /^jp_[a-z0-9_]{8,80}$/;

export function isLegacyPaystackReference(ref: unknown): ref is string {
  return typeof ref === "string" && LEGACY_REFERENCE_RE.test(ref);
}

interface LegacyTx {
  status: string;
  reference: string;
  amount: number;
  currency: string;
  paid_at?: string | null;
  customer?: { email?: string };
  metadata?: unknown;
}

function parseMeta(m: unknown): Record<string, unknown> {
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

export interface LegacyVerifyOutcome {
  ok: true;
  receipt: PurchaseReceipt;
  snapshot?: { profile: unknown; pathwaySlug: string };
}

export interface LegacyVerifyFailure {
  ok: false;
  state: "not_found" | "failed" | "abandoned" | "pending" | "invalid" | "mismatch" | "legacy_unavailable";
  message: string;
}

const LEGACY_UNAVAILABLE_MSG =
  "Earlier Paystack purchases (jp_ references) can't be verified automatically right now. Contact us with your receipt reference and we'll help restore your access.";

/**
 * Read-only verification of pre-migration Paystack `jp_…` purchases so earlier buyers
 * keep access. Only runs when a live `sk_live_…` PAYSTACK_SECRET_KEY is still present;
 * never initiates new Paystack payments.
 */
export async function verifyLegacyPaystackReference(
  reference: string,
  appTag: string,
  depth = 0,
): Promise<LegacyVerifyOutcome | LegacyVerifyFailure> {
  const key = normaliseSecret(process.env.PAYSTACK_SECRET_KEY);
  if (!key || !key.startsWith("sk_live_")) {
    return { ok: false, state: "legacy_unavailable", message: LEGACY_UNAVAILABLE_MSG };
  }

  let res: Response;
  try {
    res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { ok: false, state: "legacy_unavailable", message: LEGACY_UNAVAILABLE_MSG };
  }

  let body: { status?: boolean; message?: string; data?: LegacyTx } = {};
  try {
    body = (await res.json()) as { status?: boolean; message?: string; data?: LegacyTx };
  } catch {
    body = {};
  }

  if (res.status === 401 || res.status >= 500) {
    return { ok: false, state: "legacy_unavailable", message: LEGACY_UNAVAILABLE_MSG };
  }
  if (!res.ok || !body.status || !body.data) {
    return { ok: false, state: "not_found", message: "We couldn't find an earlier JapaPlan purchase with that reference." };
  }

  const tx = body.data;
  if (tx.status !== "success") {
    const state = tx.status === "abandoned" ? "abandoned" : tx.status === "failed" || tx.status === "reversed" ? "failed" : "pending";
    return { ok: false, state, message: `Earlier payment status: ${tx.status}` };
  }
  const meta = parseMeta(tx.metadata);
  if (meta.app !== appTag) return { ok: false, state: "invalid", message: "This reference is not a JapaPlan purchase." };
  if (tx.currency !== "NGN") return { ok: false, state: "mismatch", message: "Unexpected currency." };
  const productId = meta.product_id;
  if (!isProductId(productId)) return { ok: false, state: "invalid", message: "Unknown product." };

  let credited: ProductId[] = [];
  const creditRefs = Array.isArray(meta.credited_references) ? meta.credited_references.filter(isLegacyPaystackReference) : [];
  if (productId === "bundle" && creditRefs.length && depth === 0) {
    for (const ref of creditRefs.slice(0, 3)) {
      const r = await verifyLegacyPaystackReference(ref, appTag, depth + 1);
      const sameBuyer = r.ok && !!tx.customer?.email && r.receipt.email?.toLowerCase() === tx.customer.email.toLowerCase();
      if (r.ok && sameBuyer && INDIVIDUAL_PRODUCTS.includes(r.receipt.productId)) credited.push(r.receipt.productId);
    }
    credited = [...new Set(credited)];
  }
  const expectedNgn = priceFor(productId, credited);
  if (expectedNgn <= 0 || tx.amount !== expectedNgn * 100) {
    return { ok: false, state: "mismatch", message: "The amount paid does not match the price for this product." };
  }

  let snapshot: { profile: unknown; pathwaySlug: string } | undefined;
  if (typeof meta.plan_snapshot === "string" && meta.plan_snapshot.length <= 4000) {
    try {
      const parsed = JSON.parse(meta.plan_snapshot) as { profile: unknown; pathwaySlug: string };
      if (parsed && typeof parsed === "object" && typeof parsed.pathwaySlug === "string") snapshot = parsed;
    } catch {
      snapshot = undefined;
    }
  }

  return {
    ok: true,
    receipt: {
      reference: tx.reference,
      productId,
      amountKobo: tx.amount,
      currency: "NGN",
      paidAt: tx.paid_at ?? new Date().toISOString(),
      verifiedAt: new Date().toISOString(),
      email: tx.customer?.email,
      grants: products[productId].grants,
    },
    snapshot,
  };
}
