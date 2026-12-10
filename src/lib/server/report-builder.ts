import "server-only";

import type { CalculatorState, MigrationProfile, Pathway, ProductId, SourceLink } from "@/lib/types";
import { pathways, getPathway } from "@/data/pathways";
import { countryName } from "@/data/countries";
import { DATASET_BASIS, DATASET_COMPILED_ON } from "@/data/meta";
import { assessAll, assessPathway, pointsFor, LEVEL_LABEL } from "@/lib/eligibility";
import { buildCostLines, defaultCalculatorState, totals } from "@/lib/costs";
import { mapStage, stagesFor, standardTasks } from "@/lib/roadmap";
import { COMMUNITY_STATUS_LABEL, RCIP_COMMUNITIES, RCIP_LINKS, RCIP_REQUIREMENTS, RCIP_TRANSITION, RCIP_VERIFICATION, getCommunity } from "@/data/rcip";
import { RCIP_FACTORS, emptyRcipAnswers } from "@/lib/rcip-assessment";
import type { CheckOutcome, RoadmapStageId } from "@/lib/types";
import { DEFAULT_RATES } from "@/lib/rates";
import { randomId } from "@/lib/utils";
import { actionsFor } from "@/lib/next-actions";
import {
  DISCLAIMER,
  type BudgetSection,
  type EligibilitySection,
  type PremiumReport,
  type RcipSection,
  type ReportAssessment,
  type RoadmapSection,
} from "@/lib/report-types";

function buildEligibility(profile: MigrationProfile): EligibilitySection {
  const ranked = assessAll(profile, { objective: profile.objective || undefined });
  const assessments: ReportAssessment[] = ranked.map((a) => {
    const p = getPathway(a.pathwaySlug)!;
    return { ...a, name: p.name, country: p.country, points: pointsFor(profile, p), actions: actionsFor(a, p, profile) };
  });
  const recommended = assessments.filter((a) => a.level === "strong" || a.level === "possible").slice(0, 3).map((a) => a.pathwaySlug);
  const fallback = recommended.length ? recommended : assessments.filter((a) => a.level === "needs-work").slice(0, 2).map((a) => a.pathwaySlug);
  const top = assessments[0];
  const summary = top
    ? `Based on the information you provided, your closest match is ${top.name} (${countryName(top.country)}) — ${LEVEL_LABEL[top.level].toLowerCase()}. ${
        recommended.length
          ? `${recommended.length} pathway(s) look realistic for you now.`
          : "No pathway is a clear match yet, but the actions below show what would change that."
      }`
    : "Complete your profile to see an assessment.";
  return { summary, recommended: fallback, assessments };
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
    "Official fees are converted to naira using the exchange rates shown; rates move daily.",
    "Proof of funds is money you must hold in your account — you usually keep it, but you cannot spend it before applying.",
    "Your estimates and variable expenses are planning figures; replace them with real quotes.",
  ];
  if (pathway.fees.some((f) => f.amountUnverified) || pathway.proofOfFunds?.amountUnverified) {
    notes.unshift("Some official amounts for this pathway are not yet verified and count as ₦0 until you enter them in the calculator from the official page. Your real total will be higher.");
  }
  if (pathway.country === "canada" && pathway.category === "skilled-pr" && (profile.dependants ?? 0) > 0) {
    notes.push("Family members add IRCC fees and increase the settlement funds required — check the official tables.");
  }
  return {
    pathwaySlug: pathway.slug,
    pathwayName: pathway.name,
    applicants: state.applicants,
    visaYears: state.visaYears,
    rates: state.rates ?? DEFAULT_RATES,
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
    if (c.factor === "Language") personal.push({ stage: "exams", title: `Prepare for and book your English test — target ${pathway.rules.languageNote}` });
    if (c.factor === "Job offer") personal.push({ stage: "application-prep", title: "Apply to at least 10 roles with approved sponsors each month until you secure an offer" });
    if (c.factor === "School admission") personal.push({ stage: "application-prep", title: "Apply to 3–5 licensed institutions to improve your chances of an offer" });
    if (c.factor === "Budget") personal.push({ stage: "documents", title: "Set up a dedicated savings account and automate your monthly savings target" });
    if (c.factor === "Work experience") personal.push({ stage: "research", title: "Ask current and past employers for detailed reference letters early" });
    if (c.factor === "Points test") personal.push({ stage: "research", title: "Re-check your points with the official calculator after each test result" });
  }
  const tasks = [
    ...personal.map((t, i) => ({ id: `${pathway.slug}:personal-${i}`, stage: mapStage(pathway, t.stage), title: t.title, personal: true, links: t.links })),
    ...standardTasks(pathway).map((t) => ({ id: t.id, stage: t.stage, title: t.title, personal: false, links: t.links })),
  ];

  let cursor = start;
  const stages = stagesFor(pathway).map((s) => {
    const span = Math.max(0.5, months * s.weight);
    const begin = cursor;
    const end = addMonths(begin, Math.round(span) || 1);
    cursor = end;
    return {
      id: s.id,
      title: s.title,
      start: begin.toISOString(),
      end: end.toISOString(),
      tasks: tasks.filter((t) => t.stage === s.id).map(({ id, title, personal, links }) => ({ id, title, personal, ...(links?.length ? { links } : {}) })),
    };
  });
  return {
    pathwaySlug: pathway.slug,
    pathwayName: pathway.name,
    startDate: start.toISOString(),
    targetDate: cursor.toISOString(),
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
      return { stage: "rcip-funds", title: "Look up the settlement-funds amount for your family size and set a monthly savings target", links: [RCIP_LINKS.funds] };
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
    const checks = a.checks.filter((c) => RCIP_REQ_FACTORS[r.id].includes(c.factor));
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
      ...(c.status === "expected" ? ["Whether it is confirmed as a participant in the permanent program"] : []),
      ...(c.website ? [] : ["Its official program website and application instructions"]),
      ...(c.prioritySectors.length ? [] : ["Its priority sectors"]),
      ...(c.eligibleOccupations.length ? [] : [`Whether it accepts your occupation${profile.occupationTitle ? ` (${profile.occupationTitle})` : ""}`]),
      ...(c.designatedEmployers.length ? [] : ["Its current list of designated employers and vacancies"]),
    ],
  })).sort((x, y) => Number(y.preferred) - Number(x.preferred) || Number(y.sameProvince) - Number(x.sameProvince));
  return {
    verdict: a.verdict!,
    gaps,
    communities,
    transition: { announcedOn: RCIP_TRANSITION.announcedOn, pilotClosesOn: RCIP_TRANSITION.pilotClosesOn, body: RCIP_TRANSITION.body, source: RCIP_TRANSITION.source },
    verificationNote: RCIP_VERIFICATION.note,
  };
}

