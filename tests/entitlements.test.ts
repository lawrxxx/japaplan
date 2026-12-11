import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BachsCheckoutSession } from "@/lib/server/bachs";

let sessions: Record<string, BachsCheckoutSession> = {};
let legacyTxs: Record<string, Record<string, unknown>> = {};

function mockFetch() {
  return vi.fn(async (url: string) => {
    const s = String(url);
    const m = s.match(/\/v1\/checkout-sessions\/([^/?]+)$/);
    if (m) {
      const id = decodeURIComponent(m[1]);
      const session = sessions[id];
      if (!session) {
        return new Response(JSON.stringify({ detail: "Checkout session not found", error_code: "NOT_FOUND" }), { status: 404 });
      }
      return new Response(JSON.stringify(session), { status: 200 });
    }
    const leg = s.match(/api\.paystack\.co\/transaction\/verify\/([^/?]+)$/);
    if (leg) {
      const ref = decodeURIComponent(leg[1]);
      const tx = legacyTxs[ref];
      if (!tx) return new Response(JSON.stringify({ status: false, message: "Not found" }), { status: 404 });
      return new Response(JSON.stringify({ status: true, message: "ok", data: tx }), { status: 200 });
    }
    return new Response(JSON.stringify({ detail: "not mocked", error_code: "NOT_FOUND" }), { status: 404 });
  });
}

const makeSession = (
  checkoutId: string,
  over: Partial<BachsCheckoutSession> = {},
  meta: Record<string, unknown> = {},
): BachsCheckoutSession => ({
  checkout_id: checkoutId,
  status: "completed",
  payment_status: "succeeded",
  amount: "3000.00",
  currency: "NGN",
  billing_currency: "NGN",
  reference: "jp_order_001",
  customer: { id: "cust_1", email: "buyer@example.com", name: null },
  customer_details: { email: "buyer@example.com", name: null },
  charge: {
    payment_id: "pay_1",
    status: "succeeded",
    amount: "3000.00",
    amount_paid: "3045.00",
    currency: "NGN",
    completed_at: "2026-12-10T10:00:00Z",
  },
  metadata: { app: "japaplan", product_id: "bundle", ...meta },
  completed_at: "2026-12-10T10:00:00Z",
  created_at: "2026-12-10T09:55:00Z",
  updated_at: "2026-12-10T10:00:00Z",
  ...over,
});

