import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { assessAll, assessPathway, isNationalityEligibleForPathway } from "@/lib/eligibility";
import { buildFreeReport } from "@/lib/server/free-report-builder";
import { buildPremiumReport } from "@/lib/server/report-builder";
import { buildCostLines, COST_GROUPS, defaultCalculatorState, evaluateBudgetGap, formatCostLineAmount, pathwayCostSummary, totals } from "@/lib/costs";
import { getPathway } from "@/data/pathways";
import { countryCode, countryInSentence } from "@/data/countries";
import { emptyProfile } from "@/lib/storage/schema";
import { profileSchema } from "@/lib/validation";
import { preparePurchase } from "@/lib/server/checkout";
import { POST as contactPost } from "@/app/api/contact/route";
import { POST as cryptoOrdersPost } from "@/app/api/payments/crypto/orders/route";
import { GET as freePdfGet } from "@/app/api/reports/access/[token]/free-pdf/route";
import { GET as paidPdfGet } from "@/app/api/reports/access/[token]/pdf/route";
import { createStatelessReportToken } from "@/lib/server/report-token";
import type { MigrationProfile } from "@/lib/types";

vi.mock("server-only", () => ({}));

function makeProfile(overrides: Partial<MigrationProfile>): MigrationProfile {
  return {
    ...emptyProfile(),
    nationality: "Nigerian",
    residence: "Nigeria",
    updatedAt: "2026-12-11T00:00:00.000Z",
    ...overrides,
  };
}

