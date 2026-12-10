import { describe, expect, it } from "vitest";
import { initFailure, normaliseSecret, paystackConfig } from "@/lib/server/paystack";
import { badRequest } from "@/lib/server/http";
import { enabledMethods } from "@/lib/server/payment-methods";
import { unknownListedMethods } from "@/lib/server/payment-methods";
import { checkoutBody } from "@/lib/server/checkout";

const KEY = "sk_test_" + "a1".repeat(20);

describe("Paystack configuration", () => {
  it("reports a missing key", () => {
    expect(paystackConfig({})).toEqual({ ok: false, reason: "missing" });
    expect(paystackConfig({ PAYSTACK_SECRET_KEY: "   " })).toEqual({ ok: false, reason: "missing" });
  });
  it("spots a public key pasted in place of the secret key", () => {
    expect(paystackConfig({ PAYSTACK_SECRET_KEY: "pk_live_" + "b2".repeat(20) })).toEqual({ ok: false, reason: "public_key" });
  });
  it("rejects values that aren't secret keys", () => {
    expect(paystackConfig({ PAYSTACK_SECRET_KEY: "my-key" })).toEqual({ ok: false, reason: "invalid_format" });
    expect(paystackConfig({ PAYSTACK_SECRET_KEY: "sk_prod_123" })).toEqual({ ok: false, reason: "invalid_format" });
  });
  it("accepts test and live keys, ignoring copy-paste whitespace and quotes", () => {
    expect(paystackConfig({ PAYSTACK_SECRET_KEY: KEY })).toEqual({ ok: true, mode: "test" });
    expect(paystackConfig({ PAYSTACK_SECRET_KEY: ` "${KEY.replace("test", "live")}"\n` })).toEqual({ ok: true, mode: "live" });
    expect(normaliseSecret(` '${KEY}' `)).toBe(KEY);
  });
});

describe("payment methods", () => {
  it("lists methods in the Nigerian-first order and never invents an Opay channel", () => {
    expect(enabledMethods({}).map((m) => m.id)).toEqual(["bank_transfer", "card", "ussd", "bank"]);
    expect(enabledMethods({ PAYSTACK_PAYMENT_METHODS: "card,opay,bank_transfer" }).map((m) => m.id)).toEqual(["bank_transfer", "card"]);
  });
  it("reports unrecognised ids so typos can be fixed", () => {
    expect(unknownListedMethods({ PAYSTACK_PAYMENT_METHODS: "card, banktransfer ,USSD" })).toEqual(["banktransfer"]);
  });
});

describe("error messages", () => {
  it("explains Paystack initialization failures without leaking details", () => {
    expect(initFailure(400, "Invalid Email Address Passed").code).toBe("invalid_email");
    expect(initFailure(400, "Invalid channel(s) passed").code).toBe("unsupported_method");
    expect(initFailure(400, "Currency not supported by merchant").code).toBe("currency");
    const generic = initFailure(400, "Something odd");
    expect(generic).toMatchObject({ code: "init_failed", retryable: true });
  });
  it("names the bad field in a rejected checkout request", () => {
    const bad = checkoutBody.safeParse({ productId: "bundle", email: "not-an-email", clientId: "jp_" + "a".repeat(24), method: "card" });
    expect(bad.success).toBe(false);
    expect(badRequest(bad.error!.issues).code).toBe("invalid_email");
    const badMethod = checkoutBody.safeParse({ productId: "bundle", email: "a@b.co", clientId: "jp_" + "a".repeat(24), method: "paypal" });
    expect(badRequest(badMethod.error!.issues).code).toBe("unsupported_method");
  });
});
