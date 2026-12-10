import "server-only";

import { z } from "zod";
import { INDIVIDUAL_PRODUCTS, isProductId, priceFor, products } from "@/data/products";
import { PAYMENT_METHOD_IDS, processingFee, type PaymentMethodInfo } from "@/data/payment-methods";
import type { ProductId, PurchaseReceipt } from "@/lib/types";
import { emailSchema, profileSchema, referenceList } from "@/lib/validation";
import { APP_TAG, entitlementsFor } from "./entitlements";
import { getCheckoutSettings } from "./bachs";
import { enabledMethod } from "./payment-methods";
import { randomId } from "@/lib/utils";

export const checkoutBody = z.object({
  productId: z.string(),
  email: emailSchema,
  clientId: z.string().regex(/^jp_[a-f0-9]{24}$/),
  ownedReferences: referenceList.optional().default([]),
  /** The payment method the buyer picked. Must be enabled on the Bachs account. */
  method: z.enum(PAYMENT_METHOD_IDS),
  /** The total the buyer saw (price + fee). Checked against the server's own figure, never used as the price. */
  expectedTotalNgn: z.number().nonnegative().max(1_000_000).optional(),
  snapshot: z.object({ profile: profileSchema, pathwaySlug: z.string().max(80) }).nullable().optional().default(null),
});
export type CheckoutBody = z.infer<typeof checkoutBody>;

export type Prepared =
  | { ok: false; status: number; body: Record<string, unknown> }
  | {
      ok: true;
      productId: ProductId;
      email: string;
      method: PaymentMethodInfo;
      priceNgn: number;
      feeNgn: number;
      reference: string;
      metadata: Record<string, string>;
      provenReceipts: PurchaseReceipt[];
    };

/**
 * Everything that must be true before any money is requested. The price always comes from the
 * server catalogue; the browser never sends an amount that is charged.
 */
export async function preparePurchase(input: CheckoutBody): Promise<Prepared> {
  if (!isProductId(input.productId)) return { ok: false, status: 400, body: { error: "Unknown product.", code: "bad_request", retryable: false } };
  const productId = input.productId as ProductId;
  const method = enabledMethod(await getCheckoutSettings(), input.method);
  if (!method) return { ok: false, status: 400, body: { error: "That payment method isn't available right now. Please choose another one.", code: "unsupported_method", retryable: true } };
  const { email, clientId, ownedReferences, snapshot } = input;

  // Purchases this browser can PROVE (it holds the payment IDs), each re-checked with Bachs.
  const proven = await entitlementsFor(ownedReferences);
  const provenProducts = proven.receipts.map((r) => r.productId);
  if (priceFor(productId, provenProducts) === 0) {
    return { ok: false, status: 409, body: { alreadyOwned: true, receipts: proven.receipts, message: "You already own this, so there's nothing to pay." } };
  }

  // Upgrade credit only for proven purchases made with the same email.
  const credited =
    productId === "bundle" ? proven.receipts.filter((r) => INDIVIDUAL_PRODUCTS.includes(r.productId) && r.email?.toLowerCase() === email).map((r) => r.reference) : [];
  const creditedProducts = proven.receipts.filter((r) => credited.includes(r.reference)).map((r) => r.productId);
  const priceNgn = priceFor(productId, productId === "bundle" ? creditedProducts : []);
  const feeNgn = processingFee(method.id, priceNgn);

  // The page showed a total; if it no longer matches (price changed, stale page), ask the buyer to look again.
  if (input.expectedTotalNgn !== undefined && Math.round(input.expectedTotalNgn * 100) !== Math.round((priceNgn + feeNgn) * 100)) {
    return { ok: false, status: 409, body: { error: "The total has changed since this page loaded. Please check the new total and try again.", code: "total_changed", retryable: true, priceNgn, feeNgn } };
  }

  const reference = `jp_${Date.now().toString(36)}_${randomId().slice(0, 16)}`;
  const planSnapshot = snapshot ? JSON.stringify(snapshot) : "";
  const metadata: Record<string, string> = {
    app: APP_TAG,
    product_id: productId,
    client_id: clientId,
    payment_method: method.id,
    price_ngn: String(priceNgn),
    credited_references: credited.join(","),
    // Lets the buyer rebuild their report on another device with their payment ID.
    ...(planSnapshot && planSnapshot.length <= 4000 ? { plan_snapshot: planSnapshot } : {}),
  };
  return { ok: true, productId, email, method, priceNgn, feeNgn, reference, metadata, provenReceipts: proven.receipts };
}

export function productName(id: ProductId) {
  return `JapaPlan — ${products[id].name}`;
}
