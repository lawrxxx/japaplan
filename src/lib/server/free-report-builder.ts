import "server-only";

import { buildAuSkilledFree } from "@/lib/au-skilled-report";
import type { CountrySlug, MigrationProfile } from "@/lib/types";
import type { CountryRecommendation, FreeReport } from "@/lib/report-types";
import { DISCLAIMER } from "@/lib/report-types";
import { countries, countryName } from "@/data/countries";
import { getPathway, pathways } from "@/data/pathways";
import {
  assessAll,
  BAND_LABEL,
  broadEligibilityLabel,
  EDUCATION_LABEL,
  GERMAN_LABEL,
  occupationLabel,
  resultLabel,
} from "@/lib/eligibility";
import {
  buildQualificationFreeSummary,
  hasRegulatedProfession,
  professionalFieldDisplay,
  registrationSummary,
} from "@/lib/qualifications";
import { describeHousehold, evaluateBudgetGap, householdFromProfile, pathwayCostSummary } from "@/lib/costs";
import { stagesFor } from "@/lib/roadmap";
import { formatNaira, randomId } from "@/lib/utils";

const OBJECTIVE_TEXT: Record<string, string> = {
  study: "Study abroad",
  work: "Work abroad",
  "permanent-residence": "Permanent residence",
  "healthcare-career": "Healthcare career abroad",
  family: "Move with family",
};

/** Used by the paid Full Migration Report for full 5-country comparisons and recommendations. */
export function buildCountryRecommendations(profile: MigrationProfile): CountryRecommendation[] {
  const allAssessments = assessAll(profile, { objective: profile.objective || undefined });
  const household = householdFromProfile(profile);
  const chosen = new Set<CountrySlug>(
    profile.interestedCountries?.length
      ? profile.interestedCountries
      : profile.preferredCountry
        ? [profile.preferredCountry]
        : [],
  );

  const recs: CountryRecommendation[] = [];
  for (const c of countries) {
    const countryAssessments = allAssessments.filter((a) => getPathway(a.pathwaySlug)?.country === c.slug);
    const best = countryAssessments[0];
    if (!best) continue;
    const bestPathway = getPathway(best.pathwaySlug);
    if (!bestPathway) continue;

    const costValues = countryAssessments
      .slice(0, 4)
      .map((a) => getPathway(a.pathwaySlug))
      .filter((p): p is NonNullable<typeof p> => !!p)
      .map((p) => pathwayCostSummary(p, { household }).grandTotalNgn)
      .filter((n) => n > 0);

    const broadCostMinNgn = costValues.length ? Math.min(...costValues) : 0;
    const broadCostMaxNgn = costValues.length ? Math.max(...costValues) : 0;
    const matchLabel = resultLabel(best);
    const broadLabel = broadEligibilityLabel(best);

    const reasons: string[] = [];
    if (chosen.has(c.slug)) reasons.push(`You selected ${c.name} as a target destination.`);
    if (best.level === "not-yet") {
      reasons.push(`Current options in ${c.name} appear challenging based on your current answers (${bestPathway.shortName} is the closest starting point).`);
    } else {
      reasons.push(`${bestPathway.name} is your closest starting pathway here (${broadLabel.toLowerCase()}).`);
    }
    if (c.slug === "germany" && profile.hasJobOffer !== "yes" && best.level !== "not-yet") {
      reasons.push("Germany's Opportunity Card lets qualified applicants enter for up to 1 year to look for skilled work, while the EU Blue Card and Skilled Worker Visa open up once you hold a qualifying German job offer.");
    } else if (c.slug === "new-zealand" && bestPathway.slug === "nz-green-list") {
      reasons.push("Your work field aligns with roles on New Zealand's Green List.");
    }

    recs.push({
      country: c.slug,
      countryName: c.name,
      reason: reasons.join(" "),
      topPathwaySlug: bestPathway.slug,
      topPathwayName: bestPathway.name,
      matchLabel,
      broadLabel,
      broadCostMinNgn,
      broadCostMaxNgn,
      officialUrl: c.officialSite.url,
    });
  }

  return recs.sort((a, b) => {
    const aChosen = chosen.has(a.country) ? 0 : 1;
    const bChosen = chosen.has(b.country) ? 0 : 1;
    if (aChosen !== bChosen) return aChosen - bChosen;
    const rank = (label: string) =>
      label === "Potentially suitable" ? 0 : label === "Further assessment required" ? 1 : 2;
    return rank(a.broadLabel) - rank(b.broadLabel);
  });
}

