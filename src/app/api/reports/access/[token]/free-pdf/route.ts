import { NextResponse } from "next/server";
import { buildFreeReport } from "@/lib/server/free-report-builder";
import { buildFreeReportPdfBuffer } from "@/lib/server/free-report-pdf";
import { isValidReportToken, verifyStatelessReportToken } from "@/lib/server/report-token";
import { getStoredReport } from "@/lib/server/store";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json } from "@/lib/server/http";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * Streams the Free Migration Report as a PDF. It contains only the free report, so it needs no
 * payment; the full report PDF stays on the payment-verified /pdf route.
 */
export async function GET(req: Request, context: { params: Promise<{ token: string }> }) {
  if (!rateLimit(clientKey(req, "report-free-pdf"), 30)) {
    return json({ error: "Too many download requests. Please wait a minute and try again." }, 429);
  }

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

    const freeReport =
      stored?.freeReport ?? buildFreeReport({ firstName: stateless!.firstName, profile: stateless!.profile });
    const { buffer, filename } = buildFreeReportPdfBuffer(freeReport);

    if (buffer.length < 500 || buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
      console.error("[reports/free-pdf] Generated PDF failed integrity check", { bytes: buffer.length });
      return json({ error: "We couldn't prepare your PDF right now. Please try again shortly." }, 500);
    }

    const disposition = new URL(req.url).searchParams.get("disposition") === "inline" ? "inline" : "attachment";
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${disposition}; filename="${filename}"`,
        "Content-Length": String(buffer.length),
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[reports/access/free-pdf] Failed to generate PDF", err);
    return handleError(err);
  }
}