describe("Priority 1: Migration recommendation engine repairs", () => {
  const auditSoftwareDevProfile = makeProfile({
    age: 28,
    education: "bachelors",
    occupation: "technology",
    occupationTitle: "Software Developer",
    experienceYears: 4,
    maritalStatus: "single",
    dependants: 0,
    languageTest: "none",
    languageBand: 0,
    budgetNgn: 8_000_000,
    preferredCountry: "canada",
    interestedCountries: ["canada", "germany"],
    objective: "work",
    hasJobOffer: "no",
    hasAdmission: "no",
  });

  it("recommends skilled routes (Express Entry FSW, Opportunity Card, EU Blue Card, Skilled Worker) for the audit Software Developer profile and rejects Family Sponsorship / Freelance", () => {
    const caRanked = assessAll(auditSoftwareDevProfile, { country: "canada", objective: "work" });
    expect(caRanked[0].pathwaySlug).toBe("canada-express-entry-fsw");

    const deRanked = assessAll(auditSoftwareDevProfile, { country: "germany", objective: "work" });
    expect(deRanked[0].pathwaySlug).toBe("de-opportunity-card");
    const deTop4 = deRanked.slice(0, 4).map((a) => a.pathwaySlug);
    expect(deTop4).toContain("de-eu-blue-card");
    expect(deTop4).toContain("de-skilled-worker");

    // Family Sponsorship & Self-Employment Freelance MUST NOT rank for single salaried applicant with no family sponsor
    const familyAssess = assessPathway(auditSoftwareDevProfile, getPathway("canada-family-sponsorship")!);
    expect(familyAssess.level).toBe("not-yet");
    expect(familyAssess.checks.some((c) => c.factor === "Family sponsor" && c.outcome === "not-met")).toBe(true);

    const freelanceAssess = assessPathway(auditSoftwareDevProfile, getPathway("de-self-employment")!);
    expect(freelanceAssess.level).toBe("not-yet");
    expect(
      freelanceAssess.checks.some((c) => c.factor === "Business or self-employment eligibility" && c.outcome === "not-met"),
    ).toBe(true);

    // Offshore Nigerian applicant MUST NOT get local graduate/work-only routes (PGWP / CEC)
    expect(assessPathway(auditSoftwareDevProfile, getPathway("canada-pgwp")!).level).toBe("not-yet");
    expect(assessPathway(auditSoftwareDevProfile, getPathway("canada-express-entry-cec")!).level).toBe("not-yet");

    // Language not taken yet is honestly flagged as missing-info, not hard-disqualified
    const fswAssess = assessPathway(auditSoftwareDevProfile, getPathway("canada-express-entry-fsw")!);
    const langCheck = fswAssess.checks.find((c) => c.factor === "Language");
    expect(langCheck?.outcome).toBe("unknown");
    expect(langCheck?.detailedStatus).toBe("missing-info");
    expect(fswAssess.level).not.toBe("strong");

    // Free report balances Canada & Germany cleanly, surfaces FSW + Opportunity Card, excludes NZ RSE from analysed count, and warns about budget gap
    const free = buildFreeReport({ firstName: "Tunde", profile: auditSoftwareDevProfile });
    expect(free.possibleOptions.length).toBeLessThanOrEqual(2);
    const freeSlugs = free.possibleOptions.map((o) => o.pathwaySlug);
    expect(freeSlugs).toContain("canada-express-entry-fsw");
    expect(freeSlugs).toContain("de-opportunity-card");
    expect(freeSlugs).not.toContain("canada-family-sponsorship");
    expect(freeSlugs).not.toContain("de-self-employment");
    expect(free.lockedPreview.pathwaysAnalysed).toBeLessThan(51); // 50 once Australia skilled migration was added
    expect(free.nextSteps.some((s) => /funding gap/i.test(s))).toBe(true);

    // Full report includes all 4 key skilled routes for Canada & Germany
    const full = buildPremiumReport({
      profile: auditSoftwareDevProfile,
      pathwaySlug: free.possibleOptions[0].pathwaySlug,
      calculator: null,
      grants: ["bundle"],
      references: ["jp-ps-test-audit"],
    });
    const fullSlugs = full.eligibility!.assessments.map((a) => a.pathwaySlug);
    expect(fullSlugs).toContain("canada-express-entry-fsw");
    expect(fullSlugs).toContain("de-opportunity-card");
    expect(fullSlugs).toContain("de-eu-blue-card");
    expect(fullSlugs).toContain("de-skilled-worker");
  });

  it("handles student, healthcare, family-tie, self-employed and job-offer profiles accurately", () => {
    // 1. Student profile
    const student = makeProfile({
      age: 21,
      education: "secondary",
      occupation: "student",
      experienceYears: 0,
      maritalStatus: "single",
      languageTest: "ielts",
      languageBand: 6,
      budgetNgn: 25_000_000,
      preferredCountry: "canada",
      interestedCountries: ["canada", "united-kingdom"],
      objective: "study",
      hasAdmission: "yes",
      hasJobOffer: "no",
    });
    const studentRanked = assessAll(student, { countries: ["canada", "united-kingdom"], objective: "study" });
    expect(["canada-study-permit", "uk-student"]).toContain(studentRanked[0].pathwaySlug);

    // 2. Nurse with active NMCN registration
    const nurse = makeProfile({
      age: 29,
      education: "bachelors",
      occupation: "nursing-midwifery",
      experienceYears: 4,
      maritalStatus: "single",
      languageTest: "oet",
      languageBand: 7,
      budgetNgn: 12_000_000,
      preferredCountry: "united-kingdom",
      interestedCountries: ["united-kingdom"],
      objective: "healthcare-career",
      hasJobOffer: "yes",
      professional: {
        field: "nursing",
        hasRegistration: "yes",
        registrationBody: "NMCN",
        registrationCountry: "Nigeria",
        registrationStatus: "active",
      },
    });
    const ukHealth = assessPathway(nurse, getPathway("uk-health-care-worker")!);
    const licCheck = ukHealth.checks.find((c) => c.factor === "Professional licensing");
    expect(licCheck?.detailedStatus).toBe("requires-verification");
    expect(licCheck?.detail).toMatch(/does not automatically allow you to practise abroad/i);

    // 3. Applicant WITH close family in Canada
    const withFamily = makeProfile({
      age: 30,
      maritalStatus: "married",
      familyInDestination: ["canada"],
      interestedCountries: ["canada"],
      objective: "family",
    });
    expect(assessPathway(withFamily, getPathway("canada-family-sponsorship")!).level).not.toBe("not-yet");

    // 4. Self-employed freelancer in Germany
    const freelancer = makeProfile({
      age: 32,
      education: "bachelors",
      occupation: "technology",
      experienceYears: 6,
      employmentDetails: { employmentType: "self-employed", paid: "yes", hasEvidence: "yes" },
      interestedCountries: ["germany"],
      objective: "work",
    });
    expect(assessPathway(freelancer, getPathway("de-self-employment")!).level).not.toBe("not-yet");

    // 5. Nationality scope check for NZ RSE
    expect(isNationalityEligibleForPathway(auditSoftwareDevProfile, getPathway("nz-rse-seasonal")!)).toBe(false);
  });
});

