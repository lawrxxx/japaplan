import { DEFAULT_RATES } from "@/lib/rates";
import { describe, expect, it } from "vitest";
import { assessPathway, assessAll } from "@/lib/eligibility";
import { getPathway, pathwaysFor } from "@/data/pathways";
import { emptyProfile } from "@/lib/storage/schema";
import { buildCostLines, defaultCalculatorState, minimumOfficialNgn, totals } from "@/lib/costs";
import { mapStage, stagesFor, standardTasks } from "@/lib/roadmap";
import { RCIP_COMMUNITIES, RCIP_PATHWAY_SLUG, RCIP_REQUIREMENTS, RCIP_STAGES, RCIP_TRANSITION, RCIP_SOURCES } from "@/data/rcip";
import { emptyRcipAnswers } from "@/lib/rcip-assessment";
import { profileSchema } from "@/lib/validation";
import { buildPremiumReport } from "@/lib/server/report-builder";
import type { MigrationProfile, RcipAnswers } from "@/lib/types";

const rcip = getPathway(RCIP_PATHWAY_SLUG)!;
const base = (p: Partial<MigrationProfile> = {}, r: Partial<RcipAnswers> = {}): MigrationProfile => ({
  ...emptyProfile(),
  updatedAt: "x",
  ...p,
  rcip: { ...emptyRcipAnswers(), ...r },
});
const ready = () =>
  base(
    { age: 30, education: "bachelors", experienceYears: 4, languageTest: "ielts", languageBand: 6, hasJobOffer: "yes" },
    { employerDesignated: "yes", recommendation: "yes", recentExperience: "yes", educationAssessed: "yes", settlementFundsNgn: 5_000_000, community: "brandon" },
  );

describe("RCIP data", () => {
  it("is a Canadian skilled PR pathway listed with Canada's pathways", () => {
    expect(rcip.country).toBe("canada");
    expect(rcip.category).toBe("skilled-pr");
    expect(pathwaysFor("canada").map((p) => p.slug)).toContain(RCIP_PATHWAY_SLUG);
  });
  it("lists the 14 communities as expected (not confirmed) with no unverified details", () => {
    expect(RCIP_COMMUNITIES).toHaveLength(14);
    for (const c of RCIP_COMMUNITIES) {
      expect(c.status).toBe("expected");
      expect(c.website).toBeNull();
      expect(c.designatedEmployers).toHaveLength(0);
      expect(c.prioritySectors).toHaveLength(0);
      expect(c.eligibleOccupations).toHaveLength(0);
    }
  });
  it("marks requirements and funds as needing verification, and uses IRCC's published PR fees", () => {
    expect(rcip.status).toBe("needs-verification");
    expect(rcip.verifiedOn).toBeNull();
    for (const r of RCIP_REQUIREMENTS) expect(r.status).toBe("needs-verification");
    // Economic immigration fees from IRCC's fee list (checked 13 December 2026), which names the rural pilots.
    expect(rcip.fees.map((f) => [f.id, f.amount, f.status])).toEqual([
      ["ca-rcip-processing", 990, "verified"],
      ["ca-rcip-rprf", 600, "verified"],
      ["ca-rcip-biometrics", 85, "verified"],
    ]);
    expect(rcip.proofOfFunds?.amountUnverified).toBe(true);
  });
  it("records the transition dates from the announcement", () => {
    expect(RCIP_TRANSITION.announcedOn).toBe("2026-11-09");
    expect(RCIP_TRANSITION.pilotClosesOn).toBe("2027-01-01");
  });
  it("uses only canada.ca / ircc.canada.ca sources", () => {
    for (const s of rcip.sources) expect(new URL(s.url).hostname).toMatch(/(^|\.)canada\.ca$/);
    for (const u of Object.values(RCIP_SOURCES)) expect(u.startsWith("https://")).toBe(true);
  });
});

describe("RCIP assessment", () => {
  it("never returns a verdict for an empty profile other than insufficient information", () => {
    const a = assessPathway(base(), rcip);
    expect(a.verdict?.id).toBe("insufficient");
    expect(a.verdict?.reasons.length).toBeGreaterThan(0);
  });
  it("flags a missing job offer as missing key requirements", () => {
    const a = assessPathway(base({ hasJobOffer: "no" }), rcip);
    expect(a.verdict?.id).toBe("missing-key");
    expect(a.checks.find((c) => c.factor === "Designated employer")?.outcome).toBe("not-met");
  });
  it("flags an employer that isn't designated", () => {
    const a = assessPathway(base({ hasJobOffer: "yes" }, { employerDesignated: "no" }), rcip);
    expect(a.verdict?.id).toBe("missing-key");
  });
  it("is at most 'potentially suitable' when every answer is in place", () => {
    const a = assessPathway(ready(), rcip);
    expect(a.verdict?.id).toBe("potentially-suitable");
    expect(a.level).not.toBe("strong");
    // minimums are unverified, so language and funds are never marked as met
    expect(a.checks.find((c) => c.factor === "Language test")?.outcome).toBe("partial");
    expect(a.checks.find((c) => c.factor === "Settlement funds")?.outcome).toBe("partial");
  });
  it("shows outstanding requirements when the recommendation is still pending", () => {
    const p = ready();
    p.rcip!.recommendation = "applied";
    expect(assessPathway(p, rcip).verdict?.id).toBe("outstanding");
  });
  it("does not apply an invented age limit", () => {
    expect(assessPathway({ ...ready(), age: 60 }, rcip).verdict?.id).toBe("potentially-suitable");
    expect(assessPathway(ready(), rcip).checks.some((c) => c.factor === "Age")).toBe(false);
  });
  it("is included when assessing all pathways", () => {
    expect(assessAll(base({ hasJobOffer: "no" })).some((a) => a.pathwaySlug === RCIP_PATHWAY_SLUG)).toBe(true);
  });
  it("accepts RCIP answers in the server profile schema", () => {
    const parsed = profileSchema.safeParse(ready());
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.rcip?.community).toBe("brandon");
  });
});

