import { z } from "zod";
import { emailSchema } from "@/lib/validation";
import { buildFreeReport } from "@/lib/server/free-report-builder";
import { entitlementsFor, isValidReference } from "@/lib/server/entitlements";
import { createStatelessReportToken, REPORT_TOKEN_RE, verifyStatelessReportToken } from "@/lib/server/report-token";
import {
  getLeadByEmail,
  getStoredReport,
  incrementReportResendCount,
  updateReportEmail,
  type LeadRecord,
} from "@/lib/server/store";
import { sendFreeReportDeliveryEmail, sendFullReportDeliveryEmail } from "@/lib/server/followups";
import { sanitizeEmailErrorForUser } from "@/lib/server/email";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { badRequest, handleError, json, readJson } from "@/lib/server/http";

export const runtime = "nodejs";

const bodySchema = z.object({
  token: z.string().regex(REPORT_TOKEN_RE),
  email: emailSchema,
  ref: z.string().max(100).optional(),
});

/**
 * Lets a report owner (holding the secret report token) fix a mistyped or changed email
 * address after report generation without redoing their assessment, preserving the saved
 * report and triggering an idempotent email delivery to the corrected address.
 */
export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "report-update-email"), 5)) {
    return json({ ok: false, error: "Please wait a minute before updating your email again." }, 429);
  }
  const parsed = bodySchema.safeParse(await readJson(req));
  if (!parsed.success) {
    return json({ ok: false, ...badRequest(parsed.error.issues) }, 400);
  }

  try {
    const token = parsed.data.token;
    const newEmail = parsed.data.email.trim().toLowerCase();
    const stored = await getStoredReport(token);
    const stateless = stored ? null : verifyStatelessReportToken(token);
    const previousEmail = (stored?.email ?? stateless?.email ?? "").toLowerCase();
    if (!stored && !stateless) {
      return json({ ok: false, error: "We could not find a saved report for this link." }, 404);
    }

    let nextToken = token;
    let firstName = stored?.firstName ?? stateless!.firstName;
    let profile = stored?.profile ?? stateless!.profile;
    let pathwaySlug = stored?.pathwaySlug ?? stateless!.pathwaySlug;
    let freeReport = stored?.freeReport ?? buildFreeReport({ firstName, profile });
    let unlockedRef = stored?.unlockedReference ?? "";

    if (stored) {
      const updated = await updateReportEmail(token, newEmail);
      if (updated) {
        firstName = updated.firstName;
        profile = updated.profile;
        pathwaySlug = updated.pathwaySlug;
        freeReport = updated.freeReport;
        unlockedRef = updated.unlockedReference ?? unlockedRef;
      }
    } else if (stateless) {
      nextToken = createStatelessReportToken({
        firstName,
        email: newEmail,
        pathwaySlug,
        createdAt: stateless.createdAt,
        profile,
      });
    }

    const existingLead = await getLeadByEmail(newEmail).catch(() => null);
    if (!unlockedRef && parsed.data.ref && isValidReference(parsed.data.ref)) {
      const { receipts, grants } = await entitlementsFor([parsed.data.ref]).catch(() => ({ receipts: [], grants: [] }));
      if (grants.length > 0 && receipts[0] && [newEmail, previousEmail].includes(receipts[0].email?.toLowerCase() ?? "")) {
        unlockedRef = receipts[0].reference;
      }
    }

    const attempt = stored ? await incrementReportResendCount(nextToken) : Math.floor(Date.now() / 1000);
    const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || new URL(req.url).origin;

    const leadForSend: LeadRecord = existingLead ?? {
      id: stored?.leadId ?? "",
      firstName,
      email: newEmail,
      whatsappNumber: "",
      interestedCountries: profile.interestedCountries ?? [],
      profile,
      pathwaySlug,
      calculator: stored?.calculator ?? null,
      assessmentCompletedAt: stored?.createdAt ?? stateless?.createdAt ?? null,
      freeReportToken: nextToken,
      freeReportGeneratedAt: stored?.createdAt ?? stateless?.createdAt ?? null,
      freeReportViewedAt: null,
      emailMarketingConsent: false,
      whatsappConsent: false,
      consentRecordedAt: stored?.createdAt ?? stateless?.createdAt ?? new Date().toISOString(),
      unsubscribedEmailAt: null,
      unsubscribedWhatsappAt: null,
      followupsSent: {},
      purchased: Boolean(unlockedRef),
      purchaseDate: null,
      purchaseReference: unlockedRef || null,
      purchaseAmountNgn: null,
      createdAt: stored?.createdAt ?? stateless?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const res = unlockedRef
      ? await sendFullReportDeliveryEmail({
          email: newEmail,
          firstName,
          reportToken: nextToken,
          reference: `${unlockedRef}-emailupdate-${attempt}`,
          origin,
        })
      : await sendFreeReportDeliveryEmail(
          { ...leadForSend, email: newEmail, freeReportToken: nextToken },
          origin,
          { resendAttempt: attempt, freeReport },
        );

    if (!res || !res.ok) {
      return json(
        {
          ok: false,
          email: newEmail,
          token: nextToken,
          status: res?.status ?? "failed",
          error:
            sanitizeEmailErrorForUser(res?.status, res?.error) ||
            "Your email was updated, but we could not send the copy right now. Copy this page link so you do not lose your report.",
        },
        res?.status === "unconfigured" ? 503 : 502,
      );
    }

    return json({
      ok: true,
      email: newEmail,
      token: nextToken,
      status: res.status,
      message:
        res.status === "simulated"
          ? `Email updated to ${newEmail} (test mode: email delivery simulated).`
          : `Email updated to ${newEmail} and a fresh report link has been sent. Please check your inbox and spam folder.`,
    });
  } catch (err) {
    return handleError(err);
  }
}
