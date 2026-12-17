import { NextResponse } from "next/server";
import { entitlementsFor, isValidReference } from "@/lib/server/entitlements";
import { buildFreeReport } from "@/lib/server/free-report-builder";
import { buildPremiumReport } from "@/lib/server/report-builder";
import { isValidReportToken, verifyStatelessReportToken } from "@/lib/server/report-token";
import {
  attachFullReportToToken,
  getLeadByEmail,
  getReportTokenForPurchase,
  getStoredReport,
  markFreeReportViewed,
  recordAnalyticsEvent,
} from "@/lib/server/store";
import { isEmailDisabled, sanitizeEmailErrorForUser } from "@/lib/server/email";
import { handleError, json } from "@/lib/server/http";

export const runtime = "nodejs";

/**
 * Fetches a user's saved report by secure token so it works across devices and after closing the browser.
 * Supports both store-backed tokens (`rpt_...`) and tamper-proof stateless signed tokens (`rpt_s_...`)
 * so emailed links work permanently on Vercel even with zero database configured.
 *
 * Free report is always returned. Full report is ONLY unlocked and returned when a Bachs payment
 * reference is verified server-side (and, when supplied via `?ref=`, matches the report owner's email).
 */
export async function GET(req: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!isValidReportToken(token)) {
    return json({ error: "Invalid report link." }, 400);
  }
  try {
    const stored = await getStoredReport(token);
    const stateless = stored ? null : verifyStatelessReportToken(token);
    if (!stored && !stateless) {
      return json({ error: "We could not find a saved report for this link." }, 404);
    }

    const firstName = stored?.firstName ?? stateless!.firstName;
    const email = (stored?.email ?? stateless!.email).toLowerCase();
    const profile = stored?.profile ?? stateless!.profile;
    const pathwaySlug = stored?.pathwaySlug ?? stateless!.pathwaySlug;
    const calculator = stored?.calculator ?? null;
    const createdAt = stored?.createdAt ?? stateless!.createdAt;
    const freeReport = stored?.freeReport ?? buildFreeReport({ firstName, profile });

    if (stored) {
      await markFreeReportViewed(token).catch(() => {});
    }

    // Check store-linked reference OR optional `?ref=chk_...` query param (always verified live with Bachs).
    const url = new URL(req.url);
    const queryRefRaw = (url.searchParams.get("ref") ?? "").trim();
    const queryRef = isValidReference(queryRefRaw) ? queryRefRaw : "";

    const lead = await getLeadByEmail(email).catch(() => null);
    // Paid access comes only from this report's own unlock, never from a purchase found by the
    // report's email: that email is typed into the assessment and is not verified.
    const storeRef = stored?.unlockedReference || "";
    const candidateRef = storeRef || queryRef;
    const fromQueryOnly = !storeRef && Boolean(queryRef);

    let fullReport = null;
    let unlocked = false;
    let unlockedReference: string | null = null;

    if (candidateRef) {
      const { receipts, grants } = await entitlementsFor([candidateRef]);
      const verifiedReceipt = receipts[0];
      // A saved unlock only counts when that payment is really for this report: the payment is bound
      // to this report, or was made with this report's email. Reports wrongly unlocked by another
      // person's payment before Dec 13 2026 stay locked without changing any stored record.
      const receiptEmailMatches = Boolean(verifiedReceipt?.email) && verifiedReceipt?.email?.toLowerCase() === email;
      const emailMatches = fromQueryOnly
        ? receiptEmailMatches
        : receiptEmailMatches || (await getReportTokenForPurchase(candidateRef).catch(() => null)) === token;

      if (grants.length > 0 && verifiedReceipt && emailMatches) {
        unlocked = true;
        unlockedReference = verifiedReceipt.reference;
        fullReport =
          stored?.fullReport ??
          buildPremiumReport({
            profile,
            pathwaySlug,
            calculator,
            grants,
            references: receipts.map((r) => r.reference),
          });
        if (stored && !stored.fullReport) {
          await attachFullReportToToken(token, verifiedReceipt.reference, fullReport).catch(() => {});
        }
        await recordAnalyticsEvent({
          name: "full_report_accessed",
          leadId: stored?.leadId ?? lead?.id,
          email,
          reference: verifiedReceipt.reference,
          country: profile.preferredCountry || profile.interestedCountries?.[0] || "",
        }).catch(() => {});
      }
    }

    const deliveryStatus = stored?.emailDeliveryStatus ?? lead?.emailDeliveryStatus ?? null;
    const rawDeliveryError = stored?.emailDeliveryError ?? lead?.emailDeliveryError ?? null;

    return NextResponse.json(
      {
        token,
        firstName,
        email,
        profile,
        pathwaySlug,
        freeReport,
        unlocked,
        unlockedReference,
        fullReport,
        emailEnabled: !isEmailDisabled(),
        emailDeliveryStatus: deliveryStatus,
        emailDeliveryError: sanitizeEmailErrorForUser(deliveryStatus, rawDeliveryError),
        createdAt,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return handleError(err);
  }
}
