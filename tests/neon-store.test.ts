import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const mockSqlCalls: Array<{ strings: TemplateStringsArray | string; values: unknown[] }> = [];
let mockSqlResponder: ((sqlText: string, values: unknown[]) => unknown) | null = null;

function createMockSql() {
  const fn = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const sqlText = strings.join("?");
    mockSqlCalls.push({ strings, values });
    const result = mockSqlResponder ? mockSqlResponder(sqlText, values) : [];
    return Promise.resolve(result);
  };
  fn.query = (text: string, params: unknown[] = []) => {
    mockSqlCalls.push({ strings: text, values: params });
    const result = mockSqlResponder ? mockSqlResponder(text, params) : [];
    return Promise.resolve(result);
  };
  return fn;
}

vi.mock("@neondatabase/serverless", () => ({
  neon: vi.fn(() => createMockSql()),
}));

import { verifyResendWebhookSignature } from "@/lib/server/email-webhook";
import { buildFreeReport } from "@/lib/server/free-report-builder";
import {
  getDeliveries,
  getStoredReport,
  listLeads,
  listPurchases,
  markFollowupSent,
  recordInitiatedPurchase,
  recordVerifiedPurchase,
  saveStoredReport,
  storeDriver,
  updateDeliveryStatusByProviderId,
  updatePurchaseStatus,
  upsertLead,
} from "@/lib/server/store";
import { POST as emailWebhookPost } from "@/app/api/email/webhook/route";
import type { MigrationProfile } from "@/lib/types";

const SAMPLE_PROFILE: MigrationProfile = {
  age: 29,
  nationality: "Nigeria",
  residence: "Nigeria",
  education: "bachelors",
  occupation: "technology",
  experienceYears: 5,
  maritalStatus: "single",
  dependants: 0,
  languageTest: "ielts",
  languageBand: 7,
  budgetNgn: 14_000_000,
  preferredCountry: "canada",
  interestedCountries: ["canada", "germany"],
  objective: "permanent-residence",
  hasJobOffer: "no",
  hasAdmission: "no",
  targetMonths: 12,
  updatedAt: "2026-12-10T09:00:00.000Z",
};

function signSvix(rawBody: string, secret: string, id = "msg_test_123", ts = Math.floor(Date.now() / 1000)) {
  const clean = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  const key = Buffer.from(clean, "base64");
  const sig = crypto.createHmac("sha256", key).update(`${id}.${ts}.${rawBody}`, "utf8").digest("base64");
  return {
    "svix-id": id,
    "svix-timestamp": String(ts),
    "svix-signature": `v1,${sig}`,
  };
}

describe("Neon PostgreSQL migration & security checks", () => {
  it("defines all required relational tables, unique constraints, foreign keys and indexes", () => {
    const sql = fs.readFileSync(path.join(process.cwd(), "db", "migrations", "0001_initial.sql"), "utf8");
    const requiredTables = [
      "schema_migrations",
      "contacts",
      "assessments",
      "reports",
      "purchases",
      "email_deliveries",
      "marketing_consents",
      "analytics_events",
    ];
    for (const table of requiredTables) {
      expect(sql).toMatch(new RegExp(`CREATE TABLE IF NOT EXISTS\\s+${table}\\b`, "i"));
    }
    expect(sql).toMatch(/email\s+TEXT\s+NOT NULL\s+UNIQUE/i);
    expect(sql).toMatch(/access_token\s+TEXT\s+NOT NULL\s+UNIQUE/i);
    expect(sql).toMatch(/payment_reference\s+TEXT\s+NOT NULL\s+UNIQUE/i);
    expect(sql).toMatch(/contact_id\s+TEXT\s+NOT NULL\s+UNIQUE\s+REFERENCES\s+contacts\(id\)/i);
    expect(sql).toMatch(/REFERENCES\s+contacts\(id\)/i);
    expect(sql).toMatch(/REFERENCES\s+assessments\(id\)/i);
    expect(sql).toMatch(/REFERENCES\s+reports\(id\)/i);
    expect(sql).toMatch(/CREATE INDEX IF NOT EXISTS\s+idx_purchases_contact_id/i);
    expect(sql).toMatch(/CREATE INDEX IF NOT EXISTS\s+idx_purchases_status/i);
    expect(sql).toMatch(/CREATE INDEX IF NOT EXISTS\s+idx_email_deliveries_resend_id/i);
  });

  it("never references NEXT_PUBLIC_DATABASE_URL anywhere in src/", () => {
    const walk = (dir: string): string[] => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      const files: string[] = [];
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) files.push(...walk(full));
        else if (/\.(ts|tsx|js|mjs)$/.test(e.name)) files.push(full);
      }
      return files;
    };
    const srcFiles = walk(path.join(process.cwd(), "src"));
    for (const file of srcFiles) {
      const content = fs.readFileSync(file, "utf8");
      expect(content).not.toContain("NEXT_PUBLIC_DATABASE_URL");
    }
  });
});

