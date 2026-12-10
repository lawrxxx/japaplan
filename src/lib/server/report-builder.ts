import "server-only";

import type { CalculatorState, MigrationProfile, Pathway, ProductId, SourceLink } from "@/lib/types";
import { pathways, getPathway } from "@/data/pathways";
import { countryName } from "@/data/countries";
import { DATASET_BASIS, DATASET_COMPILED_ON } from "@/data/meta";
import { assessAll, assessPathway, pointsFor, LEVEL_LABEL } from "@/lib/eligibility";
import { buildCostLines, defaultCalculatorState, totals } from "@/lib/costs";
import { STAGES, standardTasks } from "@/lib/roadmap";
import { DEFAULT_RATES } from "@/lib/rates";
import { randomId } from "@/lib/utils";
import {
  DISCLAIMER,
  type BudgetSection,
  type EligibilitySection,
  type PremiumReport,
  type ReportAssessment,
  type RoadmapSection,
} from "@/lib/report-types";

/* ------------------------------ actions ------------------------------ */

function actionsFor(a: ReturnType<typeof assessPathway>, pathway: Pathway, profile: MigrationProfile): string[] {
  const out: string[] = [];
  for (const c of a.checks) {
    if (c.outcome === "met") continue;
    switch (c.factor) {
      case "Language":
        out.push(
          profile.languageBand === 0
            ? `Book an approved English test. Aim for ${pathway.rules.languageNote}.`
            : `Retake your English test to reach ${pathway.rules.languageNote}.`,
        );
        break;
      case "Job offer":
        out.push("Apply to employers who are licensed/approved sponsors and secure a qualifying job offer.");
        break;
      case "School admission":
        out.push("Apply to licensed/designated institutions and secure an offer before applying for the visa.");
        break;
      case "Work experience":
        out.push(`Build at least ${pathway.rules.minExperienceYears} year(s) of paid, skilled experience in one occupation, with reference letters.`);
        break;
      case "Education":
        out.push("Consider further study to meet the minimum qualification level, or a different pathway.");
        break;
      case "Points test":
        out.push("Increase your points: higher language scores have the biggest effect, then experience and education.");
        break;
      case "Budget":
        out.push("Increase savings or adjust your timeline — see the budget section for a monthly savings target.");
        break;
      case "Age":
        out.push("This pathway's age rules don't fit your profile — focus on other recommended pathways.");
        break;
      case "Occupation":
        out.push("This route is for specific occupations — consider routes open to your occupation.");
        break;
      default:
        if (c.outcome === "unknown") out.push(`Complete your profile: ${c.factor.toLowerCase()}.`);
    }
  }
  return [...new Set(out)];
}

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
  const personal: { stage: (typeof STAGES)[number]["id"]; title: string }[] = [];
  for (const c of assessment.checks) {
    if (c.outcome === "met") continue;
    if (c.factor === "Language") personal.push({ stage: "exams", title: `Prepare for and book your English test — target ${pathway.rules.languageNote}` });
    if (c.factor === "Job offer") personal.push({ stage: "application-prep", title: "Apply to at least 10 roles with approved sponsors each month until you secure an offer" });
    if (c.factor === "School admission") personal.push({ stage: "application-prep", title: "Apply to 3–5 licensed institutions to improve your chances of an offer" });
    if (c.factor === "Budget") personal.push({ stage: "documents", title: "Set up a dedicated savings account and automate your monthly savings target" });
    if (c.factor === "Work experience") personal.push({ stage: "research", title: "Ask current and past employers for detailed reference letters early" });
    if (c.factor === "Points test") personal.push({ stage: "research", title: "Re-check your points with the official calculator after each test result" });
  }
  const tasks = [
    ...personal.map((t, i) => ({ id: `${pathway.slug}:personal-${i}`, stage: t.stage, title: t.title, personal: true })),
    ...standardTasks(pathway).map((t) => ({ id: t.id, stage: t.stage, title: t.title, personal: false })),
  ];

  let cursor = start;
  const stages = STAGES.map((s) => {
    const span = Math.max(0.5, months * s.weight);
    const begin = cursor;
    const end = addMonths(begin, Math.round(span) || 1);
    cursor = end;
    return {
      id: s.id,
      title: s.title,
      start: begin.toISOString(),
      end: end.toISOString(),
      tasks: tasks.filter((t) => t.stage === s.id).map(({ id, title, personal }) => ({ id, title, personal })),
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

  const sources = new Map<string, SourceLink>();
  for (const s of pathway.sources) sources.set(s.url, s);
  if (report.eligibility) {
    for (const slug of report.eligibility.recommended) for (const s of getPathway(slug)?.sources ?? []) sources.set(s.url, s);
  }
  report.sources = [...sources.values()];
  return report;
}
