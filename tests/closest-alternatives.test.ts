import { describe, expect, it } from "vitest";
import { assessPathway, closestAlternatives } from "@/lib/eligibility";
import { emptyProfile } from "@/lib/storage/schema";
import { pathways } from "@/data/pathways";

const rank = { strong: 0, possible: 1, "needs-work": 2, "not-yet": 3 } as const;

describe("closestAlternatives", () => {
  const profile = { ...emptyProfile(), age: 29, nationality: "NG", residence: "NG", education: "bachelors", occupation: "software", experienceYears: 4, maritalStatus: "single", budgetNgn: 5_000_000 } as never;

  it("only returns routes with a better level than the current one, capped", () => {
    let checked = 0;
    for (const p of pathways) {
      const base = assessPathway(profile, p).level;
      const alts = closestAlternatives(profile, p);
      expect(alts.length).toBeLessThanOrEqual(3);
      if (rank[base] <= 1) expect(alts).toEqual([]);
      for (const a of alts) {
        expect(a.pathwaySlug).not.toBe(p.slug);
        expect(rank[a.level]).toBeLessThan(rank[base]);
      }
      checked += alts.length;
    }
    expect(checked).toBeGreaterThan(0);
  });
});
