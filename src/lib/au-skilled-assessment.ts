import type { AssessmentVerdict, AuSkilledAnswers, CheckOutcome, EligibilityCheck, MatchLevel, MigrationProfile, Pathway, PathwayAssessment, SourceLink } from "./types";
import {
  AU_ENGLISH_IELTS,
  AU_LINKS,
  AU_POINTS,
  AU_STATE_AGENCIES,
  AU_VISAS,
  type AuOccupation,
  type AuRegulation,
  type AuSubclass,
  type AuVisaInfo,
  auRegulationFor,
  getAuOccupation,
} from "@/data/au-skilled";

/**
 * Preliminary Australia skilled migration assessment across subclasses 189, 190, 491, 494, 482 and 186.
 *
 * It estimates points and sorts each visa into a plain-language status. It never says a person is
 * eligible or will be invited: only Home Affairs, the assessing authority and (for 190/491) a state
 * or territory decide that.
 */

export const AU_FACTORS = {
  age: "Age",
  education: "Education",
  occupation: "Nominated occupation",
  experience: "Skilled work experience",
  english: "English",
  registration: "Professional registration",
  skillsAssessment: "Skills assessment",
  partner: "Partner",
  nomination: "State nomination",
  points: "Points test",
} as const;

export function emptyAuSkilledAnswers(): AuSkilledAnswers {
  return { anzsco: "", skillsAssessment: "", registration: "", australianExperienceYears: null, partner: "", extras: [], nomination: "", state: "", offerRegional: "" };
}

export function auAnswers(profile: MigrationProfile): AuSkilledAnswers {
  return { ...emptyAuSkilledAnswers(), ...(profile.auSkilled ?? {}) };
}

export type AuEnglishLevel = "superior" | "proficient" | "competent" | "below" | "none" | "unknown";

export const AU_ENGLISH_LABEL: Record<AuEnglishLevel, string> = {
  superior: "Superior English",
  proficient: "Proficient English",
  competent: "Competent English",
  below: "Below competent English",
  none: "No English test yet",
  unknown: "English not entered",
};

/**
 * English level from the applicant's answers. Home Affairs sets a minimum for each of the 4 components,
 * so IELTS component scores are used when we have all four; otherwise the overall IELTS-equivalent band.
 */
export function auEnglishLevel(p: MigrationProfile): AuEnglishLevel {
  if (!p.languageTest) return "unknown";
  if (p.languageTest === "none") return "none";
  const s = p.languageSubScores;
  const parts = s ? [s.listening, s.reading, s.writing, s.speaking] : [];
  const lowest = p.languageTest === "ielts" && parts.length === 4 && parts.every((x) => typeof x === "number") ? Math.min(...(parts as number[])) : null;
  const score = lowest ?? (p.languageBand || 0);
  if (!score) return "none";
  if (score >= AU_ENGLISH_IELTS.superior) return "superior";
  if (score >= AU_ENGLISH_IELTS.proficient) return "proficient";
  if (score >= AU_ENGLISH_IELTS.competent) return "competent";
  return "below";
}

export interface AuPointsLine {
  factor: string;
  points: number;
  note?: string;
}

export interface AuPoints {
  lines: AuPointsLine[];
  /** Points before any nomination (subclass 189). */
  base: number;
  with190: number;
  with491: number;
  passMark: number;
  /** True when a missing answer means the estimate may be too low. */
  incomplete: boolean;
}

const SINGLE = new Set(["single", "divorced", "widowed"]);

