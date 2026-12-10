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
 */
export async function POST(req: Request) {
  let payload: ResendWebhookPayload;
  try {
    payload = (await req.json()) as ResendWebhookPayload;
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
