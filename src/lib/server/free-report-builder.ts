import "server-only";

import type { CountrySlug, MigrationProfile } from "@/lib/types";
import type { CountryRecommendation, FreeReport } from "@/lib/report-types";
import { DISCLAIMER } from "@/lib/report-types";
import { countries, countryName } from "@/data/countries";
import { getPathway } from "@/data/pathways";
import { assessAll, BAND_LABEL, EDUCATION_LABEL, GERMAN_LABEL, occupationLabel, resultLabel } from "@/lib/eligibility";
import { buildCostLines, defaultCalculatorState, totals } from "@/lib/costs";
import { formatNaira, randomId } from "@/lib/utils";

const OBJECTIVE_TEXT: Record<string, string> = {
  study: "Study abroad",
  work: "Work abroad",
  "permanent-residence": "Permanent residence",
  "healthcare-career": "Healthcare career abroad",
  family: "Move with family",
};

function explainRecommendation(profile: MigrationProfile, pathwaySlug: string, matchLabel: string): string {
  const p = getPathway(pathwaySlug);
  if (!p) return "Matched to your profile details.";
  const parts: string[] = [];
  if (profile.interestedCountries?.includes(p.country) || profile.preferredCountry === p.country) {
    parts.push(`You chose ${countryName(p.country)}.`);
  }
  if (p.rules.requiresJobOffer) {
    parts.push(
      profile.hasJobOffer === "yes"
        ? "You already have a job offer, which is the main requirement for this route."
        : "This route needs a job offer from an approved employer, so getting an offer is your main focus.",
    );
  } else if (p.rules.requiresAdmission) {
    parts.push(
      profile.hasAdmission === "yes"
        ? "You already have a school offer, which fits this study route."
        : "You will need an admission letter from an approved school before applying.",
    );
  } else {
    parts.push("You do not need a job offer up front to explore this route.");
  }
  parts.push(`Current check: ${matchLabel.toLowerCase()}.`);
  return parts.join(" ");
}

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
 * Generates the genuinely useful Free Migration Report (6 clear sections, ₦0).
 */
export function buildFreeReport(input: { firstName: string; profile: MigrationProfile }): FreeReport {
  const { firstName, profile } = input;
  const applicants = 1 + (profile.dependants ?? 0);
  const targetCountries = profile.interestedCountries?.length
    ? profile.interestedCountries
    : profile.preferredCountry
      ? [profile.preferredCountry]
      : [];

  const countryRecs = buildCountryRecommendations(profile);
  const topCountries = targetCountries.length
    ? countryRecs.filter((c) => targetCountries.includes(c.country)).concat(countryRecs.filter((c) => !targetCountries.includes(c.country)).slice(0, 2)).slice(0, 5)
    : countryRecs.slice(0, 5);

  const ranked = assessAll(profile, {
    countries: targetCountries.length ? targetCountries : undefined,
    objective: profile.objective || undefined,
  });
  const topAssessments = ranked.slice(0, 5);

  const possibleOptions = topAssessments
    .map((a) => {
      const p = getPathway(a.pathwaySlug);
      if (!p) return null;
      const matchLabel = resultLabel(a);
      return {
        pathwaySlug: p.slug,
        pathwayName: p.name,
        country: p.country,
        countryName: countryName(p.country),
        matchLabel,
        whyRecommended: explainRecommendation(profile, p.slug, matchLabel),
        jobOfferNeeded: p.rules.requiresJobOffer ? "Yes, a job offer from an approved employer is required." : "No job offer required before applying.",
        languageSummary: p.rules.languageNote,
        officialUrl: p.sources[0]?.url ?? "",
      };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);

  const costRows = topAssessments
    .slice(0, 4)
    .map((a) => getPathway(a.pathwaySlug))
    .filter((p): p is NonNullable<typeof p> => !!p)
    .map((p) => {
      const t = totals(buildCostLines(p, defaultCalculatorState(p, applicants)));
      return {
        countryName: countryName(p.country),
        pathwayName: p.name,
        spendEstimateNgn: t.spend,
        heldFundsNgn: t.held,
      };
    });

  const totalsAll = costRows.map((r) => r.spendEstimateNgn + r.heldFundsNgn);
  const lowNgn = totalsAll.length ? Math.min(...totalsAll) : 0;
  const highNgn = totalsAll.length ? Math.max(...totalsAll) : 0;

  const docSet = new Set<string>([
    "Valid international passport (check it has at least 12 months left)",
    "University degree, diploma or trade certificates and official transcripts",
    "Updated CV and work reference letters on company letterhead",
    "Police character certificate from Nigeria (and anywhere else you lived long-term)",
  ]);
  if (profile.languageBand === 0) {
    docSet.add("Approved language test result (such as IELTS, PTE, CELPIP, OET or a German test for Germany)");
  }
  for (const opt of possibleOptions.slice(0, 3)) {
    const p = getPathway(opt.pathwaySlug);
    if (p) {
      for (const d of p.documents.slice(0, 3)) docSet.add(d);
    }
  }

  const nextSteps: string[] = [
    `Shortlist 1 or 2 pathways from ${topCountries.slice(0, 3).map((c) => c.countryName).join(", ")} that fit your budget and timeline.`,
  ];
  if (profile.languageBand === 0) {
    nextSteps.push("Book and prepare for your language test early, as most work, study and residence routes need an official result.");
  }
  if (profile.hasJobOffer !== "yes" && possibleOptions.some((o) => o.jobOfferNeeded.startsWith("Yes"))) {
    nextSteps.push("Update your CV for international employers and search only official sponsor or accredited employer lists.");
  }
  nextSteps.push("Start collecting your school transcripts and work reference letters, since Nigerian transcripts can take weeks to arrive.");
  nextSteps.push("Confirm current government fees and proof-of-funds rules on the official immigration links before paying any third party.");

  const profileSummary: { label: string; value: string }[] = [
    { label: "Countries of interest", value: targetCountries.length ? targetCountries.map((c) => countryName(c)).join(", ") : "Open to all 5 countries" },
    { label: "Age", value: profile.age != null ? `${profile.age} years` : "Not given" },
    { label: "Education", value: profile.education ? EDUCATION_LABEL[profile.education] : "Not given" },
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
    countriesWorthExploring: topCountries,
    possibleOptions,
    estimatedCosts: {
      lowNgn,
      highNgn,
      includesHeldFundsNote:
        "These rough estimates combine visa fees, tests, flights, initial housing and any required living funds you must show in your bank account. Living funds stay yours to spend after you arrive.",
      breakdown: costRows,
    },
    documentsNeeded: [...docSet].slice(0, 10),
    nextSteps,
    disclaimer: DISCLAIMER,
  };
}
