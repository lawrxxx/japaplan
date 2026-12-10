import { validSignature } from "@/lib/server/webhook";
import { verifyReference } from "@/lib/server/entitlements";
import { json } from "@/lib/server/http";
import { normaliseSecret } from "@/lib/server/paystack";

export const runtime = "nodejs";

/**
 * Paystack webhook. The signature (x-paystack-signature) is an HMAC-SHA512 of the raw body
 * using the secret key. Even with a valid signature we never trust the payload: the reference
 * is re-verified with the Paystack API, which checks status, amount, currency and product.
 * Processing is idempotent — the same event can arrive any number of times. Nothing is
 * unlocked here: unlocks always happen when the buyer's browser presents a verified reference.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 100_000) return json({ error: "Too large" }, 413);
  if (!validSignature(raw, req.headers.get("x-paystack-signature"), normaliseSecret(process.env.PAYSTACK_SECRET_KEY) || undefined)) {
    return json({ error: "Invalid signature" }, 401);
  }
  let event: { event?: string; data?: { reference?: string } };
  try {
    event = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const reference = event.data?.reference;
  if (event.event === "charge.success" && typeof reference === "string") {
    // Re-verify with Paystack. A verified result is cached, so later checks by the buyer are fast.
    const result = await verifyReference(reference).catch(() => null);
    return json({ received: true, verified: !!result?.ok });
  }
  return json({ received: true });
}
