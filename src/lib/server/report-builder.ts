import "server-only";

import type { CalculatorState, CheckOutcome, CountrySlug, MigrationProfile, Pathway, ProductId, RoadmapStageId, SourceLink } from "@/lib/types";
import { pathways, getPathway, pathwayStatusOf } from "@/data/pathways";
import { countryName } from "@/data/countries";
import { DATASET_BASIS, DATASET_COMPILED_ON } from "@/data/meta";
import {
  FAMILY_CUSTODY_AND_CONSENT_NOTES,
  FAMILY_RULES_BY_COUNTRY,
  IMMIGRATION_STATUS_LADDER,
  LICENSED_ADVISER_REGISTRIES,
  nigeriaPrepForProfile,
  REFUSAL_TOPICS,
  SETTLEMENT_BY_COUNTRY,
} from "@/data/immigration-knowledge";
import { assessAll, assessPathway, DETAILED_STATUS_LABEL, LEVEL_LABEL, pointsFor, resultLabel } from "@/lib/eligibility";
import { buildCostLines, defaultCalculatorState, describeHousehold, householdFromApplicants, householdFromProfile, householdSize, totals } from "@/lib/costs";
import { mapStage, stagesFor, standardTasks } from "@/lib/roadmap";
import { COMMUNITY_STATUS_LABEL, RCIP_COMMUNITIES, RCIP_LINKS, RCIP_REQUIREMENTS, RCIP_TRANSITION, getCommunity } from "@/data/rcip";
import { RCIP_FACTORS, emptyRcipAnswers } from "@/lib/rcip-assessment";
import { buildAuSkilledSection } from "@/lib/au-skilled-report";
import { DEFAULT_RATES, RATE_SOURCE_NOTE } from "@/lib/rates";
import { randomId } from "@/lib/utils";
import { actionsFor } from "@/lib/next-actions";
import { buildCountryRecommendations } from "./free-report-builder";
import { buildQualificationAndLicensingSection } from "@/lib/qualifications";
import {
  DISCLAIMER,
  type BudgetSection,
  type CategorisedDocumentItem,
  type DocumentChecklistSection,
  type EligibilityGapItem,
  type EligibilitySection,
  type FamilyAnalysisSection,
  type PremiumReport,
  type RcipSection,
  type ReportAssessment,
  type RoadmapSection,
  type SettlementAndRisksSection,
} from "@/lib/report-types";

function reasonForPathway(profile: MigrationProfile, pathway: Pathway, label: string): string {
  const parts: string[] = [];
  if (profile.interestedCountries?.includes(pathway.country) || profile.preferredCountry === pathway.country) {
    parts.push(`Matches your interest in ${countryName(pathway.country)}.`);
  }
  if (pathway.rules.requiresJobOffer) {
    parts.push(profile.hasJobOffer === "yes" ? "You reported a job offer to build on." : "Requires a job offer from an approved employer.");
  } else if (pathway.rules.requiresAdmission) {
    parts.push(profile.hasAdmission === "yes" ? "You reported an admission offer." : "Requires admission from an approved school.");
  } else {
    parts.push("Does not require a job offer up front.");
  }
  parts.push(`Preliminary result: ${label.toLowerCase()}.`);
  return parts.join(" ");
}

function defaultPrPathFor(p: Pathway): string {
  if (p.permanentResidencePath) return p.permanentResidencePath;
  if (p.category === "skilled-pr") return "Designed as a direct permanent residence pathway when approved.";
  if (p.category === "study") return "Temporary study permit only; permanent residence requires transitioning later to a qualifying graduate, work or skilled residence route.";
  return "Temporary work visa; check whether years on this route count toward permanent residence in the destination country.";
}

