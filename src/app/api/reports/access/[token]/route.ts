import { NextResponse } from "next/server";
import { entitlementsFor } from "@/lib/server/entitlements";
import { buildPremiumReport } from "@/lib/server/report-builder";
import {
  attachFullReportToToken,
  getLeadByEmail,
  getStoredReport,
  markFreeReportViewed,
  recordAnalyticsEvent,
} from "@/lib/server/store";
import { handleError, json } from "@/lib/server/http";

export const runtime = "nodejs";

/**
 * Fetches a user's saved report by secure token so it works across devices and after closing the browser.
 * Free report is always returned. Full report is ONLY unlocked and returned when a Bachs payment
 * reference is verified server-side.
 */
export async function GET(_req: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!token || !/^rpt_[a-f0-9]{16,64}$/.test(token)) {
    return json({ error: "Invalid report link." }, 400);
  }
  try {
    const stored = await getStoredReport(token);
    if (!stored) {
      return json({ error: "We could not find a saved report for this link." }, 404);
    }

    await markFreeReportViewed(token).catch(() => {});

    // Check whether this report or its owner's email has a verified purchase reference.
    const lead = await getLeadByEmail(stored.email).catch(() => null);
    const candidateRef = stored.unlockedReference || lead?.purchaseReference || "";
    let fullReport = null;
    let unlocked = false;
    let unlockedReference: string | null = null;

    if (candidateRef) {
      const { receipts, grants } = await entitlementsFor([candidateRef]);
      if (grants.length > 0 && receipts[0]) {
        unlocked = true;
        unlockedReference = receipts[0].reference;
        fullReport =
          stored.fullReport ??
          buildPremiumReport({
            profile: stored.profile,
            pathwaySlug: stored.pathwaySlug,
            calculator: stored.calculator,
            grants,
            references: receipts.map((r) => r.reference),
          });
        if (!stored.fullReport) {
          await attachFullReportToToken(token, receipts[0].reference, fullReport).catch(() => {});
        }
        await recordAnalyticsEvent({
          name: "full_report_accessed",
          leadId: stored.leadId,
          email: stored.email,
          reference: receipts[0].reference,
          country: stored.profile.preferredCountry || stored.profile.interestedCountries?.[0] || "",
        }).catch(() => {});
      }
    }

    return NextResponse.json(
      {
        token: stored.token,
        firstName: stored.firstName,
        email: stored.email,
        profile: stored.profile,
        pathwaySlug: stored.pathwaySlug,
        freeReport: stored.freeReport,
        unlocked,
        unlockedReference,
        fullReport,
        emailDeliveryStatus: stored.emailDeliveryStatus ?? lead?.emailDeliveryStatus ?? null,
        emailDeliveryError: stored.emailDeliveryError ?? lead?.emailDeliveryError ?? null,
        createdAt: stored.createdAt,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return handleError(err);
  }
}
