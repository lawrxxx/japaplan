import { z } from "zod";
import { isProductId, priceFor, products } from "@/data/products";
import type { ProductId } from "@/lib/types";
import { emailSchema, referenceList } from "@/lib/validation";
import { initializeTransaction } from "@/lib/server/paystack";
import { APP_TAG, entitlementsFor, recoverByEmail } from "@/lib/server/entitlements";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";
import { randomId } from "@/lib/utils";

export const runtime = "nodejs";

const body = z.object({
  productId: z.string(),
  email: emailSchema,
  clientId: z.string().regex(/^jp_[a-f0-9]{24}$/),
  ownedReferences: referenceList.optional().default([]),
});

export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "init"), 10)) return json({ error: "Too many attempts. Please wait a minute." }, 429);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success || !isProductId(parsed.data.productId)) return json({ error: "Invalid request." }, 400);
  const { email, clientId, ownedReferences } = parsed.data;
  const productId = parsed.data.productId as ProductId;

  try {
    // What does this buyer already own? (verified with Paystack, never from the browser)
    const [byRef, byEmail] = await Promise.all([entitlementsFor(ownedReferences), recoverByEmail(email)]);
    const receipts = [...byRef.receipts, ...byEmail.receipts.filter((r) => !byRef.receipts.some((x) => x.reference === r.reference))];
    const owned = receipts.map((r) => r.productId);
    const amountNgn = priceFor(productId, owned);

    if (amountNgn === 0) {
      return json({ alreadyOwned: true, receipts, message: "You already own this — no payment needed." }, 409);
    }

    // Upgrade credits only count for purchases made with the same email.
    const credited =
      productId === "bundle"
        ? receipts.filter((r) => r.productId !== "bundle" && r.email?.toLowerCase() === email).map((r) => r.reference)
        : [];
    const finalNgn = productId === "bundle" ? priceFor("bundle", receipts.filter((r) => credited.includes(r.reference)).map((r) => r.productId)) : amountNgn;

    const reference = `jp_${Date.now().toString(36)}_${randomId().slice(0, 16)}`;
    const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || new URL(req.url).origin;
    const res = await initializeTransaction({
      email,
      amountKobo: finalNgn * 100,
      reference,
      callbackUrl: `${origin}/payment/callback`,
      metadata: {
        app: APP_TAG,
        product_id: productId,
        client_id: clientId,
        credited_references: credited,
        custom_fields: [{ display_name: "Product", variable_name: "product", value: products[productId].name }],
      },
    });
    if (!res.ok || !res.body.data) return json({ error: res.body.message || "Could not start payment." }, 502);

    return json({
      reference: res.body.data.reference,
      authorizationUrl: res.body.data.authorization_url,
      amountNgn: finalNgn,
      receipts,
    });
  } catch (err) {
    return handleError(err);
  }
}
