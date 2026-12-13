import { z } from "zod";
import { calculatorSchema, profileSchema, referenceList } from "@/lib/validation";
import { resolvePaidReport } from "@/lib/server/paid-report";
import { buildPremiumReport } from "@/lib/server/report-builder";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";
import { attachFullReportToToken, recordAnalyticsEvent } from "@/lib/server/store";
import { REPORT_TOKEN_RE } from "@/lib/server/report-token";

export const runtime = "nodejs";

const body = z.object({
  references: referenceList.min(1),
  // Accepted for older clients but ignored: the report is always built from the saved answers.
  profile: profileSchema.optional(),
  pathwaySlug: z.string().max(80).optional(),
  calculator: calculatorSchema.nullable().optional(),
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
    const resolved = await resolvePaidReport(parsed.data.references, parsed.data.reportToken);
    if (!resolved.ok) return json({ error: resolved.error }, resolved.status);
    const { receipts, grants } = resolved;
    const report = buildPremiumReport({
      profile: resolved.profile,
      pathwaySlug: resolved.pathwaySlug,
      calculator: resolved.calculator,
      grants,
      references: receipts.map((r) => r.reference),
    });
    if (resolved.stored) {
      const unlockRef = resolved.stored.unlockedReference ?? receipts[0].reference;
      await attachFullReportToToken(resolved.token, unlockRef, report).catch((err) =>
        console.error("[reports/generate] Failed to attach full report", err),
      );
    }
    await recordAnalyticsEvent({
      name: "full_report_accessed",
      email: receipts[0]?.email,
      reference: receipts[0]?.reference,
      country: resolved.profile.preferredCountry || "",
    }).catch(() => {});
    return json({ report, receipts, grants, reportToken: resolved.token });
  } catch (err) {
    return handleError(err);
  }
}