export function auSkilledPoints(p: MigrationProfile): AuPoints {
  const a = auAnswers(p);
  const lines: AuPointsLine[] = [];
  let incomplete = false;

  const age = p.age;
  const band = age == null ? null : AU_POINTS.age.find((b) => age >= b.min && age <= b.max);
  if (age == null) incomplete = true;
  lines.push({
    factor: "Age",
    points: band?.points ?? 0,
    note: age == null ? "Add your age." : band ? undefined : age >= 45 ? "No points at 45 or over, and the points-tested visas need you to be under 45 when invited." : "You must be at least 18.",
  });

  const eng = auEnglishLevel(p);
  if (eng === "unknown") incomplete = true;
  lines.push({
    factor: "English",
    points: eng === "superior" ? AU_POINTS.english.superior : eng === "proficient" ? AU_POINTS.english.proficient : 0,
    note: `${AU_ENGLISH_LABEL[eng]}. Competent (IELTS 6 in each part) scores 0 but is the minimum; proficient (7 each) scores 10; superior (8 each) scores 20.`,
  });

  const overseasYrs = p.professional?.relevantExperienceYears ?? p.experienceYears;
  if (overseasYrs == null) incomplete = true;
  const overseas = AU_POINTS.overseasExperience.find((b) => (overseasYrs ?? 0) >= b.min)?.points ?? 0;
  const auYrs = a.australianExperienceYears ?? 0;
  const au = AU_POINTS.australianExperience.find((b) => auYrs >= b.min)?.points ?? 0;
  const exp = Math.min(AU_POINTS.experienceCap, overseas + au);
  lines.push({
    factor: "Skilled work experience",
    points: exp,
    note: "Counts only paid work (20+ hours a week) in your nominated or a closely related occupation in the last 10 years. Combined experience points are capped at 20.",
  });

  const eduPts: Record<string, number> = { doctorate: 20, masters: 15, pgd: 15, bachelors: 15, mbbs: 15, bds: 15, hnd: 10, ond: 10, nce: 10 };
  const edu = p.education ? (eduPts[p.education] ?? 0) : 0;
  if (!p.education) incomplete = true;
  lines.push({
    factor: "Qualifications",
    points: edu,
    note:
      p.education === "hnd" || p.education === "ond" || p.education === "nce"
        ? "Estimated at 10. An HND, OND or NCE only scores if your assessing authority recognises it as suitable for your occupation, and isn't automatically a bachelor's degree."
        : p.education === "mbbs" || p.education === "bds"
          ? "Estimated at bachelor level (15). Medical and dental degrees don't score doctorate points."
          : "Points depend on the assessing authority or VETASSESS recognising your qualification.",
  });

  let partnerPts = 0;
  let partnerNote: string | undefined;
  if (a.partner === "skilled") partnerPts = AU_POINTS.partner.skilled;
  else if (a.partner === "competent-english") partnerPts = AU_POINTS.partner.competentEnglish;
  else if (a.partner === "citizen-or-pr") partnerPts = AU_POINTS.partner.singleOrCitizenPartner;
  else if (a.partner === "neither") partnerPts = 0;
  else if (SINGLE.has(p.maritalStatus)) partnerPts = AU_POINTS.partner.singleOrCitizenPartner;
  else if (p.maritalStatus) {
    incomplete = true;
    partnerNote = "Tell us about your partner: they could add 5 or 10 points.";
  } else incomplete = true;
  lines.push({ factor: "Partner", points: partnerPts, note: partnerNote ?? "Single, or partner is an Australian citizen or PR: 10. Skilled partner: 10. Partner with competent English: 5." });

  const extraPts: Record<AuSkilledAnswers["extras"][number], [string, number]> = {
    "specialist-education": ["Australian master's or doctorate by research in a STEM field", AU_POINTS.specialistEducation],
    "australian-study": ["Australian study requirement", AU_POINTS.australianStudy],
    "professional-year": ["Professional Year in Australia", AU_POINTS.professionalYear],
    "community-language": ["Credentialled community language (NAATI)", AU_POINTS.communityLanguage],
    "regional-study": ["Study in regional Australia", AU_POINTS.regionalStudy],
  };
  for (const x of a.extras) lines.push({ factor: extraPts[x][0], points: extraPts[x][1] });

  const base = lines.reduce((s, l) => s + l.points, 0);
  return { lines, base, with190: base + AU_POINTS.nomination190, with491: base + AU_POINTS.nomination491, passMark: AU_POINTS.passMark, incomplete };
}

export type AuVisaStatus = "possible" | "needs-work" | "not-available" | "check";

export const AU_VISA_STATUS_LABEL: Record<AuVisaStatus, string> = {
  possible: "Potentially suitable",
  "needs-work": "Requirements still outstanding",
  "not-available": "Currently appears challenging",
  check: "Choose your occupation to check",
};

export interface AuVisaOutcome {
  subclass: AuSubclass;
  name: string;
  status: AuVisaStatus;
  points: number | null;
  /** Things that stop this visa right now. */
  blockers: string[];
  /** Things still to do. */
  todo: string[];
  source: SourceLink;
  existingPathwaySlug?: string;
}

export interface AuSkilledResult {
  answers: AuSkilledAnswers;
  occupation: AuOccupation | null;
  regulation: AuRegulation | null;
  englishLevel: AuEnglishLevel;
  points: AuPoints;
  visas: AuVisaOutcome[];
  /** Suitable subclasses (status "possible" or "needs-work"). */
  suitable: AuSubclass[];
  missing: string[];
  nextSteps: { title: string; link?: SourceLink }[];
  states: typeof AU_STATE_AGENCIES;
}

