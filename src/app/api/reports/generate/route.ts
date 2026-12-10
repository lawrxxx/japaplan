import { z } from "zod";
import { calculatorSchema, profileSchema, referenceList } from "@/lib/validation";
import { entitlementsFor } from "@/lib/server/entitlements";
import { buildPremiumReport } from "@/lib/server/report-builder";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";
import { attachFullReportToToken, getStoredReport, recordAnalyticsEvent } from "@/lib/server/store";
import { REPORT_TOKEN_RE } from "@/lib/server/report-token";
import type { CalculatorState, MigrationProfile } from "@/lib/types";

export const runtime = "nodejs";

const body = z.object({
  references: referenceList.min(1),
  profile: profileSchema,
  pathwaySlug: z.string().max(80).optional().default(""),
  calculator: calculatorSchema.nullable().optional().default(null),
  reportToken: z.string().regex(REPORT_TOKEN_RE).optional(),
});

/**
 * Premium content is generated here, on the server, only after every reference is
 * re-verified with Bachs (or read-only legacy verification for pre-migration purchases).
 * The browser never decides what is unlocked.
 */
export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "report"), 15)) return json({ error: "Too many attempts. Please wait a minute." }, 429);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: "Invalid request.", issues: parsed.error.issues.slice(0, 3) }, 400);
  try {
    const { receipts, grants } = await entitlementsFor(parsed.data.references);
    if (!grants.length) return json({ error: "No verified purchase found for these references." }, 402);
    const report = buildPremiumReport({
      profile: parsed.data.profile as MigrationProfile,
      pathwaySlug: parsed.data.pathwaySlug,
      calculator: parsed.data.calculator as CalculatorState | null,
      grants,
      references: receipts.map((r) => r.reference),
    });
    if (parsed.data.reportToken && receipts[0]) {
      const targetReport = await getStoredReport(parsed.data.reportToken).catch(() => null);
      const buyerEmail = receipts[0].email?.trim().toLowerCase();
      const ownerMatches = !buyerEmail || !targetReport || targetReport.email.toLowerCase() === buyerEmail;
      if (targetReport && ownerMatches) {
        await attachFullReportToToken(parsed.data.reportToken, receipts[0].reference, report).catch((err) =>
          console.error("[reports/generate] Failed to attach full report", err),
        );
      }
    }
    await recordAnalyticsEvent({
      name: "full_report_accessed",
      email: receipts[0]?.email,
      reference: receipts[0]?.reference,
      country: (parsed.data.profile as MigrationProfile).preferredCountry || "",
    }).catch(() => {});
    return json({ report, receipts, grants });
  } catch (err) {
    return handleError(err);
  }
}
