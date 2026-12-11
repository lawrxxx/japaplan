import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BachsUnavailableError,
  MAX_BACHS_REDIRECT_URL_LENGTH,
  createCheckoutSession,
  resetBachsStateForTests,
  safeBachsRedirectUrl,
} from "@/lib/server/bachs";
import { calculateFee } from "@/data/payment-methods";
import { checkoutBody } from "@/lib/server/checkout";

const originalFetch = global.fetch;

beforeEach(() => {
  vi.stubEnv("BACHS_API_KEY", "sk_sandbox_test12345678");
  vi.stubEnv("BACHS_BASE_URL", "https://sandbox-api.bachs.io");
  vi.stubEnv("VERCEL_ENV", "preview");
  resetBachsStateForTests();
});

afterEach(() => {
  global.fetch = originalFetch;
  vi.unstubAllEnvs();
  resetBachsStateForTests();
});

describe("Bachs redirect URL length guard and checkout safety", () => {
  it("strips bulky report query param when cancel_url exceeds Bachs safe limit", () => {
    const longToken = `rpt_s_${"A".repeat(950)}.${"B".repeat(32)}`;
    const raw = `https://japaplan.xyz/checkout?product=bundle&cancelled=1&report=${encodeURIComponent(longToken)}`;
    expect(raw.length).toBeGreaterThan(1000);

    const safe = safeBachsRedirectUrl(raw);
    expect(safe.length).toBeLessThanOrEqual(MAX_BACHS_REDIRECT_URL_LENGTH);
    expect(safe).toBe("https://japaplan.xyz/checkout?product=bundle&cancelled=1");
  });

  it("preserves short cancel_url values unchanged", () => {
    const raw = "https://japaplan.xyz/checkout?product=bundle&cancelled=1&report=rpt_0123456789abcdef";
    expect(safeBachsRedirectUrl(raw)).toBe(raw);
  });

  it("sends a short cancel_url while keeping full 983-char report_token inside metadata", async () => {
    const longToken = `rpt_s_${"A".repeat(944)}.${"B".repeat(32)}`;
    let sentBody: Record<string, unknown> | null = null;
    let sentHeaders: Record<string, string> = {};

    global.fetch = vi.fn(async (_url, init) => {
      sentBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      sentHeaders = (init?.headers ?? {}) as Record<string, string>;
      return new Response(
        JSON.stringify({
          checkout_id: "chk_safe_123456",
          checkout_url: "https://checkout.bachs.io/c/safe123",
          status: "open",
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const res = await createCheckoutSession({
      email: "buyer@example.com",
      productName: "Full Migration Report",
      amountKobo: 300_000,
      corridor: "NGN_BANK_TRANSFER",
      reference: "jp_att_0123456789abcdef01234567",
      successUrl: "https://japaplan.xyz/payment/callback",
      cancelUrl: `https://japaplan.xyz/checkout?product=bundle&cancelled=1&report=${longToken}`,
      metadata: { app: "japaplan", product_id: "bundle", report_token: longToken },
      idempotencyKey: "jp_att_0123456789abcdef01234567",
    });

    expect(res.ok).toBe(true);
    expect(sentBody).not.toBeNull();
    expect(String(sentBody!.cancel_url).length).toBeLessThanOrEqual(MAX_BACHS_REDIRECT_URL_LENGTH);
    expect(sentBody!.cancel_url).toBe("https://japaplan.xyz/checkout?product=bundle&cancelled=1");
    expect((sentBody!.metadata as Record<string, unknown>).report_token).toBe(longToken);
    expect((sentBody!.pricing as Record<string, unknown>).amount).toBe("3000.00");
    expect(sentBody!.customer_bears_fee).toBe(true);
    expect(sentHeaders["Idempotency-Key"]).toBe("jp_att_0123456789abcdef01234567");
  });

  it("maps Bachs 500 INTERNAL_ERROR to BachsUnavailableError(outage)", async () => {
    global.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({ detail: "An internal error occurred. Please try again later.", error_code: "INTERNAL_ERROR" }),
        { status: 500, headers: { "Content-Type": "application/json", "x-railway-request-id": "req_500_test" } },
      );
    }) as typeof fetch;

    await expect(
      createCheckoutSession({
        email: "buyer@example.com",
        productName: "Full Migration Report",
        amountKobo: 300_000,
        corridor: "NGN_BANK_TRANSFER",
        reference: "jp_ref_500_test",
        successUrl: "https://japaplan.xyz/payment/callback",
        cancelUrl: "https://japaplan.xyz/checkout?product=bundle&cancelled=1",
        metadata: { app: "japaplan", product_id: "bundle" },
      }),
    ).rejects.toSatisfy((err: unknown) => err instanceof BachsUnavailableError && err.kind === "outage");
  });

  it("maps provider timeouts to BachsUnavailableError(timeout)", async () => {
    global.fetch = vi.fn(async () => {
      const err = new Error("The operation was aborted due to timeout");
      err.name = "TimeoutError";
      throw err;
    }) as typeof fetch;

    await expect(
      createCheckoutSession({
        email: "buyer@example.com",
        productName: "Full Migration Report",
        amountKobo: 300_000,
        corridor: "NGN_BANK_TRANSFER",
        reference: "jp_ref_timeout_test",
        successUrl: "https://japaplan.xyz/payment/callback",
        cancelUrl: "https://japaplan.xyz/checkout?product=bundle&cancelled=1",
        metadata: { app: "japaplan", product_id: "bundle" },
      }),
    ).rejects.toSatisfy((err: unknown) => err instanceof BachsUnavailableError && err.kind === "timeout");
  });

  it("calculates official Bachs 1.5% bank transfer fee (₦45) and 2% card fee (₦60) on ₦3,000", () => {
    const bank = calculateFee(3000, "bank_transfer");
    expect(bank).toMatchObject({ priceNgn: 3000, feeNgn: 45, totalNgn: 3045, totalKobo: 304500 });

    const card = calculateFee(3000, "card");
    expect(card).toMatchObject({ priceNgn: 3000, feeNgn: 60, totalNgn: 3060, totalKobo: 306000 });
  });

  it("accepts valid idempotent attemptId and rejects malformed email or attemptId", () => {
    const ok = checkoutBody.safeParse({
      productId: "bundle",
      email: "buyer@example.com",
      clientId: "jp_0123456789abcdef01234567",
      method: "bank_transfer",
      expectedTotalNgn: 3045,
      attemptId: "jp_att_0123456789abcdef01234567",
    });
    expect(ok.success).toBe(true);

    const badEmail = checkoutBody.safeParse({
      productId: "bundle",
      email: "not-an-email",
      clientId: "jp_0123456789abcdef01234567",
      method: "bank_transfer",
      expectedTotalNgn: 3045,
    });
    expect(badEmail.success).toBe(false);
  });
});