function visaOutcome(p: MigrationProfile, v: AuVisaInfo, occ: AuOccupation | null, pts: AuPoints, eng: AuEnglishLevel): AuVisaOutcome {
  const a = auAnswers(p);
  /** Things that stop this visa right now. */
  const blockers: string[] = [];
  /** Requirements not yet met or not yet known. */
  const gaps: string[] = [];
  /** Normal process steps once requirements are in place. */
  const steps: string[] = [];
  const points = v.subclass === "189" ? pts.base : v.subclass === "190" ? pts.with190 : v.subclass === "491" ? pts.with491 : null;
  const base = { subclass: v.subclass, name: v.name, points, source: v.source, existingPathwaySlug: v.existingPathwaySlug };

  if (!occ) return { ...base, status: "check", blockers, todo: ["Choose your occupation so we can check it against the official lists."] };
  if (!occ.visas.includes(v.subclass)) blockers.push(`${occ.title} isn't listed for this visa.`);

  if (p.age == null) gaps.push("Add your age.");
  else if (p.age < 18) blockers.push("You must be at least 18.");
  else if (v.maxAgeExclusive != null && p.age >= v.maxAgeExclusive)
    blockers.push(v.needsEmployer ? `You must usually be under ${v.maxAgeExclusive} when you apply, unless an exemption applies.` : `You must be under ${v.maxAgeExclusive} when invited.`);

  if (v.subclass === "482") {
    if (eng === "none" || eng === "unknown") gaps.push("Take an English test and check it meets the minimum standard for this visa.");
    else steps.push("Check your English result meets the minimum standard for this visa.");
  } else if (eng === "below") blockers.push("You need at least competent English (IELTS 6 in each part, or equivalent).");
  else if (eng === "none" || eng === "unknown") gaps.push("Take an approved English test: you need at least competent English.");

  const yrs = p.professional?.relevantExperienceYears ?? p.experienceYears;
  if (v.minExperienceYears > 0) {
    if (yrs == null) gaps.push(`Add your work experience: this visa needs at least ${v.minExperienceYears} year(s) in the occupation.`);
    else if (yrs < v.minExperienceYears) blockers.push(`This visa needs at least ${v.minExperienceYears} year(s) of relevant work experience; you have ${yrs}.`);
  }

  const reg = auRegulationFor(occ);
  const registrationIsAssessment = occ.group === "medical-doctor" || occ.title === "Solicitor";
  if (registrationIsAssessment) {
    if (a.registration !== "yes")
      gaps.push(occ.group === "medical-doctor" ? "Get Ahpra medical registration: for doctors it is the skills assessment." : "Get admitted to practise in an Australian state or territory: for solicitors it is the skills assessment.");
  } else if (a.skillsAssessment !== "positive") {
    if (a.skillsAssessment === "applied") gaps.push("Wait for your skills assessment result.");
    else if (v.subclass === "482") steps.push("Check whether your occupation needs a mandatory skills assessment for this visa.");
    else gaps.push(`Get a positive skills assessment from ${occ.authorities.length > 1 ? "one of the listed authorities" : "the listed authority"}.`);
  }
  if (reg && !registrationIsAssessment && a.registration !== "yes") steps.push(`Plan for registration with ${reg.registeredBy} before you can work in the role.`);

  if (points != null && points < AU_POINTS.passMark) {
    if (pts.incomplete) gaps.push(`Your estimate is ${points} points, below 65, but some answers are missing.`);
    else blockers.push(`Your estimate is ${points} points; you need at least 65${v.subclass === "189" ? "" : " including nomination"}.`);
  }
  if (v.needsNomination === "state") {
    if (a.nomination === "no" || a.nomination === "491") blockers.push("You told us you aren't looking for state nomination for this visa.");
    else steps.push("Get nominated by a state or territory: each sets its own occupations and criteria.");
  }
  if (v.needsNomination === "state-or-family") {
    if (a.nomination === "no" || a.nomination === "190") blockers.push("You told us you aren't looking for regional nomination.");
    else steps.push("Get nominated by a state or territory (or sponsored by an eligible relative in a regional area), and be ready to live and work in regional Australia.");
  }
  if (v.needsEmployer) {
    if (p.hasJobOffer === "yes") {
      if (v.subclass === "494" && a.offerRegional === "no") blockers.push("The job must be in a designated regional area.");
      else steps.push(v.subclass === "494" ? "Confirm the job is in a designated regional area and the employer will nominate you." : "Confirm your employer is approved to sponsor and will nominate you.");
    } else blockers.push("You need an Australian employer to sponsor or nominate you.");
  }
  if (v.pointsTested) steps.push("Lodge an Expression of Interest in SkillSelect and wait for an invitation.");

  const status: AuVisaStatus = blockers.length ? "not-available" : gaps.length ? "needs-work" : "possible";
  return { ...base, status, blockers, todo: [...gaps, ...steps] };
}

