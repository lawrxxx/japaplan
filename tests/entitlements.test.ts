import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A Bachs checkout session as GET /v1/checkout-sessions/{id} returns it (fields JapaPlan reads). */
type Checkout = {
  checkout_id: string;
  status: string;
  amount: string;
  currency: string;
  customer: { email: string } | null;
  customer_details?: { email: string } | null;
  charge: { status: string; amount: string; amount_paid?: string | null; currency: string; failure_message?: string | null } | null;
  metadata: Record<string, unknown>;
  completed_at?: string | null;
};
let checkouts: Record<string, Checkout> = {};
let legacy: Record<string, unknown> = {};
let calls: string[] = [];

function mockFetch() {
  return vi.fn(async (url: string) => {
    calls.push(String(url));
    const m = String(url).match(/\/v1\/checkout-sessions\/(chk_[A-Za-z0-9]+)$/);
    if (m) {
      const co = checkouts[m[1]];
      if (!co) return new Response(JSON.stringify({ detail: "Not found", error_code: "NOT_FOUND" }), { status: 404 });
      return new Response(JSON.stringify(co), { status: 200 });
    }
    const l = String(url).match(/api\.paystack\.co\/transaction\/verify\/(.+)$/);
    if (l) {
      const t = legacy[decodeURIComponent(l[1])];
      return t ? new Response(JSON.stringify({ status: true, data: t }), { status: 200 }) : new Response("{}", { status: 404 });
    }
    return new Response(JSON.stringify({ detail: "not mocked" }), { status: 404 });
  });
}

const paid = (id: string, over: Partial<Checkout> = {}, meta: Record<string, unknown> = {}): Checkout => ({
  checkout_id: id,
  status: "completed",
  amount: "3000.00",
  currency: "NGN",
  customer: { email: "buyer@example.com" },
  charge: { status: "succeeded", amount: "3000.00", amount_paid: "3045.00", currency: "NGN" },
  metadata: { app: "japaplan", product_id: "bundle", ...meta },
  completed_at: "2026-12-10T10:00:00Z",
  ...over,
});

