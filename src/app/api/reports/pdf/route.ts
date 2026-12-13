import { NextResponse } from "next/server";
import { z } from "zod";
import { calculatorSchema, profileSchema, referenceList } from "@/lib/validation";
import { REPORT_TOKEN_RE } from "@/lib/server/report-token";
import { resolvePaidReport } from "@/lib/server/paid-report";
import { buildPremiumReport } from "@/lib/server/report-builder";
import { buildReportPdfBuffer } from "@/lib/server/report-pdf";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";

export const runtime = "nodejs";
export const maxDuration = 30;

const bodySchema = z.object({
  references: referenceList.min(1),
  // Accepted for older clients but ignored: the PDF is always built from the saved answers.
  profile: profileSchema.optional(),
  pathwaySlug: z.string().max(80).optional(),
  calculator: calculatorSchema.nullable().optional(),
  reportToken: z.string().regex(REPORT_TOKEN_RE).optional(),
  disposition: z.enum(["attachment", "inline"]).optional().default("attachment"),
});

/**
 * Generates and streams a verified Full Migration Report PDF for local-device report views
 * (/reports/[id]) after re-verifying the payment references server-side.
 */
export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "report-pdf-post"), 20)) {
    return json({ error: "Too many download requests. Please wait a minute and try again." }, 429);
  }

  const parsed = bodySchema.safeParse(await readJson(req));
  if (!parsed.success) {
    return json({ error: "Invalid request.", issues: parsed.error.issues.slice(0, 3) }, 400);
  }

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

    const { buffer, filename } = buildReportPdfBuffer(report, {
      firstName: report.profile.fullName || undefined,
      reference: receipts[0].reference,
    });

    if (buffer.length < 500 || buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
      console.error("[reports/pdf] Generated PDF failed integrity check", { bytes: buffer.length });
      return json({ error: "We couldn't prepare your PDF right now. Please try again shortly." }, 500);
    }

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${parsed.data.disposition}; filename="${filename}"`,
        "Content-Length": String(buffer.length),
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[reports/pdf] Failed to generate PDF", err);
    return handleError(err);
  }
}
