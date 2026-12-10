import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { bachsConfig, formatKoboAsDecimal, initFailure, normaliseSecret, parseDecimalToKobo } from "@/lib/server/bachs";
import { enabledMethodsFromSettings } from "@/lib/server/payment-methods";
import { validBachsSignature } from "@/lib/server/webhook";
import { badRequest } from "@/lib/server/http";
import { checkoutBody } from "@/lib/server/checkout";
import { calculateFee } from "@/data/payment-methods";
import { formatNairaExact } from "@/lib/utils";

const SANDBOX_KEY = "sk_sandbox_" + "a1".repeat(16);
const LIVE_KEY = "sk_live_" + "b2".repeat(16);

describe("Bachs configuration", () => {
  it("reports missing and invalid key formats", () => {
    expect(bachsConfig({})).toEqual({ ok: false, reason: "missing" });
    expect(bachsConfig({ BACHS_API_KEY: "   " })).toEqual({ ok: false, reason: "missing" });
    expect(bachsConfig({ BACHS_API_KEY: "pk_live_123456789012" })).toEqual({ ok: false, reason: "invalid_format" });
    expect(bachsConfig({ BACHS_API_KEY: "sk_test_123456789012" })).toEqual({ ok: false, reason: "invalid_format" });
  });

  it("refuses sandbox keys when VERCEL_ENV=production", () => {
    expect(bachsConfig({ BACHS_API_KEY: SANDBOX_KEY, VERCEL_ENV: "production" })).toEqual({
      ok: false,
      reason: "sandbox_in_production",
    });
  });

  it("detects live/sandbox URL mismatch and enforces E2E gate for localhost mocks", () => {
    expect(bachsConfig({ BACHS_API_KEY: LIVE_KEY, BACHS_BASE_URL: "https://sandbox-api.bachs.io" })).toEqual({
      ok: false,
      reason: "mode_mismatch",
    });
    expect(bachsConfig({ BACHS_API_KEY: SANDBOX_KEY, BACHS_BASE_URL: "https://api.bachs.io" })).toEqual({
      ok: false,
      reason: "mode_mismatch",
    });
    expect(bachsConfig({ BACHS_API_KEY: SANDBOX_KEY, BACHS_BASE_URL: "http://localhost:4556" })).toEqual({
      ok: false,
      reason: "invalid_base_url",
    });
    expect(
      bachsConfig({ BACHS_API_KEY: SANDBOX_KEY, BACHS_BASE_URL: "http://localhost:4556", JAPAPLAN_E2E: "1" }),
    ).toMatchObject({ ok: true, mode: "sandbox", baseUrl: "http://localhost:4556" });
    expect(
      bachsConfig({
        BACHS_API_KEY: LIVE_KEY,
        BACHS_BASE_URL: "http://localhost:4556",
        JAPAPLAN_E2E: "1",
        VERCEL_ENV: "production",
      }),
    ).toEqual({ ok: false, reason: "invalid_base_url" });
  });

  it("accepts valid sandbox and live configs and trims copy-paste quotes/whitespace", () => {
    expect(bachsConfig({ BACHS_API_KEY: ` "${LIVE_KEY}"\n`, BACHS_BASE_URL: "https://api.bachs.io/" })).toMatchObject({
      ok: true,
      mode: "live",
      baseUrl: "https://api.bachs.io",
    });
    expect(normaliseSecret(` '${SANDBOX_KEY}' `)).toBe(SANDBOX_KEY);
  });
});

describe("Bachs corridors and published fees", () => {
  it("lists Bank Transfer first then Card, strictly matching enabled account corridors", () => {
    const both = enabledMethodsFromSettings({
      enabled_payment_methods: {
        NGN_CARD: { enabled: true },
        NGN_BANK_TRANSFER: { enabled: true },
        USD_CARD: { enabled: true },
        CRYPTO: { enabled: true },
      },
    });
    expect(both.map((m) => [m.id, m.corridor])).toEqual([
      ["bank_transfer", "NGN_BANK_TRANSFER"],
      ["card", "NGN_CARD"],
    ]);

    const transferOnly = enabledMethodsFromSettings({
      enabled_payment_methods: {
        NGN_BANK_TRANSFER: { enabled: true },
        NGN_CARD: { enabled: false },
      },
    });
    expect(transferOnly.map((m) => m.id)).toEqual(["bank_transfer"]);
    expect(enabledMethodsFromSettings({ enabled_payment_methods: {} })).toEqual([]);
  });

  it("calculates published NGN fees accurately without double-charging", () => {
    expect(calculateFee(500, "bank_transfer")).toMatchObject({ priceNgn: 500, feeNgn: 7.5, totalNgn: 507.5 });
    expect(calculateFee(1000, "bank_transfer")).toMatchObject({ priceNgn: 1000, feeNgn: 15, totalNgn: 1015 });
    expect(calculateFee(1500, "bank_transfer")).toMatchObject({ priceNgn: 1500, feeNgn: 22.5, totalNgn: 1522.5 });
    expect(calculateFee(3000, "bank_transfer")).toMatchObject({ priceNgn: 3000, feeNgn: 45, totalNgn: 3045 });
    // Bank transfer fee cap at ₦2,000
    expect(calculateFee(200_000, "bank_transfer")).toMatchObject({ priceNgn: 200_000, feeNgn: 2000, totalNgn: 202_000 });
    // Card 2%
    expect(calculateFee(500, "card")).toMatchObject({ priceNgn: 500, feeNgn: 10, totalNgn: 510 });
    expect(calculateFee(3000, "card")).toMatchObject({ priceNgn: 3000, feeNgn: 60, totalNgn: 3060 });
  });

  it("formats and parses decimal strings and exact naira values", () => {
    expect(formatKoboAsDecimal(50000)).toBe("500.00");
    expect(formatKoboAsDecimal(50750)).toBe("507.50");
    expect(parseDecimalToKobo("3000.00")).toBe(300000);
    expect(parseDecimalToKobo("507.5")).toBe(50750);
    expect(parseDecimalToKobo("-10.00")).toBeNull();
    expect(parseDecimalToKobo("abc")).toBeNull();
    expect(formatNairaExact(500)).toBe("₦500");
    expect(formatNairaExact(507.5)).toBe("₦507.50");
  });
});

