import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isPaystackReference,
  paystackConfig,
  resetPaystackStateForTests,
  validPaystackSignature,
} from "@/lib/server/paystack";
import { resetBachsStateForTests } from "@/lib/server/bachs";
import {
  clearVerificationCacheForTests,
  providerForReference,
  verifyReference,
} from "@/lib/server/entitlements";
import { calculateProviderFee } from "@/data/payment-methods";

const originalFetch = global.fetch;

beforeEach(() => {
  vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_1234567890abcdef");
  vi.stubEnv("PAYSTACK_PUBLIC_KEY", "pk_test_1234567890abcdef");
  vi.stubEnv("PAYSTACK_WEBHOOK_SECRET", "whsec_test_paystack_secret_123");
  vi.stubEnv("BACHS_API_KEY", "sk_sandbox_test12345678");
  vi.stubEnv("BACHS_BASE_URL", "https://sandbox-api.bachs.io");
  vi.stubEnv("VERCEL_ENV", "preview");
  resetPaystackStateForTests();
  resetBachsStateForTests();
  clearVerificationCacheForTests();
});

afterEach(() => {
  global.fetch = originalFetch;
  vi.unstubAllEnvs();
  resetPaystackStateForTests();
  resetBachsStateForTests();
  clearVerificationCacheForTests();
});

describe("Paystack config validation", () => {
  it("accepts valid test keys in preview and live keys in production", () => {
    expect(paystackConfig({ PAYSTACK_SECRET_KEY: "sk_test_1234567890", PAYSTACK_PUBLIC_KEY: "pk_test_1234567890", VERCEL_ENV: "preview" })).toMatchObject({
      ok: true,
      mode: "test",
    });
    expect(paystackConfig({ PAYSTACK_SECRET_KEY: "sk_live_1234567890", PAYSTACK_PUBLIC_KEY: "pk_live_1234567890", VERCEL_ENV: "production" })).toMatchObject({
      ok: true,
      mode: "live",
    });
  });

  it("refuses test keys in production and mismatched public/secret modes", () => {
    expect(paystackConfig({ PAYSTACK_SECRET_KEY: "sk_test_1234567890", VERCEL_ENV: "production" })).toEqual({
      ok: false,
      reason: "test_in_production",
    });
    expect(
      paystackConfig({
        PAYSTACK_SECRET_KEY: "sk_live_1234567890",
        PAYSTACK_PUBLIC_KEY: "pk_test_1234567890",
        VERCEL_ENV: "production",
      }),
    ).toEqual({
      ok: false,
      reason: "mode_mismatch",
    });
  });

  it("refuses localhost PAYSTACK_BASE_URL outside E2E mode", () => {
    expect(
      paystackConfig({
        PAYSTACK_SECRET_KEY: "sk_test_1234567890",
        PAYSTACK_BASE_URL: "http://localhost:4558",
        VERCEL_ENV: "preview",
      }),
    ).toEqual({ ok: false, reason: "invalid_base_url" });
  });
});

describe("Paystack webhook signature verification", () => {
  const raw = JSON.stringify({ event: "charge.success", data: { id: 101, reference: "jp-ps-test-12345678" } });

  it("verifies modern Paystack-Signature header (t=...,v1=whk_...:sha512) and rejects tampered or stale requests", () => {
    const secret = "whsec_live_secret_987654321";
    const now = 1_750_000_000;
    const digest = crypto.createHmac("sha512", secret).update(`${now}.${raw}`).digest("hex");
    const header = `t=${now},v1=whk_abc123:${digest}`;

    expect(validPaystackSignature(raw, { paystackSignature: header }, { webhookSecret: secret }, now + 10)).toBe(true);
    expect(validPaystackSignature(raw + " ", { paystackSignature: header }, { webhookSecret: secret }, now + 10)).toBe(false);
    expect(validPaystackSignature(raw, { paystackSignature: header }, { webhookSecret: secret }, now + 600)).toBe(false);
  });

  it("supports classic X-Paystack-Signature header fallback with secret key", () => {
    const sk = "sk_test_1234567890abcdef";
    const digest = crypto.createHmac("sha512", sk).update(raw).digest("hex");
    expect(validPaystackSignature(raw, { xPaystackSignature: digest }, { secretKey: sk })).toBe(true);
    expect(validPaystackSignature(raw, { xPaystackSignature: "0".repeat(128) }, { secretKey: sk })).toBe(false);
  });
});

