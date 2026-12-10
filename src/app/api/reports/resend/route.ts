import { z } from "zod";
import { getLeadByEmail, getStoredReport, incrementReportResendCount } from "@/lib/server/store";
import { sendFreeReportDeliveryEmail, sendFullReportDeliveryEmail } from "@/lib/server/followups";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";

export const runtime = "nodejs";

const bodySchema = z.object({
  token: z.string().regex(/^rpt_[a-f0-9]{16,64}$/),
});

/**
 * Lets a user request another email delivery of their saved report link if it did not arrive
 * or if the first delivery attempt failed. Rate-limited and idempotency-keyed per attempt.
 */
export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "report-resend"), 5)) {
    return json({ ok: false, error: "Please wait a minute before requesting another email." }, 429);
  }
  const parsed = bodySchema.safeParse(await readJson(req));
  if (!parsed.success) return json({ ok: false, error: "Invalid report link." }, 400);

  try {
    const stored = await getStoredReport(parsed.data.token);
    if (!stored) return json({ ok: false, error: "We could not find a saved report for this link." }, 404);

    const lead = await getLeadByEmail(stored.email);
    if (!lead) return json({ ok: false, error: "We could not find the contact record for this report." }, 404);

    const attempt = await incrementReportResendCount(stored.token);
    const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || new URL(req.url).origin;

    const res = stored.unlockedReference
      ? await sendFullReportDeliveryEmail({
          email: stored.email,
          firstName: stored.firstName,
          reportToken: stored.token,
          reference: `${stored.unlockedReference}-resend-${attempt}`,
          origin,
        })
      : await sendFreeReportDeliveryEmail({ ...lead, freeReportToken: stored.token }, origin, { resendAttempt: attempt });

    if (!res || !res.ok) {
      return json(
        {
          ok: false,
          status: res?.status ?? "failed",
          error:
            res?.status === "unconfigured"
              ? "Email sending is not switched on yet on our server. Please copy and save this page link directly so you do not lose your report."
              : res?.error || "Could not send the email right now. Please copy and save this page link.",
        },
        res?.status === "unconfigured" ? 503 : 502,
      );
    }

    return json({
      ok: true,
      status: res.status,
      message:
        res.status === "simulated"
          ? "Test mode: email delivery simulated (no live email sent)."
          : `We have sent a fresh link to ${stored.email}. Please check your inbox and spam folder.`,
    });
  } catch (err) {
    return handleError(err);
  }
}
