import "server-only";

import { jsPDF } from "jspdf";
import type { FreeReport } from "@/lib/report-types";
import { pdfSafe } from "./report-pdf";

const NAVY: [number, number, number] = [11, 31, 42];
const MUTED: [number, number, number] = [92, 107, 122];
const GREEN: [number, number, number] = [15, 118, 86];
const LINE: [number, number, number] = [223, 229, 236];

function ngn(n: number): string {
  if (!Number.isFinite(n)) return "NGN 0";
  return `NGN ${Math.round(n).toLocaleString("en-US")}`;
}

export function freePdfFilenameFor(report: FreeReport): string {
  const isoDate =
    typeof report.generatedAt === "string" && /^\d{4}-\d{2}-\d{2}/.test(report.generatedAt)
      ? report.generatedAt.slice(0, 10)
      : new Date().toISOString().slice(0, 10);
  return `japaplan-free-migration-report-${isoDate}.pdf`;
}

/**
 * Builds the Free Migration Report PDF. It is built only from the stored free report, which holds
 * none of the paid report's content, so it can never leak premium data.
 */
export function buildFreeReportPdfBuffer(report: FreeReport): { buffer: Buffer; filename: string } {
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 46;
  const CW = W - M * 2;
  let y = M;

  const ensure = (needed: number) => {
    if (y + needed > H - 48) {
      doc.addPage();
      y = 56;
    }
  };

  const text = (raw: unknown, opts: { size?: number; bold?: boolean; color?: [number, number, number]; indent?: number; gap?: number } = {}) => {
    const s = pdfSafe(raw);
    if (!s) return;
    const size = opts.size ?? 9.5;
    const indent = opts.indent ?? 0;
    doc.setFont("helvetica", opts.bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...(opts.color ?? NAVY));
    const lines = doc.splitTextToSize(s, CW - indent) as string[];
    const lh = size * 1.42;
    for (const line of lines) {
      ensure(lh + 2);
      doc.text(line, M + indent, y + size);
      y += lh;
    }
    y += opts.gap ?? 0;
  };

  const heading = (title: string) => {
    ensure(46);
    y += 10;
    doc.setFillColor(...GREEN);
    doc.rect(M, y + 3, 4, 14, "F");
    text(title, { size: 13, bold: true, indent: 12 });
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.75);
    doc.line(M, y + 2, W - M, y + 2);
    y += 10;
  };

  const bullet = (raw: unknown) => {
    const s = pdfSafe(raw);
    if (!s) return;
    ensure(16);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.2);
    doc.setTextColor(...GREEN);
    doc.text("-", M + 8, y + 9.2);
    text(s, { size: 9.2, indent: 18, gap: 1.5 });
  };

  // Cover
  text("JapaPlan", { size: 11, bold: true, color: GREEN });
  text("Free Migration Report", { size: 22, bold: true, gap: 4 });
  text(`Prepared for ${report.firstName || "you"} on ${String(report.generatedAt).slice(0, 10)}`, { color: MUTED, gap: 6 });

  if (report.profileSummary.length) {
    heading("Your profile");
    for (const row of report.profileSummary) bullet(`${row.label}: ${row.value}`);
  }

  heading("Overall outlook");
  text(report.broadEligibility.label, { bold: true, size: 11, gap: 2 });
  text(report.broadEligibility.explanation, { gap: 4 });

  if (report.qualificationSummary) {
    const q = report.qualificationSummary;
    heading("Your qualification");
    text(q.highestQualification, { bold: true, gap: 2 });
    text(q.relevanceSummary, { gap: 2 });
    text(q.recognitionNote, { gap: 2 });
    if (q.needsClarification && q.clarificationMessage) text(q.clarificationMessage, { color: MUTED });
  }

  if (report.countriesWorthExploring.length) {
    heading("Countries worth exploring");
    for (const c of report.countriesWorthExploring) {
      text(`${c.countryName}: ${c.matchLabel}`, { bold: true });
      text(c.summary, { gap: 4 });
    }
  }

  if (report.possibleOptions.length) {
    heading("Possible options");
    for (const o of report.possibleOptions) {
      text(`${o.pathwayName} (${o.countryName}): ${o.matchLabel}`, { bold: true });
      text(o.overview);
      text(`Job offer: ${o.jobOfferNeeded}`, { color: MUTED, gap: 4 });
    }
  }

  heading("Estimated cost range");
  text(`${ngn(report.costRange.lowNgn)} to ${ngn(report.costRange.highNgn)}`, { bold: true, size: 11, gap: 2 });
  const p = report.costRange.primary;
  if (p) {
    bullet(`Closest option: ${p.pathwayName} (${p.householdLabel})`);
    bullet(`Moving costs: ${ngn(p.expensesNgn)}`);
    if (p.fundsStatus === "known") bullet(`Proof of funds: ${ngn(p.proofOfFundsNgn)}`);
    bullet(`Savings target: ${ngn(p.targetNgn)}`);
  }
  text(report.costRange.note, { color: MUTED, gap: 4 });

  const au = report.australiaSkilled;
  if (au) {
    heading("Australia skilled migration");
    if (au.occupationTitle) bullet(`Occupation: ${au.occupationTitle}${au.occupationLists.length ? ` (${au.occupationLists.join(", ")})` : ""}`);
    bullet(`English: ${au.englishLabel}`);
    bullet(
      `Estimated points: ${au.points.base} (190: ${au.points.with190}, 491: ${au.points.with491}); pass mark ${au.points.passMark}${au.points.incomplete ? " - some answers missing" : ""}`,
    );
    if (au.suitable.length) bullet(`Visas that may suit: subclass ${au.suitable.join(", ")}`);
    text(`Rules checked on ${au.checkedOn}.`, { color: MUTED, gap: 4 });
  }

  if (report.nextSteps.length) {
    heading("Next steps");
    for (const s of report.nextSteps) bullet(s);
  }

  heading("In the Full Migration Report");
  text(
    `${report.lockedPreview.countriesCompared} countries compared, ${report.lockedPreview.pathwaysAnalysed} pathways analysed, ${report.lockedPreview.documentItemsCount} document checklist items and a ${report.lockedPreview.roadmapStagesCount}-stage roadmap. Unlock it once for NGN 3,000 at japaplan.xyz.`,
    { gap: 4 },
  );

  y += 6;
  text(report.disclaimer, { size: 8, color: MUTED });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(`JapaPlan Free Migration Report - page ${i} of ${pageCount}`, W / 2, H - 24, { align: "center" });
  }

  return { buffer: Buffer.from(doc.output("arraybuffer")), filename: freePdfFilenameFor(report) };
}
