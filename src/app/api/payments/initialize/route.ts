import { createCheckoutSession, createFailure, isCheckoutId } from "@/lib/server/bachs";
import { checkoutBody, preparePurchase, productName } from "@/lib/server/checkout";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { badRequest, handleError, json, readJson, siteOrigin } from "@/lib/server/http";

export const runtime = "nodejs";

/**
 * Starts a Bachs hosted checkout (POST /v1/checkout-sessions) for one product, restricted to the
 * method the buyer chose. The price comes from the server catalogue; Bachs adds the processing fee
 * on top (customer_bears_fee). Returns the hosted checkout URL to redirect to.
 */
export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "init"), 10)) return json({ error: "Too many attempts. Please wait a minute and try again.", code: "rate_limited", retryable: true }, 429);
  const parsed = checkoutBody.safeParse(await readJson(req));
  if (!parsed.success) return json(badRequest(parsed.error.issues), 400);
  try {
    const p = await preparePurchase(parsed.data);
    if (!p.ok) return json(p.body, p.status);
    const origin = siteOrigin(req);
    const res = await createCheckoutSession({
      amountNgn: p.priceNgn,
      productName: productName(p.productId),
      email: p.email,
      reference: p.reference,
      corridor: p.method.corridor,
      // Bachs appends ?checkout_id=… to the success URL.
      successUrl: `${origin}/payment/callback`,
      cancelUrl: `${origin}/checkout?product=${p.productId}&cancelled=1`,
      metadata: p.metadata,
    });
    if (!res.ok || !isCheckoutId(res.body.checkout_id) || !res.body.checkout_url?.startsWith("http")) {
      return json(createFailure(res.status, res.body), 502);
    }
    return json({
      checkoutId: res.body.checkout_id,
      checkoutUrl: res.body.checkout_url,
      expiresAt: res.body.expires_at ?? null,
      priceNgn: p.priceNgn,
      feeNgn: p.feeNgn,
      method: p.method.id,
      receipts: p.provenReceipts,
    });
  } catch (err) {
    return handleError(err);
  }
}
