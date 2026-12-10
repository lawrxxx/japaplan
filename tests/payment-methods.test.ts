import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { PAYMENT_METHODS, processingFee } from "@/data/payment-methods";
import { enabledMethod, enabledMethods } from "@/lib/server/payment-methods";
import { signPayload, verifyBachsSignature } from "@/lib/server/webhook";
import { bachsConfig, createFailure, ngnString, toKobo } from "@/lib/server/bachs";
import { badRequest } from "@/lib/server/http";

describe("payment methods (Bachs corridors)", () => {
  it("bank transfer first, then card, with Bachs' exact corridor names", () => {
    expect(PAYMENT_METHODS.map((m) => [m.id, m.corridor])).toEqual([
      ["bank_transfer", "NGN_BANK_TRANSFER"],
      ["card", "NGN_CARD"],
    ]);
  });

  it("shows only corridors the account has explicitly enabled", () => {
    const both = { enabled_payment_methods: { NGN_BANK_TRANSFER: { enabled: true }, NGN_CARD: { enabled: true }, USD_CARD: { enabled: true } } };
    expect(enabledMethods(both).map((m) => m.id)).toEqual(["bank_transfer", "card"]);
    expect(enabledMethods({ enabled_payment_methods: { NGN_CARD: { enabled: true }, NGN_BANK_TRANSFER: { enabled: false } } }).map((m) => m.id)).toEqual(["card"]);
    expect(enabledMethods({})).toEqual([]);
    expect(enabledMethod(both, "ussd")).toBeUndefined();
  });
});

describe("customer-paid processing fee (published Bachs NGN rates)", () => {
  it("bank transfer 1.5% capped at ₦2,000; card 2%", () => {
    expect([500, 1000, 1500, 3000].map((p) => processingFee("bank_transfer", p))).toEqual([7.5, 15, 22.5, 45]);
    expect([500, 1000, 1500, 3000].map((p) => processingFee("card", p))).toEqual([10, 20, 30, 60]);
    expect(processingFee("bank_transfer", 1_000_000)).toBe(2000);
    expect(processingFee("card", 0)).toBe(0);
  });
});

describe("Bachs configuration", () => {
  it("reports why payments are off, never echoing the key", () => {
    expect(bachsConfig({})).toEqual({ ok: false, reason: "missing" });
    expect(bachsConfig({ BACHS_API_KEY: "whsec_abc123456789" })).toEqual({ ok: false, reason: "not_secret_key" });
    expect(bachsConfig({ BACHS_API_KEY: "sk_test_abc123456789" })).toEqual({ ok: false, reason: "invalid_format" });
    expect(bachsConfig({ BACHS_API_KEY: "sk_live_abc123456789", BACHS_BASE_URL: "https://evil.example.com" })).toEqual({ ok: false, reason: "base_url_invalid" });
    expect(bachsConfig({ BACHS_API_KEY: "sk_live_abc123456789", BACHS_BASE_URL: "https://sandbox-api.bachs.io" })).toEqual({ ok: false, reason: "environment_mismatch" });
    expect(bachsConfig({ BACHS_API_KEY: "sk_sandbox_abc123456789", BACHS_BASE_URL: "https://api.bachs.io" })).toEqual({ ok: false, reason: "environment_mismatch" });
    expect(bachsConfig({ BACHS_API_KEY: "sk_sandbox_abc123456789", VERCEL_ENV: "production" })).toEqual({ ok: false, reason: "sandbox_in_production" });
  });

  it("live key → production URL; sandbox key → sandbox URL; trims pasted whitespace and quotes", () => {
    expect(bachsConfig({ BACHS_API_KEY: ' "sk_live_abc123456789" \n', BACHS_BASE_URL: "https://api.bachs.io/" })).toEqual({ ok: true, mode: "live", baseUrl: "https://api.bachs.io" });
    expect(bachsConfig({ BACHS_API_KEY: "sk_sandbox_abc123456789" })).toEqual({ ok: true, mode: "sandbox", baseUrl: "https://sandbox-api.bachs.io" });
  });

  it("a local mock URL is allowed only in tests, never in production", () => {
    const env = { BACHS_API_KEY: "sk_live_abc123456789", BACHS_BASE_URL: "http://localhost:4556" };
    expect(bachsConfig(env)).toEqual({ ok: false, reason: "base_url_invalid" });
    expect(bachsConfig({ ...env, JAPAPLAN_E2E: "1" })).toMatchObject({ ok: true, baseUrl: "http://localhost:4556" });
    expect(bachsConfig({ ...env, JAPAPLAN_E2E: "1", VERCEL_ENV: "production" })).toEqual({ ok: false, reason: "base_url_invalid" });
  });

  it("money as decimal strings, compared in whole kobo", () => {
    expect(ngnString(3000)).toBe("3000.00");
    expect(toKobo("3000.00")).toBe(300000);
    expect(toKobo("7.5")).toBe(750);
    expect(toKobo("1e3")).toBeNull();
    expect(toKobo(null)).toBeNull();
  });

  it("maps Bachs errors to clear, retryable messages", () => {
    expect(createFailure(400, { error_code: "VALIDATION_ERROR", detail: "customer.email is invalid" }).code).toBe("invalid_email");
    expect(createFailure(400, { error_code: "CHECKOUT_RESTRICTION_LEAVES_NO_PAYMENT_METHOD" }).code).toBe("unsupported_method");
    expect(createFailure(422, {})).toMatchObject({ code: "init_rejected", retryable: true });
    expect(badRequest([{ path: ["email"] }]).code).toBe("invalid_email");
  });
});

