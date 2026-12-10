import type { AssessmentVerdict, CheckOutcome, EligibilityCheck, MatchLevel, MigrationProfile, Pathway, PathwayAssessment, RcipAnswers } from "./types";
import { COMMUNITY_STATUS_LABEL, getCommunity } from "@/data/rcip";
import { formatNaira } from "./utils";

/**
 * Preliminary RCIP assessment.
 *
 * It never says "eligible" or "ineligible". JapaPlan has not verified the program's minimum
 * scores, education level, fund amounts or exemptions, so it only sorts answers into four
 * plain-language results and explains why.
 */

export type RcipVerdictId = "potentially-suitable" | "outstanding" | "missing-key" | "insufficient";

export const RCIP_VERDICT_LABEL: Record<RcipVerdictId, string> = {
  "potentially-suitable": "Potentially suitable",
  outstanding: "Requirements still outstanding",
  "missing-key": "Currently missing key requirements",
  insufficient: "Insufficient information to assess",
};

/** Mapped onto the standard levels only for sorting and colours; the label shown is the verdict. */
const LEVEL_FOR: Record<RcipVerdictId, MatchLevel> = {
  "potentially-suitable": "possible",
  outstanding: "needs-work",
  "missing-key": "not-yet",
  insufficient: "needs-work",
};

export const RCIP_FACTORS = {
  jobOffer: "Job offer",
  designated: "Designated employer",
  recommendation: "Community recommendation",
  experience: "Recent work experience",
  language: "Language test",
  education: "Education",
  funds: "Settlement funds",
  community: "Preferred community",
} as const;

export function emptyRcipAnswers(): RcipAnswers {
  return { employerDesignated: "", community: "", recommendation: "", recentExperience: "", educationAssessed: "", settlementFundsNgn: null };
}

const WEIGHT: Record<CheckOutcome, number> = { met: 1, partial: 0.55, unknown: 0.4, "not-met": 0 };

export function assessRcip(profile: MigrationProfile, pathway: Pathway): PathwayAssessment {
  const a = { ...emptyRcipAnswers(), ...(profile.rcip ?? {}) };
  const checks: EligibilityCheck[] = [];
  const push = (factor: string, outcome: CheckOutcome, detail: string) => checks.push({ factor, outcome, detail });

  // Job offer
  const offer = profile.hasJobOffer;
  push(
    RCIP_FACTORS.jobOffer,
    offer === "yes" ? "met" : offer === "no" ? "not-met" : "unknown",
    offer === "yes"
      ? "You told us you have a Canadian job offer."
      : offer === "no"
        ? "You need a valid job offer from a designated employer in a participating community."
        : "Tell us whether you have a Canadian job offer.",
  );

  // Designated employer
  if (offer === "no") {
    push(RCIP_FACTORS.designated, "not-met", "Your job offer must come from an employer the community has designated for this program.");
  } else {
    const d = a.employerDesignated;
    push(
      RCIP_FACTORS.designated,
      d === "yes" ? "met" : d === "no" ? "not-met" : "unknown",
      d === "yes"
        ? "You told us the employer is designated. Keep written confirmation from the community."
        : d === "no"
          ? "An offer from an employer that isn't designated by the community does not qualify."
          : "Confirm with the community that the employer is designated before relying on the offer.",
    );
  }

  // Community recommendation
  const r = a.recommendation;
  push(
    RCIP_FACTORS.recommendation,
    r === "yes" ? "met" : r === "applied" ? "partial" : r === "no" ? "not-met" : "unknown",
    r === "yes"
      ? "You told us you have a community recommendation certificate."
      : r === "applied"
        ? "You're waiting for the community's decision."
        : r === "no"
          ? "You'll need a valid recommendation certificate from the community. It usually comes after a qualifying job offer."
          : "Tell us whether you have a community recommendation.",
  );

  // Recent work experience
  const e = a.recentExperience;
  const totalYrs = profile.experienceYears;
  push(
    RCIP_FACTORS.experience,
    e === "yes" ? "met" : e === "no" ? "not-met" : "unknown",
    e === "yes"
      ? "You told us you have at least 1 year (1,560 hours) of related work in the last 3 years. Make sure your reference letters prove it."
      : e === "no"
        ? "The rule asks for at least 1 year (1,560 hours) of related work in the previous 3 years, subject to exemptions. Check IRCC's page to see whether an exemption could apply."
        : totalYrs != null
          ? `You have ${totalYrs} year(s) of experience in total, but the rule counts related work in the last 3 years only. Check your hours.`
          : "Tell us whether you have 1 year (1,560 hours) of related work in the last 3 years.",
  );

  // Language
  const lt = profile.languageTest;
  if (!lt) push(RCIP_FACTORS.language, "unknown", "Tell us whether you've taken a language test.");
  else if (lt === "none" || profile.languageBand === 0)
    push(RCIP_FACTORS.language, "not-met", "You'll need a result from an approved English or French test.");
  else
    push(
      RCIP_FACTORS.language,
      "partial",
      lt === "toefl" || lt === "oet" || lt === "other"
        ? "Check that your test is on IRCC's approved list for this program — not every English test is accepted — and compare your result with the minimum on IRCC's page."
        : "You have a test result. Check that the test is approved for this program and compare your result with the minimum on IRCC's page (JapaPlan hasn't verified it yet).",
    );

  // Education
  const ea = a.educationAssessed;
  if (!profile.education && !ea) push(RCIP_FACTORS.education, "unknown", "Add your highest education.");
  else if (ea === "yes") push(RCIP_FACTORS.education, "met", "You have a Canadian credential or an assessment. Confirm it meets the level on IRCC's page.");
  else
    push(
      RCIP_FACTORS.education,
      ea === "no" ? "partial" : "unknown",
      "You need an eligible Canadian credential or a foreign equivalent. For Nigerian qualifications this usually means an Educational Credential Assessment (ECA), where required.",
    );

  // Settlement funds
  const f = a.settlementFundsNgn;
  push(
    RCIP_FACTORS.funds,
    f == null ? "unknown" : "partial",
    f == null
      ? "Tell us how much you could show as settlement funds."
      : f === 0
        ? "You may need to show settlement funds. Check IRCC's page to see whether this applies to you and how much."
        : `You could show about ${formatNaira(f)}. JapaPlan hasn't verified the required amount yet, so compare this with IRCC's figure for your family size.`,
  );

  // Preferred community (informational)
  const c = getCommunity(a.community);
  push(
    RCIP_FACTORS.community,
    c ? "partial" : "unknown",
    c
      ? `${c.name}, ${c.province}: ${COMMUNITY_STATUS_LABEL[c.status].toLowerCase()}. Check its official instructions and employer list.`
      : "Choosing a community helps you focus your job search. You can compare them in the community directory.",
  );

  const verdict = rcipVerdict(profile, a, checks);
  const score = checks.reduce((s, x) => s + WEIGHT[x.outcome], 0) / checks.length;
  return { pathwaySlug: pathway.slug, level: LEVEL_FOR[verdict.id as RcipVerdictId], score: Math.round(score * 100), checks, verdict };
}

