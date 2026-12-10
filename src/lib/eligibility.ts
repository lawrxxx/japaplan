import type {
  BroadEligibilityLabel,
  CheckOutcome,
  CountrySlug,
  DetailedCheckStatus,
  EducationLevel,
  EligibilityCheck,
  MatchLevel,
  MigrationProfile,
  Pathway,
  PathwayAssessment,
} from "./types";
import { isPathwayRecommendable, pathways, pathwayStatusOf, PROGRAM_STATUS_LABEL } from "@/data/pathways";
import { DEFAULT_RATES } from "./rates";
import { minimumOfficialNgn } from "./costs";
import { assessRcip } from "./rcip-assessment";
import {
  EDUCATION_LABEL,
  hasRegulatedProfession,
  isLegacyAmbiguousEducation,
  professionalFieldDisplay,
} from "./qualifications";

export { EDUCATION_LABEL };

export const EDUCATION_RANK: Record<EducationLevel, number> = {
  secondary: 1,
  ond: 2,
  nce: 2,
  diploma: 2,
  hnd: 2.5,
  bachelors_or_hnd_legacy: 0,
  bachelors: 3,
  mbbs: 3,
  bds: 3,
  pgd: 3.5,
  masters: 4,
  doctorate: 5,
};

export const OCCUPATION_LABEL: Record<string, string> = {
  "nursing-midwifery": "Nursing or midwifery",
  "medical-doctor": "Medical doctor",
  "allied-health": "Allied health (pharmacy, lab, physio, radiography)",
  technology: "Technology or IT",
  engineering: "Engineering",
  "finance-business": "Finance, accounting or business",
  education: "Teaching or education",
  "skilled-trades": "Skilled trades",
  student: "Student or recent graduate",
  other: "Other",
};

export function occupationLabel(p: { occupation: string; occupationTitle?: string }): string {
  return p.occupationTitle?.trim() || OCCUPATION_LABEL[p.occupation] || "Not specified";
}

export const BAND_LABEL: Record<number, string> = {
  0: "No English test taken yet",
  4.5: "Below IELTS 5.5 (or equivalent)",
  5.5: "IELTS 5.5 (or equivalent)",
  6: "IELTS 6.0 to 6.5 (or equivalent)",
  7: "IELTS 7.0 to 7.5 (or equivalent)",
  8: "IELTS 8.0 or higher (or equivalent)",
};

export const GERMAN_LABEL: Record<string, string> = {
  "": "Not specified",
  none: "No German yet",
  a1: "Beginner (A1)",
  a2: "Elementary (A2)",
  b1: "Intermediate (B1)",
  b2: "Upper intermediate or higher (B2+)",
};

/* ------------------------------------------------------------------ */
/* Points estimates based on published Canada & Australia grids.      */
/* New Zealand and Germany use preliminary rule checks instead of     */
/* reusing another country's score.                                   */
/* ------------------------------------------------------------------ */

export interface PointsLine {
  factor: string;
  points: number;
  max: number;
  note?: string;
}
export interface PointsEstimate {
  system: "canada-fsw" | "australia-skilled";
  total: number;
  passMark: number;
  lines: PointsLine[];
  sourceUrl: string;
}

