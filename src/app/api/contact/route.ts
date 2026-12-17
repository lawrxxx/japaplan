import { z } from "zod";
import { emailSchema } from "@/lib/validation";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { badRequest, handleError, json, readJson } from "@/lib/server/http";
import { recordAnalyticsEvent } from "@/lib/server/store";
import { randomId } from "@/lib/utils";

export const runtime = "nodejs";

const TOPIC_LABELS: Record<string, string> = {
  payment: "Payment or unlock issue",
  refund: "Refund request",
  report: "Report link or email delivery",
  "data-error": "Outdated immigration info",
  privacy: "Privacy or data deletion request",
  other: "General question",
};

const contactSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name.").max(80),
  email: emailSchema,
  topic: z.enum(["payment", "refund", "report", "data-error", "privacy", "other"]),
  reference: z.string().trim().max(120).optional().default(""),
  message: z
    .string()
    .trim()
    .min(10, "Please include a short description of your question or issue (at least 10 characters).")
    .max(2000),
  /** Spam honeypot field: real users leave this empty. */
  website: z.string().max(100).optional().default(""),
});

export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "contact"), 5)) {
    return json(
      { ok: false, error: "You have sent several messages in a short time. Please wait a minute before trying again." },
      429,
    );
  }

  const parsed = contactSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    return json({ ok: false, ...badRequest(parsed.error.issues) }, 400);
  }

  try {
    const { name, email, topic, reference, message, website } = parsed.data;
    const ticketId = randomId("sup").slice(0, 14).toUpperCase();

    // Silently accept honeypot bot submissions without dispatching email
    if (website.trim() !== "") {
      return json({
        ok: true,
        ticketId,
        message: "Thank you. Your support request has been received.",
      });
    }

    await recordAnalyticsEvent({
      name: "contact_submitted",
      email,
      reference: reference || ticketId,
      meta: {
        channel: "support_form",
        topic,
        topicLabel: TOPIC_LABELS[topic] ?? "Support enquiry",
        ticketId,
        // Email forwarding is switched off, so the message itself is kept with the event for support.
        name,
        message,
      },
    }).catch(() => {});

    return json({
      ok: true,
      ticketId,
      message: `Your message has been received (reference ${ticketId}). We aim to reply to ${email} within 1 to 2 business days.`,
    });
  } catch (err) {
    return handleError(err);
  }
}
