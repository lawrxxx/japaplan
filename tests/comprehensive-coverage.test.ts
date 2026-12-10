import { describe, expect, it } from "vitest";
import { getPathway, isPathwayRecommendable, pathways, pathwaysFor } from "@/data/pathways";
import { nigeriaPrepForProfile } from "@/data/immigration-knowledge";
import { assessAll, assessPathway, broadEligibilityLabel } from "@/lib/eligibility";
import { formatCostLineAmount, buildCostLines, defaultCalculatorState } from "@/lib/costs";
import { buildFreeReport } from "@/lib/server/free-report-builder";
import { buildPremiumReport } from "@/lib/server/report-builder";
import { emptyProfile } from "@/lib/storage/schema";
import { formatNaira } from "@/lib/utils";
import type { MigrationProfile } from "@/lib/types";

function makeProfile(overrides: Partial<MigrationProfile> = {}): MigrationProfile {
  return {
    ...emptyProfile(),
    age: 30,
    nationality: "Nigerian",
    residence: "Nigeria",
    education: "bachelors",
    occupation: "technology",
    experienceYears: 5,
    maritalStatus: "married",
    dependants: 2,
    languageTest: "ielts",
    languageBand: 7,
    budgetNgn: 18_000_000,
    preferredCountry: "canada",
    interestedCountries: ["canada", "united-kingdom", "germany"],
    objective: "permanent-residence",
    hasJobOffer: "no",
    hasAdmission: "no",
    targetMonths: 12,
    ...overrides,
  };
}

