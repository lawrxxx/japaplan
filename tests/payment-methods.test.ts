import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { enabledMethods, enabledMethod, ussdBanks } from "@/lib/server/payment-methods";
import { validSignature } from "@/lib/server/webhook";

describe("payment methods", () => {
  it("defaults to documented channels in Nigerian priority order", () => {
    expect(enabledMethods({}).map((m) => [m.id, m.channel])).toEqual([
      ["bank_transfer", "bank_transfer"],
      ["card", "card"],
      ["ussd", "ussd"],
      ["bank", "bank"],
    ]);
  });

  it("never shows Opay without a configured channel value, and drops unknown ids", () => {
    const env = { PAYSTACK_PAYMENT_METHODS: "card,opay,apple_pay,zap,pocketapp" };
    expect(enabledMethods(env).map((m) => m.id)).toEqual(["card"]);
  });

  it("shows Opay once its channel value is configured, and rejects malformed values", () => {
    expect(enabledMethods({ PAYSTACK_PAYMENT_METHODS: "opay", PAYSTACK_CHANNEL_OPAY: "opay" }).map((m) => m.id)).toEqual(["opay"]);
    expect(enabledMethods({ PAYSTACK_PAYMENT_METHODS: "opay", PAYSTACK_CHANNEL_OPAY: "bad value!" })).toEqual([]);
  });

  it("only lets enabled methods be used at checkout", () => {
    expect(enabledMethod("ussd", {})?.channel).toBe("ussd");
    expect(enabledMethod("apple_pay", {})).toBeUndefined();
    expect(enabledMethod("opay", {})).toBeUndefined();
  });

  it("parses in-app USSD banks and ignores bad entries", () => {
    expect(ussdBanks({ PAYSTACK_USSD_BANKS: "GTBank:737, UBA:919,Bad:12x,:999" })).toEqual([
      { name: "GTBank", type: "737" },
      { name: "UBA", type: "919" },
    ]);
    expect(ussdBanks({})).toEqual([]);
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
