import { NextResponse } from "next/server";
import { entitlementsFor, isValidReference } from "@/lib/server/entitlements";
import { buildPremiumReport } from "@/lib/server/report-builder";
import { buildReportPdfBuffer } from "@/lib/server/report-pdf";
import { isValidReportToken, verifyStatelessReportToken } from "@/lib/server/report-token";
import {
  attachFullReportToToken,
  getReportTokenForPurchase,
  getStoredReport,
} from "@/lib/server/store";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json } from "@/lib/server/http";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * Generates and streams the verified Full Migration Report as an application/pdf file.
 * Access is strictly enforced on the server: unpaid, pending, failed or expired purchases
 * receive HTTP 402 and never receive paid report data.
 */
export async function GET(req: Request, context: { params: Promise<{ token: string }> }) {
  if (!rateLimit(clientKey(req, "report-pdf"), 30)) {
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

    const firstName = stored?.firstName ?? stateless!.firstName;
    const email = (stored?.email ?? stateless!.email).toLowerCase();
    const profile = stored?.profile ?? stateless!.profile;
    const pathwaySlug = stored?.pathwaySlug ?? stateless!.pathwaySlug;
    const calculator = stored?.calculator ?? null;

    const url = new URL(req.url);
    const queryRefRaw = (url.searchParams.get("ref") ?? "").trim();
    const queryRef = isValidReference(queryRefRaw) ? queryRefRaw : "";
    const disposition = url.searchParams.get("disposition") === "inline" ? "inline" : "attachment";

    // Paid access comes only from this report's own unlock, never from a purchase found by the
    // report's email: that email is typed into the assessment and is not verified.
    const storeRef = stored?.unlockedReference || "";
    const candidateRef = storeRef || queryRef;
    const fromQueryOnly = !storeRef && Boolean(queryRef);

    if (!candidateRef) {
      return json({ error: "A verified Full Migration Report purchase is required to download this PDF." }, 402);
    }

    const { receipts, grants } = await entitlementsFor([candidateRef]);
    const verifiedReceipt = receipts[0];
    // A saved unlock only counts when that payment is really for this report: the payment is bound
    // to this report, or was made with this report's email. Reports wrongly unlocked by another
    // person's payment before Dec 13 2026 stay locked without changing any stored record.
    const receiptEmailMatches = Boolean(verifiedReceipt?.email) && verifiedReceipt?.email?.toLowerCase() === email;
    const emailMatches = fromQueryOnly
      ? receiptEmailMatches
      : receiptEmailMatches || (await getReportTokenForPurchase(candidateRef).catch(() => null)) === token;

    if (!grants.length || !verifiedReceipt || !emailMatches) {
      return json({ error: "We could not verify a paid Full Migration Report for this link." }, 402);
    }

    const fullReport =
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

    const { buffer, filename } = buildReportPdfBuffer(fullReport, {
      firstName,
      reference: verifiedReceipt.reference,
    });

    if (buffer.length < 500 || buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
      console.error("[reports/pdf] Generated PDF failed integrity check", { bytes: buffer.length });
      return json({ error: "We couldn't prepare your PDF right now. Please try again shortly." }, 500);
    }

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
    console.error("[reports/access/pdf] Failed to generate PDF", err);
    return handleError(err);
  }
}