describe("Purchase lifecycle & Resend webhook verification (local fallback store)", () => {
  let tmpFile = "";
  const prevDbUrl = process.env.DATABASE_URL;
  const prevDataFile = process.env.JAPAPLAN_DATA_FILE;
  const prevWebhookSecret = process.env.RESEND_WEBHOOK_SECRET;

  beforeEach(() => {
    delete process.env.DATABASE_URL;
    tmpFile = path.join(os.tmpdir(), `japaplan-neon-test-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
    process.env.JAPAPLAN_DATA_FILE = tmpFile;
  });

  afterEach(() => {
    if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDbUrl;
    if (prevDataFile === undefined) delete process.env.JAPAPLAN_DATA_FILE;
    else process.env.JAPAPLAN_DATA_FILE = prevDataFile;
    if (prevWebhookSecret === undefined) delete process.env.RESEND_WEBHOOK_SECRET;
    else process.env.RESEND_WEBHOOK_SECRET = prevWebhookSecret;
    if (tmpFile && fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  });

  it("records pending purchases, blocks failed/expired/underpaid unlocks, and deduplicates verified purchases", async () => {
    expect(storeDriver()).toBe("local-file");

    const lead = await upsertLead({
      firstName: "Ada",
      email: "Ada@Example.com",
      interestedCountries: ["canada", "germany"],
      profile: SAMPLE_PROFILE,
      pathwaySlug: "canada-express-entry",
      calculator: null,
      assessmentCompleted: true,
      emailMarketingConsent: false,
      whatsappConsent: false,
    });
    const freeReport = buildFreeReport({ firstName: "Ada", profile: SAMPLE_PROFILE });
    const stored = await saveStoredReport({
      leadId: lead.id,
      email: lead.email,
      firstName: lead.firstName,
      profile: SAMPLE_PROFILE,
      pathwaySlug: "canada-express-entry",
      calculator: null,
      freeReport,
    });

    await recordInitiatedPurchase({
      reference: "chk_fail_001",
      email: "Ada@Example.com",
      productId: "bundle",
      amountNgn: 3000,
      reportToken: stored.token,
    });
    await updatePurchaseStatus("chk_fail_001", "failed");

    const stillLocked = await getStoredReport(stored.token);
    expect(stillLocked?.unlockedReference).toBeUndefined();

    await recordInitiatedPurchase({
      reference: "chk_pass_002",
      email: "Ada@Example.com",
      productId: "bundle",
      amountNgn: 3000,
      reportToken: stored.token,
    });

    const firstVerify = await recordVerifiedPurchase({
      reference: "chk_pass_002",
      email: "Ada@Example.com",
      productId: "bundle",
      amountNgn: 3000,
      paidAt: "2026-12-10T10:00:00.000Z",
      reportToken: stored.token,
    });
    expect(firstVerify.duplicate).toBe(false);

    // Duplicate webhook / verify must not double count.
    const secondVerify = await recordVerifiedPurchase({
      reference: "chk_pass_002",
      email: "Ada@Example.com",
      productId: "bundle",
      amountNgn: 3000,
      paidAt: "2026-12-10T10:00:00.000Z",
      reportToken: stored.token,
    });
    expect(secondVerify.duplicate).toBe(true);

    // Late failure update must never downgrade a verified purchase.
    await updatePurchaseStatus("chk_pass_002", "expired");

    const purchases = await listPurchases(10);
    const failedRow = purchases.find((p) => p.reference === "chk_fail_001");
    const verifiedRow = purchases.find((p) => p.reference === "chk_pass_002");
    expect(failedRow?.status).toBe("failed");
    expect(verifiedRow?.status).toBe("verified");
    expect(verifiedRow?.verifiedAt).toBe("2026-12-10T10:00:00.000Z");

    const unlocked = await getStoredReport(stored.token);
    expect(unlocked?.unlockedReference).toBe("chk_pass_002");
  });

  it("verifies Resend Svix webhook signatures and updates email delivery status + deliveredAt", async () => {
    const rawSecret = crypto.randomBytes(24).toString("base64");
    const whsec = `whsec_${rawSecret}`;
    const payload = JSON.stringify({
      type: "email.delivered",
      data: { email_id: "re_test_email_999" },
    });
    const headers = signSvix(payload, whsec);

    expect(
      verifyResendWebhookSignature(
        payload,
        {
          svixId: headers["svix-id"],
          svixTimestamp: headers["svix-timestamp"],
          svixSignature: headers["svix-signature"],
        },
        whsec,
      ),
    ).toBe(true);

    // Tampered body fails.
    expect(
      verifyResendWebhookSignature(
        `${payload} `,
        {
          svixId: headers["svix-id"],
          svixTimestamp: headers["svix-timestamp"],
          svixSignature: headers["svix-signature"],
        },
        whsec,
      ),
    ).toBe(false);

    // Expired timestamp (>300s old) fails.
    const staleHeaders = signSvix(payload, whsec, "msg_old", Math.floor(Date.now() / 1000) - 600);
    expect(
      verifyResendWebhookSignature(
        payload,
        {
          svixId: staleHeaders["svix-id"],
          svixTimestamp: staleHeaders["svix-timestamp"],
          svixSignature: staleHeaders["svix-signature"],
        },
        whsec,
      ),
    ).toBe(false);

    // Seed a lead + accepted delivery, then hit the real webhook POST route.
    const lead = await upsertLead({
      firstName: "Tunde",
      email: "tunde@example.com",
      interestedCountries: ["united-kingdom"],
      profile: SAMPLE_PROFILE,
      pathwaySlug: "uk-skilled-worker",
      calculator: null,
      assessmentCompleted: true,
      emailMarketingConsent: false,
      whatsappConsent: false,
    });
    await markFollowupSent(lead.id, "immediate", {
      channel: "email",
      step: "immediate",
      leadId: lead.id,
      to: lead.email,
      subject: "Your JapaPlan migration report is ready",
      preview: "Free report link",
      status: "accepted",
      providerId: "re_test_email_999",
    });

    process.env.RESEND_WEBHOOK_SECRET = whsec;

    const badRes = await emailWebhookPost(
      new Request("https://japaplan.xyz/api/email/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers, "svix-signature": "v1,invalid" },
        body: payload,
      }),
    );
    expect(badRes.status).toBe(400);

    const okRes = await emailWebhookPost(
      new Request("https://japaplan.xyz/api/email/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: payload,
      }),
    );
    expect(okRes.status).toBe(200);
    const body = (await okRes.json()) as { received: boolean; updated: boolean; status: string };
    expect(body).toEqual({ received: true, updated: true, status: "delivered" });

    const deliveries = await getDeliveries(10);
    expect(deliveries[0]?.status).toBe("delivered");
    expect(deliveries[0]?.deliveredAt).toBeTruthy();
    const leads = await listLeads();
    expect(leads[0]?.emailDeliveryStatus).toBe("delivered");
  });
});

describe("Neon PostgreSQL store delegation (mocked @neondatabase/serverless)", () => {
  const prevDbUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    mockSqlCalls.length = 0;
    mockSqlResponder = null;
    process.env.DATABASE_URL = "postgresql://user:pass@ep-demo.us-east-2.aws.neon.tech/neondb?sslmode=require";
  });

  afterEach(() => {
    if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDbUrl;
  });

  it("switches storeDriver to neon and executes parameterised queries without interpolating user values", async () => {
    expect(storeDriver()).toBe("neon");

    mockSqlResponder = (sqlText) => {
      if (sqlText.includes("INSERT INTO purchases")) return [];
      if (sqlText.includes("UPDATE purchases")) return [];
      if (sqlText.includes("UPDATE email_deliveries")) return [{ id: "dlv_1" }];
      if (sqlText.includes("FROM purchases")) {
        return [
          {
            id: "pur_1",
            contact_id: "lead_1",
            report_id: "rep_1",
            report_token: "rpt_abc",
            payment_provider: "bachs",
            payment_reference: "chk_live_123",
            product_id: "bundle",
            buyer_email: "ada@example.com",
            amount_ngn: 3000,
            currency: "NGN",
            payment_status: "verified",
            verified_at: "2026-12-10T10:00:00.000Z",
            created_at: "2026-12-10T09:59:00.000Z",
          },
        ];
      }
      return [];
    };

    const maliciousEmail = "Ada'; DROP TABLE contacts;--@Example.com";
    await recordInitiatedPurchase({
      reference: "chk_neon_1",
      email: maliciousEmail,
      productId: "bundle",
      amountNgn: 3000,
    });

    // Verify user input is passed strictly as a parameter and never concatenated into SQL text.
    const insertCall = mockSqlCalls.find((c) => typeof c.strings !== "string" && c.strings.join("?").includes("INSERT INTO purchases"));
    expect(insertCall).toBeTruthy();
    const rawTemplateText = Array.isArray(insertCall?.strings) ? insertCall.strings.join("?") : "";
    expect(rawTemplateText).not.toContain("DROP TABLE");
    expect(insertCall?.values).toContain(maliciousEmail.toLowerCase());

    await updatePurchaseStatus("chk_neon_1", "expired");
    const updateCall = mockSqlCalls.find((c) => typeof c.strings !== "string" && c.strings.join("?").includes("UPDATE purchases"));
    expect(updateCall?.values).toContain("expired");
    expect(updateCall?.values).toContain("chk_neon_1");

    const updated = await updateDeliveryStatusByProviderId("re_neon_1", "bounced", "Mailbox full");
    expect(updated).toBe(true);

    const purchases = await listPurchases(10);
    expect(purchases).toHaveLength(1);
    expect(purchases[0]?.reference).toBe("chk_live_123");
    expect(purchases[0]?.status).toBe("verified");
  });
  it("reuses a saved report token only for the same contact and never inherits a purchase found by email", async () => {
    const OTHER_TOKEN = "rpt_" + "b".repeat(32);
    const queries: string[] = [];
    mockSqlResponder = (sqlText, values) => {
      queries.push(sqlText);
      if (sqlText.includes("SELECT access_token, contact_id FROM reports WHERE access_token")) {
        return values[0] === OTHER_TOKEN ? [{ access_token: OTHER_TOKEN, contact_id: "con_owner" }] : [];
      }
      return [];
    };
    const profile = { ...SAMPLE_PROFILE, fullName: "Visitor" };
    const base = {
      email: "visitor@example.com",
      firstName: "Visitor",
      profile,
      pathwaySlug: "",
      calculator: null,
      freeReport: buildFreeReport({ firstName: "Visitor", profile }),
      existingToken: OTHER_TOKEN,
    };

    const visitor = await saveStoredReport({ ...base, leadId: "con_visitor" });
    expect(visitor.token).not.toBe(OTHER_TOKEN);
    expect(visitor.unlockedReference).toBeUndefined();
    expect(queries.some((q) => /FROM purchases/.test(q) && /buyer_email/.test(q))).toBe(false);

    const owner = await saveStoredReport({ ...base, leadId: "con_owner" });
    expect(owner.token).toBe(OTHER_TOKEN);
  });
});
