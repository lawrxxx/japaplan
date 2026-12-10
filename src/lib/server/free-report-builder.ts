import "server-only";

import type { CountrySlug, MigrationProfile } from "@/lib/types";
import type { CountryRecommendation, FreeReport } from "@/lib/report-types";
import { DISCLAIMER } from "@/lib/report-types";
import { countries, countryName } from "@/data/countries";
import { getPathway, pathways } from "@/data/pathways";
import { assessAll, BAND_LABEL, EDUCATION_LABEL, GERMAN_LABEL, occupationLabel, resultLabel } from "@/lib/eligibility";
import {
  buildQualificationFreeSummary,
  hasRegulatedProfession,
  professionalFieldDisplay,
  registrationSummary,
} from "@/lib/qualifications";
import { buildCostLines, defaultCalculatorState, totals } from "@/lib/costs";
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
  const applicants = 1 + (profile.dependants ?? 0);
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
      .map((a) => getPathway(a.pathwaySlug))
      .filter((p): p is NonNullable<typeof p> => !!p)
      .map((p) => totals(buildCostLines(p, defaultCalculatorState(p, applicants))).grand);

    const broadCostMinNgn = costValues.length ? Math.min(...costValues) : 0;
    const broadCostMaxNgn = costValues.length ? Math.max(...costValues) : 0;
    const matchLabel = resultLabel(best);

    const reasons: string[] = [];
    if (chosen.has(c.slug)) reasons.push(`You listed ${c.name} as one of your target countries.`);
    reasons.push(`${bestPathway.name} is your closest option here (${matchLabel.toLowerCase()}).`);
    if (c.slug === "germany" && profile.hasJobOffer !== "yes") {
      reasons.push("Germany's Opportunity Card lets qualified applicants enter for up to 1 year to look for work.");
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
      label === "Strong match" ? 0 : label === "Worth exploring" || label === "Potentially suitable" ? 1 : label === "Needs preparation" ? 2 : 3;
    return rank(a.matchLabel) - rank(b.matchLabel);
  });
}

/**
 * Generates the focused Free Migration Report (₦0).
 * Gives users an honest, personalised starting point while reserving detailed eligibility
 * breakdowns, itemised budgets, personalised document checklists, full 5-country comparisons
 * and step-by-step roadmaps strictly for the server-verified ₦3,000 Full Migration Report.
 */
export function buildFreeReport(input: { firstName: string; profile: MigrationProfile }): FreeReport {
  const { firstName, profile } = input;
  const applicants = 1 + (profile.dependants ?? 0);
  const targetCountries = profile.interestedCountries?.length
    ? profile.interestedCountries
    : profile.preferredCountry
      ? [profile.preferredCountry]
      : [];

  const allCountryRecs = buildCountryRecommendations(profile);
  // Free report highlights up to 3 potentially suitable starting countries (concise summary only).
  const topCountries = (
    targetCountries.length
      ? allCountryRecs
          .filter((c) => targetCountries.includes(c.country))
          .concat(allCountryRecs.filter((c) => !targetCountries.includes(c.country)).slice(0, 1))
      : allCountryRecs
  )
    .slice(0, 3)
    .map((c) => ({
      country: c.country,
      countryName: c.countryName,
      matchLabel: c.matchLabel,
      summary: c.reason,
    }));

  const ranked = assessAll(profile, {
    countries: targetCountries.length ? targetCountries : undefined,
    objective: profile.objective || undefined,
  });

  // Free report shows only 1 or 2 initial pathway suggestions with a broad eligibility indication.
  const initialPathways = ranked.slice(0, 2);
  const possibleOptions = initialPathways
    .map((a) => {
      const p = getPathway(a.pathwaySlug);
      if (!p) return null;
      return {
        pathwaySlug: p.slug,
        pathwayName: p.name,
        country: p.country,
        countryName: countryName(p.country),
        matchLabel: resultLabel(a),
        overview: p.summary,
        jobOfferNeeded: p.rules.requiresJobOffer
          ? "Requires a job offer from an approved employer."
          : p.rules.requiresAdmission
            ? "Requires an admission offer from an approved school."
            : "Does not require a job offer up front.",
      };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);

  // Broad relocation cost range only (no itemised breakdown or savings schedule).
  const candidatePathways = initialPathways
    .map((a) => getPathway(a.pathwaySlug))
    .filter((p): p is NonNullable<typeof p> => !!p);
  const totalsList = candidatePathways.map((p) => totals(buildCostLines(p, defaultCalculatorState(p, applicants))).grand);
  const lowNgn = totalsList.length ? Math.min(...totalsList) : 0;
  const highNgn = totalsList.length ? Math.max(...totalsList) : 0;

  const primaryPathway = candidatePathways[0] ?? pathways[0];

  const nextSteps: string[] = [
    `Focus your initial research on ${topCountries.slice(0, 2).map((c) => c.countryName).join(" and ")} before spending money on exams or applications.`,
  ];
  if (profile.languageBand === 0) {
    nextSteps.push("Check which approved language test your target country accepts so you can prepare early.");
  } else {
    nextSteps.push("Check whether your current language test and score meet the exact minimum on the official immigration page.");
  }
  nextSteps.push("Confirm whether your budget covers both government fees and the living funds you may need to show in your bank account.");

  const qualificationSummary = buildQualificationFreeSummary(profile);
  const qualDetails = profile.qualificationDetails;

  const profileSummary: { label: string; value: string }[] = [
    { label: "Countries of interest", value: targetCountries.length ? targetCountries.map((c) => countryName(c)).join(", ") : "Open to all 5 countries" },
    { label: "Age", value: profile.age != null ? `${profile.age} years` : "Not given" },
    { label: "Highest qualification", value: profile.education ? EDUCATION_LABEL[profile.education] : "Not given" },
    ...(qualDetails?.exactTitle?.trim() ? [{ label: "Qualification title", value: qualDetails.exactTitle.trim() }] : []),
    ...(qualDetails?.fieldOfStudy?.trim() ? [{ label: "Field of study", value: qualDetails.fieldOfStudy.trim() }] : []),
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

  return {
    id: randomId("free"),
    generatedAt: new Date().toISOString(),
    firstName: firstName.trim() || "there",
    profileSummary,
    qualificationSummary,
    countriesWorthExploring: topCountries,
    possibleOptions,
    costRange: {
      lowNgn,
      highNgn,
      note: "Broad planning range combining typical government fees, tests, flights and any living funds you may need to show. Living funds stay yours to spend after arrival.",
    },
    nextSteps,
    lockedPreview: {
      countriesCompared: countries.length,
      pathwaysAnalysed: pathways.length,
      documentItemsCount: primaryPathway.documents.length,
      roadmapStagesCount: stagesFor(primaryPathway).length,
    },
    disclaimer: DISCLAIMER,
  };
}