describe("Comprehensive 5-country immigration coverage & Free vs Paid report architecture", () => {
  it("covers all 5 countries with expanded legitimate pathways and official HTTPS links", () => {
    expect(pathways.length).toBeGreaterThanOrEqual(40);
    expect(pathwaysFor("canada").length).toBeGreaterThanOrEqual(10);
    expect(pathwaysFor("united-kingdom").length).toBeGreaterThanOrEqual(8);
    expect(pathwaysFor("australia").length).toBeGreaterThanOrEqual(8);
    expect(pathwaysFor("new-zealand").length).toBeGreaterThanOrEqual(7);
    expect(pathwaysFor("germany").length).toBeGreaterThanOrEqual(8);

    for (const p of pathways) {
      expect(p.sources.length).toBeGreaterThan(0);
      for (const s of p.sources) {
        expect(s.url.startsWith("https://")).toBe(true);
      }
    }
  });

  it("flags restricted NZ RSE seasonal visa as ineligible scope for Nigerian citizens", () => {
    const rse = getPathway("nz-rse-seasonal")!;
    expect(rse).toBeDefined();
    const res = assessPathway(makeProfile({ nationality: "Nigerian", hasJobOffer: "yes" }), rse);
    expect(res.level).toBe("not-yet");
    expect(res.checks.some((c) => c.factor === "Eligibility scope" && c.detailedStatus === "does-not-meet")).toBe(true);
  });

  it("never treats paused, closed or replaced pathways as recommendable", () => {
    const sample = { ...pathways[0], programStatus: "paused" as const };
    expect(isPathwayRecommendable(sample)).toBe(false);
    const res = assessPathway(makeProfile(), sample);
    expect(res.level).toBe("not-yet");
    expect(res.checks.some((c) => c.factor === "Programme status" && c.detailedStatus === "does-not-meet")).toBe(true);
  });

  it("checks individual language sub-scores and expiry rather than relying only on overall score", () => {
    const fsw = getPathway("canada-express-entry-fsw")!;
    const weakWriting = assessPathway(
      makeProfile({
        languageTest: "ielts",
        languageBand: 7,
        languageSubScores: { listening: 8, reading: 7.5, writing: 5.5, speaking: 7, valid: "yes" },
      }),
      fsw,
    );
    const langCheck = weakWriting.checks.find((c) => c.factor === "Language");
    expect(langCheck?.outcome).toBe("not-met");
    expect(langCheck?.detailedStatus).toBe("does-not-meet");
    expect(langCheck?.detail).toContain("5.5");

    const expired = assessPathway(
      makeProfile({
        languageTest: "ielts",
        languageBand: 8,
        languageSubScores: { listening: 8, reading: 8, writing: 8, speaking: 8, valid: "no" },
      }),
      fsw,
    );
    expect(expired.checks.find((c) => c.factor === "Language")?.detailedStatus).toBe("does-not-meet");
  });

  it("flags unpaid experience and prior visa refusals with evidence guidance", () => {
    const fsw = getPathway("canada-express-entry-fsw")!;
    const res = assessPathway(
      makeProfile({
        employmentDetails: { paid: "no", employmentType: "full-time", hasEvidence: "no" },
        immigrationHistory: { priorRefusal: "yes", priorOverstay: "no" },
      }),
      fsw,
    );
    expect(res.checks.find((c) => c.factor === "Work experience")?.detailedStatus).toBe("does-not-meet");
    const hist = res.checks.find((c) => c.factor === "Immigration history");
    expect(hist?.detailedStatus).toBe("requires-verification");
    expect(hist?.evidenceNeeded).toBeTruthy();
  });

  it("produces conditional Nigeria-specific preparation without giving every applicant the same tests", () => {
    const uk = getPathway("uk-skilled-worker")!;
    const ca = getPathway("canada-express-entry-fsw")!;
    const de = getPathway("de-opportunity-card")!;
    const profile = makeProfile({ dependants: 0, maritalStatus: "single" });

    const ukPrep = nigeriaPrepForProfile(profile, uk).map((i) => i.id);
    const caPrep = nigeriaPrepForProfile(profile, ca).map((i) => i.id);
    const dePrep = nigeriaPrepForProfile(profile, de).map((i) => i.id);

    expect(ukPrep).toContain("ng-uk-tb");
    expect(caPrep).not.toContain("ng-uk-tb");
    expect(caPrep).toContain("ng-panel-medical");
    expect(dePrep).toContain("ng-legalisation");
    expect(ukPrep).not.toContain("ng-legalisation");
    expect(ukPrep).not.toContain("ng-custody");
  });

  it("never displays NGN 0 for unverified official fees", () => {
    const pnp = getPathway("canada-pnp")!;
    const lines = buildCostLines(pnp, defaultCalculatorState(pnp, 1));
    const provFee = lines.find((l) => l.id === "ca-pnp-prov")!;
    expect(provFee.unverified).toBe(true);
    expect(formatCostLineAmount(provFee, formatNaira)).toBe("Confirm on official site");
    expect(lines.some((l) => l.category === "contingency")).toBe(true);
  });

  it("keeps Free Report concise (1-2 countries, 1-2 pathways, 3 broad labels) with zero premium leaks", () => {
    const profile = makeProfile();
    const free = buildFreeReport({ firstName: "Amaka", profile });
    expect(free.countriesWorthExploring.length).toBeLessThanOrEqual(2);
    expect(free.possibleOptions.length).toBeLessThanOrEqual(2);
    expect(["Potentially suitable", "Further assessment required", "Currently appears challenging"]).toContain(
      free.broadEligibility.label,
    );
    expect("documentChecklist" in free).toBe(false);
    expect("familyAnalysis" in free).toBe(false);
    expect("settlementAndRisks" in free).toBe(false);
    expect("eligibilityGaps" in free).toBe(false);
    expect(JSON.stringify(free)).not.toContain("—");
  });

  it("builds all 12 Full Migration Report sections cleanly with 5-tier checks and zero em dashes", () => {
    const profile = makeProfile({
      qualificationDetails: {
        exactTitle: "B.Sc. Computer Science",
        credentialEvaluationStatus: "completed",
      },
      employmentDetails: { employmentType: "full-time", paid: "yes", hasEvidence: "yes" },
      immigrationHistory: { priorRefusal: "yes", priorOverstay: "no" },
    });
    const full = buildPremiumReport({
      profile,
      pathwaySlug: "canada-express-entry-fsw",
      calculator: null,
      grants: ["bundle"],
      references: ["chk_test_123456"],
    });

    expect(full.eligibility?.recommendedCountries.length).toBe(5);
    expect(full.eligibility?.assessments.length).toBeGreaterThanOrEqual(10);
    expect(full.eligibility?.assessments[0].checks.every((c) => Boolean(c.detailedStatus && c.evidenceNeeded))).toBe(true);
    expect(full.eligibility?.eligibilityGaps.length).toBeGreaterThan(0);
    expect(full.budget?.rateSourceNote).toBeTruthy();
    expect(full.documentChecklist?.available.length).toBeGreaterThan(0);
    expect(full.documentChecklist?.nigeriaPreparation.length).toBeGreaterThan(0);
    expect(full.qualificationAndLicensing).toBeDefined();
    expect(full.familyAnalysis?.applies).toBe(true);
    expect(full.familyAnalysis?.countryRules.length).toBeGreaterThanOrEqual(3);
    expect(full.roadmap?.timelineDisclaimer).toContain("NOT official government processing times");
    expect(full.settlementAndRisks?.statusLadder.length).toBe(4);
    expect(full.settlementAndRisks?.priorHistoryAlert).toContain("previous visa refusal");
    expect(full.settlementAndRisks?.licensedAdvisers.length).toBe(5);
    expect(JSON.stringify(full)).not.toContain("—");

    // Verify broadEligibilityLabel covers all 3 tiers
    expect(broadEligibilityLabel({ level: "strong" })).toBe("Potentially suitable");
    expect(broadEligibilityLabel({ level: "possible" })).toBe("Further assessment required");
    expect(broadEligibilityLabel({ level: "not-yet" })).toBe("Currently appears challenging");
    expect(assessAll(profile).length).toBeGreaterThan(20);
  });
});
