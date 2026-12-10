import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Tx = { status: string; reference: string; amount: number; currency: string; paid_at: string; customer: { email: string }; metadata: unknown };
let txs: Record<string, Tx> = {};

function mockFetch() {
  return vi.fn(async (url: string) => {
    const m = String(url).match(/\/transaction\/verify\/(.+)$/);
    if (m) {
      const tx = txs[decodeURIComponent(m[1])];
      if (!tx) return new Response(JSON.stringify({ status: false, message: "Transaction reference not found" }), { status: 400 });
      return new Response(JSON.stringify({ status: true, message: "ok", data: tx }), { status: 200 });
    }
    return new Response(JSON.stringify({ status: false, message: "not mocked" }), { status: 404 });
  });
}

const tx = (reference: string, over: Partial<Tx> = {}, meta: Record<string, unknown> = {}): Tx => ({
  status: "success",
  reference,
  amount: 300000,
  currency: "NGN",
  paid_at: "2026-12-10T10:00:00Z",
  customer: { email: "buyer@example.com" },
  metadata: { app: "japaplan", product_id: "bundle", ...meta },
  ...over,
});

describe("server-side payment verification", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.PAYSTACK_SECRET_KEY = "sk_test_dummy0000000000";
    vi.stubGlobal("fetch", mockFetch());
    txs = {};
  });
  afterEach(() => vi.unstubAllGlobals());

  it("accepts a correct successful bundle payment", async () => {
    txs.jp_ok_000000000001 = tx("jp_ok_000000000001");
    const { verifyReference } = await import("@/lib/server/entitlements");
    const r = await verifyReference("jp_ok_000000000001");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.receipt.grants).toContain("roadmap");
  });

  it("rejects an underpayment", async () => {
    txs.jp_low_00000000001 = tx("jp_low_00000000001", { amount: 100000 });
    const { verifyReference } = await import("@/lib/server/entitlements");
    const r = await verifyReference("jp_low_00000000001");
    expect(r).toMatchObject({ ok: false, state: "mismatch" });
  });

  it("rejects non-NGN, failed, abandoned and foreign transactions", async () => {
    txs.jp_usd_00000000001 = tx("jp_usd_00000000001", { currency: "USD" });
    txs.jp_fail_0000000001 = tx("jp_fail_0000000001", { status: "failed" });
    txs.jp_aban_0000000001 = tx("jp_aban_0000000001", { status: "abandoned" });
    txs.jp_other_000000001 = tx("jp_other_000000001", {}, { app: "someone-else" });
    const { verifyReference } = await import("@/lib/server/entitlements");
    expect(await verifyReference("jp_usd_00000000001")).toMatchObject({ ok: false, state: "mismatch" });
    expect(await verifyReference("jp_fail_0000000001")).toMatchObject({ ok: false, state: "failed" });
    expect(await verifyReference("jp_aban_0000000001")).toMatchObject({ ok: false, state: "abandoned" });
    expect(await verifyReference("jp_other_000000001")).toMatchObject({ ok: false, state: "invalid" });
  });

  it("accepts a discounted bundle only with a verified credit from the same buyer", async () => {
    txs.jp_elig_0000000001 = tx("jp_elig_0000000001", { amount: 100000 }, { product_id: "eligibility_report" });
    txs.jp_up_00000000001 = tx("jp_up_00000000001", { amount: 200000 }, { credited_references: ["jp_elig_0000000001"] });
    txs.jp_elig_other_0001 = tx("jp_elig_other_0001", { amount: 100000, customer: { email: "other@example.com" } }, { product_id: "eligibility_report" });
    txs.jp_up_bad_00000001 = tx("jp_up_bad_00000001", { amount: 200000 }, { credited_references: ["jp_elig_other_0001"] });
    const { verifyReference } = await import("@/lib/server/entitlements");
    expect((await verifyReference("jp_up_00000000001")).ok).toBe(true);
    expect(await verifyReference("jp_up_bad_00000001")).toMatchObject({ ok: false, state: "mismatch" });
  });

  it("rejects malformed references without calling Paystack", async () => {
    const { verifyReference } = await import("@/lib/server/entitlements");
    expect(await verifyReference("../../etc")).toMatchObject({ ok: false, state: "invalid" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("computes entitlements from verified references only", async () => {
    txs.jp_road_0000000001 = tx("jp_road_0000000001", { amount: 150000 }, { product_id: "roadmap" });
    const { entitlementsFor } = await import("@/lib/server/entitlements");
    const r = await entitlementsFor(["jp_road_0000000001", "jp_missing_00000001"]);
    expect(r.grants).toEqual(["roadmap"]);
  });

  it("returns the plan snapshot saved with a payment, and ignores malformed ones", async () => {
    const snap = JSON.stringify({ profile: { age: 30 }, pathwaySlug: "uk-student" });
    txs.jp_snap_000000001 = tx("jp_snap_000000001", {}, { plan_snapshot: snap });
    txs.jp_snap_bad_00001 = tx("jp_snap_bad_00001", {}, { plan_snapshot: "{not json" });
    const { verifyReference } = await import("@/lib/server/entitlements");
    const good = await verifyReference("jp_snap_000000001");
    expect(good.ok && good.snapshot?.pathwaySlug).toBe("uk-student");
    const bad = await verifyReference("jp_snap_bad_00001");
    expect(bad.ok).toBe(true);
    if (bad.ok) expect(bad.snapshot).toBeUndefined();
  });
});
