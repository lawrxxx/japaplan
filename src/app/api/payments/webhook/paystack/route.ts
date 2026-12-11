import {
  PaystackConfigError,
  PaystackUnavailableError,
  isPaystackReference,
  validPaystackSignature,
} from "@/lib/server/paystack";
import { evictVerifiedReferenceFromCache, verifyReference } from "@/lib/server/entitlements";
import { json } from "@/lib/server/http";
import { recordVerifiedPurchase, updatePurchaseStatus } from "@/lib/server/store";
import { sendFullReportDeliveryEmail } from "@/lib/server/followups";

export const runtime = "nodejs";

// Bounded in-memory deduplication set per server instance (Paystack webhooks are at-least-once).
const seenEvents = new Set<string>();
const MAX_SEEN_EVENTS = 1000;

function markSeen(key: string | undefined) {
  if (!key) return;
  if (seenEvents.size >= MAX_SEEN_EVENTS) {
    const oldest = seenEvents.values().next().value;
    if (oldest) seenEvents.delete(oldest);
  }
  seenEvents.add(key);
}

interface PaystackWebhookEvent {
  event?: string;
  data?: {
    id?: number | string;
    reference?: string | null;
    transaction_reference?: string | null;
    status?: string | null;
  };
}

/**
 * Paystack webhook endpoint: POST /api/payments/webhook/paystack
 * Docs: https://paystack.com/docs/payments/webhooks/
 *
 * Verifies `Paystack-Signature` (HMAC-SHA512 over `${t}.${rawBody}` with PAYSTACK_WEBHOOK_SECRET)
 * or `X-Paystack-Signature` (HMAC-SHA512 over rawBody with PAYSTACK_SECRET_KEY).
 * Never trusts the webhook payload alone: always re-verifies the transaction with Paystack API
 * before marking the shared purchase record as verified and unlocking the Full Migration Report.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 100_000) return json({ error: "Too large" }, 413);

  const okSig = validPaystackSignature(raw, {
    paystackSignature: req.headers.get("paystack-signature"),
    xPaystackSignature: req.headers.get("x-paystack-signature"),
  });
  if (!okSig) {
    return json({ error: "Invalid signature" }, 401);
  }

  let payload: PaystackWebhookEvent;
  try {
    payload = JSON.parse(raw) as PaystackWebhookEvent;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const eventType = typeof payload.event === "string" ? payload.event.trim() : "";
  const reference =
    (typeof payload.data?.reference === "string" && payload.data.reference.trim()) ||
    (typeof payload.data?.transaction_reference === "string" && payload.data.transaction_reference.trim()) ||
    "";
  const dedupeKey = eventType && (payload.data?.id || reference) ? `${eventType}:${payload.data?.id ?? reference}` : undefined;

  if (dedupeKey && seenEvents.has(dedupeKey)) {
    return json({ received: true, duplicate: true });
  }

  if (eventType === "refund.processed" && isPaystackReference(reference)) {
    evictVerifiedReferenceFromCache(reference);
    await updatePurchaseStatus(reference, "refunded", { provider: "paystack", event: eventType }).catch((err) =>
      console.error("[paystack-webhook] Failed to mark refund", err),
    );
    markSeen(dedupeKey);
    return json({ received: true, verified: false });
  }

  if (eventType === "charge.success" && isPaystackReference(reference)) {
    try {
      const result = await verifyReference(reference);
      if (!result.ok && result.state === "pending") {
        // Not yet settled on verify endpoint; return 503 so Paystack retries.
        return json({ error: "Payment not yet confirmed" }, 503);
      }
      if (result.ok) {
        const recorded = await recordVerifiedPurchase({
          reference: result.receipt.reference,
          provider: "paystack",
          email: result.receipt.email,
          productId: result.receipt.productId,
          amountNgn: Math.round(result.receipt.amountKobo / 100),
          paidAt: result.receipt.paidAt,
          reportToken: result.reportToken,
          providerMetadata: result.providerMetadata,
        }).catch((err) => {
          console.error("[paystack-webhook] Failed to persist verified purchase", err);
          return { duplicate: false, reportToken: result.reportToken };
        });

        const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || new URL(req.url).origin;
        if (!recorded.duplicate) {
          await sendFullReportDeliveryEmail({
            email: result.receipt.email,
            reportToken: recorded.reportToken ?? result.reportToken ?? undefined,
            reference: result.receipt.reference,
            origin,
          }).catch((err) => console.error("[paystack-webhook] Full report email error", err));
        }
        markSeen(dedupeKey);
        return json({ received: true, verified: true, duplicate: recorded.duplicate });
      }

      if (result.state === "failed" || result.state === "expired" || result.state === "underpaid" || result.state === "refunded") {
        await updatePurchaseStatus(reference, result.state).catch(() => {});
      } else if (result.state === "abandoned") {
        await updatePurchaseStatus(reference, "cancelled").catch(() => {});
      }
      markSeen(dedupeKey);
      return json({ received: true, verified: false });
    } catch (err) {
      if (err instanceof PaystackUnavailableError || err instanceof PaystackConfigError) {
        return json({ error: "Temporarily unable to verify payment" }, 503);
      }
      console.error("[paystack-webhook]", err);
      return json({ error: "Webhook verification failed" }, 503);
    }
  }

  markSeen(dedupeKey);
  return json({ received: true });
}