describe("server-side Bachs payment verification", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.BACHS_API_KEY = "sk_sandbox_dummy0000000000";
    process.env.BACHS_BASE_URL = "https://sandbox-api.bachs.io";
    delete process.env.PAYSTACK_SECRET_KEY;
    delete process.env.VERCEL_ENV;
    vi.stubGlobal("fetch", mockFetch());
    sessions = {};
    legacyTxs = {};
  });
  afterEach(() => vi.unstubAllGlobals());

  it("accepts a completed bundle payment with succeeded or overpaid charge", async () => {
    sessions.chk_ok_0000001 = makeSession("chk_ok_0000001");
    sessions.chk_over_00001 = makeSession("chk_over_00001", {
      charge: { payment_id: "pay_2", status: "overpaid", amount: "3000.00", amount_paid: "3100.00", currency: "NGN" },
    });
    const { verifyReference } = await import("@/lib/server/entitlements");
    const r1 = await verifyReference("chk_ok_0000001");
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      expect(r1.receipt.grants).toContain("roadmap");
      expect(r1.receipt.amountKobo).toBe(300000);
    }
    const r2 = await verifyReference("chk_over_00001");
    expect(r2.ok).toBe(true);
  });

  it("rejects mismatched checkout amount and underpaid charges (fail-safe)", async () => {
    sessions.chk_low_000001 = makeSession("chk_low_000001", { amount: "1000.00" });
    sessions.chk_fee_baked1 = makeSession("chk_fee_baked1", { amount: "3045.00" });
    sessions.chk_under_0001 = makeSession("chk_under_0001", {
      charge: { payment_id: "pay_u", status: "succeeded", amount: "3000.00", amount_paid: "2500.00", currency: "NGN" },
    });
    sessions.chk_underst_01 = makeSession("chk_underst_01", {
      charge: { payment_id: "pay_us", status: "underpaid", amount: "3000.00", amount_paid: "2500.00", currency: "NGN" },
    });
    const { verifyReference } = await import("@/lib/server/entitlements");
    expect(await verifyReference("chk_low_000001")).toMatchObject({ ok: false, state: "mismatch" });
    expect(await verifyReference("chk_fee_baked1")).toMatchObject({ ok: false, state: "mismatch" });
    expect(await verifyReference("chk_under_0001")).toMatchObject({ ok: false, state: "underpaid" });
    expect(await verifyReference("chk_underst_01")).toMatchObject({ ok: false, state: "underpaid" });
  });

  it("rejects pending, expired, cancelled, failed, refunded, non-NGN, and foreign sessions", async () => {
    sessions.chk_open_00001 = makeSession("chk_open_00001", { status: "open", charge: null });
    sessions.chk_exp_000001 = makeSession("chk_exp_000001", { status: "expired", charge: null });
    sessions.chk_can_000001 = makeSession("chk_can_000001", { status: "cancelled", charge: null });
    sessions.chk_fail_00001 = makeSession("chk_fail_00001", {
      charge: { payment_id: "pay_f", status: "failed", amount: "3000.00", currency: "NGN", failure_message: "Card declined" },
    });
    sessions.chk_ref_000001 = makeSession("chk_ref_000001", {
      charge: { payment_id: "pay_r", status: "refunded", amount: "3000.00", amount_paid: "3000.00", currency: "NGN" },
    });
    sessions.chk_usd_000001 = makeSession("chk_usd_000001", { currency: "USD" });
    sessions.chk_other_0001 = makeSession("chk_other_0001", {}, { app: "someone-else" });

    const { verifyReference } = await import("@/lib/server/entitlements");
    expect(await verifyReference("chk_open_00001")).toMatchObject({ ok: false, state: "pending" });
    expect(await verifyReference("chk_exp_000001")).toMatchObject({ ok: false, state: "expired" });
    expect(await verifyReference("chk_can_000001")).toMatchObject({ ok: false, state: "abandoned" });
    expect(await verifyReference("chk_fail_00001")).toMatchObject({ ok: false, state: "failed" });
    expect(await verifyReference("chk_ref_000001")).toMatchObject({ ok: false, state: "refunded" });
    expect(await verifyReference("chk_usd_000001")).toMatchObject({ ok: false, state: "mismatch" });
    expect(await verifyReference("chk_other_0001")).toMatchObject({ ok: false, state: "invalid" });
  });

  it("accepts a discounted bundle only with a verified credit from the same buyer email", async () => {
    sessions.chk_elig_00001 = makeSession(
      "chk_elig_00001",
      {
        amount: "1000.00",
        charge: { payment_id: "pay_e1", status: "succeeded", amount: "1000.00", amount_paid: "1015.00", currency: "NGN" },
      },
      { product_id: "eligibility_report" },
    );
    sessions.chk_up_0000001 = makeSession(
      "chk_up_0000001",
      {
        amount: "2000.00",
        charge: { payment_id: "pay_u1", status: "succeeded", amount: "2000.00", amount_paid: "2030.00", currency: "NGN" },
      },
      { credited_references: JSON.stringify(["chk_elig_00001"]) },
    );
    sessions.chk_elig_oth01 = makeSession(
      "chk_elig_oth01",
      {
        amount: "1000.00",
        customer: { id: "cust_2", email: "other@example.com" },
        customer_details: { email: "other@example.com" },
        charge: { payment_id: "pay_e2", status: "succeeded", amount: "1000.00", amount_paid: "1015.00", currency: "NGN" },
      },
      { product_id: "eligibility_report" },
    );
    sessions.chk_up_bad0001 = makeSession(
      "chk_up_bad0001",
      {
        amount: "2000.00",
        charge: { payment_id: "pay_u2", status: "succeeded", amount: "2000.00", amount_paid: "2030.00", currency: "NGN" },
      },
      { credited_references: JSON.stringify(["chk_elig_oth01"]) },
    );
    const { verifyReference } = await import("@/lib/server/entitlements");
    expect((await verifyReference("chk_up_0000001")).ok).toBe(true);
    expect(await verifyReference("chk_up_bad0001")).toMatchObject({ ok: false, state: "mismatch" });
  });

  it("rejects malformed references without calling Bachs", async () => {
    const { verifyReference } = await import("@/lib/server/entitlements");
    expect(await verifyReference("../../etc")).toMatchObject({ ok: false, state: "invalid" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("computes entitlements strictly from verified IDs", async () => {
    sessions.chk_road_00001 = makeSession(
      "chk_road_00001",
      {
        amount: "1500.00",
        charge: { payment_id: "pay_rd", status: "succeeded", amount: "1500.00", amount_paid: "1522.50", currency: "NGN" },
      },
      { product_id: "roadmap" },
    );
    const { entitlementsFor } = await import("@/lib/server/entitlements");
    const r = await entitlementsFor(["chk_road_00001", "chk_missing_001"]);
    expect(r.grants).toEqual(["roadmap"]);
  });

  it("returns the plan snapshot saved with a payment and ignores malformed ones", async () => {
    const snap = JSON.stringify({ profile: { age: 30 }, pathwaySlug: "uk-student" });
    sessions.chk_snap_00001 = makeSession("chk_snap_00001", {}, { plan_snapshot: snap });
    sessions.chk_snap_bad01 = makeSession("chk_snap_bad01", {}, { plan_snapshot: "{not json" });
    const { verifyReference } = await import("@/lib/server/entitlements");
    const good = await verifyReference("chk_snap_00001");
    expect(good.ok && good.snapshot?.pathwaySlug).toBe("uk-student");
    const bad = await verifyReference("chk_snap_bad01");
    expect(bad.ok).toBe(true);
    if (bad.ok) expect(bad.snapshot).toBeUndefined();
  });

  it("handles legacy jp_ references read-only when sk_live_ Paystack key is set, else explains how to contact support", async () => {
    const { verifyReference } = await import("@/lib/server/entitlements");
    const withoutKey = await verifyReference("jp_legacy_0000000001");
    expect(withoutKey).toMatchObject({ ok: false, state: "legacy_unavailable" });

    process.env.PAYSTACK_SECRET_KEY = "sk_live_legacykey00000000000";
    legacyTxs.jp_legacy_0000000002 = {
      status: "success",
      reference: "jp_legacy_0000000002",
      amount: 50000,
      currency: "NGN",
      paid_at: "2026-10-01T10:00:00Z",
      customer: { email: "early@example.com" },
      metadata: { app: "japaplan", product_id: "budget_report" },
    };
    const withKey = await verifyReference("jp_legacy_0000000002");
    expect(withKey.ok).toBe(true);
    if (withKey.ok) expect(withKey.receipt.productId).toBe("budget_report");
  });
});