function buildEligibility(profile: MigrationProfile): EligibilitySection {
  const ranked = assessAll(profile, { objective: profile.objective || undefined });
  const targetSet = new Set<CountrySlug>(
    profile.interestedCountries?.length
      ? profile.interestedCountries
      : profile.preferredCountry
        ? [profile.preferredCountry]
        : [],
  );
  // Ensure every selected country has its top 3 pathways represented (and every other country its top 2)
  const pickedSlugs = new Set<string>();
  const selectedAssessments = [] as typeof ranked;
  const countryList: CountrySlug[] = ["canada", "united-kingdom", "australia", "new-zealand", "germany"];
  for (const c of countryList) {
    if (!targetSet.has(c)) continue;
    const forCountry = ranked.filter((a) => getPathway(a.pathwaySlug)?.country === c).slice(0, 4);
    for (const a of forCountry) {
      if (!pickedSlugs.has(a.pathwaySlug)) {
        pickedSlugs.add(a.pathwaySlug);
        selectedAssessments.push(a);
      }
    }
  }
  for (const a of ranked.slice(0, 10)) {
    if (!pickedSlugs.has(a.pathwaySlug)) {
      pickedSlugs.add(a.pathwaySlug);
      selectedAssessments.push(a);
    }
  }
  for (const c of countryList) {
    const forCountry = ranked.filter((a) => getPathway(a.pathwaySlug)?.country === c).slice(0, 2);
    for (const a of forCountry) {
      if (!pickedSlugs.has(a.pathwaySlug)) {
        pickedSlugs.add(a.pathwaySlug);
        selectedAssessments.push(a);
      }
    }
  }

  const assessments: ReportAssessment[] = selectedAssessments.map((a) => {
    const p = getPathway(a.pathwaySlug)!;
    const label = resultLabel(a);
    return {
      ...a,
      name: p.name,
      country: p.country,
      category: p.category,
      programStatus: pathwayStatusOf(p),
      programStatusNote: p.programStatusNote,
      summary: p.summary,
      languageSummary: p.language,
      financialSummary: p.financial,
      dependantsSummary: p.dependants,
      permanentResidencePath: defaultPrPathFor(p),
      limitations: p.limitations ?? [],
      verifiedOn: p.verifiedOn,
      points: pointsFor(profile, p),
      actions: actionsFor(a, p, profile),
      reason: reasonForPathway(profile, p, label),
    };
  });

  // Distil actionable eligibility gaps from the top 3 pathways
  const gapSeen = new Set<string>();
  const eligibilityGaps: EligibilityGapItem[] = [];
  for (const a of assessments.slice(0, 3)) {
    for (const c of a.checks) {
      const ds = c.detailedStatus ?? "requires-verification";
      if (ds === "meets" || ds === "likely-meets") continue;
      const key = `${a.pathwaySlug}:${c.factor}`;
      if (gapSeen.has(key)) continue;
      gapSeen.add(key);
      eligibilityGaps.push({
        factor: c.factor,
        pathwayName: a.name,
        statusLabel: DETAILED_STATUS_LABEL[ds],
        recommendation: c.detail,
        evidenceNeeded: c.evidenceNeeded,
      });
    }
  }

  const recommended = assessments
    .filter((a) => a.level === "strong" || a.level === "possible")
    .slice(0, 4)
    .map((a) => a.pathwaySlug);
  const fallback = recommended.length
    ? recommended
    : assessments
        .filter((a) => a.level === "needs-work")
        .slice(0, 3)
        .map((a) => a.pathwaySlug);
  const top = assessments[0];
  const recommendedCountries = buildCountryRecommendations(profile);
  const summary = top
    ? `Based on your assessment across all 5 destination countries, your closest option right now is ${top.name} (${countryName(top.country)}), rated ${LEVEL_LABEL[top.level].toLowerCase()}. ${
        recommended.length
          ? `${recommended.length} pathway(s) look worth pursuing further, subject to verifying each requirement below.`
          : "No single route is a clear match yet, so focus first on closing the eligibility gaps listed below before paying application fees."
      }`
    : "Complete your profile to see your assessment.";

  return { summary, recommended: fallback, recommendedCountries, assessments, eligibilityGaps };
}

