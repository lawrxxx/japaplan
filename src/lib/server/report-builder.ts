import "server-only";

import type { CalculatorState, MigrationProfile, Pathway, ProductId, SourceLink } from "@/lib/types";
import { pathways, getPathway } from "@/data/pathways";
import { countryName } from "@/data/countries";
import { DATASET_BASIS, DATASET_COMPILED_ON } from "@/data/meta";
import { assessAll, assessPathway, pointsFor, LEVEL_LABEL, resultLabel } from "@/lib/eligibility";
import { buildCostLines, defaultCalculatorState, totals } from "@/lib/costs";
import { mapStage, stagesFor, standardTasks } from "@/lib/roadmap";
import { COMMUNITY_STATUS_LABEL, RCIP_COMMUNITIES, RCIP_LINKS, RCIP_REQUIREMENTS, RCIP_TRANSITION, getCommunity } from "@/data/rcip";
import { RCIP_FACTORS, emptyRcipAnswers } from "@/lib/rcip-assessment";
import type { CheckOutcome, RoadmapStageId } from "@/lib/types";
import { DEFAULT_RATES } from "@/lib/rates";
import { randomId } from "@/lib/utils";
import { actionsFor } from "@/lib/next-actions";
import { buildCountryRecommendations } from "./free-report-builder";
import { buildQualificationAndLicensingSection } from "@/lib/qualifications";
import {
  DISCLAIMER,
  type BudgetSection,
  type EligibilitySection,
  type PremiumReport,
  type RcipSection,
  type ReportAssessment,
  type RoadmapSection,
} from "@/lib/report-types";

function reasonForPathway(profile: MigrationProfile, pathway: Pathway, label: string): string {
  const parts: string[] = [];
  if (profile.interestedCountries?.includes(pathway.country) || profile.preferredCountry === pathway.country) {
    parts.push(`Matches your interest in ${countryName(pathway.country)}.`);
  }
  if (pathway.rules.requiresJobOffer) {
    parts.push(profile.hasJobOffer === "yes" ? "You have a job offer to build on." : "Requires a job offer from an approved employer.");
  } else if (pathway.rules.requiresAdmission) {
    parts.push(profile.hasAdmission === "yes" ? "You already have a school offer." : "Requires admission from an approved school.");
  } else {
    parts.push("Does not require a job offer up front.");
  }
  parts.push(`Preliminary result: ${label.toLowerCase()}.`);
  return parts.join(" ");
}

function buildEligibility(profile: MigrationProfile): EligibilitySection {
  const ranked = assessAll(profile, { objective: profile.objective || undefined });
  const assessments: ReportAssessment[] = ranked.map((a) => {
    const p = getPathway(a.pathwaySlug)!;
    const label = resultLabel(a);
    return {
      ...a,
      name: p.name,
      country: p.country,
      points: pointsFor(profile, p),
      actions: actionsFor(a, p, profile),
      reason: reasonForPathway(profile, p, label),
    };
  });
  const recommended = assessments.filter((a) => a.level === "strong" || a.level === "possible").slice(0, 4).map((a) => a.pathwaySlug);
  const fallback = recommended.length ? recommended : assessments.filter((a) => a.level === "needs-work").slice(0, 3).map((a) => a.pathwaySlug);
  const top = assessments[0];
  const recommendedCountries = buildCountryRecommendations(profile);
  const summary = top
    ? `Based on your answers across all 5 countries, your closest option right now is ${top.name} (${countryName(top.country)}), rated ${LEVEL_LABEL[top.level].toLowerCase()}. ${
        recommended.length
          ? `${recommended.length} option(s) look realistic for you to explore now.`
          : "No option is a clear fit yet, so the steps below show what to work on first."
      }`
    : "Complete your profile to see your assessment.";
  return { summary, recommended: fallback, recommendedCountries, assessments };
}

function monthsBetween(months: number) {
  return Math.max(1, Math.round(months));
}

