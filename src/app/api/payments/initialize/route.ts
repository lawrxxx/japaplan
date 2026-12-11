import { createCheckoutSession, initFailure } from "@/lib/server/bachs";
import { initializePaystackTransaction, paystackInitFailure, verifyPaystackTransaction } from "@/lib/server/paystack";
import { checkoutBody, preparePurchase } from "@/lib/server/checkout";
import { verifyReference } from "@/lib/server/entitlements";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { badRequest, handleError, json, readJson } from "@/lib/server/http";
import { recordAnalyticsEvent, recordInitiatedPurchase, recordVerifiedPurchase } from "@/lib/server/store";

export const runtime = "nodejs";

/** Starts a hosted checkout session on either Paystack or Bachs through the shared purchase system. */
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
    const baseCancelUrl = `${origin}/checkout?product=${encodeURIComponent(p.productId)}&cancelled=1&provider=${p.provider}`;
    const reportQuery = p.reportToken ? `&report=${encodeURIComponent(p.reportToken)}` : "";
    const cancelUrl = reportQuery && baseCancelUrl.length + reportQuery.length <= 250 ? `${baseCancelUrl}${reportQuery}` : baseCancelUrl;

    if (p.provider === "paystack") {
      // Timeout safety: if retrying with an existing Paystack attemptId, check Paystack first before creating a second charge.
      if (parsed.data.attemptId && parsed.data.attemptId === p.reference) {
        const existing = await verifyPaystackTransaction(p.reference).catch(() => null);
        if (existing?.ok) {
          const st = (existing.data.status ?? "").toLowerCase();
          if (st === "success") {
            const verified = await verifyReference(p.reference);
            if (verified.ok) {
              await recordVerifiedPurchase({
                reference: verified.receipt.reference,
                provider: "paystack",
                email: verified.receipt.email,
                productId: verified.receipt.productId,
                amountNgn: Math.round(verified.receipt.amountKobo / 100),
                paidAt: verified.receipt.paidAt,
                reportToken: verified.reportToken ?? p.reportToken,
                providerMetadata: verified.providerMetadata,
              }).catch(() => {});
              return json(
                {
                  alreadyOwned: true,
                  receipts: [...p.provenReceipts, verified.receipt],
                  message: "Your Paystack payment was already confirmed. Your Full Migration Report is ready to open.",
                },
                409,
              );
            }
          }
          if (st === "pending" || st === "ongoing" || st === "processing" || st === "queued") {
            return json(
              {
                error: "Your payment is still being confirmed on Paystack. Please wait a moment and check your status before trying again.",
                code: "payment_pending",
                provider: "paystack",
                reference: p.reference,
                retryable: false,
              },
              409,
            );
          }
        }
      }

      const psRes = await initializePaystackTransaction({
        email: p.email,
        amountKobo: p.finalNgn * 100,
        reference: p.reference,
        callbackUrl: `${origin}/payment/callback`,
        cancelUrl,
        metadata: p.metadata,
      });
      if (!psRes.ok) return json({ ...paystackInitFailure(psRes.status, psRes.message), provider: "paystack" }, 502);

      const ref = psRes.data.reference || p.reference;
      await Promise.all([
        recordInitiatedPurchase({
          reference: ref,
          provider: "paystack",
          email: p.email,
          productId: p.productId,
          amountNgn: p.finalNgn,
          reportToken: p.reportToken,
          idempotencyKey: p.idempotencyKey,
          providerMetadata: { accessCode: psRes.data.access_code },
          status: "initiated",
        }).catch((err) => console.error("[initialize] Paystack purchase record error", err)),
        recordAnalyticsEvent({
          name: "checkout_initiated",
          email: p.email,
          reference: ref,
          amountNgn: p.finalNgn,
          meta: { provider: "paystack", productId: p.productId },
        }).catch(() => {}),
      ]);

      return json({
        provider: "paystack",
        checkoutId: ref,
        reference: ref,
        checkoutUrl: psRes.data.authorization_url,
        expiresAt: null,
        priceNgn: p.fee.priceNgn,
        feeNgn: p.fee.feeNgn,
        totalNgn: p.fee.totalNgn,
        receipts: p.provenReceipts,
      });
    }

    // Bachs checkout flow (preserved)
    const method = p.method!;
    const res = await createCheckoutSession({
      email: p.email,
      productName: p.productName,
      amountKobo: p.finalNgn * 100,
      corridor: method.corridor,
      reference: p.reference,
      successUrl: `${origin}/payment/callback`,
      cancelUrl,
      metadata: p.metadata,
      idempotencyKey: p.idempotencyKey,
    });
    if (!res.ok) return json({ ...initFailure(res.status, res.error), provider: "bachs" }, 502);

    await Promise.all([
      recordInitiatedPurchase({
        reference: res.data.checkout_id,
        provider: "bachs",
        email: p.email,
        productId: p.productId,
        amountNgn: p.finalNgn,
        reportToken: p.reportToken,
        idempotencyKey: p.idempotencyKey,
        providerMetadata: { corridor: method.corridor, merchantReference: p.reference },
        status: "initiated",
      }).catch((err) => console.error("[initialize] Bachs purchase record error", err)),
      recordAnalyticsEvent({
        name: "checkout_initiated",
        email: p.email,
        reference: res.data.checkout_id,
        amountNgn: p.finalNgn,
        meta: { provider: "bachs", method: method.id, productId: p.productId },
      }).catch(() => {}),
    ]);

    return json({
      provider: "bachs",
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
