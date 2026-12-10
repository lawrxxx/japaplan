"use client";

import type { PremiumReport } from "./report-types";
import { countryName } from "@/data/countries";
import { EDUCATION_LABEL, GERMAN_LABEL, occupationLabel, resultLabel } from "./eligibility";
import { getCommunity } from "@/data/rcip";
import { languageLabel } from "./language";
import { KIND_LABEL } from "./costs";
import { formatDate } from "./utils";

/** jsPDF's built-in fonts cannot render ₦, so the PDF uses "NGN". */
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
  const bullet = (s: string, color: [number, number, number] = NAVY) => text(`*  ${s}`, { indent: 6, color });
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
  doc.text("JapaPlan Full Migration Report", M, 58);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Prepared ${formatDate(report.generatedAt)}  |  Main focus: ${countryName(report.destination)}`, M, 82);
  y = 140;

  const p = report.profile;
  heading("1. Your migration profile");
  const countriesList = p.interestedCountries?.length
    ? p.interestedCountries.map((c) => countryName(c)).join(", ")
    : countryName(report.destination);
  const prof: [string, string][] = [
    ["Name", p.fullName || "Not given"],
    ["Countries of interest", countriesList],
    ["Age", p.age != null ? `${p.age} years` : "Not given"],
    ["Highest qualification", p.education ? EDUCATION_LABEL[p.education] : "Not given"],
    ...(p.qualificationDetails?.exactTitle?.trim() ? [["Qualification title", p.qualificationDetails.exactTitle.trim()] as [string, string]] : []),
    ...(p.qualificationDetails?.fieldOfStudy?.trim() ? [["Field of study", p.qualificationDetails.fieldOfStudy.trim()] as [string, string]] : []),
    ...(report.qualificationAndLicensing?.regulatedProfession.applies
      ? [
          ["Regulated profession", report.qualificationAndLicensing.regulatedProfession.professionLabel] as [string, string],
          ["Current registration", report.qualificationAndLicensing.regulatedProfession.currentRegistrationSummary] as [string, string],
        ]
      : []),
    ["Work field", occupationLabel(p)],
    ["Work experience", p.experienceYears != null ? `${p.experienceYears} year(s)` : "Not given"],
    ["Marital status / family moving", `${p.maritalStatus || "Not given"} / ${p.dependants}`],
    ["English test", languageLabel(p)],
    ...(p.germanLevel && p.germanLevel !== "none" ? [["German level", GERMAN_LABEL[p.germanLevel]] as [string, string]] : []),
    ["Available budget", p.budgetNgn != null ? ngn(p.budgetNgn) : "Not given"],
    ["Target timeline", `Within ${p.targetMonths} months`],
  ];
  if (report.rcip && p.rcip) {
    prof.push(["Preferred rural community", getCommunity(p.rcip.community)?.name ?? "Not chosen"]);
    if (p.rcip.settlementFundsNgn != null) prof.push(["Living funds available", ngn(p.rcip.settlementFundsNgn)]);
  }
  for (const [k, v] of prof) row(k, v);

  if (report.qualificationAndLicensing) {
    const q = report.qualificationAndLicensing;
    heading("Qualification recognition & professional licensing");
    if (q.needsClarification && q.clarificationMessage) text(q.clarificationMessage, { bold: true, size: 9, gap: 4 });
    text(q.academicOverview, { size: 9, gap: 4 });
    for (const ca of q.credentialAssessments) {
      bullet(`${ca.countryName} (${ca.authority}): ${ca.summary}`, MUTED);
    }
    if (q.regulatedProfession.applies) {
      y += 4;
      text(`Regulated profession: ${q.regulatedProfession.professionLabel} (${q.regulatedProfession.currentRegistrationSummary})`, { bold: true, size: 10, gap: 2 });
      bullet(`Immigration eligibility: ${q.regulatedProfession.fourPillars.immigrationEligibility}`, MUTED);
      bullet(`Professional recognition: ${q.regulatedProfession.fourPillars.professionalRecognition}`, MUTED);
      bullet(`Professional registration: ${q.regulatedProfession.fourPillars.professionalRegistration}`, MUTED);
      bullet(`Permission to practise: ${q.regulatedProfession.fourPillars.permissionToPractise}`, MUTED);
      for (const reg of q.regulatedProfession.countryRegulators) {
        bullet(`${reg.countryName} regulator (${reg.body}): ${reg.note}`, MUTED);
      }
    }
  }

  if (report.eligibility) {
    const e = report.eligibility;
    if (e.recommendedCountries?.length) {
      heading("2. Recommended countries");
      for (const c of e.recommendedCountries) {
        ensure(36);
        text(`${c.countryName} (${c.matchLabel})`, { bold: true, size: 11, color: c.matchLabel === "Strong match" ? GREEN : NAVY });
        text(c.reason, { size: 9, color: MUTED, indent: 6, gap: 4 });
      }
    }

    heading("3. Possible migration pathways & 4. Requirements");
    text(e.summary, { gap: 6 });
    for (const a of e.assessments) {
      ensure(60);
      y += 4;
      text(`${a.name} (${countryName(a.country)}): ${resultLabel(a)}`, { bold: true, size: 11, color: e.recommended.includes(a.pathwaySlug) ? GREEN : NAVY });
      if (a.reason) text(a.reason, { size: 9, indent: 6, gap: 2 });
      for (const c of a.checks) bullet(`${c.factor} (${c.outcome.replace("-", " ")}): ${c.detail}`, MUTED);
      if (a.points) {
        text(`Estimated points: ${a.points.total} (pass mark ${a.points.passMark})`, { bold: true, size: 9, indent: 6 });
        for (const l of a.points.lines) bullet(`${l.factor}: ${l.points}/${l.max}${l.note ? ` (${l.note})` : ""}`, MUTED);
      }
      if (a.verdict) for (const r of a.verdict.reasons) bullet(r);
      if (a.actions.length) {
        text("Preparation steps", { bold: true, size: 9, indent: 6 });
        for (const act of a.actions) bullet(act);
      }
    }
  }

  if (report.rcip) {
    const r = report.rcip;
    heading("Canada Rural Community Immigration Program (RCIP)");
    text(`Preliminary result: ${r.verdict.label}`, { bold: true, size: 11, gap: 2 });
    for (const x of r.verdict.reasons) bullet(x);
    y += 4;
    text("Transition from the pilot", { bold: true, size: 10 });
    for (const x of r.transition.body) bullet(x, MUTED);
    text(r.note, { size: 9, color: MUTED, gap: 6 });
    text("Requirement breakdown", { bold: true, size: 12, gap: 2 });
    for (const g of r.gaps) {
      ensure(50);
      text(`${g.title} (${g.outcome.replace("-", " ")})`, { bold: true, size: 10 });
      text(g.detail, { size: 9, indent: 6 });
      for (const x of g.prepare) bullet(x, MUTED);
      text(`Official: ${g.source.url}`, { size: 8, color: MUTED, indent: 6, gap: 4 });
    }
    text("Participating communities", { bold: true, size: 12, gap: 2 });
    for (const c of r.communities) {
      ensure(30);
      text(`${c.name}, ${c.province}${c.preferred ? " (your choice)" : c.sameProvince ? " (same province)" : ""}: ${c.statusLabel}`, { bold: true, size: 10 });
      if (c.toCheck.length) text(`To check: ${c.toCheck.join(", ")}.`, { size: 9, color: MUTED, indent: 6 });
    }
  }

  if (report.budget) {
    const b = report.budget;
    heading("5. Estimated migration costs");
    text(
      `${b.pathwayName} | ${b.applicants} person(s) | Planning rates (NGN): CAD ${b.rates.CAD}, GBP ${b.rates.GBP}, AUD ${b.rates.AUD}, NZD ${b.rates.NZD ?? 920}, EUR ${b.rates.EUR ?? 1700}`,
      { color: MUTED, size: 9, gap: 6 },
    );
    for (const kind of ["official", "estimate", "variable"] as const) {
      const items = b.lines.filter((l) => l.kind === kind && !l.isHeldFunds);
      if (!items.length) continue;
      text(KIND_LABEL[kind], { bold: true, size: 11, gap: 2 });
      for (const l of items) {
        row(l.label, l.unverified && !l.edited ? "Confirm on official site" : ngn(l.amountNgn));
      }
      y += 4;
    }
    const held = b.lines.find((l) => l.isHeldFunds);
    row("Money you actually pay", ngn(b.totals.spend), true);
    if (held) {
      row(
        "Money you show as proof of funds (stays yours)",
        held.unverified && !held.edited ? "Confirm on official site" : ngn(held.amountNgn),
        true,
      );
    }
    row("Total you need access to", ngn(b.totals.grand), true);
    if (b.budgetNgn != null) row("Your budget", ngn(b.budgetNgn));
    if (b.shortfallNgn > 0) row(`Monthly savings target (${b.monthsToTarget} months)`, ngn(b.monthlySavingsNgn), true);
    y += 4;
    for (const n of b.notes) bullet(n, MUTED);
  }

  if (report.roadmap) {
    const r = report.roadmap;
    heading("6. Documents to prepare");
    if (report.documentChecklist) {
      const dc = report.documentChecklist;
      if (dc.available.length) {
        text("Reported as available", { bold: true, size: 10, gap: 2 });
        for (const d of dc.available) bullet(`[x] ${d.item}${d.note ? ` (${d.note})` : ""}`);
      }
      if (dc.toObtain.length) {
        text("Documents to obtain", { bold: true, size: 10, gap: 2 });
        for (const d of dc.toObtain) bullet(`[ ] ${d.item}${d.note ? ` (${d.note})` : ""}`);
      }
      if (dc.requiresVerification.length) {
        text("Documents requiring verification", { bold: true, size: 10, gap: 2 });
        for (const d of dc.requiresVerification) bullet(`[?] ${d.item}${d.note ? ` (${d.note})` : ""}`);
      }
      if (dc.nigeriaPreparation.length) {
        y += 4;
        text("Nigeria-specific preparation", { bold: true, size: 10, gap: 2 });
        for (const np of dc.nigeriaPreparation) bullet(`${np.title} (${np.appliesWhen}): ${np.guidance}`, MUTED);
      }
    } else {
      for (const d of r.documents) bullet(`[  ]  ${d}`);
    }

    if (report.familyAnalysis) {
      heading("Family and dependant migration analysis");
      text(report.familyAnalysis.summary, { size: 9, gap: 4 });
      for (const cr of report.familyAnalysis.countryRules) {
        bullet(`${cr.countryName}: ${cr.partnerRecognition} ${cr.spouseWorkRights}`, MUTED);
      }
      for (const note of report.familyAnalysis.custodyAndConsentNotes) bullet(note, MUTED);
    }

    heading("7. Your personalised migration plan");
    text(r.timelineDisclaimer || `${r.pathwayName}: planning sequence (${formatDate(r.startDate)} to ${formatDate(r.targetDate)})`, { color: MUTED, size: 9, gap: 6 });
    r.stages.forEach((s, i) => {
      ensure(40);
      text(`${i + 1}. ${s.title} (${formatDate(s.start)} to ${formatDate(s.end)})`, { bold: true, size: 11 });
      for (const t of s.tasks) {
        bullet(`${t.personal ? "[Priority for you] " : ""}${t.title}`);
        if (t.links?.length) text(t.links.map((l) => l.url).join("  "), { size: 7, color: MUTED, indent: 14 });
      }
      y += 4;
    });
  }

  if (report.settlementAndRisks) {
    const sr = report.settlementAndRisks;
    heading("Permanent residence, post-arrival settlement and refusal risks");
    if (sr.priorHistoryAlert) text(sr.priorHistoryAlert, { bold: true, size: 9, gap: 4 });
    text(`Long-term progression: ${sr.prProgressionNote}`, { size: 9, gap: 4 });
    text(`Post-arrival essentials (${sr.primaryCountry.countryName})`, { bold: true, size: 10, gap: 2 });
    for (const task of sr.primaryCountry.firstWeekTasks) bullet(task, MUTED);
    bullet(`PR and citizenship: ${sr.primaryCountry.prAndCitizenshipPath}`, MUTED);
    y += 4;
    text("Common refusal risks and licensed advice", { bold: true, size: 10, gap: 2 });
    for (const rt of sr.refusalTopics) bullet(`${rt.title}: ${rt.practicalCaution}`, MUTED);
  }

  heading("8. Next steps and official resources");
  for (const s of report.sources) text(`${s.label}: ${s.url}`, { size: 9, color: MUTED });

  heading("Important note");
  text(report.disclaimer, { size: 9, color: MUTED, gap: 4 });
  text(`${report.dataset.basis} Last reviewed ${formatDate(report.dataset.compiledOn)}.`, { size: 9, color: MUTED });

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(`JapaPlan | Planning information only, not official immigration advice | Page ${i} of ${pages}`, M, H - 24);
  }
  doc.save(`japaplan-full-report-${report.generatedAt.slice(0, 10)}.pdf`);
}
