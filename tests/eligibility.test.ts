import { describe, expect, it } from "vitest";
import { assessPathway, australiaPoints, canadaFswPoints } from "@/lib/eligibility";
import { getPathway } from "@/data/pathways";
import { emptyProfile } from "@/lib/storage/schema";
import type { MigrationProfile } from "@/lib/types";

const base = (p: Partial<MigrationProfile>): MigrationProfile => ({ ...emptyProfile(), updatedAt: "x", ...p });

describe("Canada FSW points (six selection factors)", () => {
  it("scores a strong candidate above 67", () => {
    const pts = canadaFswPoints(base({ age: 30, education: "masters", experienceYears: 6, languageBand: 7 }));
    // language 20 + education 23 + experience 15 + age 12
    expect(pts.total).toBe(70);
    expect(pts.passMark).toBe(67);
  });
  it("gives no language points below CLB 7", () => {
    const pts = canadaFswPoints(base({ age: 30, education: "bachelors", experienceYears: 2, languageBand: 5.5 }));
    expect(pts.lines[0].points).toBe(0);
  });
});

describe("Australia points test", () => {
  it("scores age 25–32 at 30 points", () => {
    const pts = australiaPoints(base({ age: 28, education: "bachelors", experienceYears: 5, languageBand: 7, maritalStatus: "single" }));
    expect(pts.total).toBe(30 + 10 + 10 + 15 + 10);
  });
});

describe("assessPathway", () => {
  it("rejects 189 for applicants over the age limit", () => {
    const a = assessPathway(base({ age: 46, education: "masters", experienceYears: 10, languageBand: 8 }), getPathway("australia-skilled-independent-189")!);
    expect(a.level).toBe("not-yet");
    expect(a.checks.find((c) => c.factor === "Age")?.outcome).toBe("not-met");
  });
  it("flags a missing job offer as needs-work for UK Skilled Worker", () => {
    const a = assessPathway(
      base({ age: 30, education: "bachelors", occupation: "technology", languageBand: 7, hasJobOffer: "no", budgetNgn: 50_000_000 }),
      getPathway("uk-skilled-worker")!,
    );
    expect(a.level).toBe("needs-work");
  });
  it("blocks Health and Care Worker for non-health occupations", () => {
    const a = assessPathway(base({ age: 30, education: "bachelors", occupation: "finance-business", languageBand: 7 }), getPathway("uk-health-care-worker")!);
    expect(a.level).toBe("not-yet");
  });
  it("can be a strong match when everything is met", () => {
    const a = assessPathway(
      base({ age: 30, education: "bachelors", occupation: "nursing-midwifery", experienceYears: 4, languageBand: 7, hasJobOffer: "yes", budgetNgn: 50_000_000 }),
      getPathway("uk-health-care-worker")!,
    );
    expect(a.level).toBe("strong");
  });
});
