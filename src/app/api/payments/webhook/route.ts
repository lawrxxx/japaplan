import { validBachsSignature } from "@/lib/server/webhook";
import { isValidBachsCheckoutId, verifyReference } from "@/lib/server/entitlements";
import { BachsConfigError, BachsUnavailableError, normaliseSecret } from "@/lib/server/bachs";
import { json } from "@/lib/server/http";
import { recordVerifiedPurchase, updatePurchaseStatus } from "@/lib/server/store";
import { sendFullReportDeliveryEmail } from "@/lib/server/followups";

export const runtime = "nodejs";

// Bounded in-memory deduplication set per server instance (events are at-least-once).
const seenEvents = new Set<string>();
const MAX_SEEN_EVENTS = 1000;

function markSeen(id: string | undefined) {
  if (!id) return;
  if (seenEvents.size >= MAX_SEEN_EVENTS) {
    const oldest = seenEvents.values().next().value;
    if (oldest) seenEvents.delete(oldest);
  }
  seenEvents.add(id);
}

interface BachsWebhookEvent {
  id?: string;
  type?: string;
  data?: {
    checkout_id?: string | null;
    payment_status?: string | null;
  };
}

/**
 * Bachs webhook endpoint.
 * Docs:
 *  - https://docs.bachs.io/guides/webhooks/overview
 *  - https://docs.bachs.io/guides/webhooks/events/checkout-completed
 *  - https://docs.bachs.io/guides/webhooks/events/collection-succeeded
 *  - https://docs.bachs.io/guides/webhooks/events/checkout-expired
 *
 * Verifies X-Bachs-Signature-V2 (with X-Bachs-Signature + X-Bachs-Timestamp fallback) over the
 * raw body. Never trusts the payload directly: always re-verifies the checkout with Bachs API.
 * Returns 400 for invalid signatures/JSON and 503 when Bachs can't be reached or the checkout
 * isn't paid yet so Bachs retries. Duplicate event IDs are skipped idempotently.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 100_000) return json({ error: "Too large" }, 413);

  const secret = normaliseSecret(process.env.BACHS_WEBHOOK_SECRET) || undefined;
  const okSig = validBachsSignature(
    raw,
    {
      signatureV2: req.headers.get("x-bachs-signature-v2"),
      signatureV1: req.headers.get("x-bachs-signature"),
      timestamp: req.headers.get("x-bachs-timestamp"),
    },
    secret,
  );
  if (!okSig) {
    return json({ error: "Invalid signature" }, 400);
  }

  let event: BachsWebhookEvent;
  try {
    event = JSON.parse(raw) as BachsWebhookEvent;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const eventId = typeof event.id === "string" && event.id.trim() ? event.id.trim() : undefined;
  if (eventId && seenEvents.has(eventId)) {
    return json({ received: true, duplicate: true });
  }

  const type = event.type;
  const checkoutId = event.data?.checkout_id;

  if (type === "checkout.expired" && isValidBachsCheckoutId(checkoutId)) {
    await updatePurchaseStatus(checkoutId, "expired").catch((err) =>
      console.error("[webhook] Failed to mark checkout expired", err),
    );
    markSeen(eventId);
    return json({ received: true, verified: false });
  }

  if ((type === "checkout.completed" || type === "collection.succeeded") && isValidBachsCheckoutId(checkoutId)) {
    // Free checkouts do not exist in JapaPlan; acknowledge without unlocking anything.
    if (type === "checkout.completed" && event.data?.payment_status === "no_payment_required") {
      markSeen(eventId);
      return json({ received: true, verified: false });
    }
    try {
      const result = await verifyReference(checkoutId);
      if (!result.ok && result.state === "pending") {
        // Payment not settled/visible yet, return 503 so Bachs retries with backoff.
        return json({ error: "Payment not yet confirmed" }, 503);
      }
      if (result.ok) {
        const recorded = await recordVerifiedPurchase({
          reference: result.receipt.reference,
          provider: "bachs",
          email: result.receipt.email,
          productId: result.receipt.productId,
          amountNgn: Math.round(result.receipt.amountKobo / 100),
          paidAt: result.receipt.paidAt,
          reportToken: result.reportToken,
          providerMetadata: result.providerMetadata,
        }).catch((err) => {
          console.error("[webhook] Failed to persist verified purchase", err);
          return { duplicate: false, reportToken: result.reportToken };
        });
        const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || new URL(req.url).origin;
        await sendFullReportDeliveryEmail({
          email: result.receipt.email,
          reportToken: recorded.reportToken ?? result.reportToken ?? undefined,
          reference: result.receipt.reference,
          origin,
        }).catch((err) => console.error("[webhook] Full report email error", err));
      } else if (
        result.state === "failed" ||
        result.state === "expired" ||
        result.state === "underpaid" ||
        result.state === "refunded"
      ) {
        await updatePurchaseStatus(checkoutId, result.state).catch((err) =>
          console.error("[webhook] Failed to persist failure status", err),
        );
      } else if (result.state === "abandoned") {
        await updatePurchaseStatus(checkoutId, "cancelled").catch((err) =>
          console.error("[webhook] Failed to persist cancelled status", err),
        );
      }
      markSeen(eventId);
      return json({ received: true, verified: result.ok });
    } catch (err) {
      if (err instanceof BachsUnavailableError || err instanceof BachsConfigError) {
        return json({ error: "Temporarily unable to verify payment" }, 503);
      }
      console.error("[webhook]", err);
      return json({ error: "Webhook verification failed" }, 503);
    }
  }

  markSeen(eventId);
  return json({ received: true });
}
