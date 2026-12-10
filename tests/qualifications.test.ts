import { describe, expect, it } from "vitest";
import { assessPathway, australiaPoints, canadaFswPoints } from "@/lib/eligibility";
import {
  CURRENT_EDUCATION_OPTIONS,
  PROFESSIONAL_FIELD_OPTIONS,
  buildQualificationAndLicensingSection,
  buildQualificationFreeSummary,
  isLegacyAmbiguousEducation,
} from "@/lib/qualifications";
import { buildFreeReport } from "@/lib/server/free-report-builder";
import { buildPremiumReport } from "@/lib/server/report-builder";
import { migrate } from "@/lib/storage/schema";
import { profileSchema } from "@/lib/validation";
import { getPathway } from "@/data/pathways";
import type { MigrationProfile } from "@/lib/types";

function baseProfile(overrides: Partial<MigrationProfile> = {}): MigrationProfile {
  return {
    age: 30,
    nationality: "Nigerian",
    residence: "Nigeria",
    education: "bachelors",
    qualificationDetails: {
      exactTitle: "",
      fieldOfStudy: "",
      awardingInstitution: "",
      countryObtained: "Nigeria",
      yearCompleted: 2019,
    },
    professional: {
      field: "none",
      otherField: "",
      hasRegistration: "",
      registrationBody: "",
      registrationCountry: "",
      registrationStatus: "",
      relevantExperienceYears: null,
    },
    occupation: "technology",
    experienceYears: 5,
    maritalStatus: "single",
    dependants: 0,
    languageTest: "ielts",
    languageBand: 7,
    germanLevel: "none",
    budgetNgn: 18_000_000,
    preferredCountry: "canada",
    interestedCountries: ["canada", "united-kingdom", "australia", "new-zealand", "germany"],
    objective: "permanent-residence",
    hasJobOffer: "no",
    hasAdmission: "no",
    targetMonths: 12,
    updatedAt: "2026-12-10T12:00:00.000Z",
    ...overrides,
  };
}