describe("Bachs error mapping and request validation", () => {
  it("maps documented Bachs error codes to actionable user messages", () => {
    expect(initFailure(400, { error_code: "ACCOUNT_NOT_ACTIVATED", detail: "Not active" }).code).toBe("account_not_ready");
    expect(initFailure(400, { error_code: "CHECKOUT_RESTRICTION_LEAVES_NO_PAYMENT_METHOD", detail: "None" }).code).toBe("unsupported_method");
    expect(initFailure(400, { error_code: "VALIDATION_ERROR", detail: "Invalid email" }).code).toBe("invalid_email");
    expect(initFailure(429, { error_code: "TOO_MANY_REQUESTS", detail: "Slow down" }).code).toBe("rate_limited");
  });

  it("validates checkout request fields", () => {
    const badEmail = checkoutBody.safeParse({ productId: "bundle", email: "not-an-email", clientId: "jp_" + "a".repeat(24), method: "card" });
    expect(badEmail.success).toBe(false);
    expect(badRequest(badEmail.error!.issues).code).toBe("invalid_email");

    const badMethod = checkoutBody.safeParse({ productId: "bundle", email: "a@b.co", clientId: "jp_" + "a".repeat(24), method: "ussd" });
    expect(badMethod.success).toBe(false);
    expect(badRequest(badMethod.error!.issues).code).toBe("unsupported_method");
  });
});

describe("Bachs webhook signature verification", () => {
  const secret = "whsec_test_secret_123";
  const nowSec = 1_770_000_000;
  const rawBody = JSON.stringify({ id: "evt_1", type: "collection.succeeded", data: { checkout_id: "chk_123456" } });
  const digest = (ts: number, sec = secret, body = rawBody) =>
    createHmac("sha256", sec).update(`${ts}.${body}`, "utf8").digest("hex");

  it("verifies X-Bachs-Signature-V2 including rotated secrets (multiple v1 values)", () => {
    const sig = digest(nowSec);
    expect(validBachsSignature(rawBody, { signatureV2: `t=${nowSec},v1=${sig}` }, secret, { nowSec })).toBe(true);
    const oldSig = digest(nowSec, "whsec_old");
    expect(validBachsSignature(rawBody, { signatureV2: `t=${nowSec},v1=${oldSig},v1=${sig}` }, secret, { nowSec })).toBe(true);
  });

  it("falls back to X-Bachs-Signature + X-Bachs-Timestamp when V2 is absent", () => {
    const sig = digest(nowSec);
    expect(validBachsSignature(rawBody, { signatureV1: sig, timestamp: String(nowSec) }, secret, { nowSec })).toBe(true);
  });

  it("rejects tampered body, wrong secret, stale timestamps, or missing headers", () => {
    const sig = digest(nowSec);
    expect(validBachsSignature(rawBody.replace("123456", "999999"), { signatureV2: `t=${nowSec},v1=${sig}` }, secret, { nowSec })).toBe(false);
    expect(validBachsSignature(rawBody, { signatureV2: `t=${nowSec},v1=${sig}` }, "whsec_wrong", { nowSec })).toBe(false);
    const staleTs = nowSec - 301;
    expect(validBachsSignature(rawBody, { signatureV2: `t=${staleTs},v1=${digest(staleTs)}` }, secret, { nowSec })).toBe(false);
    expect(validBachsSignature(rawBody, {}, secret, { nowSec })).toBe(false);
    expect(validBachsSignature(rawBody, { signatureV2: `t=${nowSec},v1=${sig}` }, undefined, { nowSec })).toBe(false);
  });
});
