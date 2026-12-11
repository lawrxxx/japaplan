import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { emptyProfile } from "@/lib/storage/schema";
import { buildPremiumReport } from "@/lib/server/report-builder";
import { buildReportPdfBuffer, pdfSafe } from "@/lib/server/report-pdf";
import { buildFreeReport } from "@/lib/server/free-report-builder";
import { saveStoredReport, upsertLead } from "@/lib/server/store";
import { clearVerificationCacheForTests } from "@/lib/server/entitlements";
import { GET as getTokenPdf } from "@/app/api/reports/access/[token]/pdf/route";
import { POST as postReportPdf } from "@/app/api/reports/pdf/route";
import type { MigrationProfile } from "@/lib/types";

function samplePaidProfile(): MigrationProfile {
  return {
    ...emptyProfile(),
    fullName: "Adaeze Okafor",
    age: 31,
    education: "mbbs",
    qualificationDetails: {
      exactTitle: "MBBS Medicine and Surgery",
      fieldOfStudy: "Medicine",
      awardingInstitution: "University of Lagos",
      countryObtained: "Nigeria",
      yearCompleted: 2019,
    },
    professional: {
      field: "medicine",
      otherField: "",
      hasRegistration: "yes",
      registrationBody: "MDCN",
      registrationCountry: "Nigeria",
      registrationStatus: "active",
      relevantExperienceYears: 5,
    },
    occupation: "medical-doctor",
    occupationTitle: "Medical Doctor",
    experienceYears: 5,
    maritalStatus: "married",
    dependants: 2,
    languageTest: "ielts",
    languageBand: 7,
    languageSubScores: { listening: 8, reading: 7.5, writing: 7, speaking: 7.5 },
    interestedCountries: ["canada", "united-kingdom", "australia", "new-zealand", "germany"],
    preferredCountry: "canada",
    budgetNgn: 18_000_000,
    targetMonths: 12,
  };
}

/** Extracts uncompressed text streams from a jsPDF binary so we can verify actual rendered content. */
function extractPdfText(buf: Buffer): string {
  const raw = buf.toString("latin1");
  const chunks: string[] = [raw];
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let m: RegExpExecArray | null;
  while ((m = streamRe.exec(raw))) {
    try {
      const inflated = zlib.inflateSync(Buffer.from(m[1], "latin1")).toString("latin1");
      chunks.push(inflated);
    } catch {
      // Non-flate stream, already included in raw.
    }
  }
  return chunks.join("\n");
}

