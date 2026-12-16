import "server-only";

import { jsPDF } from "jspdf";
import type { PremiumReport } from "@/lib/report-types";
import { countryName } from "@/data/countries";
import { EDUCATION_LABEL, GERMAN_LABEL, occupationLabel, resultLabel } from "@/lib/eligibility";
import { getCommunity } from "@/data/rcip";
import { languageLabel } from "@/lib/language";
import { describeHousehold, KIND_LABEL, NECESSITY_LABEL, normaliseTotals } from "@/lib/costs";
import { formatDate } from "@/lib/utils";
import { PROGRAM_STATUS_LABEL } from "@/data/pathways";

const NAVY: [number, number, number] = [11, 31, 42];
const NAVY_MID: [number, number, number] = [30, 58, 76];
const MUTED: [number, number, number] = [92, 107, 122];
const GREEN: [number, number, number] = [15, 118, 86];
const ACCENT: [number, number, number] = [194, 89, 34];
const LINE: [number, number, number] = [223, 229, 236];
const SURFACE: [number, number, number] = [247, 248, 250];
const GREEN_BG: [number, number, number] = [237, 247, 243];
const WARN_BG: [number, number, number] = [254, 246, 235];
const LINK_BLUE: [number, number, number] = [18, 92, 148];

/**
 * jsPDF's built-in Helvetica font uses WinAnsi encoding and cannot render the Naira sign
 * or arbitrary non-Latin1 Unicode glyphs. Normalise every string cleanly so nothing
 * garbles or crashes rendering in production.
 */
export function pdfSafe(raw: unknown): string {
  if (raw == null) return "";
  return String(raw)
    .replace(/\u20A6/g, "NGN ")
    .replace(/\u20AC/g, "EUR ")
    .replace(/\u00A3/g, "GBP ")
    .replace(/\u00D7/g, "x")
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2013\u2014]/g, " - ")
    .replace(/\u2026/g, "...")
    .replace(/[\u00B7\u2022]/g, " | ")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA1-\xFF]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function ngn(n: number): string {
  if (!Number.isFinite(n)) return "NGN 0";
  return `NGN ${Math.round(n).toLocaleString("en-US")}`;
}

export function pdfFilenameFor(report: PremiumReport): string {
  const isoDate =
    typeof report.generatedAt === "string" && /^\d{4}-\d{2}-\d{2}/.test(report.generatedAt)
      ? report.generatedAt.slice(0, 10)
      : new Date().toISOString().slice(0, 10);
  return `japaplan-full-migration-report-${isoDate}.pdf`;
}

export interface GeneratedPdfResult {
  buffer: Buffer;
  filename: string;
  pageCount: number;
}