export function canadaFswPoints(p: MigrationProfile): PointsEstimate {
  const age = p.age ?? 0;
  const ageTable: Record<number, number> = { 36: 11, 37: 10, 38: 9, 39: 8, 40: 7, 41: 6, 42: 5, 43: 4, 44: 3, 45: 2, 46: 1 };
  const agePts = age >= 18 && age <= 35 ? 12 : ageTable[age] ?? 0;

  // Conservative Canada FSW education estimate.
  // HND is NOT automatically given bachelor's points; MBBS/BDS are NOT automatically given
  // professional-degree bonus points; final points depend strictly on the designated ECA/MCC report.
  const eduPts: Record<EducationLevel, number> = {
    doctorate: 25,
    masters: 23,
    pgd: 21,
    bachelors: 21,
    mbbs: 21,
    bds: 21,
    hnd: 19,
    ond: 19,
    nce: 19,
    secondary: 5,
    diploma: 0,
    bachelors_or_hnd_legacy: 0,
  };
  const edu = p.education ? eduPts[p.education] : 0;
  let eduNote = "Foreign qualifications need an Educational Credential Assessment (ECA) from an IRCC-designated body.";
  if (isLegacyAmbiguousEducation(p.education)) {
    eduNote = "Clarify your exact qualification first (for example Bachelor's degree vs HND) before estimating education points.";
  } else if (p.education === "hnd") {
    eduNote = "Estimated conservatively as a 2-year post-secondary credential (19 pts). An HND is not automatically equivalent to a 4-year bachelor's degree; final points depend on your designated ECA report.";
  } else if (p.education === "mbbs" || p.education === "bds") {
    eduNote = "Estimated conservatively at standard degree level (21 pts). A medical or dental degree does not automatically receive extra points; final equivalency depends on MCC or your designated ECA body.";
  } else if (p.education === "pgd") {
    eduNote = "Estimated conservatively at 21 pts. Extra points for two or more credentials apply only if your ECA confirms both credentials.";
  }

  const yrs = p.professional?.relevantExperienceYears ?? p.experienceYears ?? 0;
  const expPts = yrs >= 6 ? 15 : yrs >= 4 ? 13 : yrs >= 2 ? 11 : yrs >= 1 ? 9 : 0;

  const band = p.languageBand;
  const langPts = band >= 8 ? 24 : band >= 7 ? 20 : band >= 6 ? 16 : 0;
  const arranged = p.hasJobOffer === "yes" ? 10 : 0;

  const lines: PointsLine[] = [
    { factor: "Language (first official language)", points: langPts, max: 28, note: "Assumes your score applies to reading, writing, listening and speaking. French can add up to 4 more points." },
    { factor: "Education", points: edu, max: 25, note: eduNote },
    { factor: "Work experience", points: expPts, max: 15 },
    { factor: "Age", points: agePts, max: 12 },
    { factor: "Arranged employment", points: arranged, max: 10, note: arranged ? "Counts only if your job offer meets IRCC rules." : "No qualifying Canadian job offer yet." },
    { factor: "Adaptability", points: 0, max: 10, note: "Not estimated here, as it depends on study, work or relatives in Canada." },
  ];
  return {
    system: "canada-fsw",
    total: lines.reduce((s, l) => s + l.points, 0),
    passMark: 67,
    lines,
    sourceUrl:
      "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/eligibility/federal-skilled-workers/six-selection-factors-federal-skilled-workers.html",
  };
}

export function australiaPoints(p: MigrationProfile): PointsEstimate {
  const age = p.age ?? 0;
  const agePts = age >= 25 && age <= 32 ? 30 : (age >= 18 && age <= 24) || (age >= 33 && age <= 39) ? 25 : age >= 40 && age <= 44 ? 15 : 0;
  const band = p.languageBand;
  const engPts = band >= 8 ? 20 : band >= 7 ? 10 : 0;
  const yrs = p.professional?.relevantExperienceYears ?? p.experienceYears ?? 0;
  const expPts = yrs >= 8 ? 15 : yrs >= 5 ? 10 : yrs >= 3 ? 5 : 0;

  // Conservative Australia Skilled qualification points.
  // HND/OND/NCE are NOT automatically given bachelor's points; MBBS/BDS are NOT given Doctorate points.
  const eduPts: Record<EducationLevel, number> = {
    doctorate: 20,
    masters: 15,
    pgd: 15,
    bachelors: 15,
    mbbs: 15,
    bds: 15,
    hnd: 10,
    ond: 10,
    nce: 10,
    secondary: 0,
    diploma: 0,
    bachelors_or_hnd_legacy: 0,
  };
  const edu = p.education ? eduPts[p.education] : 0;
  let eduNote: string | undefined;
  if (isLegacyAmbiguousEducation(p.education)) {
    eduNote = "Clarify your exact qualification first before estimating Australian qualification points.";
  } else if (p.education === "hnd" || p.education === "ond" || p.education === "nce") {
    eduNote = "Estimated at diploma level (10 pts). An HND, OND or NCE is not automatically equivalent to an Australian bachelor's degree; final level depends on your skills assessing authority.";
  } else if (p.education === "mbbs" || p.education === "bds") {
    eduNote = "Estimated at degree level (15 pts, not Doctorate). Medical and dental degrees require separate assessment by AMC or ADC.";
  }

  const single = p.maritalStatus === "single" || p.maritalStatus === "divorced" || p.maritalStatus === "widowed";
  const partnerPts = single ? 10 : 0;

  const lines: PointsLine[] = [
    { factor: "Age", points: agePts, max: 30 },
    { factor: "English language", points: engPts, max: 20, note: "Competent = 0, Proficient = 10, Superior = 20." },
    { factor: "Overseas skilled work (last 10 years)", points: expPts, max: 15 },
    { factor: "Qualifications", points: edu, max: 20, note: eduNote },
    {
      factor: "Partner",
      points: partnerPts,
      max: 10,
      note: single ? "Points for single applicants." : "5 to 10 points may be possible if your partner has good English or a skills assessment.",
    },
    { factor: "Other factors (Australian study, state nomination, etc.)", points: 0, max: 0, note: "Not estimated here." },
  ];
  return {
    system: "australia-skilled",
    total: lines.reduce((s, l) => s + l.points, 0),
    passMark: 65,
    lines,
    sourceUrl: "https://immi.homeaffairs.gov.au/help-support/tools/points-calculator",
  };
}