describe("server-side Bachs payment verification", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.BACHS_API_KEY = "sk_sandbox_unittest000000";
    delete process.env.BACHS_BASE_URL;
    delete process.env.PAYSTACK_SECRET_KEY;
    vi.stubGlobal("fetch", mockFetch());
    checkouts = {};
    legacy = {};
    calls = [];
  });
  afterEach(() => vi.unstubAllGlobals());

  it("accepts a completed, fully paid bundle checkout, fee paid on top", async () => {
    checkouts.chk_ok0001 = paid("chk_ok0001");
    const { verifyReference } = await import("@/lib/server/entitlements");
    const r = await verifyReference("chk_ok0001");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.receipt.grants).toEqual(expect.arrayContaining(["roadmap", "budget_report", "eligibility_report"]));
      expect(r.receipt.amountKobo).toBe(300000);
      expect(r.receipt.reference).toBe("chk_ok0001");
    }
    expect(calls[0]).toBe("https://sandbox-api.bachs.io/v1/checkout-sessions/chk_ok0001");
  });

  it.each([
    ["budget_report", "500.00"],
    ["eligibility_report", "1000.00"],
    ["roadmap", "1500.00"],
    ["bundle", "3000.00"],
  ])("unlocks %s only at its price %s", async (product, amount) => {
    checkouts.chk_price01 = paid("chk_price01", { amount, charge: { status: "succeeded", amount, amount_paid: amount, currency: "NGN" } }, { product_id: product });
    checkouts.chk_price02 = paid("chk_price02", { amount: "100.00", charge: { status: "succeeded", amount: "100.00", currency: "NGN" } }, { product_id: product });
    const { verifyReference } = await import("@/lib/server/entitlements");
    const ok = await verifyReference("chk_price01");
    expect(ok.ok && ok.receipt.productId).toBe(product);
    expect(await verifyReference("chk_price02")).toMatchObject({ ok: false, state: "mismatch" });
  });

  it("never unlocks pending, failed, expired, cancelled, refunded or underpaid checkouts", async () => {
    checkouts.chk_open01 = paid("chk_open01", { status: "open", charge: null });
    checkouts.chk_proc01 = paid("chk_proc01", { status: "open", charge: { status: "processing", amount: "3000.00", currency: "NGN" } });
    checkouts.chk_fail01 = paid("chk_fail01", { status: "open", charge: { status: "failed", amount: "3000.00", currency: "NGN", failure_message: "The payment was declined." } });
    checkouts.chk_exp001 = paid("chk_exp001", { status: "expired", charge: null });
    checkouts.chk_can001 = paid("chk_can001", { status: "cancelled", charge: null });
    checkouts.chk_ref001 = paid("chk_ref001", { charge: { status: "refunded", amount: "3000.00", currency: "NGN" } });
    checkouts.chk_und001 = paid("chk_und001", { charge: { status: "underpaid", amount: "3000.00", amount_paid: "2000.00", currency: "NGN" } });
    checkouts.chk_short1 = paid("chk_short1", { charge: { status: "succeeded", amount: "3000.00", amount_paid: "2999.00", currency: "NGN" } });
    const { verifyReference } = await import("@/lib/server/entitlements");
    expect(await verifyReference("chk_open01")).toMatchObject({ ok: false, state: "pending" });
    expect(await verifyReference("chk_proc01")).toMatchObject({ ok: false, state: "pending" });
    expect(await verifyReference("chk_fail01")).toMatchObject({ ok: false, state: "failed", message: "The payment was declined." });
    expect(await verifyReference("chk_exp001")).toMatchObject({ ok: false, state: "expired" });
    expect(await verifyReference("chk_can001")).toMatchObject({ ok: false, state: "cancelled" });
    expect(await verifyReference("chk_ref001")).toMatchObject({ ok: false, state: "refunded" });
    expect(await verifyReference("chk_und001")).toMatchObject({ ok: false, state: "mismatch" });
    expect(await verifyReference("chk_short1")).toMatchObject({ ok: false, state: "mismatch" });
  });

  it("rejects other currencies, other apps, unknown products and unknown checkouts", async () => {
    checkouts.chk_usd001 = paid("chk_usd001", { currency: "USD" });
    checkouts.chk_oth001 = paid("chk_oth001", {}, { app: "someone-else" });
    checkouts.chk_unk001 = paid("chk_unk001", {}, { product_id: "gold_plan" });
    const { verifyReference } = await import("@/lib/server/entitlements");
    expect(await verifyReference("chk_usd001")).toMatchObject({ ok: false, state: "mismatch" });
    expect(await verifyReference("chk_oth001")).toMatchObject({ ok: false, state: "invalid" });
    expect(await verifyReference("chk_unk001")).toMatchObject({ ok: false, state: "invalid" });
    expect(await verifyReference("chk_nothere1")).toMatchObject({ ok: false, state: "not_found" });
    expect(await verifyReference("../etc/passwd")).toMatchObject({ ok: false, state: "invalid" });
    expect(calls.some((u) => u.includes(".."))).toBe(false);
  });

  it("honours upgrade credit only for the same buyer's verified report", async () => {
    checkouts.chk_road01 = paid("chk_road01", { amount: "1500.00", charge: { status: "succeeded", amount: "1500.00", currency: "NGN" } }, { product_id: "roadmap" });
    checkouts.chk_bund01 = paid("chk_bund01", { amount: "1500.00", charge: { status: "succeeded", amount: "1500.00", currency: "NGN" } }, { credited_references: "chk_road01" });
    checkouts.chk_bund02 = paid("chk_bund02", { amount: "1500.00", customer: { email: "other@example.com" }, charge: { status: "succeeded", amount: "1500.00", currency: "NGN" } }, { credited_references: "chk_road01" });
    const { verifyReference } = await import("@/lib/server/entitlements");
    expect((await verifyReference("chk_bund01")).ok).toBe(true);
    expect(await verifyReference("chk_bund02")).toMatchObject({ ok: false, state: "mismatch" });
  });

  it("older jp_ references: honoured read-only when a live Paystack key remains, otherwise a clear message", async () => {
    const { verifyReference } = await import("@/lib/server/entitlements");
    expect(await verifyReference("jp_old_0000000001")).toMatchObject({ ok: false, state: "legacy_unavailable" });

    vi.resetModules();
    process.env.PAYSTACK_SECRET_KEY = "sk_live_legacy00000000";
    legacy.jp_old_0000000001 = { status: "success", reference: "jp_old_0000000001", amount: 100000, currency: "NGN", customer: { email: "a@b.co" }, metadata: { app: "japaplan", product_id: "eligibility_report" } };
    const again = await import("@/lib/server/entitlements");
    const r = await again.verifyReference("jp_old_0000000001");
    expect(r.ok && r.receipt.productId).toBe("eligibility_report");
  });

  it("entitlementsFor expands the bundle and ignores invalid IDs", async () => {
    checkouts.chk_ok0002 = paid("chk_ok0002");
    const { entitlementsFor } = await import("@/lib/server/entitlements");
    const r = await entitlementsFor(["chk_ok0002", "nope", "chk_ok0002"]);
    expect(r.receipts).toHaveLength(1);
    expect(r.grants.sort()).toEqual(["budget_report", "bundle", "eligibility_report", "roadmap"]);
  });
});