export function buildReportPdfBuffer(
  report: PremiumReport,
  meta?: { firstName?: string; reference?: string },
): GeneratedPdfResult {
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 46;
  const TOP_Y = 56;
  const BOTTOM_LIMIT = H - 48;
  const CW = W - M * 2;
  let y = M;

  const ensure = (needed: number) => {
    if (y + needed > BOTTOM_LIMIT) {
      doc.addPage();
      y = TOP_Y;
    }
  };

  const text = (
    raw: unknown,
    opts: {
      size?: number;
      bold?: boolean;
      color?: [number, number, number];
      indent?: number;
      gap?: number;
      maxWidth?: number;
    } = {},
  ) => {
    const s = pdfSafe(raw);
    if (!s) return;
    const size = opts.size ?? 9.5;
    const indent = opts.indent ?? 0;
    const maxW = opts.maxWidth ?? CW - indent;
    doc.setFont("helvetica", opts.bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...(opts.color ?? NAVY));
    const lines = doc.splitTextToSize(s, Math.max(40, maxW)) as string[];
    const lh = size * 1.42;
    for (const line of lines) {
      ensure(lh + 2);
      doc.text(line, M + indent, y + size);
      y += lh;
    }
    y += opts.gap ?? 0;
  };

  const linkLine = (label: string, url: string, opts: { indent?: number; size?: number; gap?: number } = {}) => {
    const cleanUrl = pdfSafe(url);
    const cleanLabel = pdfSafe(label) || cleanUrl;
    if (!cleanUrl) return;
    const size = opts.size ?? 8.5;
    const indent = opts.indent ?? 0;
    const maxW = CW - indent;
    const lh = size * 1.4;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(size);
    doc.setTextColor(...NAVY);
    const labelLines = doc.splitTextToSize(cleanLabel, maxW) as string[];
    doc.setFont("helvetica", "normal");
    doc.setFontSize(size - 0.5);
    const urlLines = doc.splitTextToSize(cleanUrl, maxW) as string[];

    ensure((labelLines.length + urlLines.length) * lh + 4);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(size);
    doc.setTextColor(...NAVY);
    for (const l of labelLines) {
      doc.text(l, M + indent, y + size);
      y += lh;
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(size - 0.5);
    doc.setTextColor(...LINK_BLUE);
    const urlStartY = y;
    for (const l of urlLines) {
      doc.text(l, M + indent, y + (size - 0.5));
      y += lh;
    }
    if (/^https?:\/\//i.test(cleanUrl)) {
      doc.link(M + indent, urlStartY, maxW, Math.max(lh, y - urlStartY), { url: cleanUrl });
    }
    y += opts.gap ?? 4;
  };

  let sectionNum = 0;
  const heading = (title: string, numbered = true) => {
    ensure(46);
    y += 10;
    const label = numbered ? `${++sectionNum}. ${pdfSafe(title)}` : pdfSafe(title);
    doc.setFillColor(...GREEN);
    doc.rect(M, y + 3, 4, 14, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...NAVY);
    const lines = doc.splitTextToSize(label, CW - 12) as string[];
    for (const l of lines) {
      doc.text(l, M + 12, y + 14);
      y += 17;
    }
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.75);
    doc.line(M, y + 2, W - M, y + 2);
    y += 10;
  };

  const subheading = (title: string, badge?: string, color: [number, number, number] = NAVY) => {
    ensure(28);
    y += 4;
    const cleanTitle = pdfSafe(title);
    const cleanBadge = pdfSafe(badge);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...color);
    const leftW = cleanBadge ? CW - 125 : CW;
    const lines = doc.splitTextToSize(cleanTitle, leftW) as string[];
    const startY = y;
    for (const l of lines) {
      doc.text(l, M, y + 10.5);
      y += 14.5;
    }
    if (cleanBadge) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(...color);
      doc.text(cleanBadge, W - M, startY + 10, { align: "right" });
    }
    y += 2;
  };

  const bullet = (raw: unknown, color: [number, number, number] = NAVY, indent = 8) => {
    const s = pdfSafe(raw);
    if (!s) return;
    const size = 9.2;
    const lh = size * 1.42;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(size);
    const lines = doc.splitTextToSize(s, CW - indent - 10) as string[];
    ensure(lh + 2);
    doc.setTextColor(...GREEN);
    doc.text("-", M + indent, y + size);
    doc.setTextColor(...color);
    for (const line of lines) {
      ensure(lh + 2);
      doc.text(line, M + indent + 10, y + size);
      y += lh;
    }
    y += 1.5;
  };

  const callout = (title: string, body: string, bg: [number, number, number] = SURFACE) => {
    const cleanTitle = pdfSafe(title);
    const cleanBody = pdfSafe(body);
    if (!cleanTitle && !cleanBody) return;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    const tLines = cleanTitle ? (doc.splitTextToSize(cleanTitle, CW - 24) as string[]) : [];
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    const bLines = cleanBody ? (doc.splitTextToSize(cleanBody, CW - 24) as string[]) : [];
    const boxH = 16 + tLines.length * 13 + (bLines.length ? bLines.length * 12.8 + 3 : 0);
    ensure(boxH + 6);
    doc.setFillColor(...bg);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.5);
    doc.roundedRect(M, y, CW, boxH, 5, 5, "FD");
    let cy = y + 10;
    if (tLines.length) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(...NAVY);
      for (const l of tLines) {
        doc.text(l, M + 12, cy + 9);
        cy += 13;
      }
      cy += 3;
    }
    if (bLines.length) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...NAVY_MID);
      for (const l of bLines) {
        doc.text(l, M + 12, cy + 8.5);
        cy += 12.8;
      }
    }
    y += boxH + 8;
  };

  const kvRow = (
    leftRaw: unknown,
    rightRaw: unknown,
    opts: { bold?: boolean; shade?: boolean; highlight?: boolean; rightWidth?: number } = {},
  ) => {
    const left = pdfSafe(leftRaw);
    const right = pdfSafe(rightRaw);
    const rightW = opts.rightWidth ?? 175;
    const leftW = CW - rightW - 18;
    const size = 9.2;
    const lh = 13.2;

    doc.setFont("helvetica", opts.bold ? "bold" : "normal");
    doc.setFontSize(size);
    const leftLines = doc.splitTextToSize(left || "-", leftW) as string[];
    const rightLines = doc.splitTextToSize(right || "-", rightW) as string[];
    const lineCount = Math.max(leftLines.length, rightLines.length);
    const rowH = lineCount * lh + 8;

    ensure(rowH + 2);
    if (opts.highlight) {
      doc.setFillColor(...GREEN_BG);
      doc.rect(M, y, CW, rowH, "F");
    } else if (opts.shade) {
      doc.setFillColor(...SURFACE);
      doc.rect(M, y, CW, rowH, "F");
    }

    doc.setFont("helvetica", opts.bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...(opts.highlight ? GREEN : NAVY));
    leftLines.forEach((l, i) => {
      doc.text(l, M + 8, y + 13 + i * lh);
    });
    rightLines.forEach((l, i) => {
      doc.text(l, W - M - 8, y + 13 + i * lh, { align: "right" });
    });

    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.4);
    doc.line(M, y + rowH, W - M, y + rowH);
    y += rowH;
  };

  // ==================== COVER HEADER ====================
  const p = report.profile;
  const displayName = pdfSafe(meta?.firstName || p?.fullName || "");
  const primaryFocus = report.destination ? countryName(report.destination) : "Five destination countries";
  const verifiedRef = pdfSafe(meta?.reference || report.references?.[0] || "");
  const generatedLabel = formatDate(report.generatedAt);

  doc.setFillColor(...NAVY);
  doc.rect(0, 0, W, 134, "F");
  doc.setFillColor(...GREEN);
  doc.rect(0, 134, W, 4, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(148, 224, 194);
  doc.text("JAPAPLAN  |  FULL MIGRATION REPORT", M, 38);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(255, 255, 255);
  doc.text(displayName ? `Migration Plan for ${displayName}` : "Your Full Migration Report", M, 68);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(216, 226, 236);
  doc.text(
    pdfSafe(`Prepared: ${generatedLabel}  |  Primary focus: ${primaryFocus}`),
    M,
    92,
  );
  if (verifiedRef) {
    doc.setFontSize(8.5);
    doc.setTextColor(176, 194, 210);
    doc.text(pdfSafe(`Verified purchase reference: ${verifiedRef}  |  https://japaplan.xyz`), M, 110);
  } else {
    doc.setFontSize(8.5);
    doc.setTextColor(176, 194, 210);
    doc.text("https://japaplan.xyz", M, 110);
  }
  y = 156;

  callout(
    "How to use this document",
    "This report brings together your migration profile, five-country comparison, pathway requirements, estimated relocation budget in Naira, document checklist, migration roadmap and official government links. Immigration fees and policies change often, so always confirm final details on the official portals listed inside.",
    SURFACE,
  );

  // ==================== 1. MIGRATION PROFILE ====================
  heading("Your migration profile");
  const countriesList = p?.interestedCountries?.length
    ? p.interestedCountries.map((c) => countryName(c)).join(", ")
    : primaryFocus;

  const sub = p?.languageSubScores;
  const subParts = [
    sub?.listening ? `L ${sub.listening}` : null,
    sub?.reading ? `R ${sub.reading}` : null,
    sub?.writing ? `W ${sub.writing}` : null,
    sub?.speaking ? `S ${sub.speaking}` : null,
  ].filter(Boolean);
  const langSummary = subParts.length ? `${languageLabel(p)} (${subParts.join(", ")})` : languageLabel(p);

  const profRows: [string, string][] = [
    ["Name", p?.fullName || displayName || "Not given"],
    ["Countries of interest", countriesList],
    ["Age", p?.age != null ? `${p.age} years` : "Not given"],
    ["Highest qualification", p?.education ? EDUCATION_LABEL[p.education] ?? p.education : "Not given"],
  ];

  if (p?.qualificationDetails?.exactTitle?.trim()) {
    profRows.push(["Exact qualification title", p.qualificationDetails.exactTitle.trim()]);
  }
  if (p?.qualificationDetails?.fieldOfStudy?.trim()) {
    profRows.push(["Field of study", p.qualificationDetails.fieldOfStudy.trim()]);
  }
  if (p?.qualificationDetails?.awardingInstitution?.trim()) {
    const instParts = [
      p.qualificationDetails.awardingInstitution.trim(),
      p.qualificationDetails.countryObtained?.trim(),
      p.qualificationDetails.yearCompleted ? String(p.qualificationDetails.yearCompleted) : null,
    ].filter(Boolean);
    profRows.push(["Awarding institution", instParts.join(", ")]);
  }
  if (report.qualificationAndLicensing?.regulatedProfession?.applies) {
    profRows.push(["Regulated profession", report.qualificationAndLicensing.regulatedProfession.professionLabel]);
    profRows.push([
      "Current registration",
      report.qualificationAndLicensing.regulatedProfession.currentRegistrationSummary,
    ]);
  }
  profRows.push(
    ["Work field", occupationLabel(p)],
    ["Work experience", p?.experienceYears != null ? `${p.experienceYears} year(s)` : "Not given"],
    ["Marital status / dependants", `${p?.maritalStatus || "Not given"} / ${p?.dependants ?? 0} dependant(s)`],
    ["English language test", langSummary],
  );
  if (p?.germanLevel && p.germanLevel !== "none") {
    profRows.push(["German level", GERMAN_LABEL[p.germanLevel] ?? p.germanLevel]);
  }
  profRows.push(
    ["Available budget", p?.budgetNgn != null ? ngn(p.budgetNgn) : "Not given"],
    ["Target timeline", p?.targetMonths ? `Within ${p.targetMonths} months` : "Flexible"],
  );
  if (report.rcip && p?.rcip) {
    profRows.push(["Preferred RCIP community", getCommunity(p.rcip.community)?.name ?? "Not chosen"]);
    if (p.rcip.settlementFundsNgn != null) {
      profRows.push(["Living funds available", ngn(p.rcip.settlementFundsNgn)]);
    }
  }
  profRows.forEach(([k, v], i) => kvRow(k, v, { shade: i % 2 === 1, rightWidth: 250 }));
  y += 6;

  // ==================== 2. QUALIFICATION & LICENSING ====================
  if (report.qualificationAndLicensing) {
    const q = report.qualificationAndLicensing;
    heading("Qualification recognition & professional licensing");
    if (q.needsClarification && q.clarificationMessage) {
      callout("Clarification recommended", q.clarificationMessage, WARN_BG);
    }
    text(q.academicOverview, { size: 9.3, gap: 6 });

    if (q.credentialAssessments?.length) {
      text("Credential assessment authorities by destination", { bold: true, size: 10, gap: 3 });
      for (const ca of q.credentialAssessments) {
        bullet(`${ca.countryName} (${ca.authority}): ${ca.summary}`, NAVY_MID);
      }
      y += 4;
    }

    if (q.regulatedProfession?.applies) {
      const rp = q.regulatedProfession;
      callout(
        `Regulated profession: ${rp.professionLabel}`,
        `Current registration: ${rp.currentRegistrationSummary}. Visa approval and legal permission to practise are separate processes. Always complete the destination regulator's licensing steps before working in a regulated role.`,
        WARN_BG,
      );
      bullet(`Immigration eligibility: ${rp.fourPillars.immigrationEligibility}`, NAVY);
      bullet(`Professional recognition: ${rp.fourPillars.professionalRecognition}`, NAVY);
      bullet(`Professional registration: ${rp.fourPillars.professionalRegistration}`, NAVY);
      bullet(`Permission to practise: ${rp.fourPillars.permissionToPractise}`, NAVY);
      if (rp.countryRegulators?.length) {
        y += 4;
        text("Destination regulators to contact", { bold: true, size: 10, gap: 3 });
        for (const reg of rp.countryRegulators) {
          bullet(`${reg.countryName} (${reg.body}): ${reg.note}`, NAVY_MID);
        }
      }
    }
  }

  // ==================== 3. RECOMMENDED COUNTRIES ====================
  if (report.eligibility?.recommendedCountries?.length) {
    heading("Five-country comparison & recommendations");
    for (const c of report.eligibility.recommendedCountries) {
      ensure(54);
      const isStrong = c.matchLabel === "Strong match" || c.broadLabel === "Potentially suitable";
      subheading(c.countryName, c.matchLabel, isStrong ? GREEN : NAVY);
      const metaParts = [
        c.topPathwayName ? `Lead route: ${c.topPathwayName}` : null,
        c.broadCostMinNgn && c.broadCostMaxNgn
          ? `Broad cost range: ${ngn(c.broadCostMinNgn)} to ${ngn(c.broadCostMaxNgn)}`
          : null,
      ].filter(Boolean);
      if (metaParts.length) {
        text(metaParts.join("  |  "), { size: 8.8, bold: true, color: NAVY_MID, indent: 6, gap: 2 });
      }
      text(c.reason, { size: 9, color: MUTED, indent: 6, gap: 6 });
    }
  }

  // ==================== 4. PATHWAYS & ELIGIBILITY ====================
  if (report.eligibility) {
    const e = report.eligibility;
    heading("Detailed pathway comparisons & eligibility checks");
    text(e.summary, { gap: 6 });

    for (const a of e.assessments ?? []) {
      ensure(72);
      const isRec = e.recommended?.includes(a.pathwaySlug);
      const statusTag = a.programStatus ? PROGRAM_STATUS_LABEL[a.programStatus] : "";
      const titleLine = `${a.name} (${countryName(a.country)})`;
      subheading(titleLine, resultLabel(a), isRec ? GREEN : NAVY);

      if (statusTag || a.programStatusNote) {
        text(
          `Program status: ${statusTag}${a.programStatusNote ? ` - ${a.programStatusNote}` : ""}`,
          { size: 8.5, bold: true, color: a.programStatus === "open" ? GREEN : ACCENT, indent: 6, gap: 2 },
        );
      }
      if (a.reason) text(a.reason, { size: 9, color: NAVY_MID, indent: 6, gap: 3 });
      if (a.summary) text(a.summary, { size: 8.8, color: MUTED, indent: 6, gap: 3 });

      for (const c of a.checks ?? []) {
        bullet(`${c.factor} [${c.outcome.replace(/-/g, " ")}]: ${c.detail}`, NAVY_MID, 10);
      }

      if (a.points) {
        y += 2;
        text(`Estimated points: ${a.points.total} (reference pass mark ${a.points.passMark})`, {
          bold: true,
          size: 9,
          indent: 10,
          gap: 2,
        });
        for (const l of a.points.lines ?? []) {
          bullet(`${l.factor}: ${l.points}/${l.max}${l.note ? ` (${l.note})` : ""}`, MUTED, 14);
        }
      }

      if (a.languageSummary) bullet(`Language: ${a.languageSummary}`, MUTED, 10);
      if (a.financialSummary) bullet(`Financial: ${a.financialSummary}`, MUTED, 10);
      if (a.permanentResidencePath) bullet(`Long-term PR path: ${a.permanentResidencePath}`, MUTED, 10);

      if (a.verdict?.reasons?.length) {
        for (const vr of a.verdict.reasons) bullet(vr, NAVY, 10);
      }
      if (a.limitations?.length) {
        for (const lim of a.limitations.slice(0, 3)) bullet(`Watch out: ${lim}`, ACCENT, 10);
      }
      if (a.actions?.length) {
        text("What to prepare next", { bold: true, size: 8.8, indent: 10, gap: 1 });
        for (const act of a.actions) bullet(act, NAVY, 14);
      }
      y += 6;
    }

    // ==================== 5. ELIGIBILITY GAPS ====================
    if (e.eligibilityGaps?.length) {
      heading("Key eligibility gaps to close");
      text(
        "These are the specific requirements across your lead pathways that still need work or official confirmation before you apply.",
        { size: 9, color: MUTED, gap: 6 },
      );
      for (const gap of e.eligibilityGaps) {
        ensure(42);
        subheading(`${gap.factor} (${gap.pathwayName})`, gap.statusLabel, ACCENT);
        text(gap.recommendation, { size: 9, indent: 6, gap: 2 });
        if (gap.evidenceNeeded) {
          text(`Evidence to prepare: ${gap.evidenceNeeded}`, { size: 8.5, color: MUTED, indent: 6, gap: 4 });
        }
      }
    }
  }

  // ==================== RCIP (WHEN APPLICABLE) ====================
  if (report.rcip) {
    const r = report.rcip;
    heading("Canada Rural Community Immigration Program (RCIP)");
    text(`Preliminary result: ${r.verdict.label}`, { bold: true, size: 10.5, gap: 3 });
    for (const x of r.verdict.reasons ?? []) bullet(x);
    y += 4;
    if (r.transition?.body?.length) {
      text("Transition from the pilot", { bold: true, size: 9.8, gap: 2 });
      for (const x of r.transition.body) bullet(x, MUTED);
    }
    text(r.note, { size: 8.8, color: MUTED, gap: 6 });

    text("Requirement breakdown", { bold: true, size: 10.5, gap: 3 });
    for (const g of r.gaps ?? []) {
      ensure(48);
      subheading(g.title, g.outcome.replace(/-/g, " "), NAVY);
      text(g.detail, { size: 9, indent: 6, gap: 2 });
      for (const x of g.prepare ?? []) bullet(x, MUTED, 10);
      if (g.source?.url) linkLine(g.source.label || "Official source", g.source.url, { indent: 10, size: 8, gap: 4 });
    }

    if (r.communities?.length) {
      text("Participating communities", { bold: true, size: 10.5, gap: 3 });
      for (const c of r.communities) {
        ensure(30);
        const flag = c.preferred ? " (your choice)" : c.sameProvince ? " (same province)" : "";
        text(`${c.name}, ${c.province}${flag}: ${c.statusLabel}`, { bold: true, size: 9.5, gap: 1 });
        if (c.toCheck?.length) text(`To check: ${c.toCheck.join(", ")}.`, { size: 8.8, color: MUTED, indent: 6, gap: 3 });
      }
    }
  }

  // ==================== AUSTRALIA SKILLED MIGRATION (WHEN APPLICABLE) ====================
  if (report.auSkilled) {
    const a = report.auSkilled;
    heading("Australia skilled migration");
    text(`Rules checked with Home Affairs on ${a.checkedOn}. Preliminary only: this does not guarantee a skills assessment, invitation, nomination or visa.`, { size: 8.8, color: MUTED, gap: 4 });
    if (a.occupation) {
      text(`${a.occupation.title} (ANZSCO ${a.occupation.anzsco})`, { bold: true, size: 10.5, gap: 2 });
      bullet(`Lists: ${a.occupation.lists.join(", ")}`);
      bullet(`Listed for subclasses: ${a.occupation.visas.join(", ")}`);
      bullet(`Assessing authority: ${a.occupation.authorities.map((x) => x.name).join(" or ")}`);
    } else text("Occupation not chosen yet, so the occupation lists were not checked.", { size: 9, gap: 3 });
    if (a.regulation) {
      text("Registration and skills assessment are separate steps", { bold: true, size: 9.8, gap: 2 });
      for (const x of a.regulation.howItWorks) bullet(x, MUTED);
    }
    y += 4;
    text("Estimated points", { bold: true, size: 10.5, gap: 3 });
    a.points.lines.forEach((l, i) => kvRow(l.factor, String(l.points), { shade: i % 2 === 1, rightWidth: 60 }));
    text(`Total: ${a.points.base} (189), ${a.points.with190} with state nomination (190), ${a.points.with491} with regional nomination (491). Pass mark ${a.points.passMark}.`, { bold: true, size: 9.5, gap: 6 });

    text("Visa by visa", { bold: true, size: 10.5, gap: 3 });
    for (const v of a.visas) {
      ensure(48);
      subheading(v.name, v.statusLabel, NAVY);
      for (const x of v.blockers) bullet(x, NAVY, 10);
      for (const x of v.todo) bullet(x, MUTED, 10);
      text(`Visa charge: AUD ${v.chargeAud.toLocaleString()} (about ${ngn(v.chargeNgn)}) for you; AUD ${v.householdChargeAud.toLocaleString()} (about ${ngn(v.householdChargeNgn)}) for your household.`, { size: 8.8, indent: 6, gap: 2 });
      linkLine(v.source.label, v.source.url, { indent: 10, size: 8, gap: 4 });
    }
    text(a.rateNote, { size: 8.5, color: MUTED, gap: 6 });

    if (a.missing.length) {
      text("Missing requirements", { bold: true, size: 10.5, gap: 3 });
      for (const x of a.missing) bullet(x);
    }
    text("Next steps", { bold: true, size: 10.5, gap: 3 });
    a.nextSteps.forEach((x, i) => bullet(`${i + 1}. ${x.title}`));
    y += 4;
    text("State and territory nomination agencies", { bold: true, size: 10.5, gap: 3 });
    for (const st of a.states) linkLine(`${st.name}${st.preferred ? " (your choice)" : ""}`, st.url, { indent: 6, size: 8.5, gap: 2 });
    y += 4;
    text(`Announced changes (not part of the rules above; page updated ${a.announced.pageUpdated})`, { bold: true, size: 10.5, gap: 3 });
    for (const x of a.announced.points) bullet(x, MUTED);
    linkLine(a.announced.source.label, a.announced.source.url, { indent: 6, size: 8, gap: 6 });
  }

  // ==================== 6. COST BREAKDOWN ====================
  if (report.budget) {
    const b = report.budget;
    heading("Estimated relocation costs & savings plan");
    const who = b.household ? describeHousehold(b.household) : `${b.applicants} person(s)`;
    const rateLine = `${b.pathwayName} | For ${who} | Planning exchange rates (dated ${b.rates.updatedAt}, NGN): CAD ${b.rates.CAD}, GBP ${b.rates.GBP}, AUD ${b.rates.AUD}, NZD ${b.rates.NZD ?? 920}, EUR ${b.rates.EUR ?? 1700}`;
    text(rateLine, { color: MUTED, size: 8.6, gap: 6 });

    for (const kind of ["official", "estimate", "variable"] as const) {
      const items = (b.lines ?? []).filter((l) => l.kind === kind && !l.isHeldFunds);
      if (!items.length) continue;
      ensure(32);
      text(KIND_LABEL[kind], { bold: true, size: 10, color: NAVY, gap: 3 });
      items.forEach((l, i) => {
        const val = l.unverified && !l.edited ? "Requires confirmation" : ngn(l.amountNgn);
        const tag = l.necessity && l.necessity !== "mandatory" ? ` [${NECESSITY_LABEL[l.necessity]}]` : "";
        const label = `${l.label}${tag}${l.basis ? ` (${l.basis})` : l.note ? ` (${l.note})` : ""}`;
        kvRow(label, val, { shade: i % 2 === 1, rightWidth: 145 });
      });
      y += 6;
    }

    const bt = normaliseTotals(b.totals);
    const held = (b.lines ?? []).find((l) => l.isHeldFunds);
    kvRow("1. Estimated expenses (money you spend)", ngn(bt.spend), { bold: true, shade: true, rightWidth: 145 });
    kvRow(
      "2. Required proof of funds (money you show; it stays yours)",
      held ? (bt.held > 0 ? ngn(bt.held) : "Requires confirmation") : "Not required for this route",
      { bold: true, rightWidth: 145 },
    );
    if (bt.overlap > 0) {
      kvRow("Less: arrival costs paid from the money you show (counted once)", `- ${ngn(bt.overlap)}`, { rightWidth: 145 });
    }
    kvRow("3. Total financial preparation target", ngn(bt.target), { bold: true, highlight: true, rightWidth: 145 });
    if (bt.unconfirmedCount > 0) {
      text(`${bt.unconfirmedCount} item(s) still need confirming and are not in these totals.`, { size: 8.3, color: MUTED, gap: 3 });
    }
    if (b.budgetNgn != null) {
      kvRow("Your stated available budget", ngn(b.budgetNgn), { rightWidth: 145 });
    }
    if (b.shortfallNgn > 0) {
      kvRow("Estimated funding gap", ngn(b.shortfallNgn), { bold: true, rightWidth: 145 });
      kvRow(`Monthly savings target (${b.monthsToTarget} months)`, ngn(b.monthlySavingsNgn), {
        bold: true,
        highlight: true,
        rightWidth: 145,
      });
    }
    y += 6;
    if (b.rateSourceNote) text(b.rateSourceNote, { size: 8.3, color: MUTED, gap: 3 });
    for (const note of b.notes ?? []) bullet(note, MUTED);
  }

  // ==================== 7. DOCUMENTS & NIGERIA PREP ====================
  if (report.documentChecklist || report.roadmap?.documents?.length) {
    heading("Personalised document checklist & Nigeria preparation");
    if (report.documentChecklist) {
      const dc = report.documentChecklist;
      if (dc.available?.length) {
        text("Documents you reported as ready", { bold: true, size: 9.8, color: GREEN, gap: 2 });
        for (const d of dc.available) bullet(`[Ready] ${d.item}${d.note ? ` (${d.note})` : ""}`);
        y += 3;
      }
      if (dc.toObtain?.length) {
        text("Documents to obtain next", { bold: true, size: 9.8, color: NAVY, gap: 2 });
        for (const d of dc.toObtain) bullet(`[To obtain] ${d.item}${d.note ? ` (${d.note})` : ""}`);
        y += 3;
      }
      if (dc.requiresVerification?.length) {
        text("Documents needing official verification or assessment", { bold: true, size: 9.8, color: ACCENT, gap: 2 });
        for (const d of dc.requiresVerification) bullet(`[Confirm] ${d.item}${d.note ? ` (${d.note})` : ""}`);
        y += 3;
      }
      if (dc.nigeriaPreparation?.length) {
        y += 3;
        text("Nigeria-specific document preparation", { bold: true, size: 10, color: NAVY, gap: 3 });
        for (const np of dc.nigeriaPreparation) {
          ensure(30);
          bullet(`${np.title} (${np.appliesWhen}): ${np.guidance}`, NAVY_MID);
        }
      }
    } else if (report.roadmap?.documents?.length) {
      for (const d of report.roadmap.documents) bullet(`[ ] ${d}`);
    }
  }

  // ==================== 8. FAMILY MIGRATION (WHEN APPLICABLE) ====================
  if (report.familyAnalysis?.applies) {
    heading("Family & dependant migration considerations");
    text(report.familyAnalysis.summary, { size: 9.2, gap: 5 });
    for (const cr of report.familyAnalysis.countryRules ?? []) {
      ensure(42);
      text(cr.countryName, { bold: true, size: 9.8, color: NAVY, gap: 1 });
      bullet(`Partner recognition: ${cr.partnerRecognition}`, NAVY_MID, 10);
      bullet(`Spouse work rights: ${cr.spouseWorkRights}`, NAVY_MID, 10);
      if (cr.dependantChildren) bullet(`Dependant children: ${cr.dependantChildren}`, MUTED, 10);
      if (cr.financialImpact) bullet(`Financial impact: ${cr.financialImpact}`, MUTED, 10);
      y += 2;
    }
    if (report.familyAnalysis.custodyAndConsentNotes?.length) {
      text("Custody and consent reminders", { bold: true, size: 9.5, gap: 2 });
      for (const note of report.familyAnalysis.custodyAndConsentNotes) bullet(note, MUTED);
    }
  }

  // ==================== 9. MIGRATION ROADMAP ====================
  if (report.roadmap) {
    const r = report.roadmap;
    heading("Personalised migration roadmap");
    text(
      r.timelineDisclaimer || `${r.pathwayName}: planning sequence (${formatDate(r.startDate)} to ${formatDate(r.targetDate)})`,
      { color: MUTED, size: 8.8, gap: 6 },
    );
    (r.stages ?? []).forEach((s, i) => {
      ensure(46);
      subheading(`Stage ${i + 1}: ${s.title}`, `${formatDate(s.start)} to ${formatDate(s.end)}`, NAVY);
      for (const t of s.tasks ?? []) {
        bullet(`${t.personal ? "[Priority] " : ""}${t.title}`, t.personal ? NAVY : NAVY_MID, 8);
        if (t.links?.length) {
          for (const lk of t.links) {
            linkLine(lk.label || lk.url, lk.url, { indent: 20, size: 7.8, gap: 2 });
          }
        }
      }
      y += 4;
    });
  }

  // ==================== 10. SETTLEMENT, PR & REFUSAL RISKS ====================
  if (report.settlementAndRisks) {
    const sr = report.settlementAndRisks;
    heading("Permanent residence, post-arrival settlement & refusal risks");
    if (sr.priorHistoryAlert) {
      callout("Prior immigration history note", sr.priorHistoryAlert, WARN_BG);
    }
    text(sr.prProgressionNote, { size: 9.2, gap: 6 });

    if (sr.statusLadder?.length) {
      text("How immigration status progresses", { bold: true, size: 9.8, gap: 2 });
      for (const st of sr.statusLadder) {
        bullet(`${st.stage}: ${st.whatItMeans} ${st.typicalRightsAndLimits}`, NAVY_MID);
      }
      y += 4;
    }

    if (sr.primaryCountry) {
      text(`Post-arrival essentials (${sr.primaryCountry.countryName})`, { bold: true, size: 9.8, gap: 2 });
      for (const task of sr.primaryCountry.firstWeekTasks ?? []) bullet(task, NAVY_MID);
      if (sr.primaryCountry.taxAndSocialId) bullet(`Tax and ID: ${sr.primaryCountry.taxAndSocialId}`, MUTED);
      if (sr.primaryCountry.healthcareAndInsurance) bullet(`Healthcare: ${sr.primaryCountry.healthcareAndInsurance}`, MUTED);
      if (sr.primaryCountry.employerChangeRules) bullet(`Changing employers: ${sr.primaryCountry.employerChangeRules}`, MUTED);
      if (sr.primaryCountry.prAndCitizenshipPath) bullet(`PR and citizenship: ${sr.primaryCountry.prAndCitizenshipPath}`, NAVY);
      y += 4;
    }

    if (sr.refusalTopics?.length) {
      text("Common refusal risks to avoid", { bold: true, size: 9.8, gap: 2 });
      for (const rt of sr.refusalTopics) {
        bullet(`${rt.title}: ${rt.practicalCaution}`, NAVY_MID);
      }
      y += 4;
    }

    if (sr.licensedAdvisers?.length) {
      text("Official licensed immigration adviser registries", { bold: true, size: 9.8, gap: 3 });
      for (const adv of sr.licensedAdvisers) {
        linkLine(`${adv.country}: ${adv.body}`, adv.url, { indent: 8, size: 8.2, gap: 3 });
      }
    }
  }

  // ==================== 11. OFFICIAL RESOURCES ====================
  if (report.sources?.length) {
    heading("Official government & regulatory links");
    for (const s of report.sources) {
      linkLine(s.label, s.url, { indent: 4, size: 8.4, gap: 3 });
    }
  }

  // ==================== DISCLAIMER ====================
  heading("Important disclaimer", false);
  text(report.disclaimer, { size: 8.8, color: MUTED, gap: 4 });
  if (report.dataset) {
    text(
      `${report.dataset.basis} Information last reviewed on ${formatDate(report.dataset.compiledOn)}.`,
      { size: 8.5, color: MUTED },
    );
  }

  // ==================== RUNNING HEADERS & FOOTERS ====================
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    if (i > 1) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.8);
      doc.setTextColor(...MUTED);
      doc.text("JAPAPLAN FULL MIGRATION REPORT", M, 28);
      doc.setFont("helvetica", "normal");
      doc.text(pdfSafe(primaryFocus), W - M, 28, { align: "right" });
      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.5);
      doc.line(M, 34, W - M, 34);
    }

    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.5);
    doc.line(M, H - 36, W - M, H - 36);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(...MUTED);
    doc.text("JapaPlan  |  Planning information only, not legal immigration advice", M, H - 22);
    doc.text(`Page ${i} of ${pageCount}`, W - M, H - 22, { align: "right" });
  }

  const arrayBuffer = doc.output("arraybuffer");
  const buffer = Buffer.from(arrayBuffer);

  return {
    buffer,
    filename: pdfFilenameFor(report),
    pageCount,
  };
}
