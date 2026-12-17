import { afterAll, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { countries } from "@/data/countries";
import { pathwaysFor, getPathway } from "@/data/pathways";
import { FULL_REPORT_PRODUCT_ID, isPurchasableProductId, priceFor, PURCHASABLE_PRODUCTS } from "@/data/products";
import { assessAll, assessPathway } from "@/lib/eligibility";
import { emptyProfile } from "@/lib/storage/schema";
import { buildFreeReport } from "@/lib/server/free-report-builder";
import { preparePurchase } from "@/lib/server/checkout";
import { createAdminSessionToken, verifyAdminPassword, verifyAdminSessionToken } from "@/lib/server/admin-auth";
import { createUnsubscribeToken, sendEmail, verifyUnsubscribeToken } from "@/lib/server/email";
import { processDueFollowups, sendFreeReportDeliveryEmail, sendFullReportDeliveryEmail } from "@/lib/server/followups";
import {
  getAnalyticsSummary,
  getDeliveries,
  getLeadByEmail,
  getStoredReport,
  listLeads,
  recordVerifiedPurchase,
  saveStoredReport,
  unsubscribeLead,
  updateDeliveryStatusByProviderId,
  upsertLead,
} from "@/lib/server/store";

function walkSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkSourceFiles(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe("Language, em-dash, AI-cliche and verification-label rules", () => {
  const files = walkSourceFiles(path.join(process.cwd(), "src"));

  it("contains zero em dashes or en dashes across src/", () => {
    const hits: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      if (content.includes("—") || content.includes("–")) hits.push(path.relative(process.cwd(), file));
    }
    expect(hits).toEqual([]);
  });

  it("contains zero banned AI-sounding marketing phrases across src/", () => {
    const banned = [
      "embark on your journey",
      "navigate your journey",
      "unlock your potential",
      "seamless experience",
      "tailored solutions",
      "delve into",
      "comprehensive insights",
      "empower your future",
      "take the next step towards your dreams",
      "in today's world",
      "whether you're looking to",
      "it is important to note",
      "your gateway to",
      "transform your future",
      "discover endless possibilities",
      "designed to empower",
      "make your dreams a reality",
    ];
    const hits: string[] = [];
    for (const file of files) {
      const lower = fs.readFileSync(file, "utf8").toLowerCase();
      for (const phrase of banned) {
        if (lower.includes(phrase)) hits.push(`${path.relative(process.cwd(), file)}: ${phrase}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("removes confusing user-facing internal immigration verification badges and labels", () => {
    const bannedLabels = ["Not yet verified", "Amount not verified", "InfoStatusBadge", "VerificationNote"];
    const hits: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      for (const label of bannedLabels) {
        if (content.includes(label)) hits.push(`${path.relative(process.cwd(), file)}: ${label}`);
      }
    }
    expect(hits).toEqual([]);
  });
});

describe("Five supported countries including New Zealand and Germany", () => {
  it("supports all 5 countries with official government sources", () => {
    expect(countries.map((c) => c.slug)).toEqual(["canada", "united-kingdom", "australia", "new-zealand", "germany"]);
    expect(pathwaysFor("new-zealand").map((p) => p.slug)).toEqual(
      expect.arrayContaining(["nz-aewv", "nz-skilled-migrant", "nz-green-list"]),
    );
    expect(pathwaysFor("germany").map((p) => p.slug)).toEqual(
      expect.arrayContaining(["de-eu-blue-card", "de-skilled-worker", "de-opportunity-card"]),
    );
    for (const p of pathwaysFor("new-zealand")) {
      expect(p.sources.every((s) => s.url.includes("immigration.govt.nz"))).toBe(true);
    }
    for (const p of pathwaysFor("germany")) {
      expect(p.sources.every((s) => s.url.includes("make-it-in-germany.com"))).toBe(true);
    }
  });

  it("assesses Germany Opportunity Card and EU Blue Card without inventing points scores", () => {
    const itPro = {
      ...emptyProfile(),
      age: 30,
      education: "bachelors" as const,
      occupation: "technology" as const,
      experienceYears: 4,
      languageTest: "ielts" as const,
      languageBand: 7 as const,
      germanLevel: "none" as const,
      hasJobOffer: "no" as const,
      budgetNgn: 25000000,
      interestedCountries: ["germany" as const, "new-zealand" as const],
      preferredCountry: "germany" as const,
      objective: "work" as const,
      updatedAt: "2026-12-10",
    };

    const opp = assessPathway(itPro, getPathway("de-opportunity-card")!);
    expect(opp.level).toBe("strong");
    expect(opp.checks.some((c) => c.factor === "Language" && c.outcome === "met")).toBe(true);

    const blue = assessPathway({ ...itPro, education: "diploma", hasJobOffer: "yes" }, getPathway("de-eu-blue-card")!);
    expect(blue.checks.some((c) => c.factor === "Education" && c.outcome === "met")).toBe(true);

    const multi = assessAll(itPro, { countries: ["new-zealand", "germany"] });
    expect(multi.length).toBeGreaterThanOrEqual(6);
  });
});

describe("Simplified 2-tier pricing (Free ₦0 and Full Migration Report ₦3,000)", () => {
  it("exposes only bundle (₦3,000) as purchasable while preserving legacy upgrade credits", () => {
    expect(PURCHASABLE_PRODUCTS).toEqual([FULL_REPORT_PRODUCT_ID]);
    expect(priceFor("bundle", [])).toBe(3000);
    expect(isPurchasableProductId("bundle")).toBe(true);
    expect(isPurchasableProductId("budget_report")).toBe(false);
    expect(isPurchasableProductId("eligibility_report")).toBe(false);
    expect(isPurchasableProductId("roadmap")).toBe(false);
    // Legacy buyer credit is preserved when upgrading to Full Migration Report
    expect(priceFor("bundle", ["budget_report"])).toBe(2500);
    expect(priceFor("bundle", ["budget_report", "eligibility_report"])).toBe(1500);
  });

  it("rejects checkout initialization for discontinued individual products", async () => {
    const res = await preparePurchase({
      productId: "budget_report",
      email: "buyer@example.com",
      clientId: "jp_0123456789abcdef01234567",
      ownedReferences: [],
      method: "bank_transfer",
      snapshot: null,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(400);
      expect(res.body.code).toBe("product_discontinued");
    }
  });
});

describe("Lead capture, Free Report, follow-ups, unsubscribe, analytics and admin auth", () => {
  const tmpFile = path.join(os.tmpdir(), `japaplan-test-store-${process.pid}-${Date.now()}.json`);
  const origEnv = { ...process.env };

  beforeEach(() => {
    process.env.JAPAPLAN_DATA_FILE = tmpFile;
    process.env.EMAIL_MODE = "log";
    process.env.WHATSAPP_MODE = "log";
    process.env.ADMIN_PASSWORD = "super-secret-admin-pass";
    process.env.APP_SECRET = "test-app-secret-1234567890";
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  });

  afterAll(() => {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    process.env = origEnv;
  });

  it("generates a 6-section Free Report, respects strict consent rules, unsubscribes, and stops follow-ups on verified purchase", async () => {
    const profile = {
      ...emptyProfile(),
      age: 29,
      education: "bachelors" as const,
      occupation: "technology" as const,
      experienceYears: 4,
      languageTest: "ielts" as const,
      languageBand: 7 as const,
      interestedCountries: ["germany" as const, "new-zealand" as const],
      preferredCountry: "germany" as const,
      objective: "work" as const,
      budgetNgn: 15000000,
      updatedAt: "2026-12-10",
    };

    // 1. Lead WITHOUT marketing consent
    const noConsentLead = await upsertLead({
      firstName: "Amina",
      email: "amina@example.com",
      whatsappNumber: "+2348030001111",
      interestedCountries: ["canada"],
      profile,
      pathwaySlug: "canada-express-entry-fsw",
      calculator: null,
      assessmentCompleted: true,
      emailMarketingConsent: false,
      whatsappConsent: false,
    });
    const freeAmina = buildFreeReport({ firstName: "Amina", profile });
    expect(freeAmina.countriesWorthExploring.length).toBeGreaterThanOrEqual(2);
    expect(freeAmina.countriesWorthExploring.length).toBeLessThanOrEqual(3);
    expect(freeAmina.possibleOptions.length).toBeGreaterThanOrEqual(1);
    expect(freeAmina.possibleOptions.length).toBeLessThanOrEqual(2);
    expect(freeAmina.costRange.highNgn).toBeGreaterThanOrEqual(freeAmina.costRange.lowNgn);
    expect(freeAmina.nextSteps.length).toBeGreaterThanOrEqual(2);
    expect(freeAmina.lockedPreview.countriesCompared).toBe(5);
    expect(freeAmina.lockedPreview.documentItemsCount).toBeGreaterThan(0);
    // Premium details must NEVER be leaked in the Free Report payload
    expect("documentsNeeded" in freeAmina).toBe(false);
    expect("estimatedCosts" in freeAmina).toBe(false);
    expect("checks" in freeAmina.possibleOptions[0]).toBe(false);

    const savedAmina = await saveStoredReport({
      leadId: noConsentLead.id,
      email: noConsentLead.email,
      firstName: noConsentLead.firstName,
      profile,
      pathwaySlug: "canada-express-entry-fsw",
      calculator: null,
      freeReport: freeAmina,
    });
    expect(await getStoredReport(savedAmina.token)).not.toBeNull();
    // Immediate transactional delivery works without marketing consent
    const delivery = await sendFreeReportDeliveryEmail({ ...noConsentLead, freeReportToken: savedAmina.token });
    expect(delivery?.status).toBe("simulated");

    // 2. Lead WITH explicit email + WhatsApp consent
    const optedInLead = await upsertLead({
      firstName: "Tunde",
      email: "tunde@example.com",
      whatsappNumber: "+2348030002222",
      interestedCountries: ["germany", "new-zealand"],
      profile,
      pathwaySlug: "de-opportunity-card",
      calculator: null,
      assessmentCompleted: true,
      emailMarketingConsent: true,
      whatsappConsent: true,
    });
    const savedTunde = await saveStoredReport({
      leadId: optedInLead.id,
      email: optedInLead.email,
      firstName: optedInLead.firstName,
      profile,
      pathwaySlug: "de-opportunity-card",
      calculator: null,
      freeReport: buildFreeReport({ firstName: "Tunde", profile }),
    });

    // Advance time by 2 days -> Tunde gets Day 1 email + Day 2 WhatsApp; Amina gets NOTHING!
    const day2Ms = Date.now() + 2 * 24 * 60 * 60 * 1000 + 60_000;
    const run1 = await processDueFollowups({ nowMs: day2Ms });
    expect(run1.emailsSent).toBe(1);
    expect(run1.whatsappSent).toBe(1);
    expect(run1.skippedNoConsent).toBe(1);

    // Record verified purchase for Tunde (twice to test idempotent deduplication!)
    const p1 = await recordVerifiedPurchase({
      reference: "chk_test_verified_001",
      email: "tunde@example.com",
      productId: "bundle",
      amountNgn: 3000,
      paidAt: new Date().toISOString(),
      reportToken: savedTunde.token,
    });
    const p2 = await recordVerifiedPurchase({
      reference: "chk_test_verified_001",
      email: "tunde@example.com",
      productId: "bundle",
      amountNgn: 3000,
      paidAt: new Date().toISOString(),
      reportToken: savedTunde.token,
    });
    expect(p1.duplicate).toBe(false);
    expect(p2.duplicate).toBe(true);

    // Full report email sends once and deduplicates on repeated webhook/verify calls
    const fullMail1 = await sendFullReportDeliveryEmail({
      email: "tunde@example.com",
      reportToken: savedTunde.token,
      reference: "chk_test_verified_001",
    });
    const fullMail2 = await sendFullReportDeliveryEmail({
      email: "tunde@example.com",
      reportToken: savedTunde.token,
      reference: "chk_test_verified_001",
    });
    expect(fullMail1?.status).toBe("simulated");
    expect(fullMail2).toBeNull();

    // Advance time to Day 6 -> Tunde gets NO more promotional messages because he purchased!
    const day6Ms = Date.now() + 6 * 24 * 60 * 60 * 1000 + 60_000;
    const run2 = await processDueFollowups({ nowMs: day6Ms });
    expect(run2.emailsSent).toBe(0);
    expect(run2.whatsappSent).toBe(0);
    expect(run2.skippedPurchased).toBe(1);

    // Report token is unlocked for Tunde
    const unlockedReport = await getStoredReport(savedTunde.token);
    expect(unlockedReport?.unlockedReference).toBe("chk_test_verified_001");

    // Analytics deduplicated to 1 purchase and ₦3,000 revenue
    const summary = await getAnalyticsSummary();
    expect(summary.totalLeads).toBe(2);
    expect(summary.verifiedPurchases).toBe(1);
    expect(summary.revenueNgn).toBe(3000);
    expect(summary.emailToPurchaseCount).toBe(1);
    expect(await listLeads()).toHaveLength(2);

    // Webhook provider status updates reflect delivered / bounced accurately
    const deliveries = await getDeliveries(10);
    const firstWithId = deliveries.find((d) => Boolean(d.providerId));
    expect(firstWithId?.providerId).toBeTruthy();
    if (firstWithId?.providerId) {
      const updated = await updateDeliveryStatusByProviderId(firstWithId.providerId, "delivered");
      expect(updated).toBe(true);
      const afterDeliveries = await getDeliveries(10);
      expect(afterDeliveries.find((d) => d.id === firstWithId.id)?.status).toBe("delivered");
    }

    // Signed unsubscribe token works & prevents future messages
    const token = createUnsubscribeToken("amina@example.com", "email");
    const parsed = verifyUnsubscribeToken(token);
    expect(parsed).toEqual({ email: "amina@example.com", channel: "email" });
    expect(verifyUnsubscribeToken(`${token}tampered`)).toBeNull();
    const unsubOk = await unsubscribeLead({ email: "amina@example.com", channel: "all" });
    expect(unsubOk).toBe(true);
    const updatedAmina = await getLeadByEmail("amina@example.com");
    expect(updatedAmina?.unsubscribedEmailAt).not.toBeNull();
    expect(updatedAmina?.unsubscribedWhatsappAt).not.toBeNull();
  });

  it("refuses silent email simulation in production when RESEND_API_KEY is missing and validates recipient format", async () => {
    const prevVercelEnv = process.env.VERCEL_ENV;
    const prevEmailMode = process.env.EMAIL_MODE;
    const prevKey = process.env.RESEND_API_KEY;
    try {
      const bad = await sendEmail({ to: "not-an-email", subject: "Test", html: "<p>Hi</p>", text: "Hi" });
      expect(bad.ok).toBe(false);
      expect(bad.status).toBe("failed");

      process.env.VERCEL_ENV = "production";
      delete process.env.EMAIL_MODE;
      delete process.env.RESEND_API_KEY;
      const prodMissing = await sendEmail({
        to: "user@example.com",
        subject: "Your JapaPlan report is ready",
        html: "<p>Hi</p>",
        text: "Hi",
      });
      expect(prodMissing.ok).toBe(false);
      expect(prodMissing.status).toBe("unconfigured");
    } finally {
      if (prevVercelEnv === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = prevVercelEnv;
      if (prevEmailMode === undefined) delete process.env.EMAIL_MODE;
      else process.env.EMAIL_MODE = prevEmailMode;
      if (prevKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevKey;
    }
  });

  it("verifies admin password and signed admin session cookies securely", () => {
    expect(verifyAdminPassword("wrong")).toBe(false);
    expect(verifyAdminPassword("super-secret-admin-pass")).toBe(true);
    const cookie = createAdminSessionToken(1000);
    expect(verifyAdminSessionToken(cookie, 1005)).toBe(true);
    expect(verifyAdminSessionToken(cookie, 1000 + 13 * 3600)).toBe(false);
    expect(verifyAdminSessionToken(`${cookie}x`, 1005)).toBe(false);
  });

  it("creates and verifies tamper-proof stateless report tokens without requiring a database", async () => {
    const { createStatelessReportToken, isValidReportToken, verifyStatelessReportToken } = await import("@/lib/server/report-token");
    const token = createStatelessReportToken({
      firstName: "Adaeze",
      email: "Adaeze@Example.com",
      pathwaySlug: "de-opportunity-card",
      createdAt: "2026-12-10T10:00:00.000Z",
      profile: {
        ...emptyProfile(),
        age: 30,
        education: "bachelors",
        occupation: "technology",
        experienceYears: 5,
        interestedCountries: ["germany", "new-zealand"],
        preferredCountry: "germany",
        budgetNgn: 15000000,
      },
    });
    expect(token.startsWith("rpt_s_")).toBe(true);
    expect(isValidReportToken(token)).toBe(true);
    expect(token.length).toBeLessThan(600);

    const decoded = verifyStatelessReportToken(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.firstName).toBe("Adaeze");
    expect(decoded?.email).toBe("adaeze@example.com");
    expect(decoded?.profile.age).toBe(30);
    expect(decoded?.profile.interestedCountries).toEqual(["germany", "new-zealand"]);

    // Tampered token must be rejected
    expect(verifyStatelessReportToken(`${token}x`)).toBeNull();
    expect(verifyStatelessReportToken(token.replace("rpt_s_", "rpt_s_A"))).toBeNull();

    // saveStoredReport must preserve rpt_s_ tokens rather than replacing with random hex
    const saved = await saveStoredReport({
      leadId: "lead_stateless_test",
      email: "adaeze@example.com",
      firstName: "Adaeze",
      profile: decoded!.profile,
      pathwaySlug: "de-opportunity-card",
      calculator: null,
      freeReport: buildFreeReport({ firstName: "Adaeze", profile: decoded!.profile }),
      existingToken: token,
    });
    expect(saved.token).toBe(token);
  });

  it("wires all editorial guides and interest categories to real pathways and official government sources", async () => {
    const { MIGRATION_GUIDES, MIGRATION_INTERESTS, guidesForCountry, guidesForPathway } = await import("@/data/guides");
    expect(MIGRATION_GUIDES.length).toBeGreaterThanOrEqual(6);
    expect(MIGRATION_INTERESTS.length).toBe(6);
    for (const g of MIGRATION_GUIDES) {
      expect(g.sources.length).toBeGreaterThanOrEqual(2);
      for (const pw of g.relatedPathways) {
        expect(getPathway(pw)).toBeDefined();
      }
    }
    for (const c of countries) {
      expect(guidesForCountry(c.slug).length).toBeGreaterThanOrEqual(2);
    }
    expect(guidesForPathway("de-opportunity-card", "germany").length).toBeGreaterThanOrEqual(2);
  });
});
