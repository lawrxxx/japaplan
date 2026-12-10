import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { enabledMethods, enabledMethod } from "@/lib/server/payment-methods";
import { validSignature } from "@/lib/server/webhook";

describe("payment methods", () => {
  it("defaults to documented channels only, without Apple Pay", () => {
    expect(enabledMethods({}).map((m) => [m.id, m.channel])).toEqual([
      ["card", "card"],
      ["bank_transfer", "bank_transfer"],
      ["bank", "bank"],
      ["ussd", "ussd"],
    ]);
  });

  it("never shows Opay, PocketApp or Zap without a configured channel value", () => {
    const env = { PAYSTACK_PAYMENT_METHODS: "card,opay,pocketapp,zap,apple_pay" };
    expect(enabledMethods(env).map((m) => m.id)).toEqual(["card", "apple_pay"]);
  });

  it("shows a partner method once its channel value is configured, and rejects malformed values", () => {
    const env = { PAYSTACK_PAYMENT_METHODS: "opay,zap", PAYSTACK_CHANNEL_OPAY: "opay", PAYSTACK_CHANNEL_ZAP: "bad value!" };
    expect(enabledMethods(env).map((m) => [m.id, m.channel])).toEqual([["opay", "opay"]]);
  });

  it("only lets enabled methods be used at checkout", () => {
    expect(enabledMethod("ussd", {})?.channel).toBe("ussd");
    expect(enabledMethod("apple_pay", {})).toBeUndefined();
    expect(enabledMethod("not-a-method", {})).toBeUndefined();
  });
});

describe("webhook signature", () => {
  const secret = "sk_test_x";
  const body = JSON.stringify({ event: "charge.success", data: { reference: "jp_abc_123456789" } });
  const sig = createHmac("sha512", secret).update(body).digest("hex");
  it("accepts a correct HMAC-SHA512 signature", () => expect(validSignature(body, sig, secret)).toBe(true));
  it("rejects a tampered body, wrong key or missing signature", () => {
    expect(validSignature(body.replace("123", "999"), sig, secret)).toBe(false);
    expect(validSignature(body, sig, "sk_test_other")).toBe(false);
    expect(validSignature(body, null, secret)).toBe(false);
    expect(validSignature(body, sig, undefined)).toBe(false);
  });
});