export function pointsFor(p: MigrationProfile, pathway: Pathway): PointsEstimate | null {
  if (pathway.rules.pointsTest === "canada-fsw") return canadaFswPoints(p);
  if (pathway.rules.pointsTest === "australia-skilled") return australiaPoints(p);
  return null;
}

/* ------------------------------------------------------------------ */
/* Assessment                                                         */
/* ------------------------------------------------------------------ */

const WEIGHT: Record<CheckOutcome, number> = { met: 1, partial: 0.55, unknown: 0.4, "not-met": 0 };
const HARD_FACTORS = new Set(["Programme status", "Eligibility scope", "Age", "Occupation", "Points test", "Education"]);

export const DETAILED_STATUS_LABEL: Record<DetailedCheckStatus, string> = {
  meets: "Meets requirement",
  "likely-meets": "Likely meets requirement",
  "requires-verification": "Requires verification",
  "does-not-meet": "Does not currently meet requirement",
  "missing-info": "Information missing",
};

const EVIDENCE_HINTS: Record<string, string> = {
  Age: "International passport bio-data page and NPC birth certificate.",
  Education: "Degree/diploma certificate, sealed official transcripts and official credential evaluation (ECA, Ecctis, NZQA or Anabin/ZAB).",
  Occupation: "Employer reference letters describing duties, job title, hours and salary matching the official occupation code.",
  "Work experience": "Dated employer reference letters, payslips, bank salary credits, employment contracts and PAYE/tax records.",
  "Professional licensing": "Home-country Letter of Good Standing plus destination regulator registration and licensing exam results.",
  Language: "Official, unexpired language test score report showing all four skill scores (Listening, Reading, Writing, Speaking).",
  "Job offer": "Signed employment contract plus official sponsor licence, LMIA, CoS, accreditation or salary confirmation.",
  "School admission": "Official Offer of Place / Letter of Acceptance from a licensed institution (plus PAL/CAS/CoE where required).",
  "Points test": "Official test reports, ECA/skills assessment and employment proofs supporting each claimed points factor.",
  Budget: "4 to 6 months of clean bank statements, proof of lawful source of funds or blocked account confirmation.",
  "Immigration history": "Copies of prior refusal notices (or GCMS notes) and honest disclosure across all application forms.",
  "Family sponsor": "Proof of your partner or family sponsor's citizenship/PR status, relationship proof and financial undertaking.",
};

function withDetailedStatus(c: EligibilityCheck, profile: MigrationProfile): EligibilityCheck {
  if (c.detailedStatus && c.evidenceNeeded) return c;
  let detailedStatus: DetailedCheckStatus;
  if (c.outcome === "not-met") {
    detailedStatus = "does-not-meet";
  } else if (c.outcome === "unknown") {
    const missingLike = /add your|clarify|no .* yet|confirm your/i.test(c.detail);
    detailedStatus = missingLike ? "missing-info" : "requires-verification";
  } else if (c.outcome === "partial") {
    detailedStatus = "requires-verification";
  } else {
    // "met": distinguish objective confirmed facts (Age, completed ECA) from preliminary checks needing verification
    if (c.factor === "Age" && profile.age != null) {
      detailedStatus = "meets";
    } else if (c.factor === "Education" && profile.qualificationDetails?.credentialEvaluationStatus === "completed") {
      detailedStatus = "meets";
    } else if (c.factor === "Work experience" && profile.employmentDetails?.hasEvidence === "yes") {
      detailedStatus = "meets";
    } else if (c.factor === "Language" && profile.languageSubScores?.valid === "yes") {
      detailedStatus = "meets";
    } else {
      detailedStatus = "likely-meets";
    }
  }
  return {
    ...c,
    detailedStatus: c.detailedStatus ?? detailedStatus,
    evidenceNeeded: c.evidenceNeeded ?? EVIDENCE_HINTS[c.factor] ?? "Confirm exact supporting documents on the official immigration portal.",
  };
}

