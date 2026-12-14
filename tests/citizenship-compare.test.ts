import { describe, expect, it } from "vitest";
import { citizenshipByCountry } from "@/data/citizenship";
import { countries } from "@/data/countries";
import { cleanRouteSlugs, MAX_ROUTES } from "@/app/compare/route-compare";
import { pathways } from "@/data/pathways";

describe("citizenship data", () => {
  it("has an entry with a source for every country", () => {
    for (const c of countries) {
      const info = citizenshipByCountry[c.slug];
      expect(info, c.slug).toBeTruthy();
      expect(info.source.url).toMatch(/^https:\/\//);
      if (info.checkedOn) {
        expect(info.summary.length).toBeGreaterThan(0);
        expect(info.rules.length).toBeGreaterThan(0);
      }
    }
  });
});

describe("route compare", () => {
  it("drops unknown, duplicate and extra slugs", () => {
    const real = pathways.slice(0, 5).map((p) => p.slug);
    expect(cleanRouteSlugs([real[0], real[0], "nope", 3])).toEqual([real[0]]);
    expect(cleanRouteSlugs(real)).toHaveLength(MAX_ROUTES);
    expect(cleanRouteSlugs(undefined)).toEqual([]);
  });
});