export function auSkilledResult(p: MigrationProfile): AuSkilledResult {
  const answers = auAnswers(p);
  const occupation = getAuOccupation(answers.anzsco) ?? null;
  const englishLevel = auEnglishLevel(p);
  const points = auSkilledPoints(p);
  const visas = AU_VISAS.map((v) => visaOutcome(p, v, occupation, points, englishLevel));
  const suitable = visas.filter((v) => v.status === "possible" || v.status === "needs-work").map((v) => v.subclass);
  const regulation = occupation ? auRegulationFor(occupation) : null;

  const missing: string[] = [];
  if (!occupation) missing.push("Your nominated occupation");
  if (englishLevel === "none" || englishLevel === "unknown") missing.push("An English test result");
  else if (englishLevel === "below") missing.push("At least competent English (IELTS 6 in each part, or equivalent)");
  if (occupation && answers.skillsAssessment !== "positive" && occupation.group !== "medical-doctor" && occupation.title !== "Solicitor") missing.push("A positive skills assessment");
  if (regulation && answers.registration !== "yes") missing.push("Professional registration or licence to work");
  if (p.age == null) missing.push("Your age");
  if (points.base < AU_POINTS.passMark && points.with491 < AU_POINTS.passMark && !points.incomplete) missing.push("Enough points (65), even with regional nomination");
  if (p.hasJobOffer !== "yes") missing.push("An employer sponsor (only for 494, 482 and 186)");

  const nextSteps: AuSkilledResult["nextSteps"] = [];
  if (!occupation) nextSteps.push({ title: "Find your occupation and its ANZSCO code on the official list", link: AU_LINKS.occupationList });
  if (englishLevel !== "superior")
    nextSteps.push({
      title: englishLevel === "proficient" ? "Retake English to reach superior (8 in each part) for 10 more points" : englishLevel === "competent" ? "Aim for proficient English (7 in each part) for 10 more points" : "Book an approved English test and aim for at least 7 in each part",
      link: AU_LINKS.competentEnglish,
    });
  if (occupation && answers.skillsAssessment !== "positive")
    nextSteps.push({ title: `Start your skills assessment with ${occupation.authorities[0] === "MedBA" ? "Ahpra / the Medical Board of Australia" : occupation.authorities.join(" or ")}`, link: AU_LINKS.skillsAssessment });
  if (regulation && answers.registration !== "yes") nextSteps.push({ title: `Check the registration steps with ${regulation.registeredBy}` });
  if (suitable.some((s) => s === "190" || s === "491")) nextSteps.push({ title: "Compare state and territory nomination criteria for your occupation", link: AU_LINKS.v190 });
  if (suitable.some((s) => s === "189" || s === "190" || s === "491")) nextSteps.push({ title: "Lodge your Expression of Interest in SkillSelect once your assessment and English are ready", link: AU_LINKS.skillSelect });
  if (suitable.some((s) => s === "494" || s === "482" || s === "186")) nextSteps.push({ title: "Look for Australian employers who sponsor your occupation", link: AU_LINKS.v482 });

  return { answers, occupation, regulation, englishLevel, points, visas, suitable, missing, nextSteps, states: AU_STATE_AGENCIES };
}

const LEVEL: Record<AuVisaStatus, MatchLevel> = { possible: "possible", "needs-work": "needs-work", "not-available": "not-yet", check: "needs-work" };
const WEIGHT: Record<CheckOutcome, number> = { met: 1, partial: 0.55, unknown: 0.4, "not-met": 0 };

