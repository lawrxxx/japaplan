import { z } from "zod";
import { calculatorSchema, countrySlugSchema, emailSchema, profileSchema, whatsappSchema } from "@/lib/validation";
import { buildFreeReport } from "@/lib/server/free-report-builder";
import { sendFreeReportDeliveryEmail } from "@/lib/server/followups";
import { createStatelessReportToken, REPORT_TOKEN_RE } from "@/lib/server/report-token";
import { recordAnalyticsEvent, saveStoredReport, upsertLead } from "@/lib/server/store";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { badRequest, handleError, json, readJson } from "@/lib/server/http";
import type { CalculatorState, CountrySlug, MigrationProfile } from "@/lib/types";

export const runtime = "nodejs";

const captureBody = z.object({
  clientId: z.string().max(64).optional(),
  firstName: z.string().trim().min(1, "Please enter your first name.").max(80),
  email: emailSchema,
  whatsappNumber: whatsappSchema.optional().default(""),
  emailMarketingConsent: z.boolean().optional().default(false),
  whatsappConsent: z.boolean().optional().default(false),
  interestedCountries: z.array(countrySlugSchema).max(5).optional().default([]),
  profile: profileSchema,
  pathwaySlug: z.string().max(80).optional().default(""),
  calculator: calculatorSchema.nullable().optional().default(null),
  existingReportToken: z.string().regex(REPORT_TOKEN_RE).optional(),
});

/**
 * Captures contact details and explicit optional marketing consent, generates the
 * Free Migration Report, mints a tamper-proof stateless cross-device report token
 * (so links work permanently on Vercel even without a database), and emails the
 * report summary + link immediately.
 */
export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "lead-capture"), 20)) {
    return json({ error: "Too many attempts. Please wait a minute and try again." }, 429);
  }
  const parsed = captureBody.safeParse(await readJson(req));
  if (!parsed.success) return json(badRequest(parsed.error.issues), 400);

  try {
    const data = parsed.data;
    const profile = data.profile as MigrationProfile;
    const countries: CountrySlug[] = data.interestedCountries.length
      ? (data.interestedCountries as CountrySlug[])
      : profile.interestedCountries?.length
        ? profile.interestedCountries
        : profile.preferredCountry
          ? [profile.preferredCountry]
          : [];
    const enrichedProfile: MigrationProfile = {
      ...profile,
      interestedCountries: countries,
      preferredCountry: profile.preferredCountry || countries[0] || "",
    };

    const lead = await upsertLead({
      clientId: data.clientId,
      firstName: data.firstName,
      email: data.email,
      whatsappNumber: data.whatsappNumber,
      interestedCountries: countries,
      profile: enrichedProfile,
      pathwaySlug: data.pathwaySlug,
      calculator: data.calculator as CalculatorState | null,
      assessmentCompleted: true,
      // Marketing consent is strictly opt-in and never assumed.
      emailMarketingConsent: data.emailMarketingConsent === true,
      whatsappConsent: data.whatsappConsent === true && Boolean(data.whatsappNumber.trim()),
    });

    const freeReport = buildFreeReport({ firstName: lead.firstName, profile: enrichedProfile });
    const resolvedPathway = data.pathwaySlug || freeReport.possibleOptions[0]?.pathwaySlug || "";
    const statelessToken = createStatelessReportToken({
      firstName: lead.firstName,
      email: lead.email,
      pathwaySlug: resolvedPathway,
      createdAt: freeReport.generatedAt,
      profile: enrichedProfile,
    });
    const stored = await saveStoredReport({
      leadId: lead.id,
      email: lead.email,
      firstName: lead.firstName,
      profile: enrichedProfile,
      pathwaySlug: resolvedPathway,
      calculator: data.calculator as CalculatorState | null,
      freeReport,
      existingToken: statelessToken,
    });

    const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || new URL(req.url).origin;
    const reportUrl = `${origin}/report/${stored.token}`;

    await recordAnalyticsEvent({
      name: "contact_submitted",
      leadId: lead.id,
      email: lead.email,
      country: countries[0] || "",
      meta: {
        emailMarketingConsent: lead.emailMarketingConsent,
        whatsappConsent: lead.whatsappConsent,
      },
    }).catch(() => {});

    await recordAnalyticsEvent({
      name: "free_report_generated",
      leadId: lead.id,
      email: lead.email,
      country: countries[0] || "",
    }).catch(() => {});

    const updatedLead = { ...lead, freeReportToken: stored.token };
    let emailStatus = "failed";
    let emailError: string | undefined;
    try {
      const emailRes = await sendFreeReportDeliveryEmail(updatedLead, origin, { freeReport });
      emailStatus = emailRes?.status ?? "failed";
      emailError = emailRes?.error;
    } catch (err) {
      emailError = err instanceof Error ? err.message : "Email delivery error";
      console.error("[leads/capture] Free report email delivery threw", err);
    }

    return json({
      token: stored.token,
      reportUrl,
      freeReport,
      emailStatus,
      emailError: emailError ?? null,
    });
  } catch (err) {
    return handleError(err);
  }
}