export function assessPathway(profile: MigrationProfile, pathway: Pathway): PathwayAssessment {
  if (pathway.rules.assessment === "rcip") {
    const rcipRes = assessRcip(profile, pathway);
    return {
      ...rcipRes,
      checks: rcipRes.checks.map((c) => withDetailedStatus(c, profile)),
    };
  }
  const r = pathway.rules;
  const checks: EligibilityCheck[] = [];
  const pStatus = pathwayStatusOf(pathway);

  // Programme availability & scope guardrails
  if (!isPathwayRecommendable(pathway)) {
    checks.push({
      factor: "Programme status",
      outcome: "not-met",
      detailedStatus: "does-not-meet",
      detail: `This route is currently marked ${PROGRAM_STATUS_LABEL[pStatus].toLowerCase()}. ${pathway.programStatusNote || "Do not apply under a paused, closed or replaced route."}`,
      evidenceNeeded: "Check the official government immigration portal for current replacement programmes.",
    });
  } else if (pStatus === "restricted" && pathway.programStatusNote) {
    checks.push({
      factor: "Programme status",
      outcome: "partial",
      detailedStatus: "requires-verification",
      detail: pathway.programStatusNote,
      evidenceNeeded: "Confirm you meet the specific eligibility restriction or open intake cap on the official portal.",
    });
  }

  // Specific nationality restriction guardrail (NZ RSE is restricted mainly to Pacific Island citizens)
  if (pathway.slug === "nz-rse-seasonal" && /nigeri/i.test(profile.nationality || "Nigerian")) {
    checks.push({
      factor: "Eligibility scope",
      outcome: "not-met",
      detailedStatus: "does-not-meet",
      detail: "New Zealand's RSE seasonal visa is prioritised for participating Pacific Island states and is generally not open to Nigerian citizens.",
      evidenceNeeded: "Focus on Accredited Employer Work Visa, Skilled Migrant Category or Green List routes instead.",
    });
  }

  // Family sponsorship pathways require an eligible sponsor in that destination
  if (pathway.category === "family") {
    const hasFamilyThere = profile.familyInDestination?.includes(pathway.country);
    checks.push({
      factor: "Family sponsor",
      outcome: hasFamilyThere ? "partial" : "unknown",
      detailedStatus: hasFamilyThere ? "requires-verification" : "missing-info",
      detail: hasFamilyThere
        ? "You indicated family ties in this country. Confirm your partner or relative holds eligible citizenship or permanent residence to sponsor you."
        : "Family migration requires an eligible citizen or permanent resident partner/sponsor in this country.",
    });
  }

  // Age
  if (profile.age == null) {
    checks.push({ factor: "Age", outcome: "unknown", detail: "Add your age so we can check any age limits." });
  } else if (r.minAge && profile.age < r.minAge) {
    checks.push({ factor: "Age", outcome: "not-met", detail: `Minimum age is ${r.minAge}.` });
  } else if (r.maxAge && profile.age > r.maxAge) {
    checks.push({ factor: "Age", outcome: "not-met", detail: `This route requires applicants to be ${r.maxAge} or younger.` });
  } else {
    checks.push({ factor: "Age", outcome: "met", detail: r.maxAge ? `Within the age limit (${r.maxAge} or younger).` : "No strict upper age limit." });
  }

  // Education (distinguishing HND from Bachelor's, MBBS/BDS non-automatic equivalency, and legacy ambiguous records)
  if (r.minEducation) {
    const ecaStatus = profile.qualificationDetails?.credentialEvaluationStatus;
    const ecaSuffix =
      ecaStatus === "completed"
        ? " You indicated your credential evaluation is already completed."
        : ecaStatus === "in-progress"
          ? " Your credential evaluation is currently in progress."
          : "";
    if (pathway.slug === "de-eu-blue-card" && profile.occupation === "technology" && (profile.experienceYears ?? 0) >= 3) {
      checks.push({
        factor: "Education",
        outcome: "met",
        detail: "Germany allows IT specialists with at least 3 years of comparable IT work to apply for an EU Blue Card without a university degree.",
      });
    } else if (!profile.education) {
      checks.push({ factor: "Education", outcome: "unknown", detail: "Add your highest completed qualification." });
    } else if (isLegacyAmbiguousEducation(profile.education)) {
      checks.push({
        factor: "Education",
        outcome: "unknown",
        detail: "Your earlier record used a combined qualification option. Please clarify your exact qualification (for example Bachelor's degree vs HND) before relying on a detailed assessment.",
      });
    } else if (profile.education === "hnd" && EDUCATION_RANK[r.minEducation] >= EDUCATION_RANK.bachelors) {
      checks.push({
        factor: "Education",
        outcome: "partial",
        detail:
          `An HND is not automatically equivalent to a bachelor's degree. Whether it meets this route depends on the destination country's credential assessment authority (such as ECA, NZQA, Anabin/ZAB or the Australian assessing body).${ecaSuffix}`,
      });
    } else if (EDUCATION_RANK[profile.education] >= EDUCATION_RANK[r.minEducation]) {
      if (profile.education === "mbbs" || profile.education === "bds") {
        checks.push({
          factor: "Education",
          outcome: "met",
          detail: `${EDUCATION_LABEL[profile.education]} meets the general academic degree benchmark, subject to official foreign credential assessment. It does not automatically grant extra immigration points or clinical practice rights.${ecaSuffix}`,
        });
      } else if (profile.education === "hnd") {
        checks.push({
          factor: "Education",
          outcome: "met",
          detail: `${EDUCATION_LABEL[profile.education]} meets the general post-secondary requirement, subject to official credential assessment (an HND is assessed separately from a bachelor's degree).${ecaSuffix}`,
        });
      } else {
        checks.push({
          factor: "Education",
          outcome: "met",
          detail: `${EDUCATION_LABEL[profile.education]} meets the general education requirement, subject to official foreign credential assessment where required.${ecaSuffix}`,
        });
      }
    } else {
      checks.push({ factor: "Education", outcome: "not-met", detail: `Usually needs at least ${EDUCATION_LABEL[r.minEducation].toLowerCase()}.` });
    }
  }

  // Occupation
  if (r.occupations?.length) {
    if (!profile.occupation) {
      checks.push({ factor: "Occupation", outcome: "unknown", detail: "Add your main work area." });
    } else if (r.occupations.includes(profile.occupation)) {
      checks.push({ factor: "Occupation", outcome: "met", detail: "Your work field matches roles covered by this route." });
    } else {
      checks.push({ factor: "Occupation", outcome: "not-met", detail: "This route focuses on specific in-demand fields that do not include yours." });
    }
  } else if (pathway.category !== "study" && pathway.category !== "family" && profile.occupation === "student") {
    checks.push({ factor: "Occupation", outcome: "partial", detail: "Skilled work routes normally need paid work experience after graduation." });
  }

  // Work experience (accounting for paid vs unpaid and employment evidence when provided)
  if (r.minExperienceYears && r.minExperienceYears > 0) {
    const yrs = profile.professional?.relevantExperienceYears ?? profile.experienceYears;
    const unpaid = profile.employmentDetails?.paid === "no";
    const missingEvidence = profile.employmentDetails?.hasEvidence === "no";
    if (yrs == null) {
      checks.push({ factor: "Work experience", outcome: "unknown", detail: "Add your years of paid work experience." });
    } else if (unpaid) {
      checks.push({
        factor: "Work experience",
        outcome: "not-met",
        detail: "Most skilled immigration pathways count only paid employment (unpaid internships or volunteer roles generally do not qualify).",
      });
    } else if (yrs >= r.minExperienceYears) {
      checks.push({
        factor: "Work experience",
        outcome: missingEvidence ? "partial" : "met",
        detail: missingEvidence
          ? `${yrs} year(s) meets the ${r.minExperienceYears}-year minimum, but you indicated you lack employment evidence. Immigration officers require verifiable reference letters, payslips or tax records.`
          : `${yrs} year(s) meets the ${r.minExperienceYears}-year minimum.`,
      });
    } else {
      checks.push({ factor: "Work experience", outcome: "not-met", detail: `Usually needs at least ${r.minExperienceYears} year(s) of relevant paid work.` });
    }
  }

  // Separate Professional Registration & Licensing check for regulated professions (non-study pathways)
  if (pathway.category !== "study" && pathway.category !== "family" && hasRegulatedProfession(profile)) {
    const profLabel = professionalFieldDisplay(profile);
    const prof = profile.professional;
    const hasActiveHomeReg = prof?.hasRegistration === "yes" && prof?.registrationStatus === "active";
    const explicitlyUnregistered =
      prof?.hasRegistration === "no" ||
      (prof?.hasRegistration === "yes" && (prof.registrationStatus === "inactive" || prof.registrationStatus === "not-registered"));
    if (hasActiveHomeReg) {
      checks.push({
        factor: "Professional licensing",
        outcome: "partial",
        detailedStatus: "requires-verification",
        detail: `You hold an active registration (${prof.registrationBody?.trim() || profLabel}), which supports verification, but a licence in Nigeria or another country does not automatically allow you to practise abroad. Separate registration in the destination country is required before practising.`,
      });
    } else if (explicitlyUnregistered) {
      checks.push({
        factor: "Professional licensing",
        outcome: "not-met",
        detailedStatus: "does-not-meet",
        detail: `${profLabel} is a regulated profession and you have not reported an active professional registration. Receiving a visa does not grant permission to practise; check both home-country standing and destination licensing rules.`,
      });
    } else {
      checks.push({
        factor: "Professional licensing",
        outcome: "unknown",
        detailedStatus: "missing-info",
        detail: `${profLabel} is a regulated profession. Confirm your home-country registration status and check the destination regulator before assuming you can practise.`,
      });
    }
  }

  // Language (checks individual L/R/W/S sub-scores and validity when entered)
  const sub = profile.languageSubScores;
  const subVals = [sub?.listening, sub?.reading, sub?.writing, sub?.speaking].filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0,
  );
  const lowestSub = subVals.length === 4 && (profile.languageTest === "ielts" || profile.languageTest === "") ? Math.min(...subVals) : null;
  const testExpired = sub?.valid === "no";

  if (pathway.slug === "de-opportunity-card") {
    const hasGerman = !!profile.germanLevel && profile.germanLevel !== "none";
    const hasEnglishB2 = profile.languageBand >= 5.5 && !testExpired;
    if (hasGerman || hasEnglishB2) {
      checks.push({
        factor: "Language",
        outcome: "met",
        detail: hasGerman
          ? `Your German level (${GERMAN_LABEL[profile.germanLevel ?? ""]}) meets the minimum for the Opportunity Card points route.`
          : "Your English score appears to meet the B2 English option for the Opportunity Card points route.",
      });
    } else {
      checks.push({
        factor: "Language",
        outcome: "not-met",
        detail: "The Opportunity Card points route needs at least beginner German (A1) or upper-intermediate English (B2, roughly IELTS 5.5 to 6.5).",
      });
    }
  } else if (r.minLanguageBand === 0) {
    checks.push({ factor: "Language", outcome: "met", detail: r.languageNote });
  } else if (profile.languageBand === 0) {
    checks.push({ factor: "Language", outcome: "not-met", detail: `No English test result yet. Target: ${r.languageNote}.` });
  } else if (testExpired) {
    checks.push({
      factor: "Language",
      outcome: "not-met",
      detail: `You indicated your language test has expired. Immigration authorities require a valid score report (usually under 2 years old). Target: ${r.languageNote}.`,
    });
  } else if (lowestSub != null && lowestSub < r.minLanguageBand) {
    checks.push({
      factor: "Language",
      outcome: "not-met",
      detail: `Your lowest individual skill score (${lowestSub}) is below the ${r.minLanguageBand} per-skill level expected for this route (${r.languageNote}). Individual component scores matter, not just the overall average.`,
    });
  } else if (profile.languageBand >= r.minLanguageBand) {
    checks.push({ factor: "Language", outcome: "met", detail: `Your score appears to meet the general level (${r.languageNote}).` });
  } else if (r.minLanguageBand - profile.languageBand <= 0.5) {
    checks.push({ factor: "Language", outcome: "partial", detail: `Close to the target. Aim for ${r.languageNote}.` });
  } else {
    checks.push({ factor: "Language", outcome: "not-met", detail: `Below the usual minimum. Target: ${r.languageNote}.` });
  }

  // Job offer / admission
  if (r.requiresJobOffer) {
    const o = profile.hasJobOffer;
    const sponsorUnconfirmed =
      o === "yes" && (profile.sponsorshipDetails?.employerSponsored === "no" || profile.sponsorshipDetails?.employerAccredited === "no");
    checks.push({
      factor: "Job offer",
      outcome: o === "yes" ? (sponsorUnconfirmed ? "partial" : "met") : o === "no" ? "not-met" : "unknown",
      detail:
        o === "yes"
          ? sponsorUnconfirmed
            ? "You have a job offer, but indicated the employer may not yet be licensed or accredited to sponsor visas. Confirm sponsor eligibility before relying on this offer."
            : "You have a job offer. Confirm that your employer meets the country's sponsorship or salary rules."
          : "You will need a job offer from an approved employer before applying for this visa.",
    });
  }
  if (r.requiresAdmission) {
    const o = profile.hasAdmission;
    checks.push({
      factor: "School admission",
      outcome: o === "yes" ? "met" : o === "no" ? "not-met" : "unknown",
      detail:
        o === "yes"
          ? "You have a school offer. Confirm the school is officially licensed for international students."
          : "You need an admission offer from an approved school before applying.",
    });
  }

  // Preliminary note for NZ SMC & Germany Opportunity Card (no invented score)
  if (pathway.slug === "nz-skilled-migrant") {
    checks.push({
      factor: "6-point skilled check",
      outcome: "unknown",
      detailedStatus: "requires-verification",
      detail: "Preliminary check only. Immigration New Zealand requires 6 points from your qualification, NZ registration or pay, plus skilled work in New Zealand if needed.",
    });
  }
  if (pathway.slug === "de-opportunity-card") {
    checks.push({
      factor: "Opportunity Card points",
      outcome: "unknown",
      detailedStatus: "requires-verification",
      detail: "Preliminary check only. Confirm whether you qualify directly with a recognised degree or reach 6 points using the official Make it in Germany Self-Check.",
    });
  }

  // Points test (Canada FSW & Australia only)
  const pts = pointsFor(profile, pathway);
  if (pts) {
    const complete =
      profile.age != null &&
      !!profile.education &&
      !isLegacyAmbiguousEducation(profile.education) &&
      (profile.professional?.relevantExperienceYears ?? profile.experienceYears) != null &&
      profile.languageBand > 0;
    checks.push({
      factor: "Points test",
      outcome: !complete ? "unknown" : pts.total >= pts.passMark ? "met" : pts.total >= pts.passMark - 8 ? "partial" : "not-met",
      detail: complete
        ? `Estimated score is ${pts.total} out of a ${pts.passMark} pass mark (subject to official credential assessment).`
        : isLegacyAmbiguousEducation(profile.education)
          ? "Clarify your exact qualification (for example Bachelor's degree vs HND) before estimating points."
          : "Add your age, education, work experience and English score to estimate points.",
    });
  }

  // Budget
  if (profile.budgetNgn == null || profile.budgetNgn <= 0) {
    checks.push({ factor: "Budget", outcome: "unknown", detail: "Add your estimated savings so we can compare them with typical minimum costs." });
  } else {
    const need = minimumOfficialNgn(pathway, DEFAULT_RATES, 1 + (profile.dependants ?? 0));
    const ratio = profile.budgetNgn / Math.max(need, 1);
    checks.push({
      factor: "Budget",
      outcome: ratio >= 1 ? "met" : ratio >= 0.6 ? "partial" : "not-met",
      detail:
        ratio >= 1
          ? "Your budget looks large enough for typical visa fees and required living funds at our planning exchange rates."
          : "Your budget is currently below typical visa fees plus required living funds. Check the cost breakdown to see the gap.",
    });
  }

  // Immigration history caution (when prior refusal or overstay reported)
  if (profile.immigrationHistory?.priorRefusal === "yes" || profile.immigrationHistory?.priorOverstay === "yes") {
    checks.push({
      factor: "Immigration history",
      outcome: "partial",
      detailedStatus: "requires-verification",
      detail:
        "You indicated a previous visa refusal or overstay. Declare it honestly on every future application, obtain your official refusal reasons, and consider consulting a licensed immigration adviser before filing.",
    });
  }

  const enrichedChecks = checks.map((c) => withDetailedStatus(c, profile));

  // Compute immigration match score strictly from immigration criteria so professional licensing
  // and immigration history cautions remain visible separately without distorting base eligibility.
  const immigrationChecks = enrichedChecks.filter(
    (c) => c.factor !== "Professional licensing" && c.factor !== "Immigration history",
  );
  const score = immigrationChecks.length
    ? immigrationChecks.reduce((s, c) => s + WEIGHT[c.outcome], 0) / immigrationChecks.length
    : 0;
  const hardFail = immigrationChecks.some((c) => c.outcome === "not-met" && HARD_FACTORS.has(c.factor));
  const anyNotMet = immigrationChecks.some((c) => c.outcome === "not-met");
  let level: MatchLevel;
  if (hardFail) level = "not-yet";
  else if (anyNotMet) level = "needs-work";
  else if (score >= 0.85) level = "strong";
  else level = "possible";

  return { pathwaySlug: pathway.slug, level, score: Math.round(score * 100), checks: enrichedChecks };
}

