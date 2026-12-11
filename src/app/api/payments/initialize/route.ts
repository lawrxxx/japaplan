import { createCheckoutSession, initFailure } from "@/lib/server/bachs";
import { checkoutBody, preparePurchase } from "@/lib/server/checkout";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { badRequest, handleError, json, readJson } from "@/lib/server/http";
import { recordAnalyticsEvent, recordInitiatedPurchase } from "@/lib/server/store";

export const runtime = "nodejs";

/** Starts a Bachs hosted checkout session restricted to the buyer's chosen NGN corridor. */
export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "init"), 10)) {
    return json({ error: "Too many attempts. Please wait a minute and try again." }, 429);
  }
  const parsed = checkoutBody.safeParse(await readJson(req));
  if (!parsed.success) return json(badRequest(parsed.error.issues), 400);

  try {
    const p = await preparePurchase(parsed.data);
    if (!p.ok) return json(p.body, p.status);

    const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || new URL(req.url).origin;
    const baseCancelUrl = `${origin}/checkout?product=${encodeURIComponent(p.productId)}&cancelled=1`;
    const reportQuery = p.reportToken ? `&report=${encodeURIComponent(p.reportToken)}` : "";
    // Bachs rejects cancel_url values over ~500 characters with HTTP 500 INTERNAL_ERROR.
    // Stateless report tokens (`rpt_s_...`) can be 650-1,000+ chars and are preserved safely
    // in `metadata.report_token`, the Neon `purchases` record, and browser storage instead.
    const cancelUrl = reportQuery && baseCancelUrl.length + reportQuery.length <= 250 ? `${baseCancelUrl}${reportQuery}` : baseCancelUrl;
    const res = await createCheckoutSession({
      email: p.email,
      productName: p.productName,
      amountKobo: p.finalNgn * 100,
      corridor: p.method.corridor,
      reference: p.reference,
      successUrl: `${origin}/payment/callback`,
      cancelUrl,
      metadata: p.metadata,
      idempotencyKey: p.reference,
    });
    if (!res.ok) return json(initFailure(res.status, res.error), 502);

    await Promise.all([
      recordInitiatedPurchase({
        reference: res.data.checkout_id,
        email: p.email,
        productId: p.productId,
        amountNgn: p.finalNgn,
        reportToken: p.reportToken,
      }).catch((err) => console.error("[initialize] Purchase record error", err)),
      recordAnalyticsEvent({
        name: "checkout_initiated",
        email: p.email,
        reference: res.data.checkout_id,
        amountNgn: p.finalNgn,
        meta: { method: p.method.id, productId: p.productId },
      }).catch(() => {}),
    ]);

    return json({
      checkoutId: res.data.checkout_id,
      reference: res.data.checkout_id,
      checkoutUrl: res.data.checkout_url,
      expiresAt: res.data.expires_at ?? null,
      priceNgn: p.fee.priceNgn,
      feeNgn: p.fee.feeNgn,
      totalNgn: p.fee.totalNgn,
      receipts: p.provenReceipts,
    });
  } catch (err) {
    return handleError(err);
  }
}
