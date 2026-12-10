"use client";

import type { PremiumReport } from "./report-types";
import { countryName } from "@/data/countries";
import { EDUCATION_LABEL, occupationLabel, resultLabel } from "./eligibility";
import { getCommunity } from "@/data/rcip";
import { languageLabel } from "./language";
import { KIND_LABEL } from "./costs";
import { formatDate } from "./utils";

/** jsPDF's built-in fonts can't render ₦, so the PDF uses "NGN". */
function ngn(n: number) {
  return `NGN ${Math.round(n).toLocaleString("en-NG")}`;
}

const NAVY: [number, number, number] = [10, 22, 40];
const MUTED: [number, number, number] = [91, 107, 133];
const GREEN: [number, number, number] = [14, 138, 90];
const LINE: [number, number, number] = [227, 231, 238];

export async function downloadReportPdf(report: PremiumReport) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 48;
  const CW = W - M * 2;
  let y = M;

  const ensure = (h: number) => {
    if (y + h > H - M) {
      doc.addPage();
      y = M;
    }
  };
  const text = (s: string, opts: { size?: number; bold?: boolean; color?: [number, number, number]; indent?: number; gap?: number } = {}) => {
    const size = opts.size ?? 10;
    doc.setFont("helvetica", opts.bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...(opts.color ?? NAVY));
    const lines = doc.splitTextToSize(s, CW - (opts.indent ?? 0)) as string[];
    const lh = size * 1.4;
    for (const l of lines) {
      ensure(lh);
      doc.text(l, M + (opts.indent ?? 0), y + size);
      y += lh;
    }
    y += opts.gap ?? 0;
  };
  const heading = (s: string) => {
    ensure(40);
    y += 10;
    text(s, { size: 14, bold: true, gap: 4 });
    doc.setDrawColor(...LINE);
    doc.line(M, y, W - M, y);
    y += 10;
  };
  const bullet = (s: string, color: [number, number, number] = NAVY) => text(`•  ${s}`, { indent: 6, color });
  const row = (left: string, right: string, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(10);
    const lines = doc.splitTextToSize(left, CW - 130) as string[];
    const h = lines.length * 14;
    ensure(h);
    doc.setTextColor(...NAVY);
    doc.text(lines, M, y + 10);
    doc.text(right, W - M, y + 10, { align: "right" });
    y += h + 2;
  };

  // Cover
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, W, 110, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("JapaPlan migration report", M, 58);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Generated ${formatDate(report.generatedAt)}  ·  ${countryName(report.destination)}`, M, 82);
  y = 140;

  const p = report.profile;
  heading("Your profile");
  const prof: [string, string][] = [
    ["Name", p.fullName || "—"],
    ["Age", p.age != null ? String(p.age) : "—"],
    ["Nationality / residence", `${p.nationality || "—"} / ${p.residence || "—"}`],
    ["Highest education", p.education ? EDUCATION_LABEL[p.education] : "—"],
    ["Occupation", occupationLabel(p)],
    ["Work experience", p.experienceYears != null ? `${p.experienceYears} year(s)` : "—"],
    ["Marital status / family moving", `${p.maritalStatus || "—"} / ${p.dependants}`],
    ["Language", languageLabel(p)],
    ["Budget", p.budgetNgn != null ? ngn(p.budgetNgn) : "—"],
    ["Preferred destination", countryName(p.preferredCountry)],
    ["Target", `Within ${p.targetMonths} months`],
  ];
  if (report.rcip && p.rcip) {
    prof.push(["Preferred rural community", getCommunity(p.rcip.community)?.name ?? "Not chosen"]);
    if (p.rcip.settlementFundsNgn != null) prof.push(["Settlement funds available", ngn(p.rcip.settlementFundsNgn)]);
  }
  for (const [k, v] of prof) row(k, v);

  if (report.eligibility) {
    const e = report.eligibility;
    heading("Eligibility assessment");
    text(e.summary, { gap: 6 });
    for (const a of e.assessments) {
      ensure(60);
      y += 4;
      text(`${a.name} (${countryName(a.country)}) — ${resultLabel(a)}`, { bold: true, size: 11, color: e.recommended.includes(a.pathwaySlug) ? GREEN : NAVY });
      for (const c of a.checks) bullet(`${c.factor}: ${c.outcome.replace("-", " ")} — ${c.detail}`, MUTED);
      if (a.points) {
        text(`Indicative points: ${a.points.total} (pass mark ${a.points.passMark})`, { bold: true, size: 9, indent: 6 });
        for (const l of a.points.lines) bullet(`${l.factor}: ${l.points}/${l.max}${l.note ? ` — ${l.note}` : ""}`, MUTED);
      }
      if (a.verdict) for (const r of a.verdict.reasons) bullet(r);
      if (a.actions.length) {
        text("What to do next", { bold: true, size: 9, indent: 6 });
        for (const act of a.actions) bullet(act);
      }
    }
  }

  if (report.rcip) {
    const r = report.rcip;
    heading("Rural Community Immigration Program");
    text(`Preliminary result: ${r.verdict.label}`, { bold: true, size: 11, gap: 2 });
    for (const x of r.verdict.reasons) bullet(x);
    y += 4;
    text("Transition from the pilot", { bold: true, size: 10 });
    for (const x of r.transition.body) bullet(x, MUTED);
    text(r.verificationNote, { size: 9, color: MUTED, gap: 6 });
    text("Requirement gap analysis", { bold: true, size: 12, gap: 2 });
    for (const g of r.gaps) {
      ensure(50);
      text(`${g.title} — ${g.outcome.replace("-", " ")}`, { bold: true, size: 10 });
      text(g.detail, { size: 9, indent: 6 });
      for (const x of g.prepare) bullet(x, MUTED);
      text(`Official: ${g.source.url}`, { size: 8, color: MUTED, indent: 6, gap: 4 });
    }
    text("Community selection report", { bold: true, size: 12, gap: 2 });
    for (const c of r.communities) {
      ensure(30);
      text(`${c.name}, ${c.province}${c.preferred ? " (your choice)" : c.sameProvince ? " (same province)" : ""} — ${c.statusLabel}`, { bold: true, size: 10 });
      if (c.toCheck.length) text(`To check: ${c.toCheck.join("; ")}.`, { size: 9, color: MUTED, indent: 6 });
    }
  }

  if (report.budget) {
    const b = report.budget;
    heading("Estimated migration costs");
    text(`${b.pathwayName} · ${b.applicants} person(s) · rates: CAD ${b.rates.CAD}, GBP ${b.rates.GBP}, AUD ${b.rates.AUD} (naira per unit)`, { color: MUTED, size: 9, gap: 6 });
    for (const kind of ["official", "estimate", "variable"] as const) {
      const items = b.lines.filter((l) => l.kind === kind && !l.isHeldFunds);
      if (!items.length) continue;
      text(KIND_LABEL[kind], { bold: true, size: 11, gap: 2 });
      for (const l of items) row(`${l.label}${l.unverified && !l.edited ? " (amount not verified — counted as 0)" : l.status === "needs-verification" ? " (requires verification)" : ""}`, ngn(l.amountNgn));
      y += 4;
    }
    const held = b.lines.find((l) => l.isHeldFunds);
    row("Money you'll spend", ngn(b.totals.spend), true);
    if (held) row("Proof of funds to hold", ngn(held.amountNgn), true);
    row("Total you need access to", ngn(b.totals.grand), true);
    if (b.budgetNgn != null) row("Your budget", ngn(b.budgetNgn));
    if (b.shortfallNgn > 0) row(`Monthly savings to close the gap in ${b.monthsToTarget} months`, ngn(b.monthlySavingsNgn), true);
    y += 4;
    for (const n of b.notes) bullet(n, MUTED);
  }

  if (report.roadmap) {
    const r = report.roadmap;
    heading("Personalised roadmap and timeline");
    text(`${r.pathwayName}: ${formatDate(r.startDate)} → ${formatDate(r.targetDate)} (planning estimate)`, { color: MUTED, size: 9, gap: 6 });
    r.stages.forEach((s, i) => {
      ensure(40);
      text(`${i + 1}. ${s.title}  (${formatDate(s.start)} – ${formatDate(s.end)})`, { bold: true, size: 11 });
      for (const t of s.tasks) {
        bullet(`${t.personal ? "[For you] " : ""}${t.title}`);
        if (t.links?.length) text(t.links.map((l) => l.url).join("  "), { size: 7, color: MUTED, indent: 14 });
      }
      y += 4;
    });
    heading("Document checklist");
    for (const d of r.documents) bullet(`[  ]  ${d}`);
  }

  heading("Official sources");
  for (const s of report.sources) text(`${s.label}: ${s.url}`, { size: 9, color: MUTED });

  heading("Disclaimer");
  text(report.disclaimer, { size: 9, color: MUTED, gap: 4 });
  text(`Immigration data: ${report.dataset.basis} Compiled ${formatDate(report.dataset.compiledOn)}.`, { size: 9, color: MUTED });

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(`JapaPlan · Educational planning tool, not immigration advice · Page ${i} of ${pages}`, M, H - 24);
  }
  doc.save(`japaplan-report-${report.generatedAt.slice(0, 10)}.pdf`);
}
