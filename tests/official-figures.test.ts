/**
 * Figures checked against official pages on 13 December 2026:
 * IRCC fee list (ircc.canada.ca), canada.ca proof of funds and study funds, gov.uk visa,
 * surcharge and maintenance pages, Home Affairs subclass 500, and immigration.govt.nz funds.
 */
import { describe, expect, it } from "vitest";
import { getPathway } from "@/data/pathways";
import { feeBreakdown, fundsBreakdown } from "@/lib/costs";
import { australiaPoints, canadaFswPoints } from "@/lib/eligibility";
import type { MigrationProfile } from "@/lib/types";

const h = (partner: boolean, children: number) => ({ partner, children });
const fee = (slug: string, id: string) => getPathway(slug)!.fees.find((f) => f.id === id)!;

describe("Canada", () => {
  const fsw = getPathway("canada-express-entry-fsw")!;
  it("Express Entry settlement funds follow the official family-size table", () => {
    expect(fundsBreakdown(fsw.proofOfFunds!, h(false, 0)).amount).toBe(15263);
    expect(fundsBreakdown(fsw.proofOfFunds!, h(true, 2)).amount).toBe(28362);
    expect(fundsBreakdown(fsw.proofOfFunds!, h(true, 7)).amount).toBe(40392 + 2 * 4112);
  });
  it("study permit living costs use the table for applications from 1 September 2026", () => {
    expect(getPathway("canada-study-permit")!.proofOfFunds!.amount).toBe(23448);
  });
  it("biometrics is CAD 85 per person, capped at CAD 170 for a family", () => {
    const bio = fee("canada-express-entry-fsw", "ca-biometrics");
    expect(feeBreakdown(bio, h(false, 0), 1).amount).toBe(85);
    expect(feeBreakdown(bio, h(true, 1), 1).amount).toBe(170);
  });
  it("every Canadian permanent residence route charges biometrics", () => {
    for (const slug of ["canada-express-entry-fsw", "canada-express-entry-cec", "canada-express-entry-fst", "canada-pnp", "canada-aip", "canada-fcip", "canada-rcip", "canada-caregiver-pilots", "canada-family-sponsorship", "canada-quebec-skilled-worker"]) {
      expect(getPathway(slug)!.fees.some((f) => f.label.startsWith("Biometrics") && f.amount === 85), slug).toBe(true);
    }
  });
  it("caregiver pilot fees are CAD 660 + CAD 600, CAD 180 per child, not the economic fees", () => {
    const care = fee("canada-caregiver-pilots", "ca-care-pr");
    expect(feeBreakdown(care, h(true, 2), 1).amount).toBe(1260 + 1260 + 2 * 180);
  });
  it("sponsoring a partner costs CAD 1,260 in total", () => {
    const p = getPathway("canada-family-sponsorship")!;
    const total = p.fees.filter((f) => !f.label.startsWith("Biometrics")).reduce((s, f) => s + feeBreakdown(f, h(false, 0), 1).amount, 0);
    expect(total).toBe(1260);
  });
});

describe("United Kingdom", () => {
  it("Skilled Worker maintenance: GBP 1,270 + 285 partner + 315 first child + 200 each other child", () => {
    const pof = getPathway("uk-skilled-worker")!.proofOfFunds!;
    expect(fundsBreakdown(pof, h(true, 2)).amount).toBe(1270 + 285 + 315 + 200);
  });
  it("health surcharge is GBP 1,035 a year per adult and GBP 776 per child", () => {
    const ihs = getPathway("uk-skilled-worker")!.fees.find((f) => f.perYear)!;
    expect(feeBreakdown(ihs, h(true, 1), 3).amount).toBe((1035 + 1035 + 776) * 3);
  });
  it("student living costs outside London: GBP 1,203 a month for 9 months", () => {
    expect(getPathway("uk-student")!.proofOfFunds!.amount).toBe(1203 * 9);
  });
});

describe("Australia and New Zealand", () => {
  it("subclass 500 living costs: AUD 29,710 + 10,394 partner + 4,449 per child", () => {
    const pof = getPathway("australia-student-500")!.proofOfFunds!;
    expect(fundsBreakdown(pof, h(true, 1)).amount).toBe(29710 + 10394 + 4449);
  });
  it("New Zealand student and post-study funds", () => {
    expect(getPathway("nz-student-visa")!.proofOfFunds!.amount).toBe(20000);
    expect(getPathway("nz-post-study-work")!.proofOfFunds!.amount).toBe(5000);
  });
});

describe("points boundaries", () => {
  const base = { age: 30, languageBand: 0, education: "secondary", experienceYears: 0, maritalStatus: "single" } as unknown as MigrationProfile;
  const ca = (age: number) => canadaFswPoints({ ...base, age }).lines.find((l) => l.factor === "Age")!.points;
  const au = (age: number) => australiaPoints({ ...base, age }).lines.find((l) => l.factor === "Age")!.points;
  it("Canada FSW age points", () => {
    expect([ca(35), ca(36), ca(46), ca(47)]).toEqual([12, 11, 1, 0]);
  });
  it("Australia age points", () => {
    expect([au(24), au(25), au(32), au(33), au(44), au(45)]).toEqual([25, 30, 30, 25, 15, 0]);
  });
});

describe("Australia visa application charges (Home Affairs pricing table)", () => {
  const vac = (slug: string) => getPathway(slug)!.fees[0];
  it.each([
    ["australia-skilled-independent-189", 6135, 3070, 1540],
    ["australia-skilled-nominated-190", 6140, 3070, 1535],
    ["australia-skilled-regional-491", 6140, 3070, 1535],
    ["australia-employer-nomination-186", 6140, 3070, 1535],
    ["australia-skills-in-demand-482", 4015, 4015, 1005],
    ["australia-temporary-graduate-485", 5750, 2875, 1450],
    ["australia-national-innovation-858", 6235, 3120, 1560],
    ["australia-partner-309-100", 11710, 5860, 2935],
    ["australia-student-500", 2500, 1530, 500],
  ])("%s: main %i, partner %i, child %i", (slug, main, partner, child) => {
    expect(feeBreakdown(vac(slug), h(true, 2), 1).amount).toBe(main + partner + 2 * child);
  });
});

describe("UK Scale-up and family fees", () => {
  it("Scale-up GBP 937 each and GBP 1,270 maintenance; family visa GBP 2,064 each", () => {
    expect(getPathway("uk-scale-up")!.fees[0].amount).toBe(937);
    expect(getPathway("uk-scale-up")!.proofOfFunds!.amount).toBe(1270);
    expect(getPathway("uk-family-partner")!.fees[0].amount).toBe(2064);
  });
});