export function buildPremiumReport(input: {
  profile: MigrationProfile;
  pathwaySlug: string;
  calculator: CalculatorState | null;
  grants: ProductId[];
  references: string[];
}): PremiumReport {
  const { profile, grants } = input;
  const pathway =
    getPathway(input.pathwaySlug) ??
    pathways.find((p) => p.country === profile.preferredCountry && p.objectives.includes(profile.objective as never)) ??
    pathways.find((p) => p.country === profile.preferredCountry) ??
    pathways[0];

  const report: PremiumReport = {
    id: randomId("rpt"),
    references: input.references,
    products: grants,
    generatedAt: new Date().toISOString(),
    profile,
    destination: pathway.country,
    pathwaySlug: pathway.slug,
    sources: [],
    dataset: { compiledOn: DATASET_COMPILED_ON, basis: DATASET_BASIS },
    disclaimer: DISCLAIMER,
  };
  if (grants.includes("eligibility_report")) report.eligibility = buildEligibility(profile);
  if (grants.includes("budget_report")) report.budget = buildBudget(profile, pathway, input.calculator);
  if (grants.includes("roadmap")) report.roadmap = buildRoadmap(profile, pathway);
  if (pathway.rules.assessment === "rcip" && grants.includes("eligibility_report")) {
    report.rcip = buildRcipSection(profile, pathway);
  }

  const sources = new Map<string, SourceLink>();
  for (const s of pathway.sources) sources.set(s.url, s);
  if (report.eligibility) {
    for (const slug of report.eligibility.recommended) for (const s of getPathway(slug)?.sources ?? []) sources.set(s.url, s);
  }
  report.sources = [...sources.values()];
  return report;
}