/** Rank pathways for a profile. Supports filtering by single country or multiple selected countries. */
export function assessAll(
  profile: MigrationProfile,
  opts: { country?: string; countries?: CountrySlug[]; objective?: string; includeNonRecommendable?: boolean } = {},
): PathwayAssessment[] {
  const filterCountries = opts.countries?.length ? opts.countries : opts.country ? [opts.country] : null;
  const list = pathways.filter((p) => {
    if (filterCountries && !filterCountries.includes(p.country)) return false;
    if (!opts.includeNonRecommendable && !isPathwayRecommendable(p)) return false;
    return true;
  });
  const order: Record<MatchLevel, number> = { strong: 0, possible: 1, "needs-work": 2, "not-yet": 3 };
  return list
    .map((p) => {
      const a = assessPathway(profile, p);
      const statusPenalty = pathwayStatusOf(p) === "open" ? 0 : 1;
      const objectiveBonus = opts.objective && p.objectives.includes(opts.objective as never) ? 1 : 0;
      const interestBonus = profile.interestedCountries?.includes(p.country) ? 1 : 0;
      return { a, statusPenalty, objectiveBonus, interestBonus };
    })
    .sort(
      (x, y) =>
        order[x.a.level] - order[y.a.level] ||
        x.statusPenalty - y.statusPenalty ||
        y.interestBonus - x.interestBonus ||
        y.objectiveBonus - x.objectiveBonus ||
        y.a.score - x.a.score,
    )
    .map((x) => x.a);
}