export function assessAuSkilled(profile: MigrationProfile, pathway: Pathway): PathwayAssessment {
  const r = auSkilledResult(profile);
  const a = r.answers;
  const checks: EligibilityCheck[] = [];
  const push = (factor: string, outcome: CheckOutcome, detail: string) => checks.push({ factor, outcome, detail });

  const age = profile.age;
  push(AU_FACTORS.age, age == null ? "unknown" : age >= 18 && age < 45 ? "met" : age >= 45 ? "partial" : "not-met", age == null ? "Add your age." : age >= 45 ? "Points-tested visas and 494 need you to be under 45. Only 482 has no age limit." : age < 18 ? "You must be at least 18." : `${r.points.lines[0].points} points for age.`);
  push(AU_FACTORS.education, profile.education ? (r.points.lines[3].points > 0 ? "met" : "partial") : "unknown", profile.education ? `Estimated ${r.points.lines[3].points} points. ${r.points.lines[3].note ?? ""}` : "Add your highest qualification.");
  push(
    AU_FACTORS.occupation,
    r.occupation ? "met" : "unknown",
    r.occupation ? `${r.occupation.title} (ANZSCO ${r.occupation.anzsco}) is on the ${r.occupation.lists.join(", ")} list(s) for subclasses ${r.occupation.visas.join(", ")}.` : "Choose your occupation from the official list so we can check which visas it's listed for.",
  );
  const yrs = profile.professional?.relevantExperienceYears ?? profile.experienceYears;
  push(AU_FACTORS.experience, yrs == null ? "unknown" : yrs >= 3 ? "met" : yrs >= 1 ? "partial" : "not-met", yrs == null ? "Add your years of skilled work." : `${yrs} year(s) of relevant work. 482 needs 1 year; 494 and 186 need 3; points start at 3 years overseas.`);
  push(
    AU_FACTORS.english,
    r.englishLevel === "unknown" ? "unknown" : r.englishLevel === "proficient" || r.englishLevel === "superior" ? "met" : r.englishLevel === "competent" ? "partial" : "not-met",
    `${AU_ENGLISH_LABEL[r.englishLevel]}. Competent English (IELTS 6 in each part, or equivalent) is the minimum for most of these visas.`,
  );
  if (r.regulation)
    push(AU_FACTORS.registration, a.registration === "yes" ? "met" : a.registration === "applied" ? "partial" : a.registration === "no" ? "not-met" : "unknown", `You need registration with ${r.regulation.registeredBy} to work in this occupation.`);
  push(
    AU_FACTORS.skillsAssessment,
    a.skillsAssessment === "positive" ? "met" : a.skillsAssessment === "applied" ? "partial" : a.skillsAssessment === "no" ? "not-met" : "unknown",
    r.occupation ? `Assessing authority: ${r.occupation.authorities.join(" or ")}.` : "Your assessing authority depends on your occupation.",
  );
  push(AU_FACTORS.partner, a.partner || ["single", "divorced", "widowed"].includes(profile.maritalStatus) ? "met" : "unknown", `${r.points.lines[4].points} points for partner.`);
  push(
    AU_FACTORS.nomination,
    a.nomination === "no" ? "partial" : a.nomination ? "partial" : "unknown",
    a.nomination === "no" ? "Without nomination only 189 and the employer visas are open to you." : "States and territories set their own occupations and criteria and can change them at any time.",
  );
  const best = Math.max(r.points.base, r.points.with190, r.points.with491);
  push(
    AU_FACTORS.points,
    r.points.base >= 65 ? "met" : best >= 65 ? "partial" : r.points.incomplete ? "unknown" : "not-met",
    `About ${r.points.base} points on their own, ${r.points.with190} with state nomination (190) and ${r.points.with491} with regional nomination (491). Pass mark 65; invitations often need more.`,
  );

  const statuses = r.visas.map((v) => v.status);
  const top: AuVisaStatus = statuses.includes("possible") ? "possible" : statuses.includes("needs-work") ? "needs-work" : statuses.includes("check") ? "check" : "not-available";
  const verdict: AssessmentVerdict = {
    id: `au-${top}`,
    label: AU_VISA_STATUS_LABEL[top],
    reasons: [
      r.suitable.length ? `Visas that may suit you: subclass ${r.suitable.join(", ")}.` : r.occupation ? "Based on your answers, none of the six skilled visas looks open to you right now." : "Choose your occupation to see which skilled visas could suit you.",
      "This is a preliminary estimate. Home Affairs, your assessing authority and the states decide eligibility and invitations.",
    ],
  };
  const score = checks.reduce((s, c) => s + WEIGHT[c.outcome], 0) / checks.length;
  return { pathwaySlug: pathway.slug, level: LEVEL[top], score: Math.round(score * 100), checks, verdict };
}