describe("RCIP costs", () => {
  it("shows the official fees and lets the user replace them", () => {
    const lines = buildCostLines(rcip, defaultCalculatorState(rcip));
    const fees = lines.filter((l) => l.category === "application");
    expect(fees.length).toBe(3);
    expect(fees.every((l) => !l.unverified && l.amountNgn > 0)).toBe(true);
    const edited = buildCostLines(rcip, { ...defaultCalculatorState(rcip), overrides: { "ca-rcip-processing": 900_000 } });
    expect(edited.find((l) => l.id === "ca-rcip-processing")).toMatchObject({ amountNgn: 900_000, edited: true });
  });
  it("keeps settlement funds separate from spending and lets the user enter them", () => {
    const state = { ...defaultCalculatorState(rcip), overrides: { "official-proof-of-funds": 10_000_000 } };
    const lines = buildCostLines(rcip, state);
    const held = lines.find((l) => l.isHeldFunds)!;
    expect(held.amountNgn).toBe(10_000_000);
    const t = totals(lines);
    expect(t.held).toBe(10_000_000);
    expect(t.grand).toBe(t.spend + t.held - t.overlap);
    expect(t.overlap).toBe(Math.min(t.held, t.afterArrival));
  });
  it("includes personal estimate categories", () => {
    const cats = new Set(buildCostLines(rcip, defaultCalculatorState(rcip)).map((l) => l.category));
    for (const c of ["exams", "assessment", "documents", "medical", "police", "flights", "accommodation", "settlement"]) expect(cats.has(c as never)).toBe(true);
  });
  it("counts the official fees in the minimum, at the planning rate", () => {
    // CAD 990 + 600 + 85 = CAD 1,675 for one person at the CAD planning rate.
    expect(minimumOfficialNgn(rcip)).toBe(1675 * DEFAULT_RATES.CAD);
  });
});

describe("RCIP roadmap", () => {
  it("uses the 11 RCIP stages in order", () => {
    expect(stagesFor(rcip).map((s) => s.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(stagesFor(getPathway("uk-student")).length).toBe(7);
  });
  it("puts every task in an RCIP stage, with official links on pathway steps", () => {
    const ids = new Set(RCIP_STAGES.map((s) => s.id));
    const tasks = standardTasks(rcip);
    expect(tasks.every((t) => ids.has(t.stage))).toBe(true);
    for (const s of RCIP_STAGES) expect(tasks.some((t) => t.stage === s.id)).toBe(true);
    expect(tasks.filter((t) => rcip.steps.some((s) => s.title === t.title)).every((t) => t.links && t.links.length > 0)).toBe(true);
    expect(new Set(tasks.map((t) => t.id)).size).toBe(tasks.length);
  });
  it("maps standard stages into RCIP stages", () => {
    expect(mapStage(rcip, "exams")).toBe("rcip-language");
    expect(mapStage(rcip, "settlement")).toBe("rcip-settle");
  });
});

describe("RCIP premium report", () => {
  it("adds the gap analysis and community report to the eligibility report", () => {
    const report = buildPremiumReport({ profile: ready(), pathwaySlug: RCIP_PATHWAY_SLUG, calculator: null, grants: ["eligibility_report"], references: ["r"] });
    expect(report.rcip?.verdict.id).toBe("potentially-suitable");
    expect(report.rcip?.gaps.map((g) => g.id)).toEqual(["job-offer", "recommendation", "experience", "language", "education", "funds"]);
    expect(report.rcip?.communities[0]).toMatchObject({ id: "brandon", preferred: true });
    expect(report.rcip?.communities.slice(1, 3).every((c) => c.province === "Manitoba")).toBe(true);
  });
  it("leaves RCIP content out of a budget-only purchase", () => {
    const report = buildPremiumReport({ profile: ready(), pathwaySlug: RCIP_PATHWAY_SLUG, calculator: null, grants: ["budget_report"], references: ["r"] });
    expect(report.rcip).toBeUndefined();
    expect(report.budget?.notes[0]).toMatch(/Confirm the current figure on the official link/);
  });
  it("builds an 11-stage dated roadmap with personal tasks in RCIP stages", () => {
    const p = ready();
    p.rcip!.recommendation = "no";
    const report = buildPremiumReport({ profile: p, pathwaySlug: RCIP_PATHWAY_SLUG, calculator: null, grants: ["roadmap"], references: ["r"] });
    expect(report.roadmap?.stages).toHaveLength(11);
    const rec = report.roadmap!.stages.find((s) => s.id === "rcip-recommendation")!;
    expect(rec.tasks.some((t) => t.personal)).toBe(true);
  });
});