describe("Educational qualifications and professional registration assessment", () => {
  it("exposes all 10 distinct qualification options and 13 professional background options", () => {
    expect(CURRENT_EDUCATION_OPTIONS.map((o) => o.value)).toEqual([
      "secondary",
      "ond",
      "nce",
      "hnd",
      "bachelors",
      "mbbs",
      "bds",
      "pgd",
      "masters",
      "doctorate",
    ]);
    expect(PROFESSIONAL_FIELD_OPTIONS.map((o) => o.value)).toEqual([
      "none",
      "medicine",
      "dentistry",
      "nursing",
      "physiotherapy",
      "pharmacy",
      "medical-laboratory-science",
      "radiography",
      "engineering",
      "teaching",
      "accounting",
      "law",
      "other",
    ]);
  });

  it("handles WAEC only (secondary), OND, NCE, HND, Bachelor's, PGD, Master's and PhD distinctly", () => {
    const canadaFsw = getPathway("canada-express-entry-fsw")!;
    const germanyBlueCard = getPathway("de-eu-blue-card")!;

    const waec = baseProfile({ education: "secondary", occupation: "finance-business" });
    const ond = baseProfile({ education: "ond", occupation: "finance-business" });
    const nce = baseProfile({ education: "nce", occupation: "education" });
    const hnd = baseProfile({ education: "hnd", occupation: "finance-business" });
    const bachelors = baseProfile({ education: "bachelors", occupation: "finance-business" });
    const pgd = baseProfile({ education: "pgd", occupation: "finance-business" });
    const masters = baseProfile({ education: "masters", occupation: "finance-business" });
    const phd = baseProfile({ education: "doctorate", occupation: "finance-business" });

    // Validate all profiles against backend Zod schema
    for (const p of [waec, ond, nce, hnd, bachelors, pgd, masters, phd]) {
      expect(profileSchema.safeParse(p).success).toBe(true);
    }

    // Canada FSW education points: WAEC < OND/NCE/HND < Bachelor's < Master's < PhD
    const caPts = (p: MigrationProfile) => canadaFswPoints(p).lines.find((l) => l.factor === "Education")!.points;
    expect(caPts(waec)).toBe(5);
    expect(caPts(ond)).toBe(19);
    expect(caPts(nce)).toBe(19);
    expect(caPts(hnd)).toBe(19);
    expect(caPts(bachelors)).toBe(21);
    expect(caPts(pgd)).toBe(21);
    expect(caPts(masters)).toBe(23);
    expect(caPts(phd)).toBe(25);

    // HND MUST NOT receive the same automatic points as a Bachelor's degree in Canada or Australia
    expect(caPts(hnd)).toBeLessThan(caPts(bachelors));
    const auPts = (p: MigrationProfile) => australiaPoints(p).lines.find((l) => l.factor === "Qualifications")!.points;
    expect(auPts(waec)).toBe(0);
    expect(auPts(ond)).toBe(10);
    expect(auPts(hnd)).toBe(10);
    expect(auPts(bachelors)).toBe(15);
    expect(auPts(hnd)).toBeLessThan(auPts(bachelors));
    expect(auPts(phd)).toBe(20);

    // On a degree-requiring pathway (Germany EU Blue Card, non-IT), HND is partial (needs ZAB/recognition), never auto-met
    const hndBlueCard = assessPathway(hnd, germanyBlueCard);
    const bachBlueCard = assessPathway(bachelors, germanyBlueCard);
    expect(hndBlueCard.checks.find((c) => c.factor === "Education")?.outcome).toBe("partial");
    expect(bachBlueCard.checks.find((c) => c.factor === "Education")?.outcome).toBe("met");

    // WAEC only fails minimum post-secondary/degree education requirement on Blue Card
    const waecBlueCard = assessPathway(waec, germanyBlueCard);
    expect(waecBlueCard.checks.find((c) => c.factor === "Education")?.outcome).toBe("not-met");

    // Free report shows distinct qualification and explains HND non-equivalence
    const hndFree = buildFreeReport({ firstName: "Tolu", profile: hnd });
    expect(hndFree.qualificationSummary?.highestQualification).toContain("Higher National Diploma (HND)");
    expect(hndFree.qualificationSummary?.relevanceSummary).toMatch(/separately from a bachelor's degree/i);

    // Canada FSW assessment note for HND references designated ECA body
    const hndCanada = assessPathway(hnd, canadaFsw);
    expect(hndCanada.checks.find((c) => c.factor === "Education")?.detail).toMatch(/ECA|credential assessment/i);
  });

  it("does NOT automatically give MBBS or BDS extra immigration points and distinguishes medical/dental degrees from licences", () => {
    const bachelors = baseProfile({ education: "bachelors", occupation: "other" });
    const mbbs = baseProfile({
      education: "mbbs",
      occupation: "medical-doctor",
      qualificationDetails: { exactTitle: "MBBS", fieldOfStudy: "Medicine and Surgery", awardingInstitution: "UI", countryObtained: "Nigeria", yearCompleted: 2020 },
      professional: { field: "medicine", hasRegistration: "no", registrationStatus: "not-registered" },
    });
    const bds = baseProfile({
      education: "bds",
      occupation: "allied-health",
      qualificationDetails: { exactTitle: "BDS", fieldOfStudy: "Dentistry", awardingInstitution: "UNILAG", countryObtained: "Nigeria", yearCompleted: 2020 },
      professional: { field: "dentistry", hasRegistration: "yes", registrationBody: "MDCN", registrationCountry: "Nigeria", registrationStatus: "active" },
    });

    const caEdu = (p: MigrationProfile) => canadaFswPoints(p).lines.find((l) => l.factor === "Education")!;
    const auEdu = (p: MigrationProfile) => australiaPoints(p).lines.find((l) => l.factor === "Qualifications")!;

    // No automatic bonus points over Bachelor's
    expect(caEdu(mbbs).points).toBe(caEdu(bachelors).points);
    expect(caEdu(bds).points).toBe(caEdu(bachelors).points);
    expect(auEdu(mbbs).points).toBe(auEdu(bachelors).points);
    expect(auEdu(bds).points).toBe(auEdu(bachelors).points);
    expect(caEdu(mbbs).note).toMatch(/does not automatically receive extra points/i);

    // Dental report includes official dental regulators (NDEB, GDC, ADC, Dental Council NZ)
    const bdsSection = buildQualificationAndLicensingSection(bds, ["canada", "united-kingdom", "australia", "new-zealand", "germany"]);
    expect(bdsSection.regulatedProfession.applies).toBe(true);
    expect(bdsSection.regulatedProfession.countryRegulators.map((r) => r.body).join(" ")).toMatch(/NDEB.*GDC.*ADC.*Dental Council/i);
  });

  it("distinguishes a doctor with MBBS and NO active registration from one WITH active registration", () => {
    const ukHealth = getPathway("uk-health-care-worker")!;

    const doctorNoReg = baseProfile({
      education: "mbbs",
      occupation: "medical-doctor",
      professional: {
        field: "medicine",
        hasRegistration: "no",
        registrationStatus: "not-registered",
      },
    });
    const doctorActiveReg = baseProfile({
      education: "mbbs",
      occupation: "medical-doctor",
      professional: {
        field: "medicine",
        hasRegistration: "yes",
        registrationBody: "MDCN",
        registrationCountry: "Nigeria",
        registrationStatus: "active",
        relevantExperienceYears: 4,
      },
    });

    const checkNoReg = assessPathway(doctorNoReg, ukHealth).checks.find((c) => c.factor === "Professional licensing");
    const checkActiveReg = assessPathway(doctorActiveReg, ukHealth).checks.find((c) => c.factor === "Professional licensing");

    expect(checkNoReg?.outcome).toBe("not-met");
    expect(checkActiveReg?.outcome).toBe("partial"); // NEVER auto-met: Nigerian licence does not grant UK practice rights
    expect(checkActiveReg?.detail).toMatch(/does not automatically allow you to practise abroad/i);

    const fullNoReg = buildPremiumReport({
      profile: doctorNoReg,
      pathwaySlug: ukHealth.slug,
      calculator: null,
      grants: ["bundle"],
      references: ["chk_test_doc1"],
    });
    const fullActiveReg = buildPremiumReport({
      profile: doctorActiveReg,
      pathwaySlug: ukHealth.slug,
      calculator: null,
      grants: ["bundle"],
      references: ["chk_test_doc2"],
    });

    // Both distinguish all 4 pillars and never imply a visa grants practice rights
    expect(fullNoReg.qualificationAndLicensing?.regulatedProfession.fourPillars.permissionToPractise).toMatch(
      /Receiving a visa does not automatically grant permission to practise/i,
    );
    expect(fullNoReg.qualificationAndLicensing?.regulatedProfession.fourPillars.professionalRegistration).toMatch(
      /do not currently report an active professional registration/i,
    );
    expect(fullActiveReg.qualificationAndLicensing?.regulatedProfession.fourPillars.professionalRegistration).toMatch(
      /does not transfer automatically abroad/i,
    );
    // Official medical regulator GMC included in sources
    expect(fullActiveReg.sources.some((s) => s.url.includes("gmc-uk.org"))).toBe(true);
  });

  it("handles a physiotherapist with a professional degree and active registration across all 5 countries", () => {
    const physio = baseProfile({
      education: "bachelors",
      qualificationDetails: {
        exactTitle: "BMR (PT) Physiotherapy",
        fieldOfStudy: "Physiotherapy",
        awardingInstitution: "Obafemi Awolowo University",
        countryObtained: "Nigeria",
        yearCompleted: 2018,
      },
      occupation: "allied-health",
      professional: {
        field: "physiotherapy",
        hasRegistration: "yes",
        registrationBody: "MRTB",
        registrationCountry: "Nigeria",
        registrationStatus: "active",
        relevantExperienceYears: 5,
      },
    });

    const free = buildFreeReport({ firstName: "Ngozi", profile: physio });
    expect(free.qualificationSummary?.regulatedProfessionFlag).toBe(true);
    expect(free.profileSummary.some((r) => r.label === "Regulated profession" && r.value === "Physiotherapy")).toBe(true);
    expect(free.profileSummary.some((r) => r.label === "Current registration" && r.value.includes("MRTB"))).toBe(true);

    const full = buildPremiumReport({
      profile: physio,
      pathwaySlug: "uk-health-care-worker",
      calculator: null,
      grants: ["bundle"],
      references: ["chk_test_physio"],
    });
    const ql = full.qualificationAndLicensing!;
    expect(ql.regulatedProfession.applies).toBe(true);
    expect(ql.regulatedProfession.countryRegulators).toHaveLength(5);
    expect(ql.regulatedProfession.countryRegulators.map((r) => r.body).join(" ")).toMatch(/CAPR.*HCPC.*Physiotherapy Council.*Physiotherapy Board/i);
  });

  it("handles an academic qualification with NO regulated profession cleanly without licensing clutter", () => {
    const dev = baseProfile({
      education: "bachelors",
      qualificationDetails: { exactTitle: "B.Sc. Computer Science", fieldOfStudy: "Computer Science", countryObtained: "Nigeria", yearCompleted: 2020 },
      occupation: "technology",
      professional: { field: "none", hasRegistration: "" },
    });

    const check = assessPathway(dev, getPathway("canada-express-entry-fsw")!).checks.find((c) => c.factor === "Professional licensing");
    expect(check).toBeUndefined();

    const free = buildFreeReport({ firstName: "Seyi", profile: dev });
    expect(free.qualificationSummary?.regulatedProfessionFlag).toBe(false);

    const full = buildPremiumReport({
      profile: dev,
      pathwaySlug: "canada-express-entry-fsw",
      calculator: null,
      grants: ["bundle"],
      references: ["chk_test_dev"],
    });
    expect(full.qualificationAndLicensing?.regulatedProfession.applies).toBe(false);
    expect(full.qualificationAndLicensing?.regulatedProfession.countryRegulators).toHaveLength(0);
    expect(full.qualificationAndLicensing?.credentialAssessments).toHaveLength(5);
  });

  it("preserves legacy combined Bachelor's / HND localStorage records without silently converting them", () => {
    const legacyV3 = {
      schemaVersion: 3,
      clientId: "jp_legacy1234567890123456",
      createdAt: "2026-01-01T00:00:00.000Z",
      profile: {
        age: 29,
        nationality: "Nigerian",
        residence: "Nigeria",
        education: "bachelors",
        occupation: "finance-business",
        experienceYears: 4,
        maritalStatus: "single",
        dependants: 0,
        languageTest: "ielts",
        languageBand: 7,
        budgetNgn: 10_000_000,
        preferredCountry: "canada",
        interestedCountries: ["canada"],
        objective: "permanent-residence",
        hasJobOffer: "no",
        hasAdmission: "no",
        targetMonths: 12,
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      selectedPathway: "canada-express-entry-fsw",
      calculator: null,
      savedCalculations: [],
      completedTasks: {},
      documents: {},
      receipts: [],
      pending: [],
      preferences: { firstName: "Old", email: "old@example.com", whatsapp: "", storageNoticeDismissed: false, compare: ["canada", "united-kingdom"] },
    };

    const migrated = migrate(legacyV3);
    expect(migrated.schemaVersion).toBe(4);
    expect(migrated.profile.education).toBe("bachelors_or_hnd_legacy");
    expect(isLegacyAmbiguousEducation(migrated.profile.education)).toBe(true);

    // Eligibility and Free Summary request clarification instead of guessing points
    const freeSummary = buildQualificationFreeSummary(migrated.profile);
    expect(freeSummary.needsClarification).toBe(true);
    expect(freeSummary.clarificationMessage).toMatch(/combined Bachelor's degree \/ HND/i);

    const canadaAssessment = assessPathway(migrated.profile, getPathway("canada-express-entry-fsw")!);
    expect(canadaAssessment.checks.find((c) => c.factor === "Education")?.outcome).toBe("unknown");
    expect(canadaAssessment.checks.find((c) => c.factor === "Points test")?.outcome).toBe("unknown");
  });
});