/**
 * Generates the focused Free Migration Report (₦0).
 * Delivers a clean starting overview (top countries, 2 to 3 relevant pathways across chosen
 * countries, broad preliminary indication, consistent planning cost range and honest next steps)
 * while reserving 5-country comparisons, 5-tier requirement breakdowns, eligibility gaps,
 * itemised budgets, 3-bucket document checklists, family/settlement/refusal guidance and
 * dated roadmaps strictly for the server-verified Full Migration Report.
 */
export function buildFreeReport(input: { firstName: string; profile: MigrationProfile }): FreeReport {
  const { firstName, profile } = input;
  const household = householdFromProfile(profile);
  const targetCountries = profile.interestedCountries?.length
    ? profile.interestedCountries
    : profile.preferredCountry
      ? [profile.preferredCountry]
      : [];

  const allCountryRecs = buildCountryRecommendations(profile);
  // Recommend 1 to 2 potentially suitable countries in the free overview, prioritising user choices.
  const topCountries = (
    targetCountries.length
      ? allCountryRecs
          .filter((c) => targetCountries.includes(c.country))
          .concat(allCountryRecs.filter((c) => !targetCountries.includes(c.country)).slice(0, 1))
      : allCountryRecs
  )
    .slice(0, 2)
    .map((c) => ({
      country: c.country,
      countryName: c.countryName,
      matchLabel: c.broadLabel,
      summary: c.reason,
    }));

  const allEligibleRanked = assessAll(profile, {
    objective: profile.objective || undefined,
  });
  const ranked = targetCountries.length
    ? assessAll(profile, {
        countries: targetCountries,
        objective: profile.objective || undefined,
      })
    : allEligibleRanked;

  // Pick a concise, balanced set of 1 to 2 relevant initial pathways (ensuring each top selected country is represented)
  const initialPathways: typeof ranked = [];
  const pickedSlugs = new Set<string>();
  const addIfNew = (a: (typeof ranked)[number] | undefined) => {
    if (!a || pickedSlugs.has(a.pathwaySlug) || initialPathways.length >= 2) return;
    pickedSlugs.add(a.pathwaySlug);
    initialPathways.push(a);
  };

  if (targetCountries.length >= 2) {
    for (const cSlug of targetCountries.slice(0, 2)) {
      const bestInCountry = ranked.find((a) => getPathway(a.pathwaySlug)?.country === cSlug);
      addIfNew(bestInCountry);
    }
    for (const a of ranked) {
      if (initialPathways.length >= 2) break;
      if (a.level !== "not-yet") addIfNew(a);
    }
  } else {
    for (const a of ranked.slice(0, 2)) {
      addIfNew(a);
    }
  }

  const topAssessment = initialPathways[0];
  const broadLabel = topAssessment ? broadEligibilityLabel(topAssessment) : "Further assessment required";
  const broadExplanation =
    broadLabel === "Potentially suitable"
      ? "Your initial answers align with the core rules of at least one pathway, subject to official credential assessment, valid test scores and complete supporting documents."
      : broadLabel === "Further assessment required"
        ? "You appear to have realistic starting options to explore, though key requirements (such as language test scores, a job offer, credential evaluation or sufficient funds) need closer checking before applying."
        : "Your current profile faces notable gaps against standard immigration requirements. Focus on closing key gaps (such as language scores, qualification level, work experience or savings) before paying visa fees.";

  const possibleOptions = initialPathways
    .map((a) => {
      const p = getPathway(a.pathwaySlug);
      if (!p) return null;
      return {
        pathwaySlug: p.slug,
        pathwayName: p.name,
        country: p.country,
        countryName: countryName(p.country),
        matchLabel: broadEligibilityLabel(a),
        overview: p.summary,
        jobOfferNeeded: p.rules.requiresJobOffer
          ? "Requires a job offer from an approved employer."
          : p.rules.requiresAdmission
            ? "Requires an admission offer from an approved school."
            : "Does not require a job offer up front.",
      };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);

  // Broad indicative relocation cost range using the single central pathwayCostSummary calculator
  const candidatePathways = initialPathways
    .map((a) => getPathway(a.pathwaySlug))
    .filter((p): p is NonNullable<typeof p> => !!p);
  const summaries = candidatePathways.map((p) => pathwayCostSummary(p, { household }));
  const totalsList = summaries.map((s) => s.grandTotalNgn).filter((n) => n > 0);
  const lowNgn =
    totalsList.length > 1
      ? Math.min(...totalsList)
      : summaries[0]?.rangeLowNgn ?? (totalsList[0] ?? 0);
  const highNgn =
    totalsList.length > 1
      ? Math.max(...totalsList)
      : summaries[0]?.rangeHighNgn ?? (totalsList[0] ?? 0);

  const primaryPathway = candidatePathways[0] ?? pathways[0];
  const primaryCost = summaries[0] ?? pathwayCostSummary(primaryPathway, { household });
  const gap = evaluateBudgetGap(profile.budgetNgn, primaryCost);

  const nextSteps: string[] = [
    `Review the core requirements for ${topCountries.map((c) => c.countryName).join(" and ")} before spending money on tests or applications.`,
  ];
  if (profile.languageBand === 0) {
    nextSteps.push("Plan and sit the approved language test for your target route (such as IELTS, PTE, CELPIP or German A1/B1) so your eligibility can be verified accurately.");
  } else {
    nextSteps.push("Check whether each individual language skill score (Listening, Reading, Writing and Speaking) meets the official minimum.");
  }
  if (gap.hasBudget && !gap.coversGrandTotal && gap.shortfallGrandNgn > 0) {
    nextSteps.push(
      `Plan for a funding gap: your current budget (${formatNaira(profile.budgetNgn!)}) is about ${formatNaira(gap.shortfallGrandNgn)} below the full estimated cost including living funds for ${primaryPathway.shortName}.`,
    );
  } else {
    nextSteps.push("Separate money you must pay (non-refundable fees, tests and flights) from money you only need to show as proof of living funds.");
  }

  const qualificationSummary = buildQualificationFreeSummary(profile);
  const qualDetails = profile.qualificationDetails;

  const profileSummary: { label: string; value: string }[] = [
    { label: "Countries of interest", value: targetCountries.length ? targetCountries.map((c) => countryName(c)).join(", ") : "Open to all 5 countries" },
    { label: "Age", value: profile.age != null ? `${profile.age} years` : "Not given" },
    { label: "Highest qualification", value: profile.education ? EDUCATION_LABEL[profile.education] : "Not given" },
    ...(qualDetails?.exactTitle?.trim() ? [{ label: "Qualification title", value: qualDetails.exactTitle.trim() }] : []),
    ...(hasRegulatedProfession(profile)
      ? [
          { label: "Regulated profession", value: professionalFieldDisplay(profile) },
          { label: "Current registration", value: registrationSummary(profile) },
        ]
      : []),
    { label: "Work field", value: occupationLabel(profile) },
    { label: "Work experience", value: profile.experienceYears != null ? `${profile.experienceYears} year(s)` : "Not given" },
    { label: "English test", value: BAND_LABEL[profile.languageBand] ?? "Not given" },
    ...(profile.germanLevel && profile.germanLevel !== "none" ? [{ label: "German level", value: GERMAN_LABEL[profile.germanLevel] }] : []),
    { label: "Main goal", value: OBJECTIVE_TEXT[profile.objective] ?? "Not given" },
    { label: "Available budget", value: profile.budgetNgn != null ? formatNaira(profile.budgetNgn) : "Not given" },
  ];

  const costNoteBase =
    "Preliminary range of total financial preparation targets for your closest options: estimated expenses (fees, tests, flights, first weeks after arrival) plus any required proof of funds, with arrival costs counted once. Uses our planning exchange rates.";
  const costNote =
    gap.hasBudget && !gap.coversGrandTotal && gap.shortfallGrandNgn > 0
      ? `${costNoteBase} Based on your stated budget of ${formatNaira(profile.budgetNgn!)}, you will likely need additional savings or an eligible employer/funds exemption.`
      : costNoteBase;

  return {
    id: randomId("free"),
    generatedAt: new Date().toISOString(),
    firstName: firstName.trim() || "there",
    profileSummary,
    qualificationSummary,
    broadEligibility: {
      label: broadLabel,
      explanation: broadExplanation,
    },
    countriesWorthExploring: topCountries,
    possibleOptions,
    costRange: {
      lowNgn,
      highNgn,
      note: costNote,
      primary: {
        pathwayName: primaryPathway.name,
        householdLabel: describeHousehold(household),
        expensesNgn: primaryCost.expensesNgn,
        proofOfFundsNgn: primaryCost.proofOfFundsNgn,
        fundsStatus: primaryCost.fundsStatus,
        overlapNgn: primaryCost.overlapNgn,
        targetNgn: primaryCost.targetNgn,
        unconfirmedCount: primaryCost.unconfirmedCount,
      },
    },
    nextSteps,
    australiaSkilled: targetCountries.length === 0 || targetCountries.includes("australia") ? buildAuSkilledFree(profile) : undefined,
    lockedPreview: {
      countriesCompared: countries.length,
      pathwaysAnalysed: allEligibleRanked.length,
      documentItemsCount: primaryPathway.documents.length,
      roadmapStagesCount: stagesFor(primaryPathway).length,
    },
    disclaimer: DISCLAIMER,
  };
}
