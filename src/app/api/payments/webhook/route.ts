import { verifyBachsSignature } from "@/lib/server/webhook";
import { verifyReference } from "@/lib/server/entitlements";
import { BachsConfigError, BachsUnavailableError, isCheckoutId, normaliseSecret } from "@/lib/server/bachs";
import { json } from "@/lib/server/http";

export const runtime = "nodejs";

/**
 * Bachs webhook (register https://<site>/api/payments/webhook for checkout.completed,
 * collection.succeeded and checkout.expired).
 *
 *  1. The signature is checked on the RAW body before anything is parsed (X-Bachs-Signature-V2,
 *     falling back to X-Bachs-Signature + X-Bachs-Timestamp). Bad signature → 400, which Bachs
 *     treats as a refusal and doesn't retry.
 *  2. Even a correctly signed event is not trusted on its own: the checkout is re-read from the Bachs
 *     API and must be completed, paid in full, NGN, for a known product at the right price.
 *  3. Delivery is at-least-once and unordered, so handling is idempotent: re-checking a paid checkout
 *     changes nothing, and event IDs already handled on this instance are acknowledged at once.
 *  4. If Bachs hasn't marked the checkout completed yet, or can't be reached, answer 503 so Bachs
 *     sends the event again later (as its docs recommend).
 * Nothing is unlocked here: JapaPlan has no accounts, so access is granted when the buyer's browser
 * presents the checkout ID, which is re-verified with Bachs every time.
 */

const handled = new Map<string, number>();
function remember(id: string) {
  handled.set(id, Date.now());
  if (handled.size > 2000) handled.delete(handled.keys().next().value as string);
}

interface BachsEvent {
  id?: string;
  type?: string;
  created_at?: string;
  data?: { checkout_id?: string | null; reference?: string | null };
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 200_000) return json({ error: "Too large" }, 413);
  const secret = normaliseSecret(process.env.BACHS_WEBHOOK_SECRET) || undefined;
  const sig = verifyBachsSignature(raw, req.headers, secret);
  if (!sig.ok) {
    if (sig.reason === "no_secret") {
      console.error("[bachs] webhook received but BACHS_WEBHOOK_SECRET is not set");
      // 5xx so Bachs retries once the secret is configured, instead of dropping the event.
      return json({ error: "Webhook not configured" }, 503);
    }
    return json({ error: "Invalid signature" }, 400);
  }
  let event: BachsEvent;
  try {
    event = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const id = typeof event.id === "string" ? event.id.slice(0, 100) : "";
  if (id && handled.has(id)) return json({ received: true, duplicate: true });

  const type = event.type ?? "";
  if (type === "checkout.completed" || type === "collection.succeeded") {
    const checkoutId = event.data?.checkout_id;
    if (!isCheckoutId(checkoutId)) {
      if (id) remember(id);
      return json({ received: true, ignored: "no checkout" });
    }
    try {
      const result = await verifyReference(checkoutId);
      if (result.ok) {
        if (id) remember(id);
        return json({ received: true, verified: true });
      }
      if (result.state === "pending" || result.state === "not_found") return json({ received: true, verified: false, retry: true }, 503);
      // Not ours, refunded, wrong amount, etc.: acknowledged, never unlocked.
      if (result.state === "mismatch") console.error(`[bachs] webhook ${id}: ${checkoutId} did not pass verification (${result.state})`);
      if (id) remember(id);
      return json({ received: true, verified: false, state: result.state });
    } catch (err) {
      if (err instanceof BachsConfigError || err instanceof BachsUnavailableError) return json({ received: false, retry: true }, 503);
      throw err;
    }
  }
  // checkout.expired, collection.failed and anything else: nothing to do. An expired checkout can
  // still be completed by a late bank transfer; the checkout.completed that follows is handled above.
  if (id) remember(id);
  return json({ received: true });
}