describe("Priority 3: Central cost calculation consistency and Pricing math", () => {
  it("produces identical reconciled figures for Germany Opportunity Card across pathwayCostSummary and buildCostLines", () => {
    const opp = getPathway("de-opportunity-card")!;
    const summary = pathwayCostSummary(opp, { applicants: 1 });
    const rawTotals = totals(buildCostLines(opp, defaultCalculatorState(opp, 1)));

    expect(summary.officialFeesNgn).toBe(rawTotals.official);
    expect(summary.proofOfFundsNgn).toBe(rawTotals.held);
    expect(summary.spendTotalNgn).toBe(rawTotals.spend);
    expect(summary.grandTotalNgn).toBe(rawTotals.grand);
    // Target = expenses + proof of funds − arrival costs the funds already cover (counted once)
    expect(summary.spendTotalNgn + summary.proofOfFundsNgn - summary.overlapNgn).toBe(summary.grandTotalNgn);
    expect(summary.proofOfFundsNgn).toBeGreaterThan(20_000_000);
  });

  it("reconciles Pricing page UK Health & Care Worker sample lines + proof of funds = exact grand total with shortfall", () => {
    const p = getPathway("uk-health-care-worker")!;
    const cost = pathwayCostSummary(p, { applicants: 1 });
    const groupSum = COST_GROUPS.map((g) =>
      cost.lines.filter((l) => g.categories.includes(l.category) && !l.isHeldFunds).reduce((s, l) => s + l.amountNgn, 0),
    ).reduce((a, b) => a + b, 0);

    expect(groupSum).toBe(cost.spendTotalNgn);
    expect(groupSum + cost.proofOfFundsNgn - cost.overlapNgn).toBe(cost.grandTotalNgn);

    const gap = evaluateBudgetGap(6_000_000, cost);
    expect(gap.hasBudget).toBe(true);
    expect(gap.coversGrandTotal).toBe(false);
    expect(gap.shortfallGrandNgn).toBe(cost.grandTotalNgn - 6_000_000);

    // Unverified official fee must never format as NGN 0
    const unverifiedLine = {
      id: "test-unv",
      label: "Test fee",
      category: "application" as const,
      kind: "official" as const,
      amountNgn: 0,
      unverified: true,
    };
    expect(formatCostLineAmount(unverifiedLine, (n) => `₦${n}`)).toBe("Confirm on official site");
  });
});

describe("Priority 5: Assessment input validation (experience vs age, maritalStatus)", () => {
  it("rejects impossible experience vs age (e.g. age 28 with 99 years experience) and accepts valid partner status", () => {
    const impossible = profileSchema.safeParse(
      makeProfile({ age: 28, experienceYears: 99, maritalStatus: "single" }),
    );
    expect(impossible.success).toBe(false);

    const plausible = profileSchema.safeParse(
      makeProfile({ age: 28, experienceYears: 4, maritalStatus: "partner", budgetNgn: 8_000_000 }),
    );
    expect(plausible.success).toBe(true);
  });
});