function monthsBetween(months: number) {
  return Math.max(1, Math.round(months));
}

function buildBudget(profile: MigrationProfile, pathway: Pathway, calc: CalculatorState | null): BudgetSection {
  const state: CalculatorState =
    calc && calc.pathwaySlug === pathway.slug
      ? { ...calc, household: calc.household ?? householdFromApplicants(calc.applicants) }
      : defaultCalculatorState(pathway, 1, householdFromProfile(profile));
  const household = state.household!;
  const lines = buildCostLines(pathway, state);
  const t = totals(lines);
  const budget = profile.budgetNgn ?? null;
  // Shortfall is measured against the total financial preparation target (expenses + proof of funds, arrival costs counted once)
  const shortfall = Math.max(0, t.target - (budget ?? 0));
  const months = monthsBetween(profile.targetMonths || 12);
  const notes = [
    "Government fees are converted to naira using the planning exchange rates shown and their date. Bank transfer rates move daily.",
    "Estimated expenses (money you spend) are kept separate from proof of funds (money you must show, which stays yours).",
    "Your total financial preparation target counts your first weeks' rent and living costs only once, because you live on the money you showed as proof of funds.",
    "Tests, documents, flights, rent and settling-in lines are JapaPlan planning estimates. Replace them with your own quotes.",
  ];
  if (t.unconfirmedCount > 0) {
    notes.unshift(`${t.unconfirmedCount} item(s) are marked 'requires confirmation' because we could not confirm the current figure. They are not in the totals yet. Confirm the current figure on the official link and add it to your total.`);
  }
  if (householdSize(household) > 1) {
    notes.push(`Figures are worked out for ${describeHousehold(household)}, using the official family rule for each fee and funds table where one is published.`);
  }
  if (profile.financialDetails?.sourceOfFunds === "family-sponsor") {
    notes.push("Because you indicated a family sponsor, check whether your chosen route accepts third-party sponsors (many skilled PR routes require unencumbered funds held in the main applicant's or spouse's own name).");
  }
  return {
    pathwaySlug: pathway.slug,
    pathwayName: pathway.name,
    applicants: householdSize(household),
    household,
    visaYears: state.visaYears,
    rates: { ...DEFAULT_RATES, ...(state.rates ?? {}) },
    rateSourceNote: RATE_SOURCE_NOTE,
    lines,
    totals: t,
    budgetNgn: budget,
    shortfallNgn: shortfall,
    monthsToTarget: months,
    monthlySavingsNgn: Math.ceil(shortfall / months),
    notes,
  };
}