describe("Shared provider fees & reference routing", () => {
  it("charges exact ₦3,000 on Paystack (₦0 added fee) and preserves Bachs 1.5%/2% fees", () => {
    expect(calculateProviderFee(3000, "paystack")).toMatchObject({ priceNgn: 3000, feeNgn: 0, totalNgn: 3000, totalKobo: 300_000 });
    expect(calculateProviderFee(3000, "bachs", "bank_transfer")).toMatchObject({ priceNgn: 3000, feeNgn: 45, totalNgn: 3045, totalKobo: 304_500 });
    expect(calculateProviderFee(3000, "bachs", "card")).toMatchObject({ priceNgn: 3000, feeNgn: 60, totalNgn: 3060, totalKobo: 306_000 });
  });

  it("routes Paystack and Bachs references unambiguously", () => {
    expect(isPaystackReference("jp-ps-mxi9ab-0123456789ab")).toBe(true);
    expect(isPaystackReference("jp_legacy_1234567890")).toBe(true);
    expect(providerForReference("jp-ps-mxi9ab-0123456789ab")).toBe("paystack");
    expect(providerForReference("chk_2N3o4P5q6R7s8T9u")).toBe("bachs");
  });
});

describe("Shared server-side Paystack transaction verification", () => {
  const mockPaystackVerify = (tx: Record<string, unknown>) => {
    global.fetch = vi.fn(async () => {
      return new Response(JSON.stringify({ status: true, message: "Verification successful", data: tx }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;
  };

  it("accepts verified Paystack NGN ₦3,000 (300000 kobo) bundle payment", async () => {
    mockPaystackVerify({
      id: 9981,
      status: "success",
      reference: "jp-ps-ok-1234567890",
      amount: 300_000,
      currency: "NGN",
      channel: "card",
      gateway_response: "Successful",
      paid_at: "2026-12-10T16:00:00.000Z",
      customer: { email: "buyer@example.com" },
      metadata: { app: "japaplan", provider: "paystack", product_id: "bundle" },
    });

    const r = await verifyReference("jp-ps-ok-1234567890");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.receipt.provider).toBe("paystack");
      expect(r.receipt.productId).toBe("bundle");
      expect(r.receipt.amountKobo).toBe(300_000);
      expect(r.receipt.currency).toBe("NGN");
    }
  });

  it("rejects failed, pending, abandoned, refunded, wrong-amount, and wrong-currency Paystack transactions", async () => {
    const cases: Array<[string, Record<string, unknown>, string]> = [
      ["jp-ps-fail-12345678", { status: "failed", amount: 300_000, currency: "NGN", gateway_response: "Declined" }, "failed"],
      ["jp-ps-pend-12345678", { status: "pending", amount: 300_000, currency: "NGN" }, "pending"],
      ["jp-ps-abnd-12345678", { status: "abandoned", amount: 300_000, currency: "NGN" }, "abandoned"],
      ["jp-ps-revd-12345678", { status: "reversed", amount: 300_000, currency: "NGN" }, "refunded"],
      ["jp-ps-low-123456789", { status: "success", amount: 150_000, currency: "NGN" }, "mismatch"],
      ["jp-ps-usd-123456789", { status: "success", amount: 300_000, currency: "USD" }, "mismatch"],
    ];

    for (const [ref, overrides, expectedState] of cases) {
      mockPaystackVerify({
        reference: ref,
        customer: { email: "buyer@example.com" },
        metadata: { app: "japaplan", product_id: "bundle" },
        ...overrides,
      });
      const r = await verifyReference(ref);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.state).toBe(expectedState);
    }
  });
});