export const LEVEL_LABEL: Record<MatchLevel, string> = {
  strong: "Strong match",
  possible: "Worth exploring",
  "needs-work": "Needs preparation",
  "not-yet": "Not ready yet",
};

/** The label to show for an assessment: a pathway-specific verdict wins over the standard level. */
export function resultLabel(a: Pick<PathwayAssessment, "level" | "verdict">): string {
  return a.verdict?.label ?? LEVEL_LABEL[a.level];
}

/** Broad preliminary eligibility label used in the Free Migration Report (Section 4a). */
export function broadEligibilityLabel(a: Pick<PathwayAssessment, "level">): BroadEligibilityLabel {
  if (a.level === "strong") return "Potentially suitable";
  if (a.level === "possible" || a.level === "needs-work") return "Further assessment required";
  return "Currently appears challenging";
}

export function profileCompleteness(p: MigrationProfile): number {
  const fields = [
    p.age != null,
    !!p.nationality,
    !!p.residence,
    !!p.education,
    !!p.occupation,
    p.experienceYears != null,
    !!p.maritalStatus,
    !!p.languageTest,
    p.budgetNgn != null,
    !!p.preferredCountry || (p.interestedCountries?.length ?? 0) > 0,
    !!p.objective,
  ];
  return Math.round((fields.filter(Boolean).length / fields.length) * 100);
}

