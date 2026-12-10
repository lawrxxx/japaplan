import "server-only";

import { z } from "zod";
import { INDIVIDUAL_PRODUCTS, expandGrants, isProductId, priceFor, products } from "@/data/products";
import { PAYMENT_METHOD_IDS } from "@/data/payment-methods";
import type { ProductId, PurchaseReceipt } from "@/lib/types";
import { emailSchema, profileSchema, referenceList } from "@/lib/validation";
import { APP_TAG, entitlementsFor, purchasesForEmail } from "./entitlements";
import { enabledMethod, type EnabledMethod } from "./payment-methods";
import { randomId } from "@/lib/utils";

export const checkoutBody = z.object({
  productId: z.string(),
  email: emailSchema,
  clientId: z.string().regex(/^jp_[a-f0-9]{24}$/),
  ownedReferences: referenceList.optional().default([]),
  /** Buyer chose to pay full price even though this email has earlier purchases they haven't restored. */
  acceptFullPrice: z.boolean().optional().default(false),
  /** The payment method the buyer picked. Must be enabled on this deployment. */
  method: z.enum(PAYMENT_METHOD_IDS),
  /** For in-app USSD: the bank's USSD type, one of PAYSTACK_USSD_BANKS. */
  ussdType: z.string().regex(/^\d{3}$/).optional(),
  snapshot: z.object({ profile: profileSchema, pathwaySlug: z.string().max(80) }).nullable().optional().default(null),
});
export type CheckoutBody = z.infer<typeof checkoutBody>;

export type Prepared =
  | { ok: false; status: number; body: Record<string, unknown> }
  | {
      ok: true;
      productId: ProductId;
      email: string;
      method: EnabledMethod;
      finalNgn: number;
      reference: string;
      metadata: Record<string, unknown>;
      provenReceipts: PurchaseReceipt[];
    };

/**
 * Everything that must be true before any money is requested. The price always comes from the
 * server catalogue; the browser never sends an amount.
 */
export async function preparePurchase(input: CheckoutBody): Promise<Prepared> {
  if (!isProductId(input.productId)) return { ok: false, status: 400, body: { error: "Unknown product." } };
  const productId = input.productId as ProductId;
  const method = enabledMethod(input.method);
  if (!method) return { ok: false, status: 400, body: { error: "That payment method isn't available right now. Please choose another one.", code: "unsupported_method", retryable: true } };
  const { email, clientId, ownedReferences, acceptFullPrice, snapshot } = input;

  // 1. Purchases this browser can PROVE (it holds the references) — verified with Paystack.
  const proven = await entitlementsFor(ownedReferences);
  const provenProducts = proven.receipts.map((r) => r.productId);
  if (priceFor(productId, provenProducts) === 0) {
    return { ok: false, status: 409, body: { alreadyOwned: true, receipts: proven.receipts, message: "You already own this, so there's nothing to pay." } };
  }

  // 2. Purchases made with this email that this browser hasn't restored. Used only to stop
  //    double payments — their references are never sent back (an email isn't proof of purchase).
  const byEmail = await purchasesForEmail(email);
  const unrestored = byEmail.receipts.filter((r) => !ownedReferences.includes(r.reference)).map((r) => r.productId);
  if (expandGrants([...provenProducts, ...unrestored]).includes(productId)) {
    return {
      ok: false,
      status: 409,
      body: {
        alreadyOwned: true,
        needsReference: true,
        message: "This email address has already paid for this. To avoid paying twice, restore your purchase with the payment reference from your Paystack receipt email.",
      },
    };
  }
  if (productId === "bundle" && unrestored.some((p) => INDIVIDUAL_PRODUCTS.includes(p)) && !acceptFullPrice) {
    return {
      ok: false,
      status: 409,
      body: {
        needsReference: true,
        creditAvailable: true,
        message: "You've bought a report with this email before. Restore it first with the payment reference from your receipt email, and its price will come off the bundle.",
      },
    };
  }

  // 3. Upgrade credit only for proven purchases made with the same email.
  const credited =
    productId === "bundle"
      ? proven.receipts.filter((r) => INDIVIDUAL_PRODUCTS.includes(r.productId) && r.email?.toLowerCase() === email).map((r) => r.reference)
      : [];
  const creditedProducts = proven.receipts.filter((r) => credited.includes(r.reference)).map((r) => r.productId);
  const finalNgn = priceFor(productId, productId === "bundle" ? creditedProducts : []);

  const reference = `jp_${Date.now().toString(36)}_${randomId().slice(0, 16)}`;
  const planSnapshot = snapshot ? JSON.stringify(snapshot) : "";
  const metadata: Record<string, unknown> = {
    app: APP_TAG,
    product_id: productId,
    client_id: clientId,
    payment_method: method.id,
    credited_references: credited,
    // Lets the buyer rebuild their report on another device with their payment reference.
    ...(planSnapshot && planSnapshot.length <= 4000 ? { plan_snapshot: planSnapshot } : {}),
    custom_fields: [{ display_name: "Product", variable_name: "product", value: products[productId].name }],
  };
  return { ok: true, productId, email, method, finalNgn, reference, metadata, provenReceipts: proven.receipts };
}