function buildDocumentChecklist(profile: MigrationProfile, pathway: Pathway): DocumentChecklistSection {
  const available: CategorisedDocumentItem[] = [];
  const toObtain: CategorisedDocumentItem[] = [];
  const requiresVerification: CategorisedDocumentItem[] = [];

  const hasValidLang = profile.languageBand > 0 && profile.languageSubScores?.valid !== "no";
  const hasCompletedEca = profile.qualificationDetails?.credentialEvaluationStatus === "completed";
  const hasInProgressEca = profile.qualificationDetails?.credentialEvaluationStatus === "in-progress";
  const hasEmpEvidence = profile.employmentDetails?.hasEvidence === "yes";
  const hasJobOffer = profile.hasJobOffer === "yes";
  const hasAdmission = profile.hasAdmission === "yes";

  for (const doc of pathway.documents) {
    const low = doc.toLowerCase();
    if (/language|ielts|celpip|pte|tef|tcf|german|a1|a2|b1|b2/.test(low)) {
      if (hasValidLang) {
        available.push({ item: doc, note: "You reported a language test result. Confirm validity (under 2 years) and individual skill minimums." });
      } else {
        toObtain.push({ item: doc, note: "Book and pass the approved test accepted for this route." });
      }
    } else if (/eca|credential|ecctis|nzqa|anabin|zab|skills assessment/.test(low)) {
      if (hasCompletedEca) {
        available.push({ item: doc, note: "You indicated your credential evaluation is completed. Verify it matches the destination body." });
      } else if (hasInProgressEca) {
        requiresVerification.push({ item: doc, note: "Marked in progress. Wait for the official assessment report before lodging." });
      } else {
        toObtain.push({ item: doc, note: "Request university transcripts early and apply to the designated assessing authority." });
      }
    } else if (/reference|employment|pay|tax|work experience/.test(low)) {
      if (hasEmpEvidence) {
        available.push({ item: doc, note: "You indicated employment documentation is available. Check that duties and hours match the occupation code." });
      } else {
        requiresVerification.push({ item: doc, note: "Obtain dated employer letters on letterhead plus payslips, bank salary credits and tax records." });
      }
    } else if (/job offer|sponsorship|contract|lmia|endorsement|accredit/.test(low)) {
      if (hasJobOffer) {
        requiresVerification.push({ item: doc, note: "You reported a job offer. Verify sponsor licence, salary threshold and official reference number." });
      } else {
        toObtain.push({ item: doc, note: "Required before submitting this application." });
      }
    } else if (/letter of acceptance|offer of place|admission|cas|coe|pal/.test(low)) {
      if (hasAdmission) {
        requiresVerification.push({ item: doc, note: "You reported an admission offer. Confirm institution licence and any required PAL/CAS/CoE." });
      } else {
        toObtain.push({ item: doc, note: "Apply to licensed institutions first." });
      }
    } else if (/police|medical|tb|biometric/.test(low)) {
      toObtain.push({ item: doc, note: "Time this carefully so the clearance or clinic certificate does not expire before decision." });
    } else if (/passport|birth|marriage|civil|degree|transcript/.test(low)) {
      requiresVerification.push({ item: doc, note: "Check name spelling consistency, validity dates and whether official certification or translation is required." });
    } else {
      toObtain.push({ item: doc });
    }
  }

  return {
    pathwayName: pathway.name,
    available,
    toObtain,
    requiresVerification,
    nigeriaPreparation: nigeriaPrepForProfile(profile, pathway),
  };
}

function buildFamilyAnalysis(profile: MigrationProfile, targetCountries: CountrySlug[]): FamilyAnalysisSection {
  const hasPartner = profile.maritalStatus === "married" || profile.maritalStatus === "partner";
  const hasDependants = (profile.dependants ?? 0) > 0;
  const hasFamilyAbroad = (profile.familyInDestination?.length ?? 0) > 0;
  const applies = hasPartner || hasDependants || hasFamilyAbroad || profile.objective === "family";

  const countriesToCover: CountrySlug[] = targetCountries.length
    ? targetCountries
    : ["canada", "united-kingdom", "australia", "new-zealand", "germany"];

  const summary = applies
    ? `You reported ${profile.maritalStatus || "family planning"} status with ${profile.dependants ?? 0} accompanying family member(s)${
        hasFamilyAbroad ? ` and close relatives in ${profile.familyInDestination!.map((c) => countryName(c)).join(", ")}` : ""
      }. Family eligibility, partner work rights, children's schooling and extra proof-of-funds rules differ substantially across countries.`
    : "You indicated you are planning to move alone (0 accompanying dependants). If your circumstances change or you have non-accompanying family members, remember that all spouses and dependent children must still be declared honestly on immigration forms.";

  return {
    applies,
    summary,
    countryRules: countriesToCover.map((c) => FAMILY_RULES_BY_COUNTRY[c]),
    custodyAndConsentNotes: FAMILY_CUSTODY_AND_CONSENT_NOTES,
  };
}

