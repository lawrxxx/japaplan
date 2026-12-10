import type {
  CheckOutcome,
  EducationLevel,
  EligibilityCheck,
  MatchLevel,
  MigrationProfile,
  Pathway,
  PathwayAssessment,
} from "./types";
import { pathways } from "@/data/pathways";
import { DEFAULT_RATES } from "./rates";
import { minimumOfficialNgn } from "./costs";
import { assessRcip } from "./rcip-assessment";

export const EDUCATION_RANK: Record<EducationLevel, number> = {
  secondary: 1,
  diploma: 2,
  bachelors: 3,
  masters: 4,
  doctorate: 5,
};

export const EDUCATION_LABEL: Record<EducationLevel, string> = {
  secondary: "Secondary school (WAEC/NECO)",
  diploma: "Diploma / OND / NCE",
  bachelors: "Bachelor's degree / HND",
  masters: "Master's degree",
  doctorate: "Doctorate (PhD)",
};

export const OCCUPATION_LABEL: Record<string, string> = {
  "nursing-midwifery": "Nursing / midwifery",
  "medical-doctor": "Medical doctor",
  "allied-health": "Allied health",
  technology: "Technology / IT",
  engineering: "Engineering",
  "finance-business": "Finance, accounting or business",
  education: "Teaching / education",
  "skilled-trades": "Skilled trades",
  student: "Student / recent graduate",
  other: "Other",
};

export function occupationLabel(p: { occupation: string; occupationTitle?: string }): string {
  return p.occupationTitle?.trim() || OCCUPATION_LABEL[p.occupation] || "—";
}

export const BAND_LABEL: Record<number, string> = {
  0: "No test taken yet",
  4.5: "Below IELTS 5.5 (or equivalent)",
  5.5: "IELTS 5.5 (or equivalent)",
  6: "IELTS 6.0–6.5 (or equivalent)",
  7: "IELTS 7.0–7.5 (or equivalent)",
  8: "IELTS 8.0+ (or equivalent)",
};