function rcipVerdict(profile: MigrationProfile, a: RcipAnswers, checks: EligibilityCheck[]): AssessmentVerdict {
  const by = (f: string) => checks.find((c) => c.factor === f)!;
  const core = [RCIP_FACTORS.jobOffer, RCIP_FACTORS.designated, RCIP_FACTORS.experience, RCIP_FACTORS.language, RCIP_FACTORS.education].map(by);
  const unknownCore = core.filter((c) => c.outcome === "unknown");

  const missing: string[] = [];
  if (profile.hasJobOffer === "no") missing.push("you don't have a job offer yet");
  else if (a.employerDesignated === "no") missing.push("your employer isn't designated by the community");
  if (a.recentExperience === "no") missing.push("you don't have 1 year (1,560 hours) of related work in the last 3 years, unless an exemption applies");

  if (missing.length) {
    return {
      id: "missing-key",
      label: RCIP_VERDICT_LABEL["missing-key"],
      reasons: [
        `Based on your answers, ${missing.join(", and ")}.`,
        "These are central to the program, so other steps (like the community recommendation) can't happen until they're in place.",
        "This is not a final decision: circumstances change, and IRCC's pages explain the exact rules and any exemptions.",
      ],
    };
  }

  if (unknownCore.length >= 3) {
    return {
      id: "insufficient",
      label: RCIP_VERDICT_LABEL.insufficient,
      reasons: [
        `We don't have enough answers to assess this pathway yet: ${unknownCore.map((c) => c.factor.toLowerCase()).join(", ")}.`,
        "Add these in the eligibility checker and we'll update your result.",
      ],
    };
  }

  const ready =
    profile.hasJobOffer === "yes" &&
    a.employerDesignated === "yes" &&
    a.recentExperience === "yes" &&
    by(RCIP_FACTORS.language).outcome === "partial" &&
    a.educationAssessed === "yes" &&
    a.recommendation === "yes";

  if (ready) {
    return {
      id: "potentially-suitable",
      label: RCIP_VERDICT_LABEL["potentially-suitable"],
      reasons: [
        "Your answers cover each requirement: a job offer from a designated employer, a community recommendation, recent related work, a language result and an assessed education.",
        "We can't confirm you meet the minimum language result, education level or settlement funds because JapaPlan hasn't verified those figures. Check each one on IRCC's pages before you apply.",
        "Only IRCC decides whether you qualify.",
      ],
    };
  }

  const outstanding = checks.filter((c) => c.factor !== RCIP_FACTORS.community && c.outcome !== "met").map((c) => c.factor.toLowerCase());
  return {
    id: "outstanding",
    label: RCIP_VERDICT_LABEL.outstanding,
    reasons: [
      `Nothing in your answers rules this pathway out, but some requirements are still open: ${outstanding.join(", ")}.`,
      "Work through them in order: job offer from a designated employer first, then the community recommendation, then your permanent residence application.",
    ],
  };
}