function buildBudget(profile: MigrationProfile, pathway: Pathway, calc: CalculatorState | null): BudgetSection {
  const state: CalculatorState =
    calc && calc.pathwaySlug === pathway.slug ? calc : defaultCalculatorState(pathway, 1 + (profile.dependants || 0));
  const lines = buildCostLines(pathway, state);
  const t = totals(lines);
  const budget = profile.budgetNgn ?? null;
  const shortfall = Math.max(0, t.grand - (budget ?? 0));
  const months = monthsBetween(profile.targetMonths || 12);
  const notes = [
    "Government fees are converted to naira using the planning exchange rates shown. Bank rates move daily.",
    "Living funds you must show are money you keep to support yourself when you arrive, not a fee paid to the government.",
    "Estimated and variable costs are starting figures that you can replace with your own quotes.",
  ];
  if (pathway.fees.some((f) => f.amountUnverified) || pathway.proofOfFunds?.amountUnverified) {
    notes.unshift("Some fees for this program vary by family size or official fee schedule. Confirm the current figure on the official link and add it to your total.");
  }
  if (pathway.country === "canada" && pathway.category === "skilled-pr" && (profile.dependants ?? 0) > 0) {
    notes.push("Family members add government fees and increase the living money you need to show. Check the official IRCC table.");
  }
  return {
    pathwaySlug: pathway.slug,
    pathwayName: pathway.name,
    applicants: state.applicants,
    visaYears: state.visaYears,
    rates: { ...DEFAULT_RATES, ...(state.rates ?? {}) },
    lines,
    totals: t,
    budgetNgn: budget,
    shortfallNgn: shortfall,
    monthsToTarget: months,
    monthlySavingsNgn: Math.ceil(shortfall / months),
    notes,
  };
}

function addMonths(d: Date, m: number): Date {
  const x = new Date(d);
  x.setMonth(x.getMonth() + m);
  return x;
}

function buildRoadmap(profile: MigrationProfile, pathway: Pathway): RoadmapSection {
  const start = new Date();
  const [minM, maxM] = pathway.planningMonths;
  const months = Math.min(Math.max(profile.targetMonths || maxM, minM), 36);
  const assessment = assessPathway(profile, pathway);
  const personal: { stage: RoadmapStageId; title: string; links?: SourceLink[] }[] = [];
  const isRcip = pathway.rules.assessment === "rcip";
  for (const c of assessment.checks) {
    if (c.outcome === "met") continue;
    if (isRcip) {
      const t = rcipPersonalTask(c.factor, c.outcome);
      if (t) personal.push(t);
      continue;
    }
    if (c.factor === "Language") personal.push({ stage: "exams", title: `Prepare for and take your language test (${pathway.rules.languageNote})` });
    if (c.factor === "Professional licensing") {
      personal.push({
        stage: "documents",
        title: `Check destination professional recognition and licensing requirements for ${countryName(pathway.country)} before assuming you can practise`,
      });
    }
    if (c.factor === "Job offer") personal.push({ stage: "application-prep", title: "Target approved employers and secure a qualifying job offer" });
    if (c.factor === "School admission") personal.push({ stage: "application-prep", title: "Apply to approved schools and get your admission letter" });
    if (c.factor === "Budget") personal.push({ stage: "documents", title: "Build your savings and keep clear bank statements for living funds" });
  }
  const baseTasks = standardTasks(pathway);
  const all = [
    ...personal.map((t, i) => ({ id: `personal-${i}`, stage: mapStage(pathway, t.stage), title: t.title, personal: true, links: t.links })),
    ...baseTasks.map((t) => ({ id: t.id, stage: t.stage, title: t.title, personal: false, links: t.links })),
  ];
  let cursor = 0;
  const stages = stagesFor(pathway).map((s) => {
    const sStart = addMonths(start, Math.round(cursor * months));
    cursor += s.weight;
    const sEnd = addMonths(start, Math.round(cursor * months));
    return {
      id: s.id,
      title: s.title,
      start: sStart.toISOString(),
      end: sEnd.toISOString(),
      tasks: all.filter((t) => t.stage === s.id).map(({ id, title, personal: isP, links }) => ({ id, title, personal: isP, links })),
    };
  });
  return {
    pathwaySlug: pathway.slug,
    pathwayName: pathway.name,
    startDate: start.toISOString(),
    targetDate: addMonths(start, months).toISOString(),
    planningMonths: pathway.planningMonths,
    stages,
    documents: pathway.documents,
  };
}

