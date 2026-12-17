import { verifyResendWebhookSignature } from "@/lib/server/email-webhook";
import { updateDeliveryStatusByProviderId, type DeliveryStatus } from "@/lib/server/store";
import { json } from "@/lib/server/http";

export const runtime = "nodejs";

interface ResendWebhookPayload {
  type?: string;
  data?: {
    email_id?: string;
    bounce?: { message?: string };
  };
}

const EVENT_STATUS: Record<string, DeliveryStatus> = {
  "email.sent": "accepted",
  "email.delivered": "delivered",
  "email.bounced": "bounced",
  "email.complained": "failed",
  "email.delivery_delayed": "queued",
};

/**
 * Receives Resend delivery status webhooks so JapaPlan distinguishes accepted vs delivered vs bounced.
 * When RESEND_WEBHOOK_SECRET is configured, validates Svix HMAC-SHA256 headers over the raw body.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 100_000) return json({ error: "Too large" }, 413);

  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  if (!secret) {
    if (process.env.VERCEL_ENV === "production") {
      return json({ error: "Email webhook secret is not configured." }, 503);
    }
  } else {
    const valid = verifyResendWebhookSignature(
      raw,
      {
        svixId: req.headers.get("svix-id"),
        svixTimestamp: req.headers.get("svix-timestamp"),
        svixSignature: req.headers.get("svix-signature"),
      },
      secret,
    );
    if (!valid) {
      return json({ error: "Invalid signature" }, 400);
    }
  }

  let payload: ResendWebhookPayload;
  try {
    payload = JSON.parse(raw) as ResendWebhookPayload;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const emailId = payload.data?.email_id;
  const mapped = payload.type ? EVENT_STATUS[payload.type] : undefined;
  if (!emailId || !mapped) {
    return json({ received: true, ignored: true });
  }

  const updated = await updateDeliveryStatusByProviderId(emailId, mapped, payload.data?.bounce?.message).catch(() => false);
  return json({ received: true, updated, status: mapped });
}