describe("Priority 2, 6, 7 & 8: Support API, email sanitization & correction, checkout gate, and country codes", () => {
  it("validates and accepts support requests via POST /api/contact and removes broken support email message", async () => {
    const badRes = await contactPost(
      new Request("https://japaplan.xyz/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.1" },
        body: JSON.stringify({ name: "A", email: "not-an-email", topic: "payment", message: "short" }),
      }),
    );
    expect(badRes.status).toBe(400);

    const okRes = await contactPost(
      new Request("https://japaplan.xyz/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.2" },
        body: JSON.stringify({
          name: "Chidi Okafor",
          email: "chidi@example.com",
          topic: "payment",
          reference: "jp-ps-test123",
          message: "I completed my payment and want to confirm my report link.",
        }),
      }),
    );
    expect(okRes.status).toBe(200);
    const body = (await okRes.json()) as { ok: boolean; ticketId?: string };
    expect(body.ok).toBe(true);
    expect(body.ticketId).toMatch(/^SUP_/);

    const contactSrc = fs.readFileSync(path.join(process.cwd(), "src/app/contact/page.tsx"), "utf8");
    expect(contactSrc).not.toContain("A support email has not been configured");
  });

  it("delivers the free report as a PDF download and keeps the full report PDF behind payment", async () => {
    const profile = makeProfile({
      age: 28,
      education: "bachelors",
      occupation: "technology",
      experienceYears: 4,
      maritalStatus: "single",
      interestedCountries: ["canada", "germany"],
      objective: "work",
      budgetNgn: 8_000_000,
    });
    const token = createStatelessReportToken({
      firstName: "Tunde",
      email: "tunde@example.com",
      pathwaySlug: "canada-express-entry-fsw",
      createdAt: new Date().toISOString(),
      profile,
    });
    const params = { params: Promise.resolve({ token }) };

    const freeRes = await freePdfGet(
      new Request(`https://japaplan.xyz/api/reports/access/${token}/free-pdf`, { headers: { "x-forwarded-for": "10.0.0.31" } }),
      params,
    );
    expect(freeRes.status).toBe(200);
    expect(freeRes.headers.get("content-type")).toBe("application/pdf");
    expect(freeRes.headers.get("content-disposition")).toMatch(/japaplan-free-migration-report-/);
    const bytes = Buffer.from(await freeRes.arrayBuffer());
    expect(bytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(500);

    // No payment: the full report PDF is refused, even with a made-up reference in the URL.
    for (const qs of ["", "?ref=chk_fake_reference_123"]) {
      const paidRes = await paidPdfGet(
        new Request(`https://japaplan.xyz/api/reports/access/${token}/pdf${qs}`, { headers: { "x-forwarded-for": "10.0.0.32" } }),
        { params: Promise.resolve({ token }) },
      );
      // 402 when no reference; with an unverifiable reference the payment provider check refuses it.
      expect([402, 503]).toContain(paidRes.status);
      expect(paidRes.headers.get("content-type")).not.toBe("application/pdf");
    }

    const badRes = await freePdfGet(new Request("https://japaplan.xyz/api/reports/access/nope/free-pdf"), {
      params: Promise.resolve({ token: "nope" }),
    });
    expect(badRes.status).toBe(400);
  });

  it("no longer has any email-sending code paths", () => {
    const root = process.cwd();
    for (const gone of [
      "src/app/api/reports/resend",
      "src/app/api/reports/update-email",
      "src/app/api/email/webhook",
      "src/lib/server/email-webhook.ts",
    ]) {
      expect(fs.existsSync(path.join(root, gone))).toBe(false);
    }
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const full = path.join(dir, e.name);
        return e.isDirectory() ? walk(full) : /\.(ts|tsx)$/.test(e.name) ? [full] : [];
      });
    for (const file of walk(path.join(root, "src"))) {
      const src = fs.readFileSync(file, "utf8");
      expect(src, file).not.toMatch(/api\.resend\.com|sendEmail\(|sendFreeReportDeliveryEmail|sendFullReportDeliveryEmail/);
    }
    const vercel = fs.readFileSync(path.join(root, "vercel.json"), "utf8");
    expect(vercel).toContain("crypto-reconcile");
  });

  it("blocks checkout initialization (Paystack, Bachs and Crypto) when no report or assessment exists", async () => {
    const noReport = await preparePurchase({
      productId: "bundle",
      email: "buyer@example.com",
      clientId: "jp_0123456789abcdef01234567",
      ownedReferences: [],
      provider: "paystack",
      snapshot: null,
    });
    expect(noReport.ok).toBe(false);
    if (!noReport.ok) {
      expect(noReport.status).toBe(400);
      expect(noReport.body.code).toBe("report_required");
    }

    const cryptoNoReport = await cryptoOrdersPost(
      new Request("https://japaplan.xyz/api/payments/crypto/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.4" },
        body: JSON.stringify({
          email: "buyer@example.com",
          network: "solana",
          token: "USDC",
        }),
      }),
    );
    expect(cryptoNoReport.status).toBe(400);
    const cryptoBody = (await cryptoNoReport.json()) as { code?: string };
    expect(cryptoBody.code).toBe("report_required");
  });

  it("uses ISO country codes (DE not GE) and natural UK sentence phrasing", () => {
    expect(countryCode("germany")).toBe("DE");
    expect(countryCode("united-kingdom")).toBe("GB");
    expect(countryCode("new-zealand")).toBe("NZ");
    expect(countryCode("canada")).toBe("CA");
    expect(countryCode("australia")).toBe("AU");

    expect(countryInSentence("united-kingdom")).toBe("the United Kingdom");
    expect(countryInSentence("canada")).toBe("Canada");
  });
});
