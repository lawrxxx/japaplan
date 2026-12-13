/**
 * Free/paid report isolation: a full report unlocks only for the saved report a verified
 * payment is bound to, never through a shared link, a reused browser token, an unverified
 * email address, a success URL or a payment reference used as a bearer key.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { emptyProfile } from "@/lib/storage/schema";
import { buildFreeReport } from "@/lib/server/free-report-builder";
import { attachFullReportToToken, getStoredReport, recordVerifiedPurchase, saveStoredReport, upsertLead } from "@/lib/server/store";
import { buildPremiumReport } from "@/lib/server/report-builder";
import { clearVerificationCacheForTests } from "@/lib/server/entitlements";
import { GET as accessGET } from "@/app/api/reports/access/[token]/route";
import { GET as tokenPdfGET } from "@/app/api/reports/access/[token]/pdf/route";
import { POST as generatePOST } from "@/app/api/reports/generate/route";
import { POST as pdfPOST } from "@/app/api/reports/pdf/route";
import { POST as initializePOST } from "@/app/api/payments/initialize/route";
import { POST as verifyPOST } from "@/app/api/payments/verify/route";
import type { MigrationProfile } from "@/lib/types";

type Tx = { status: string; email: string; reportToken?: string };
const paystack = new Map<string, Tx>();

function profileFor(name: string, overrides: Partial<MigrationProfile> = {}): MigrationProfile {
  return {
    ...emptyProfile(),
    fullName: name,
    age: 30,
    education: "bachelors",
    occupation: "technology",
    experienceYears: 5,
    languageTest: "ielts",
    languageBand: 7,
    interestedCountries: ["canada", "united-kingdom"],
    preferredCountry: "canada",
    budgetNgn: 12_000_000,
    ...overrides,
  };
}

async function createReport(email: string, name: string, existingToken?: string, overrides: Partial<MigrationProfile> = {}) {
  const profile = profileFor(name, overrides);
  const lead = await upsertLead({
    firstName: name,
    email,
    interestedCountries: profile.interestedCountries ?? ["canada"],
    profile,
    pathwaySlug: "",
    calculator: null,
    assessmentCompleted: true,
    emailMarketingConsent: false,
    whatsappConsent: false,
  });
  return saveStoredReport({
    leadId: lead.id,
    email,
    firstName: name,
    profile,
    pathwaySlug: "",
    calculator: null,
    freeReport: buildFreeReport({ firstName: name, profile }),
    existingToken,
  });
}

async function pay(reference: string, email: string, reportToken: string) {
  paystack.set(reference, { status: "success", email, reportToken });
  await recordVerifiedPurchase({
    reference,
    provider: "paystack",
    email,
    productId: "bundle",
    amountNgn: 3000,
    paidAt: new Date().toISOString(),
    reportToken,
  });
}

async function open(token: string, query = "") {
  const res = await accessGET(new Request(`https://japaplan.xyz/api/reports/access/${token}${query}`), {
    params: Promise.resolve({ token }),
  });
  return { status: res.status, body: await res.json() };
}

function postJson(url: string, body: unknown) {
  return new Request(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

const prevEnv = { ...process.env };
let tmpFile = "";

beforeEach(() => {
  clearVerificationCacheForTests();
  paystack.clear();
  tmpFile = path.join(os.tmpdir(), `japaplan-isolation-${Date.now()}-${Math.random().toString(16).slice(2)}.json`);
  process.env.JAPAPLAN_DATA_FILE = tmpFile;
  for (const k of ["DATABASE_URL", "NEON_DATABASE_URL", "POSTGRES_URL", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "RESEND_API_KEY"]) {
    delete process.env[k];
  }
  process.env.PAYSTACK_SECRET_KEY = "sk_test_isolation_secret";
  process.env.NEXT_PUBLIC_SITE_URL = "https://japaplan.xyz";

  // Paystack is mocked: verification answers from the `paystack` map; nothing leaves the machine.
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input instanceof Request ? input.url : input);
    const ref = decodeURIComponent(url.split("/transaction/verify/")[1] ?? "");
    const tx = paystack.get(ref);
    if (!url.includes("/transaction/verify/") || !tx) {
      return new Response(JSON.stringify({ status: false, message: "Transaction reference not found" }), { status: 404 });
    }
    return new Response(
      JSON.stringify({
        status: true,
        message: "Verification successful",
        data: {
          reference: ref,
          status: tx.status,
          amount: 300000,
          currency: "NGN",
          paid_at: new Date().toISOString(),
          customer: { email: tx.email },
          metadata: { app: "japaplan", product_id: "bundle", ...(tx.reportToken ? { report_token: tx.reportToken } : {}) },
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  process.env = { ...prevEnv };
  if (tmpFile && fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
});

describe("free report and locked sections", () => {
  it("a new user gets a free report that stays locked, including its PDF", async () => {
    const r = await createReport("new@example.com", "Ngozi");
    const { status, body } = await open(r.token);
    expect(status).toBe(200);
    expect(body.freeReport).toBeTruthy();
    expect(body.unlocked).toBe(false);
    expect(body.fullReport).toBeNull();

    const pdf = await tokenPdfGET(new Request(`https://japaplan.xyz/api/reports/access/${r.token}/pdf`), {
      params: Promise.resolve({ token: r.token }),
    });
    expect(pdf.status).toBe(402);
  });

  it("starting checkout, a pending payment or a failed payment leaves the report locked", async () => {
    const r = await createReport("waiting@example.com", "Tunde");
    paystack.set("jp-ps-pendingref00001", { status: "pending", email: "waiting@example.com", reportToken: r.token });
    paystack.set("jp-ps-failedref000001", { status: "failed", email: "waiting@example.com", reportToken: r.token });

    for (const reference of ["jp-ps-pendingref00001", "jp-ps-failedref000001"]) {
      const res = await verifyPOST(postJson("https://japaplan.xyz/api/payments/verify", { reference }));
      expect((await res.json()).status).not.toBe("success");
      expect((await open(r.token, `?ref=${reference}`)).body.unlocked).toBe(false);
    }
    expect((await open(r.token)).body.unlocked).toBe(false);
  });

  it("visiting the success URL with an unknown reference unlocks nothing", async () => {
    const r = await createReport("visitor@example.com", "Bola");
    const res = await verifyPOST(postJson("https://japaplan.xyz/api/payments/verify", { reference: "jp-ps-madeupref000001" }));
    expect((await res.json()).status).not.toBe("success");
    expect((await open(r.token, "?ref=jp-ps-madeupref000001")).body.unlocked).toBe(false);
  });
});

describe("verified payment unlocks exactly one report", () => {
  it("unlocks the paid report, survives a duplicate webhook and stays unlocked on return visits", async () => {
    const r = await createReport("payer@example.com", "Amaka");
    await pay("jp-ps-paidref00000001", "payer@example.com", r.token);
    const second = await recordVerifiedPurchase({
      reference: "jp-ps-paidref00000001",
      provider: "paystack",
      email: "payer@example.com",
      productId: "bundle",
      amountNgn: 3000,
      paidAt: new Date().toISOString(),
      reportToken: r.token,
    });
    expect(second.duplicate).toBe(true);

    const first = await open(r.token);
    expect(first.body.unlocked).toBe(true);
    expect(first.body.fullReport).toBeTruthy();
    clearVerificationCacheForTests();
    expect((await open(r.token)).body.unlocked).toBe(true);
  });

  it("two customers paying independently each unlock only their own report", async () => {
    const a = await createReport("a@example.com", "Chika", undefined, { preferredCountry: "canada" });
    const b = await createReport("b@example.com", "Femi", undefined, { preferredCountry: "germany", interestedCountries: ["germany"] });
    const unpaid = await createReport("c@example.com", "Ife");
    await pay("jp-ps-customera00001", "a@example.com", a.token);
    await pay("jp-ps-customerb00001", "b@example.com", b.token);

    const openA = await open(a.token);
    const openB = await open(b.token);
    expect(openA.body.unlocked).toBe(true);
    expect(openB.body.unlocked).toBe(true);
    expect(openA.body.unlockedReference).toBe("jp-ps-customera00001");
    expect(openB.body.unlockedReference).toBe("jp-ps-customerb00001");
    expect(openA.body.email).toBe("a@example.com");
    expect(openB.body.email).toBe("b@example.com");
    expect(openA.body.fullReport.profile.fullName).toBe("Chika");
    expect(openB.body.fullReport.profile.fullName).toBe("Femi");
    expect((await open(unpaid.token)).body.unlocked).toBe(false);
  });
});

describe("cross-customer isolation (incident regression)", () => {
  it("a visitor who opened a paid report link and then takes the assessment gets a new locked report; the paid report is untouched", async () => {
    const owner = await createReport("owner@example.com", "Owner");
    await pay("jp-ps-ownerpaid00001", "owner@example.com", owner.token);

    // The visitor's browser still holds the owner's token as `latestReportToken`.
    const visitor = await createReport("visitor@example.com", "Visitor", owner.token);
    expect(visitor.token).not.toBe(owner.token);
    expect(visitor.unlockedReference).toBeUndefined();

    const visitorView = await open(visitor.token);
    expect(visitorView.body.unlocked).toBe(false);
    expect(visitorView.body.fullReport).toBeNull();

    const ownerAfter = await getStoredReport(owner.token);
    expect(ownerAfter?.firstName).toBe("Owner");
    expect(ownerAfter?.email).toBe("owner@example.com");
    expect((await open(owner.token)).body.unlocked).toBe(true);
  });

  it("the same person regenerating their own report keeps their link and their paid unlock", async () => {
    const mine = await createReport("same@example.com", "Kemi");
    await pay("jp-ps-samepersonpaid1", "same@example.com", mine.token);
    const again = await createReport("same@example.com", "Kemi", mine.token);
    expect(again.token).toBe(mine.token);
    expect((await open(mine.token)).body.unlocked).toBe(true);
  });

  it("typing a paying customer's email into a new assessment does not unlock the new report", async () => {
    const payer = await createReport("rich@example.com", "Payer");
    await pay("jp-ps-richpaid000001", "rich@example.com", payer.token);
    const stranger = await createReport("rich@example.com", "Stranger");
    expect(stranger.token).not.toBe(payer.token);
    const view = await open(stranger.token);
    expect(view.body.unlocked).toBe(false);
    expect(view.body.fullReport).toBeNull();
  });

  it("someone else's payment reference in ?ref= does not unlock a report, on the page or the PDF", async () => {
    const payer = await createReport("payer2@example.com", "Payer");
    await pay("jp-ps-payer2paid0001", "payer2@example.com", payer.token);
    const other = await createReport("other@example.com", "Other");

    expect((await open(other.token, "?ref=jp-ps-payer2paid0001")).body.unlocked).toBe(false);
    const pdf = await tokenPdfGET(
      new Request(`https://japaplan.xyz/api/reports/access/${other.token}/pdf?ref=jp-ps-payer2paid0001`),
      { params: Promise.resolve({ token: other.token }) },
    );
    expect(pdf.status).toBe(402);
  });

  it("a ?ref= payment whose receipt has no buyer email does not unlock any report", async () => {
    const r = await createReport("noemail@example.com", "Uche");
    paystack.set("jp-ps-noemailref0001", { status: "success", email: "", reportToken: undefined });
    expect((await open(r.token, "?ref=jp-ps-noemailref0001")).body.unlocked).toBe(false);
  });
});

describe("paid reference is not a bearer key for other people's reports", () => {
  it("generate and pdf ignore answers sent by the browser and build from the paid report's saved answers", async () => {
    const payer = await createReport("bearer@example.com", "Real Payer");
    await pay("jp-ps-bearerpaid0001", "bearer@example.com", payer.token);

    const forged = profileFor("Someone Else", { preferredCountry: "germany", interestedCountries: ["germany"] });
    const gen = await generatePOST(
      postJson("https://japaplan.xyz/api/reports/generate", { references: ["jp-ps-bearerpaid0001"], profile: forged, pathwaySlug: "" }),
    );
    expect(gen.status).toBe(200);
    const genBody = await gen.json();
    expect(genBody.report.profile.fullName).toBe("Real Payer");
    expect(genBody.reportToken).toBe(payer.token);

    const pdf = await pdfPOST(
      postJson("https://japaplan.xyz/api/reports/pdf", { references: ["jp-ps-bearerpaid0001"], profile: forged, pathwaySlug: "" }),
    );
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get("content-type")).toBe("application/pdf");
  });

  it("generate cannot attach a payment to another person's report token", async () => {
    const payer = await createReport("p3@example.com", "Payer");
    await pay("jp-ps-p3paid0000001", "p3@example.com", payer.token);
    const victim = await createReport("victim@example.com", "Victim");

    const gen = await generatePOST(
      postJson("https://japaplan.xyz/api/reports/generate", { references: ["jp-ps-p3paid0000001"], reportToken: victim.token }),
    );
    const body = await gen.json();
    expect(body.reportToken).toBe(payer.token);
    expect((await open(victim.token)).body.unlocked).toBe(false);
  });

  it("calling the paid APIs without a verified payment is refused", async () => {
    const r = await createReport("nopay@example.com", "Sade");
    const gen = await generatePOST(
      postJson("https://japaplan.xyz/api/reports/generate", { references: ["jp-ps-notpaid0000001"], reportToken: r.token }),
    );
    expect(gen.status).toBe(402);
    const pdf = await pdfPOST(postJson("https://japaplan.xyz/api/reports/pdf", { references: ["jp-ps-notpaid0000001"] }));
    expect(pdf.status).toBe(402);
  });
});

describe("checkout binds payments to the buyer's own report", () => {
  it("refuses to start checkout for a report that belongs to a different email", async () => {
    const owner = await createReport("owner3@example.com", "Owner");
    const res = await initializePOST(
      postJson("https://japaplan.xyz/api/payments/initialize", {
        productId: "bundle",
        email: "someone-else@example.com",
        clientId: "jp_" + "a".repeat(24),
        provider: "paystack",
        reportToken: owner.token,
      }),
    );
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("report_email_mismatch");
  });

  it("a verified payment naming someone else's report unlocks the buyer's own report instead", async () => {
    const victim = await createReport("victim2@example.com", "Victim");
    const buyer = await createReport("buyer2@example.com", "Buyer");
    await pay("jp-ps-buyer2paid0001", "buyer2@example.com", victim.token);
    expect((await open(victim.token)).body.unlocked).toBe(false);
    expect((await open(buyer.token)).body.unlocked).toBe(true);
  });
});

describe("payments made before reports were bound to payments", () => {
  it("a legacy buyer with no report attached to their payment can still generate and download their own report", async () => {
    const own = await createReport("legacy@example.com", "Legacy Buyer");
    paystack.set("jp-ps-legacypaid0001", { status: "success", email: "legacy@example.com" }); // no report_token
    const gen = await generatePOST(postJson("https://japaplan.xyz/api/reports/generate", { references: ["jp-ps-legacypaid0001"] }));
    expect(gen.status).toBe(200);
    const body = await gen.json();
    expect(body.reportToken).toBe(own.token);
    expect(body.report.profile.fullName).toBe("Legacy Buyer");
    const pdf = await pdfPOST(postJson("https://japaplan.xyz/api/reports/pdf", { references: ["jp-ps-legacypaid0001"], reportToken: own.token }));
    expect(pdf.status).toBe(200);
  });

  it("a legacy payment cannot be used to open someone else's report", async () => {
    const victim = await createReport("legacyvictim@example.com", "Victim");
    paystack.set("jp-ps-legacypaid0002", { status: "success", email: "legacyother@example.com" });
    const gen = await generatePOST(
      postJson("https://japaplan.xyz/api/reports/generate", { references: ["jp-ps-legacypaid0002"], reportToken: victim.token }),
    );
    expect(gen.status).toBe(403);
    const pdf = await pdfPOST(postJson("https://japaplan.xyz/api/reports/pdf", { references: ["jp-ps-legacypaid0002"], reportToken: victim.token }));
    expect(pdf.status).toBe(403);
    expect((await open(victim.token)).body.unlocked).toBe(false);
  });
});

describe("reports wrongly unlocked before the fix", () => {
  it("a stored unlock from someone else's payment no longer opens the report or its PDF", async () => {
    const payer = await createReport("realpayer@example.com", "Real Payer");
    await pay("jp-ps-wrongunlock001", "realpayer@example.com", payer.token);
    const other = await createReport("leaked@example.com", "Leaked Viewer");
    // Simulates a row the old code unlocked with another person's payment.
    await attachFullReportToToken(
      other.token,
      "jp-ps-wrongunlock001",
      buildPremiumReport({ profile: profileFor("Leaked Viewer"), pathwaySlug: "", calculator: null, grants: ["bundle"], references: ["jp-ps-wrongunlock001"] }),
    );
    expect((await getStoredReport(other.token))?.unlockedReference).toBe("jp-ps-wrongunlock001");

    const page = await open(other.token);
    expect(page.body.unlocked).toBe(false);
    expect(page.body.fullReport ?? null).toBeNull();
    const pdf = await tokenPdfGET(new Request(`https://japaplan.xyz/api/reports/access/${other.token}/pdf`), {
      params: Promise.resolve({ token: other.token }),
    });
    expect(pdf.status).toBe(402);

    // The real payer's report is untouched.
    expect((await open(payer.token)).body.unlocked).toBe(true);
  });
});
