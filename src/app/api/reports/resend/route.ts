import { z } from "zod";
import { buildFreeReport } from "@/lib/server/free-report-builder";
import { isValidReference, entitlementsFor } from "@/lib/server/entitlements";
import { REPORT_TOKEN_RE, verifyStatelessReportToken } from "@/lib/server/report-token";
import { getLeadByEmail, getStoredReport, incrementReportResendCount, type LeadRecord } from "@/lib/server/store";
import { sendFreeReportDeliveryEmail, sendFullReportDeliveryEmail } from "@/lib/server/followups";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";

export const runtime = "nodejs";

const bodySchema = z.object({
  token: z.string().regex(REPORT_TOKEN_RE),
  ref: z.string().max(100).optional(),
});

/**
 * Lets a user request another email delivery of their saved report link if it did not arrive
 * or if the first delivery attempt failed. Works both with persistent storage and with
 * stateless signed tokens (`rpt_s_...`) when no database is attached.
 */
export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "report-resend"), 5)) {
    return json({ ok: false, error: "Please wait a minute before requesting another email." }, 429);
  }
  const parsed = bodySchema.safeParse(await readJson(req));
  if (!parsed.success) return json({ ok: false, error: "Invalid report link." }, 400);

  try {
    const token = parsed.data.token;
    const stored = await getStoredReport(token);
    const stateless = stored ? null : verifyStatelessReportToken(token);
    if (!stored && !stateless) {
      return json({ ok: false, error: "We could not find a saved report for this link." }, 404);
    }

    const email = (stored?.email ?? stateless!.email).toLowerCase();
    const firstName = stored?.firstName ?? stateless!.firstName;
    const profile = stored?.profile ?? stateless!.profile;
    const pathwaySlug = stored?.pathwaySlug ?? stateless!.pathwaySlug;
    const freeReport = stored?.freeReport ?? buildFreeReport({ firstName, profile });

    const existingLead = await getLeadByEmail(email).catch(() => null);
    const attempt = stored ? await incrementReportResendCount(token) : Math.floor(Date.now() / 1000);
    const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || new URL(req.url).origin;

    let unlockedRef = stored?.unlockedReference ?? existingLead?.purchaseReference ?? "";
    if (!unlockedRef && parsed.data.ref && isValidReference(parsed.data.ref)) {
      const { receipts, grants } = await entitlementsFor([parsed.data.ref]).catch(() => ({ receipts: [], grants: [] }));
      if (grants.length > 0 && receipts[0] && (!receipts[0].email || receipts[0].email.toLowerCase() === email)) {
        unlockedRef = receipts[0].reference;
      }
    }

    const fallbackLead: LeadRecord = existingLead ?? {
      id: "",
      firstName,
      email,
      whatsappNumber: "",
      interestedCountries: profile.interestedCountries ?? [],
      profile,
      pathwaySlug,
      calculator: null,
      assessmentCompletedAt: stateless?.createdAt ?? null,
      freeReportToken: token,
      freeReportGeneratedAt: stateless?.createdAt ?? null,
      freeReportViewedAt: null,
      emailMarketingConsent: false,
      whatsappConsent: false,
      consentRecordedAt: stateless?.createdAt ?? new Date().toISOString(),
      unsubscribedEmailAt: null,
      unsubscribedWhatsappAt: null,
      followupsSent: {},
      purchased: false,
      purchaseDate: null,
      purchaseReference: null,
      purchaseAmountNgn: null,
      createdAt: stateless?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const res = unlockedRef
      ? await sendFullReportDeliveryEmail({
          email,
          firstName,
          reportToken: token,
          reference: `${unlockedRef}-resend-${attempt}`,
          origin,
        })
      : await sendFreeReportDeliveryEmail(
          { ...fallbackLead, freeReportToken: token },
          origin,
          { resendAttempt: attempt, freeReport },
        );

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
          : `We have sent a fresh link to ${email}. Please check your inbox and spam folder.`,
    });
  } catch (err) {
    return handleError(err);
  }
}