function rcipPersonalTask(factor: string, outcome: CheckOutcome): { stage: RoadmapStageId; title: string; links?: SourceLink[] } | null {
  switch (factor) {
    case RCIP_FACTORS.community:
      return { stage: "rcip-communities", title: "Pick one or two participating communities from the directory to focus your job search", links: [RCIP_LINKS.announcement] };
    case RCIP_FACTORS.jobOffer:
      return { stage: "rcip-job-offer", title: "Apply to designated employers in your chosen communities every month until you secure an offer", links: [RCIP_LINKS.eligibility] };
    case RCIP_FACTORS.designated:
      return { stage: "rcip-employers", title: "Get written confirmation from the community that your employer is designated", links: [RCIP_LINKS.eligibility] };
    case RCIP_FACTORS.recommendation:
      return outcome === "partial"
        ? { stage: "rcip-recommendation", title: "Follow up with the community on your recommendation and keep documents ready", links: [RCIP_LINKS.eligibility] }
        : { stage: "rcip-recommendation", title: "Prepare your community recommendation application as soon as you have a qualifying offer", links: [RCIP_LINKS.eligibility] };
    case RCIP_FACTORS.experience:
      return { stage: "rcip-experience", title: "Work out your related hours for the last 3 years and check IRCC's exemptions", links: [RCIP_LINKS.workExperience] };
    case RCIP_FACTORS.language:
      return { stage: "rcip-language", title: "Confirm your test is approved for the RCIP and your result meets IRCC's minimum", links: [RCIP_LINKS.language] };
    case RCIP_FACTORS.education:
      return { stage: "rcip-education", title: "Start your Educational Credential Assessment now if IRCC requires one for you", links: [RCIP_LINKS.education] };
    case RCIP_FACTORS.funds:
      return { stage: "rcip-funds", title: "Look up the living-funds amount for your family size and set a monthly savings target", links: [RCIP_LINKS.funds] };
    default:
      return null;
  }
}

const RCIP_REQ_FACTORS: Record<string, string[]> = {
  "job-offer": [RCIP_FACTORS.jobOffer, RCIP_FACTORS.designated],
  recommendation: [RCIP_FACTORS.recommendation],
  experience: [RCIP_FACTORS.experience],
  language: [RCIP_FACTORS.language],
  education: [RCIP_FACTORS.education],
  funds: [RCIP_FACTORS.funds],
};
const OUTCOME_RANK: Record<CheckOutcome, number> = { "not-met": 0, unknown: 1, partial: 2, met: 3 };