describe("Bachs webhook signature", () => {
  const secret = "whsec_unit_test_secret";
  const raw = JSON.stringify({ id: "evt_1", type: "checkout.completed", data: { checkout_id: "chk_abc123" } });
  const now = 1_800_000_000;

  it("matches Bachs' documented scheme: HMAC-SHA256 hex of `{timestamp}.{raw_body}`", () => {
    expect(signPayload(raw, now, secret)).toBe(createHmac("sha256", secret).update(`${now}.${raw}`).digest("hex"));
  });

  it("accepts a valid V2 header, including during secret rotation (any v1 matches)", () => {
    const good = signPayload(raw, now, secret);
    const h = new Headers({ "X-Bachs-Signature-V2": `t=${now},v1=${"0".repeat(64)},v1=${good}` });
    expect(verifyBachsSignature(raw, h, secret, now)).toEqual({ ok: true, timestamp: now });
  });

  it("accepts the legacy header pair", () => {
    const h = new Headers({ "X-Bachs-Timestamp": String(now), "X-Bachs-Signature": signPayload(raw, now, secret) });
    expect(verifyBachsSignature(raw, h, secret, now).ok).toBe(true);
  });

  it("rejects tampered bodies, wrong secrets, stale timestamps, missing headers and no secret", () => {
    const sig = signPayload(raw, now, secret);
    const h = new Headers({ "X-Bachs-Signature-V2": `t=${now},v1=${sig}` });
    expect(verifyBachsSignature(raw.replace("chk_abc123", "chk_xyz999"), h, secret, now)).toMatchObject({ ok: false, reason: "mismatch" });
    expect(verifyBachsSignature(raw, h, "whsec_other", now)).toMatchObject({ ok: false, reason: "mismatch" });
    expect(verifyBachsSignature(raw, h, secret, now + 301)).toMatchObject({ ok: false, reason: "stale" });
    expect(verifyBachsSignature(raw, new Headers(), secret, now)).toMatchObject({ ok: false, reason: "missing" });
    expect(verifyBachsSignature(raw, new Headers({ "X-Bachs-Signature-V2": "garbage" }), secret, now)).toMatchObject({ ok: false, reason: "malformed" });
    expect(verifyBachsSignature(raw, h, undefined, now)).toMatchObject({ ok: false, reason: "no_secret" });
  });
});
