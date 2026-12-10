import { afterEach, beforeEach, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { POST as whatsappWebhookPost } from "@/app/api/whatsapp/webhook/route";
import { POST as emailWebhookPost } from "@/app/api/email/webhook/route";
import { createStatelessReportToken, verifyStatelessReportToken } from "@/lib/server/report-token";
import { createUnsubscribeToken, verifyUnsubscribeToken } from "@/lib/server/email";
import { getLeadByEmail, unsubscribeLead, upsertLead } from "@/lib/server/store";
import type { MigrationProfile } from "@/lib/types";

const SAMPLE_PROFILE: MigrationProfile = {
  age: 30,
  nationality: "Nigeria",
  residence: "Nigeria",
  education: "bachelors",
  occupation: "technology",
  experienceYears: 5,
  maritalStatus: "single",
  dependants: 0,
  languageTest: "ielts",
  languageBand: 7,
  budgetNgn: 15_000_000,
  preferredCountry: "canada",
  interestedCountries: ["canada", "germany"],
  objective: "work",
  hasJobOffer: "no",
  hasAdmission: "no",
  targetMonths: 12,
  updatedAt: "2026-12-10T10:00:00.000Z",
};

describe("Phase 1 security hardening", () => {
  let tmpFile = "";
  const savedEnv: Record<string, string | undefined> = {};
  const ENV_KEYS = [
    "DATABASE_URL",
    "JAPAPLAN_DATA_FILE",
    "WHATSAPP_APP_SECRET",
    "RESEND_WEBHOOK_SECRET",
    "VERCEL_ENV",
    "APP_SECRET",
    "BACHS_WEBHOOK_SECRET",
  ];

  beforeEach(() => {
    for (const k of ENV_KEYS) savedEnv[k] = process.env[k];
    delete process.env.DATABASE_URL;
    tmpFile = path.join(os.tmpdir(), `japaplan-sec-test-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
    process.env.JAPAPLAN_DATA_FILE = tmpFile;
  });

  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
    if (tmpFile && fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  });

  it("enforces Meta X-Hub-Signature-256 on WhatsApp webhook and never exposes optedOut counts", async () => {
    delete process.env.WHATSAPP_APP_SECRET;
    process.env.VERCEL_ENV = "production";

    const payload = JSON.stringify({
      entry: [{ changes: [{ value: { messages: [{ from: "2348012345678", text: { body: "STOP" } }] } }] }],
    });

    const missingSecretRes = await whatsappWebhookPost(
      new Request("https://japaplan.xyz/api/whatsapp/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
      }),
    );
    expect(missingSecretRes.status).toBe(503);

    process.env.WHATSAPP_APP_SECRET = "meta_test_secret_1234567890";
    const badSigRes = await whatsappWebhookPost(
      new Request("https://japaplan.xyz/api/whatsapp/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-hub-signature-256": `sha256=${"0".repeat(64)}`,
        },
        body: payload,
      }),
    );
    expect(badSigRes.status).toBe(400);

    const validSig = `sha256=${crypto.createHmac("sha256", process.env.WHATSAPP_APP_SECRET).update(payload, "utf8").digest("hex")}`;
    const okRes = await whatsappWebhookPost(
      new Request("https://japaplan.xyz/api/whatsapp/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-hub-signature-256": validSig,
        },
        body: payload,
      }),
    );
    expect(okRes.status).toBe(200);
    const body = (await okRes.json()) as Record<string, unknown>;
    expect(body).toEqual({ received: true });
    expect("optedOut" in body).toBe(false);
  });

  it("fails closed on Resend webhook in production when RESEND_WEBHOOK_SECRET is unset", async () => {
    delete process.env.RESEND_WEBHOOK_SECRET;
    process.env.VERCEL_ENV = "production";
    const res = await emailWebhookPost(
      new Request("https://japaplan.xyz/api/email/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "email.delivered", data: { email_id: "re_123" } }),
      }),
    );
    expect(res.status).toBe(503);
  });

  it("prevents unauthenticated re-opt-in after unsubscribe and preserves original contact name for mismatched clientId", async () => {
    await upsertLead({
      clientId: "jp_originalclientid00000001",
      firstName: "Chidi",
      email: "chidi@example.com",
      whatsappNumber: "+2348011112222",
      interestedCountries: ["canada"],
      profile: SAMPLE_PROFILE,
      pathwaySlug: "canada-express-entry-fsw",
      calculator: null,
      assessmentCompleted: true,
      emailMarketingConsent: true,
      whatsappConsent: true,
    });

    await unsubscribeLead({ email: "chidi@example.com", channel: "all" });

    // Third-party attempts to overwrite contact and re-enable marketing consent.
    await upsertLead({
      clientId: "jp_attackerclientid00000002",
      firstName: "Attacker",
      email: "chidi@example.com",
      whatsappNumber: "+2348099998888",
      interestedCountries: ["germany"],
      profile: SAMPLE_PROFILE,
      pathwaySlug: "de-opportunity-card",
      calculator: null,
      assessmentCompleted: true,
      emailMarketingConsent: true,
      whatsappConsent: true,
    });

    const lead = await getLeadByEmail("chidi@example.com");
    expect(lead?.firstName).toBe("Chidi");
    expect(lead?.whatsappNumber).toBe("+2348011112222");
    expect(lead?.emailMarketingConsent).toBe(false);
    expect(lead?.whatsappConsent).toBe(false);
    expect(lead?.unsubscribedEmailAt).toBeTruthy();
    expect(lead?.unsubscribedWhatsappAt).toBeTruthy();
  });

  it("keeps legacy BACHS_WEBHOOK_SECRET-signed tokens valid after APP_SECRET is configured", () => {
    delete process.env.APP_SECRET;
    process.env.BACHS_WEBHOOK_SECRET = "legacy_bachs_secret_abc123456";

    const legacyReportToken = createStatelessReportToken({
      firstName: "Amina",
      email: "amina@example.com",
      pathwaySlug: "canada-express-entry-fsw",
      createdAt: "2026-12-10T10:00:00.000Z",
      profile: SAMPLE_PROFILE,
    });
    const legacyUnsubToken = createUnsubscribeToken("amina@example.com", "email");

    // Now configure dedicated APP_SECRET.
    process.env.APP_SECRET = "brand_new_dedicated_app_secret_9876543210";

    // Older links still verify seamlessly!
    expect(verifyStatelessReportToken(legacyReportToken)?.email).toBe("amina@example.com");
    expect(verifyUnsubscribeToken(legacyUnsubToken)?.email).toBe("amina@example.com");

    // Newly minted tokens are signed with APP_SECRET (different signature from legacy).
    const freshReportToken = createStatelessReportToken({
      firstName: "Amina",
      email: "amina@example.com",
      pathwaySlug: "canada-express-entry-fsw",
      createdAt: "2026-12-10T10:00:00.000Z",
      profile: SAMPLE_PROFILE,
    });
    expect(freshReportToken).not.toBe(legacyReportToken);
    expect(verifyStatelessReportToken(freshReportToken)?.email).toBe("amina@example.com");
  });
});