/* ------------------------------------------------------------------ */
/* Points estimates — based on the published selection grids.          */
/* These are indicative only; official calculators are authoritative.  */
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

  const eduPts: Record<EducationLevel, number> = { doctorate: 25, masters: 23, bachelors: 21, diploma: 19, secondary: 5 };
  const edu = p.education ? eduPts[p.education] : 0;

  const yrs = p.experienceYears ?? 0;
  const expPts = yrs >= 6 ? 15 : yrs >= 4 ? 13 : yrs >= 2 ? 11 : yrs >= 1 ? 9 : 0;

  // CLB 7 = 4/ability, CLB 8 = 5/ability, CLB 9+ = 6/ability (4 abilities)
  const band = p.languageBand;
  const langPts = band >= 8 ? 24 : band >= 7 ? 20 : band >= 6 ? 16 : 0;

  const arranged = p.hasJobOffer === "yes" ? 10 : 0;

  const lines: PointsLine[] = [
    { factor: "Language (first official language)", points: langPts, max: 28, note: "Assumes your band applies to all four abilities; 4 more points are possible for French" },
    { factor: "Education", points: edu, max: 25, note: "Requires an ECA for foreign credentials" },
    { factor: "Work experience", points: expPts, max: 15 },
    { factor: "Age", points: agePts, max: 12 },
    { factor: "Arranged employment", points: arranged, max: 10, note: arranged ? "Only counts if the offer meets IRCC's rules" : "No qualifying Canadian job offer" },
    { factor: "Adaptability", points: 0, max: 10, note: "Not estimated — depends on Canadian study/work/relatives" },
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
  const yrs = p.experienceYears ?? 0;
  const expPts = yrs >= 8 ? 15 : yrs >= 5 ? 10 : yrs >= 3 ? 5 : 0;
  const eduPts: Record<EducationLevel, number> = { doctorate: 20, masters: 15, bachelors: 15, diploma: 10, secondary: 0 };
  const edu = p.education ? eduPts[p.education] : 0;
  const single = p.maritalStatus === "single" || p.maritalStatus === "divorced" || p.maritalStatus === "widowed";
  const partnerPts = single ? 10 : 0;

  const lines: PointsLine[] = [
    { factor: "Age", points: agePts, max: 30 },
    { factor: "English language", points: engPts, max: 20, note: "Competent = 0, Proficient = 10, Superior = 20" },
    { factor: "Overseas skilled employment (last 10 years)", points: expPts, max: 15 },
    { factor: "Qualifications", points: edu, max: 20 },
    {
      factor: "Partner",
      points: partnerPts,
      max: 10,
      note: single ? "Single applicants" : "5–10 points possible if your partner has competent English and/or a skills assessment",
    },
    { factor: "Other (Australian study, NAATI, state nomination, etc.)", points: 0, max: 0, note: "Not estimated" },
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
/* Assessment                                                          */
/* ------------------------------------------------------------------ */

const WEIGHT: Record<CheckOutcome, number> = { met: 1, partial: 0.55, unknown: 0.4, "not-met": 0 };

/** Factors where "not met" means not eligible now (vs. something you can work on soon). */
const HARD_FACTORS = new Set(["Age", "Occupation", "Points test", "Education"]);

export function assessPathway(profile: MigrationProfile, pathway: Pathway): PathwayAssessment {
  if (pathway.rules.assessment === "rcip") return assessRcip(profile, pathway);
  const r = pathway.rules;
  const checks: EligibilityCheck[] = [];

  // Age
  if (profile.age == null) {
    checks.push({ factor: "Age", outcome: "unknown", detail: "Add your age to check age limits." });
  } else if (r.minAge && profile.age < r.minAge) {
    checks.push({ factor: "Age", outcome: "not-met", detail: `Minimum age is ${r.minAge}.` });
  } else if (r.maxAge && profile.age > r.maxAge) {
    checks.push({ factor: "Age", outcome: "not-met", detail: `You must be under ${r.maxAge + 1} when invited.` });
  } else {
    checks.push({ factor: "Age", outcome: "met", detail: r.maxAge ? `Within the age limit (under ${r.maxAge + 1}).` : "No published upper age limit." });
  }

  // Education
  if (r.minEducation) {
    if (!profile.education) {
      checks.push({ factor: "Education", outcome: "unknown", detail: "Add your highest education." });
    } else if (EDUCATION_RANK[profile.education] >= EDUCATION_RANK[r.minEducation]) {
      checks.push({ factor: "Education", outcome: "met", detail: `${EDUCATION_LABEL[profile.education]} meets the minimum.` });
    } else {
      checks.push({ factor: "Education", outcome: "not-met", detail: `Usually requires at least ${EDUCATION_LABEL[r.minEducation].toLowerCase()}.` });
    }
  }

  // Occupation
  if (r.occupations?.length) {
    if (!profile.occupation) {
      checks.push({ factor: "Occupation", outcome: "unknown", detail: "Add your occupation." });
    } else if (r.occupations.includes(profile.occupation)) {
      checks.push({ factor: "Occupation", outcome: "met", detail: "Your occupation group is covered by this route." });
    } else {
      checks.push({ factor: "Occupation", outcome: "not-met", detail: "This route is for specific occupations that don't match yours." });
    }
  } else if (pathway.category !== "study" && profile.occupation === "student") {
    checks.push({ factor: "Occupation", outcome: "partial", detail: "Skilled work routes need relevant professional experience." });
  }

  // Work experience
  if (r.minExperienceYears && r.minExperienceYears > 0) {
    if (profile.experienceYears == null) {
      checks.push({ factor: "Work experience", outcome: "unknown", detail: "Add your years of work experience." });
    } else if (profile.experienceYears >= r.minExperienceYears) {
      checks.push({ factor: "Work experience", outcome: "met", detail: `${profile.experienceYears} year(s) meets the ${r.minExperienceYears}-year minimum.` });
    } else {
      checks.push({ factor: "Work experience", outcome: "not-met", detail: `At least ${r.minExperienceYears} year(s) of skilled work is required.` });
    }
  }

  // Language
  if (r.minLanguageBand === 0) {
    checks.push({ factor: "Language", outcome: "met", detail: "No single government minimum — your school sets the requirement." });
  } else if (profile.languageBand === 0) {
    checks.push({ factor: "Language", outcome: "not-met", detail: `No test yet. Target: ${r.languageNote}.` });
  } else if (profile.languageBand >= r.minLanguageBand) {
    checks.push({ factor: "Language", outcome: "met", detail: `Your score appears to meet the minimum (${r.languageNote}).` });
  } else if (r.minLanguageBand - profile.languageBand <= 0.5) {
    checks.push({ factor: "Language", outcome: "partial", detail: `Close — target ${r.languageNote}.` });
  } else {
    checks.push({ factor: "Language", outcome: "not-met", detail: `Below the minimum. Target: ${r.languageNote}.` });
  }

  // Job offer / admission
  if (r.requiresJobOffer) {
    const o = profile.hasJobOffer;
    checks.push({
      factor: "Job offer",
      outcome: o === "yes" ? "met" : o === "no" ? "not-met" : "unknown",
      detail: o === "yes" ? "You have a job offer — confirm the employer is an approved sponsor." : "A job offer from an approved sponsor is required.",
    });
  }
  if (r.requiresAdmission) {
    const o = profile.hasAdmission;
    checks.push({
      factor: "School admission",
      outcome: o === "yes" ? "met" : o === "no" ? "not-met" : "unknown",
      detail: o === "yes" ? "You have an offer — confirm the school is a licensed/designated institution." : "You need an offer from a licensed/designated institution.",
    });
  }

  // Points test
  const pts = pointsFor(profile, pathway);
  if (pts) {
    const complete = profile.age != null && !!profile.education && profile.experienceYears != null && profile.languageBand > 0;
    checks.push({
      factor: "Points test",
      outcome: !complete ? "unknown" : pts.total >= pts.passMark ? "met" : pts.total >= pts.passMark - 8 ? "partial" : "not-met",
      detail: complete
        ? `Indicative score ${pts.total} vs pass mark ${pts.passMark}.`
        : "Complete age, education, experience and language to estimate points.",
    });
  }

  // Budget
  if (profile.budgetNgn == null || profile.budgetNgn <= 0) {
    checks.push({ factor: "Budget", outcome: "unknown", detail: "Add your available budget to compare with minimum costs." });
  } else {
    const need = minimumOfficialNgn(pathway, DEFAULT_RATES, 1 + (profile.dependants ?? 0));
    const ratio = profile.budgetNgn / Math.max(need, 1);
    checks.push({
      factor: "Budget",
      outcome: ratio >= 1 ? "met" : ratio >= 0.6 ? "partial" : "not-met",
      detail:
        ratio >= 1
          ? "Your budget covers official fees and required funds at default exchange rates."
          : "Your budget is below official fees plus required funds at default exchange rates.",
    });
  }

  const score = checks.length ? checks.reduce((s, c) => s + WEIGHT[c.outcome], 0) / checks.length : 0;
  const hardFail = checks.some((c) => c.outcome === "not-met" && HARD_FACTORS.has(c.factor));
  const anyNotMet = checks.some((c) => c.outcome === "not-met");
  let level: MatchLevel;
  if (hardFail) level = "not-yet";
  else if (anyNotMet) level = "needs-work";
  else if (score >= 0.85) level = "strong";
  else level = "possible";

  return { pathwaySlug: pathway.slug, level, score: Math.round(score * 100), checks };
}

/** Rank pathways for a profile (preferred country first if `country` is set). */
export function assessAll(profile: MigrationProfile, opts: { country?: string; objective?: string } = {}): PathwayAssessment[] {
  const list = pathways.filter((p) => (!opts.country || p.country === opts.country));
  const order: Record<MatchLevel, number> = { strong: 0, possible: 1, "needs-work": 2, "not-yet": 3 };
  return list
    .map((p) => {
      const a = assessPathway(profile, p);
      const objectiveBonus = opts.objective && p.objectives.includes(opts.objective as never) ? 1 : 0;
      return { a, objectiveBonus };
    })
    .sort((x, y) => order[x.a.level] - order[y.a.level] || y.objectiveBonus - x.objectiveBonus || y.a.score - x.a.score)
    .map((x) => x.a);
}

export const LEVEL_LABEL: Record<MatchLevel, string> = {
  strong: "Strong match",
  possible: "Possible match",
  "needs-work": "Needs work",
  "not-yet": "Not eligible yet",
};

/** The label to show for an assessment: a pathway-specific verdict wins over the standard level. */
export function resultLabel(a: Pick<PathwayAssessment, "level" | "verdict">): string {
  return a.verdict?.label ?? LEVEL_LABEL[a.level];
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
    !!p.preferredCountry,
    !!p.objective,
  ];
  return Math.round((fields.filter(Boolean).length / fields.length) * 100);
}
