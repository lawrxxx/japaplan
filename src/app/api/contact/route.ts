import { z } from "zod";
import { emailSchema } from "@/lib/validation";
import { isEmailDisabled, sendEmail } from "@/lib/server/email";
import { serverSupportInbox } from "@/lib/site-config";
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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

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

    const topicLabel = TOPIC_LABELS[topic] ?? "Support enquiry";
    const supportInbox = serverSupportInbox();

    await recordAnalyticsEvent({
      name: "contact_submitted",
      email,
      reference: reference || ticketId,
      meta: {
        channel: "support_form",
        topic,
        ticketId,
        // Kept so support can still read the message while email forwarding is switched off.
        ...(isEmailDisabled() ? { name, message } : {}),
      },
    }).catch(() => {});

    if (supportInbox && !isEmailDisabled()) {
      const subject = `[JapaPlan Support ${ticketId}] ${topicLabel}`;
      const text = [
        `Ticket ID: ${ticketId}`,
        `Topic: ${topicLabel}`,
        `From: ${name} <${email}>`,
        ...(reference ? [`Payment / report reference: ${reference}`] : []),
        "",
        "Message:",
        message,
      ].join("\n");
      const html = `
        <div style="font-family:system-ui,-apple-system,sans-serif;line-height:1.6;color:#111827;max-width:600px;">
          <h2 style="margin:0 0 12px;">JapaPlan Support Request (${escapeHtml(ticketId)})</h2>
          <p><strong>Topic:</strong> ${escapeHtml(topicLabel)}<br/>
          <strong>Name:</strong> ${escapeHtml(name)}<br/>
          <strong>Reply email:</strong> ${escapeHtml(email)}${
            reference ? `<br/><strong>Reference:</strong> ${escapeHtml(reference)}` : ""
          }</p>
          <hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0;"/>
          <p style="white-space:pre-wrap;">${escapeHtml(message)}</p>
        </div>
      `;

      const sendRes = await sendEmail({
        to: supportInbox,
        replyTo: email,
        subject,
        text,
        html,
        idempotencyKey: `support-${ticketId}`,
      });

      if (!sendRes.ok && sendRes.status !== "simulated") {
        console.error("[contact] Support email forward failed", { ticketId, status: sendRes.status });
        return json(
          {
            ok: false,
            error:
              "We could not forward your message right now. Please try again in a few minutes, or use Restore purchases on the Settings page if this is about an existing payment.",
          },
          502,
        );
      }
    }

    return json({
      ok: true,
      ticketId,
      message: `Your message has been received (reference ${ticketId}). We aim to reply to ${email} within 1 to 2 business days.`,
    });
  } catch (err) {
    return handleError(err);
  }
}
