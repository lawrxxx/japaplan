import { describe, expect, it } from "vitest";
import { expandGrants, priceFor, products } from "@/data/products";

describe("pricing", () => {
  it("matches the published naira prices", () => {
    expect(products.eligibility_report.priceNgn).toBe(1000);
    expect(products.budget_report.priceNgn).toBe(500);
    expect(products.roadmap.priceNgn).toBe(1500);
    expect(products.bundle.priceNgn).toBe(3000);
  });
  it("never charges for something already owned", () => {
    expect(priceFor("roadmap", ["roadmap"])).toBe(0);
    expect(priceFor("roadmap", ["bundle"])).toBe(0);
    expect(priceFor("bundle", ["bundle"])).toBe(0);
  });
  it("credits individual purchases towards the bundle", () => {
    expect(priceFor("bundle", [])).toBe(3000);
    expect(priceFor("bundle", ["eligibility_report"])).toBe(2000);
    expect(priceFor("bundle", ["eligibility_report", "roadmap"])).toBe(500);
    expect(priceFor("bundle", ["eligibility_report", "roadmap", "budget_report"])).toBe(0);
  });
  it("bundle grants everything; all three individuals count as bundle", () => {
    expect(expandGrants(["bundle"]).sort()).toEqual(["budget_report", "bundle", "eligibility_report", "roadmap"]);
    expect(expandGrants(["eligibility_report", "roadmap", "budget_report"])).toContain("bundle");
    expect(expandGrants(["roadmap"])).toEqual(["roadmap"]);
  });
});