export function buildRcipSection(profile: MigrationProfile, pathway: Pathway): RcipSection {
  const a = assessPathway(profile, pathway);
  const gaps = RCIP_REQUIREMENTS.map((r) => {
    const checks = a.checks.filter((c) => (RCIP_REQ_FACTORS[r.id] ?? []).includes(c.factor));
    const worst = [...checks].sort((x, y) => OUTCOME_RANK[x.outcome] - OUTCOME_RANK[y.outcome])[0];
    return {
      id: r.id,
      title: r.title,
      rule: r.rule,
      outcome: worst?.outcome ?? "unknown",
      detail: checks.map((c) => c.detail).join(" "),
      meaning: r.meaning,
      prepare: r.prepare,
      source: r.source,
    };
  });
  const answers = { ...emptyRcipAnswers(), ...(profile.rcip ?? {}) };
  const preferred = getCommunity(answers.community);
  const communities = RCIP_COMMUNITIES.map((c) => ({
    id: c.id,
    name: c.name,
    province: c.province,
    statusLabel: COMMUNITY_STATUS_LABEL[c.status],
    preferred: c.id === preferred?.id,
    sameProvince: !!preferred && c.province === preferred.province && c.id !== preferred.id,
    website: c.website,
    prioritySectors: c.prioritySectors,
    eligibleOccupations: c.eligibleOccupations,
    designatedEmployers: c.designatedEmployers.length,
    toCheck: [
      ...(c.status === "expected" ? ["Confirm participation in the permanent program on IRCC"] : []),
      ...(c.website ? [] : ["Find its official program website and application instructions"]),
      ...(c.prioritySectors.length ? [] : ["Check its priority sectors"]),
      ...(c.eligibleOccupations.length ? [] : [`Check whether it accepts your occupation${profile.occupationTitle ? ` (${profile.occupationTitle})` : ""}`]),
      ...(c.designatedEmployers.length ? [] : ["Check its current list of designated employers and job openings"]),
    ],
  })).sort((x, y) => Number(y.preferred) - Number(x.preferred) || Number(y.sameProvince) - Number(x.sameProvince));

  return {
    verdict: a.verdict ?? { id: "missing", label: "Preliminary review", reasons: [] },
    gaps,
    communities,
    transition: {
      announcedOn: RCIP_TRANSITION.announcedOn,
      pilotClosesOn: RCIP_TRANSITION.pilotClosesOn,
      body: RCIP_TRANSITION.body,
      source: RCIP_TRANSITION.source,
    },
    note: "Community priority sectors, designated employer lists and official fees can change. Confirm each detail on the IRCC and community websites before applying.",
  };
}

export function buildPremiumReport(input: {
  profile: MigrationProfile;
  pathwaySlug: string;
  calculator: CalculatorState | null;
  grants: ProductId[];
  references: string[];
}): PremiumReport {
  const { profile, grants, references } = input;
  const elig = buildEligibility(profile);
  const chosen = getPathway(input.pathwaySlug) ?? getPathway(elig.recommended[0]) ?? pathways[0];
  const has = (p: ProductId) => grants.includes(p) || grants.includes("bundle");

  const targetCountries = profile.interestedCountries?.length
    ? profile.interestedCountries
    : profile.preferredCountry
      ? [profile.preferredCountry]
      : elig.recommendedCountries.map((c) => c.country);
  const qualificationAndLicensing = has("eligibility_report")
    ? buildQualificationAndLicensingSection(profile, targetCountries)
    : undefined;

  const sourceMap = new Map<string, SourceLink>();
  for (const s of chosen.sources) sourceMap.set(s.url, s);
  for (const c of elig.recommendedCountries.slice(0, 5)) {
    sourceMap.set(c.officialUrl, { label: `${c.countryName} official immigration portal`, url: c.officialUrl });
  }
  if (qualificationAndLicensing) {
    for (const s of qualificationAndLicensing.sources) sourceMap.set(s.url, s);
  }
  if (has("eligibility_report")) {
    for (const a of elig.assessments.slice(0, 6)) {
      const p = getPathway(a.pathwaySlug);
      if (p) for (const s of p.sources) sourceMap.set(s.url, s);
    }
  }

  return {
    id: randomId("rpt"),
    references,
    products: grants,
    generatedAt: new Date().toISOString(),
    profile,
    destination: chosen.country,
    pathwaySlug: chosen.slug,
    eligibility: has("eligibility_report") ? elig : undefined,
    qualificationAndLicensing,
    budget: has("budget_report") ? buildBudget(profile, chosen, input.calculator) : undefined,
    roadmap: has("roadmap") ? buildRoadmap(profile, chosen) : undefined,
    rcip: chosen.rules.assessment === "rcip" && has("eligibility_report") ? buildRcipSection(profile, chosen) : undefined,
    sources: [...sourceMap.values()],
    dataset: { compiledOn: DATASET_COMPILED_ON, basis: DATASET_BASIS },
    disclaimer: DISCLAIMER,
  };
}