describe("Server-side Full Migration Report PDF generator", () => {
  it("sanitises Naira, currency symbols, quotes and unsupported glyphs cleanly", () => {
    expect(pdfSafe("₦3,000 + £1,270 + €500 × 2")).toBe("NGN 3,000 + GBP 1,270 + EUR 500 x 2");
    expect(pdfSafe("“Hello” ‘world’")).toBe("\"Hello\" 'world'");
  });

  it("builds a complete, multi-page, valid PDF containing all paid report sections", () => {
    const profile = samplePaidProfile();
    const report = buildPremiumReport({
      profile,
      pathwaySlug: "",
      calculator: null,
      grants: ["bundle"],
      references: ["jp-ps-test-pdf-123"],
    });

    const { buffer, filename, pageCount } = buildReportPdfBuffer(report, {
      firstName: "Adaeze",
      reference: "jp-ps-test-pdf-123",
    });

    expect(filename).toMatch(/^japaplan-full-migration-report-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(buffer.length).toBeGreaterThan(5_000);
    expect(pageCount).toBeGreaterThanOrEqual(4);

    const text = extractPdfText(buffer);
    expect(text).toContain("JAPAPLAN");
    expect(text).toContain("Migration Plan for Adaeze");
    expect(text).toContain("Your migration profile");
    expect(text).toContain("Qualification recognition & professional licensing");
    expect(text).toContain("Five-country comparison & recommendations");
    expect(text).toContain("Detailed pathway comparisons & eligibility checks");
    expect(text).toContain("Key eligibility gaps to close");
    expect(text).toContain("Estimated relocation costs & savings plan");
    expect(text).toContain("Personalised document checklist & Nigeria preparation");
    expect(text).toContain("Family & dependant migration considerations");
    expect(text).toContain("Personalised migration roadmap");
    expect(text).toContain("Permanent residence, post-arrival settlement & refusal risks");
    expect(text).toContain("Official government & regulatory links");
    expect(text).toContain("Important disclaimer");
    expect(text).toContain(`Page 1 of ${pageCount}`);
    expect(text).toContain(`Page ${pageCount} of ${pageCount}`);
    // Clickable link annotations are embedded
    expect(text).toContain("/URI (https://");
  });
});

describe("Server-verified PDF download API endpoints", () => {
  const prevEnv = { ...process.env };
  let tmpFile = "";

  beforeEach(() => {
    clearVerificationCacheForTests();
    tmpFile = path.join(os.tmpdir(), `japaplan-pdf-test-${Date.now()}-${Math.random().toString(16).slice(2)}.json`);
    process.env.JAPAPLAN_STORE_FILE = tmpFile;
    delete process.env.DATABASE_URL;
    delete process.env.NEON_DATABASE_URL;
    delete process.env.POSTGRES_URL;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    process.env.PAYSTACK_SECRET_KEY = "sk_test_pdf_route_secret";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...prevEnv };
    if (tmpFile && fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  });

  it("rejects invalid tokens (400) and unpaid reports (402)", async () => {
    const badRes = await getTokenPdf(new Request("https://japaplan.xyz/api/reports/access/bad/pdf"), {
      params: Promise.resolve({ token: "bad" }),
    });
    expect(badRes.status).toBe(400);

    const profile = samplePaidProfile();
    const lead = await upsertLead({
      firstName: "Adaeze",
      email: "unpaid-user@example.com",
      interestedCountries: profile.interestedCountries ?? ["canada"],
      profile,
      pathwaySlug: "",
      calculator: null,
      assessmentCompleted: true,
      emailMarketingConsent: false,
      whatsappConsent: false,
    });
    const stored = await saveStoredReport({
      leadId: lead.id,
      firstName: "Adaeze",
      email: "unpaid-user@example.com",
      profile,
      pathwaySlug: "",
      calculator: null,
      freeReport: buildFreeReport({ firstName: "Adaeze", profile }),
    });

    const unpaidRes = await getTokenPdf(
      new Request(`https://japaplan.xyz/api/reports/access/${stored.token}/pdf`),
      { params: Promise.resolve({ token: stored.token }) },
    );
    expect(unpaidRes.status).toBe(402);
    expect(unpaidRes.headers.get("content-type")).toContain("application/json");
  });

  it("streams a valid application/pdf attachment and inline preview for verified paid reports and blocks mismatched emails", async () => {
    const profile = samplePaidProfile();
    const lead = await upsertLead({
      firstName: "Adaeze",
      email: "paid-user@example.com",
      interestedCountries: profile.interestedCountries ?? ["canada"],
      profile,
      pathwaySlug: "",
      calculator: null,
      assessmentCompleted: true,
      emailMarketingConsent: false,
      whatsappConsent: false,
    });
    const stored = await saveStoredReport({
      leadId: lead.id,
      firstName: "Adaeze",
      email: "paid-user@example.com",
      profile,
      pathwaySlug: "",
      calculator: null,
      freeReport: buildFreeReport({ firstName: "Adaeze", profile }),
    });

    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      new Response(
        JSON.stringify({
          status: true,
          message: "Verification successful",
          data: {
            reference: "jp-ps-verified123456",
            status: "success",
            amount: 300000,
            currency: "NGN",
            paid_at: new Date().toISOString(),
            customer: { email: "paid-user@example.com" },
            metadata: {
              app: "japaplan",
              product_id: "bundle",
              report_token: stored.token,
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    // Attachment download
    const res1 = await getTokenPdf(
      new Request(`https://japaplan.xyz/api/reports/access/${stored.token}/pdf?ref=jp-ps-verified123456`),
      { params: Promise.resolve({ token: stored.token }) },
    );
    expect(res1.status).toBe(200);
    expect(res1.headers.get("content-type")).toBe("application/pdf");
    expect(res1.headers.get("content-disposition")).toMatch(
      /^attachment; filename="japaplan-full-migration-report-\d{4}-\d{2}-\d{2}\.pdf"$/,
    );
    const bytes1 = Buffer.from(await res1.arrayBuffer());
    expect(bytes1.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(bytes1.length).toBeGreaterThan(5_000);

    // Repeated download with inline disposition (mobile fallback)
    const res2 = await getTokenPdf(
      new Request(
        `https://japaplan.xyz/api/reports/access/${stored.token}/pdf?disposition=inline&ref=jp-ps-verified123456`,
      ),
      { params: Promise.resolve({ token: stored.token }) },
    );
    expect(res2.status).toBe(200);
    expect(res2.headers.get("content-type")).toBe("application/pdf");
    expect(res2.headers.get("content-disposition")).toMatch(/^inline; filename="/);

    // Different user's report cannot use someone else's ?ref=
    const otherLead = await upsertLead({
      firstName: "Other",
      email: "other-person@example.com",
      interestedCountries: profile.interestedCountries ?? ["canada"],
      profile,
      pathwaySlug: "",
      calculator: null,
      assessmentCompleted: true,
      emailMarketingConsent: false,
      whatsappConsent: false,
    });
    const otherStored = await saveStoredReport({
      leadId: otherLead.id,
      firstName: "Other",
      email: "other-person@example.com",
      profile,
      pathwaySlug: "",
      calculator: null,
      freeReport: buildFreeReport({ firstName: "Other", profile }),
    });
    const stolenRes = await getTokenPdf(
      new Request(`https://japaplan.xyz/api/reports/access/${otherStored.token}/pdf?ref=jp-ps-verified123456`),
      { params: Promise.resolve({ token: otherStored.token }) },
    );
    expect(stolenRes.status).toBe(402);

    // POST /api/reports/pdf also works for verified references
    const postRes = await postReportPdf(
      new Request("https://japaplan.xyz/api/reports/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          references: ["jp-ps-verified123456"],
          profile,
          pathwaySlug: "",
          calculator: null,
        }),
      }),
    );
    expect(postRes.status).toBe(200);
    expect(postRes.headers.get("content-type")).toBe("application/pdf");
    const postBytes = Buffer.from(await postRes.arrayBuffer());
    expect(postBytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });
});