function buildSettlementAndRisks(profile: MigrationProfile, pathway: Pathway): SettlementAndRisksSection {
  const primaryCountry = SETTLEMENT_BY_COUNTRY[pathway.country];
  const priorHistoryAlert =
    profile.immigrationHistory?.priorRefusal === "yes" || profile.immigrationHistory?.priorOverstay === "yes"
      ? "Important: You indicated a previous visa refusal or overstay. Always declare every prior refusal or overstay truthfully across all five countries (Canada, the UK, Australia and New Zealand share immigration data). Obtain your official refusal reasons before reapplying and consider consulting a regulated immigration lawyer or adviser."
      : null;

  return {
    primaryCountry,
    statusLadder: IMMIGRATION_STATUS_LADDER,
    prProgressionNote: defaultPrPathFor(pathway),
    priorHistoryAlert,
    refusalTopics: REFUSAL_TOPICS,
    licensedAdvisers: LICENSED_ADVISER_REGISTRIES,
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
    if (c.factor === "Language") personal.push({ stage: "exams", title: `Prepare for and take your approved language test (${pathway.rules.languageNote})` });
    if (c.factor === "Professional licensing") {
      personal.push({
        stage: "documents",
        title: `Check destination professional recognition and licensing requirements for ${countryName(pathway.country)} before assuming you can practise`,
      });
    }
    if (c.factor === "Job offer") personal.push({ stage: "application-prep", title: "Target licensed or accredited employers and secure a qualifying job offer" });
    if (c.factor === "School admission") personal.push({ stage: "application-prep", title: "Apply to approved schools and secure your official admission letter" });
    if (c.factor === "Budget") personal.push({ stage: "documents", title: "Build verifiable savings and keep clean 4 to 6 month bank statements for fees and living funds" });
    if (c.factor === "Immigration history") {
      personal.push({ stage: "research", title: "Obtain copies of past visa refusal notices and consult a licensed adviser if needed before reapplying" });
    }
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
    timelineDisclaimer:
      "Stage windows below are a flexible preparation sequence based on your target horizon, NOT official government processing times. Visa processing, embassy waitlists and credential assessments vary widely.",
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
  const documentChecklist = has("roadmap") ? buildDocumentChecklist(profile, chosen) : undefined;
  const familyAnalysis = has("eligibility_report") ? buildFamilyAnalysis(profile, targetCountries) : undefined;
  const settlementAndRisks = has("roadmap") ? buildSettlementAndRisks(profile, chosen) : undefined;

  const sourceMap = new Map<string, SourceLink>();
  for (const s of chosen.sources) sourceMap.set(s.url, s);
  for (const c of elig.recommendedCountries.slice(0, 5)) {
    sourceMap.set(c.officialUrl, { label: `${c.countryName} official immigration portal`, url: c.officialUrl });
  }
  if (qualificationAndLicensing) {
    for (const s of qualificationAndLicensing.sources) sourceMap.set(s.url, s);
  }
  if (familyAnalysis) {
    for (const cr of familyAnalysis.countryRules) sourceMap.set(cr.source.url, cr.source);
  }
  if (settlementAndRisks) {
    sourceMap.set(settlementAndRisks.primaryCountry.source.url, settlementAndRisks.primaryCountry.source);
    for (const adv of settlementAndRisks.licensedAdvisers) {
      sourceMap.set(adv.url, { label: `${adv.country}: ${adv.body}`, url: adv.url });
    }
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
    documentChecklist,
    familyAnalysis,
    roadmap: has("roadmap") ? buildRoadmap(profile, chosen) : undefined,
    settlementAndRisks,
    rcip: chosen.rules.assessment === "rcip" && has("eligibility_report") ? buildRcipSection(profile, chosen) : undefined,
    auSkilled:
      has("eligibility_report") && (chosen.rules.assessment === "au-skilled" || (chosen.country === "australia" && Boolean(profile.auSkilled?.anzsco)))
        ? buildAuSkilledSection(profile, input.calculator?.rates ?? DEFAULT_RATES)
        : undefined,
    sources: [...sourceMap.values()],
    dataset: { compiledOn: DATASET_COMPILED_ON, basis: DATASET_BASIS },
    disclaimer: DISCLAIMER,
  };
}
