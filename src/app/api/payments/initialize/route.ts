import { z } from "zod";
import { INDIVIDUAL_PRODUCTS, expandGrants, isProductId, priceFor, products } from "@/data/products";
import type { ProductId } from "@/lib/types";
import { emailSchema, profileSchema, referenceList } from "@/lib/validation";
import { initializeTransaction } from "@/lib/server/paystack";
import { APP_TAG, entitlementsFor, purchasesForEmail } from "@/lib/server/entitlements";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";
import { randomId } from "@/lib/utils";
import { PAYMENT_METHOD_IDS } from "@/data/payment-methods";
import { enabledMethod } from "@/lib/server/payment-methods";

export const runtime = "nodejs";

const body = z.object({
  productId: z.string(),
  email: emailSchema,
  clientId: z.string().regex(/^jp_[a-f0-9]{24}$/),
  ownedReferences: referenceList.optional().default([]),
  /** Buyer chose to pay full price even though this email has earlier purchases they haven't restored. */
  acceptFullPrice: z.boolean().optional().default(false),
  /** The payment method the buyer picked. Must be enabled on this deployment. */
  method: z.enum(PAYMENT_METHOD_IDS),
  snapshot: z.object({ profile: profileSchema, pathwaySlug: z.string().max(80) }).nullable().optional().default(null),
});

export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "init"), 10)) return json({ error: "Too many attempts. Please wait a minute and try again." }, 429);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success || !isProductId(parsed.data.productId)) return json({ error: "Something was wrong with this request. Please refresh the page and try again." }, 400);
  const { email, clientId, ownedReferences, acceptFullPrice, snapshot } = parsed.data;
  const productId = parsed.data.productId as ProductId;
  const method = enabledMethod(parsed.data.method);
  if (!method) return json({ error: "That payment method isn't available right now. Please choose another one." }, 400);

  try {
    // 1. Purchases this browser can PROVE (it holds the references) — verified with Paystack.
    const proven = await entitlementsFor(ownedReferences);
    const provenProducts = proven.receipts.map((r) => r.productId);
    if (priceFor(productId, provenProducts) === 0) {
      return json({ alreadyOwned: true, receipts: proven.receipts, message: "You already own this, so there's nothing to pay." }, 409);
    }

    // 2. Purchases made with this email that this browser hasn't restored. Used only to stop
    //    double payments — their references are never sent back (an email isn't proof of purchase).
    const byEmail = await purchasesForEmail(email);
    const unrestored = byEmail.receipts.filter((r) => !ownedReferences.includes(r.reference)).map((r) => r.productId);
    const allOwned = expandGrants([...provenProducts, ...unrestored]);
    if (allOwned.includes(productId)) {
      return json(
        {
          alreadyOwned: true,
          needsReference: true,
          message:
            "This email address has already paid for this. To avoid paying twice, restore your purchase with the payment reference from your Paystack receipt email.",
        },
        409,
      );
    }
    const unrestoredCredit = productId === "bundle" && unrestored.some((p) => INDIVIDUAL_PRODUCTS.includes(p));
    if (unrestoredCredit && !acceptFullPrice) {
      return json(
        {
          needsReference: true,
          creditAvailable: true,
          message:
            "You've bought a report with this email before. Restore it first with the payment reference from your receipt email, and its price will come off the bundle.",
        },
        409,
      );
    }

    // 3. Upgrade credit only for proven purchases made with the same email.
    const credited =
      productId === "bundle"
        ? proven.receipts.filter((r) => INDIVIDUAL_PRODUCTS.includes(r.productId) && r.email?.toLowerCase() === email).map((r) => r.reference)
        : [];
    const creditedProducts = proven.receipts.filter((r) => credited.includes(r.reference)).map((r) => r.productId);
    const finalNgn = priceFor(productId, productId === "bundle" ? creditedProducts : []);

    const reference = `jp_${Date.now().toString(36)}_${randomId().slice(0, 16)}`;
    const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || new URL(req.url).origin;
    const planSnapshot = snapshot ? JSON.stringify(snapshot) : "";
    const res = await initializeTransaction({
      email,
      amountKobo: finalNgn * 100,
      reference,
      callbackUrl: `${origin}/payment/callback`,
      channels: [method.channel],
      metadata: {
        payment_method: method.id,
        app: APP_TAG,
        product_id: productId,
        client_id: clientId,
        credited_references: credited,
        // Lets the buyer rebuild their report on another device with their payment reference.
        ...(planSnapshot && planSnapshot.length <= 4000 ? { plan_snapshot: planSnapshot } : {}),
        custom_fields: [{ display_name: "Product", variable_name: "product", value: products[productId].name }],
      },
    });
    if (!res.ok || !res.body.data) return json({ error: res.body.message || "We couldn't start the payment. Please try again." }, 502);

    return json({
      reference: res.body.data.reference,
      authorizationUrl: res.body.data.authorization_url,
      amountNgn: finalNgn,
      receipts: proven.receipts,
    });
  } catch (err) {
    return handleError(err);
  }
}
