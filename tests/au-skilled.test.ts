import { describe, expect, it } from "vitest";
import { getPathway, pathwaysFor } from "@/data/pathways";
import { emptyProfile } from "@/lib/storage/schema";
import { assessAll, assessPathway, pointsFor } from "@/lib/eligibility";
import { profileSchema } from "@/lib/validation";
import { AU_AUTHORITIES, AU_OCCUPATIONS, AU_SKILLED_PATHWAY_SLUG, AU_VISAS, auRegulationFor, getAuOccupation } from "@/data/au-skilled";
import { auEnglishLevel, auSkilledPoints, auSkilledResult, emptyAuSkilledAnswers } from "@/lib/au-skilled-assessment";
import { buildAuSkilledFree } from "@/lib/au-skilled-report";
import { buildPremiumReport } from "@/lib/server/report-builder";
import { buildFreeReport } from "@/lib/server/free-report-builder";
import { buildReportPdfBuffer } from "@/lib/server/report-pdf";
import type { AuSkilledAnswers, MigrationProfile } from "@/lib/types";

const pathway = getPathway(AU_SKILLED_PATHWAY_SLUG)!;
const SOFTWARE = "261313";
const PHYSIO = "252511";

const profile = (p: Partial<MigrationProfile> = {}, a: Partial<AuSkilledAnswers> = {}): MigrationProfile => ({
  ...emptyProfile(),
  updatedAt: "2026-12-16T00:00:00Z",
  age: 30,
  nationality: "Nigerian",
  education: "bachelors",
  occupation: "technology",
  experienceYears: 6,
  maritalStatus: "single",
  languageTest: "ielts",
  languageBand: 7,
  interestedCountries: ["australia"],
  ...p,
  auSkilled: { ...emptyAuSkilledAnswers(), anzsco: SOFTWARE, skillsAssessment: "positive", nomination: "either", ...a },
});

describe("Australia skilled migration pathway", () => {
  it("is added alongside the existing Australia pathways without replacing them", () => {
    const slugs = pathwaysFor("australia").map((p) => p.slug);
    expect(slugs).toContain(AU_SKILLED_PATHWAY_SLUG);
    for (const s of ["australia-skilled-independent-189", "australia-skilled-nominated-190", "australia-skilled-regional-491", "australia-skills-in-demand-482", "australia-employer-nomination-186"])
      expect(slugs).toContain(s);
    expect(pathway.rules.assessment).toBe("au-skilled");
    expect(pathway.verifiedOn).toBe("2026-12-16");
  });

  it("covers subclasses 189, 190, 491, 494, 482 and 186 with official charges", () => {
    expect(AU_VISAS.map((v) => v.subclass)).toEqual(["189", "190", "491", "494", "482", "186"]);
    expect(AU_VISAS.find((v) => v.subclass === "494")!.charge).toEqual({ main: 6140, adult: 3070, child: 1535 });
    expect(AU_VISAS.find((v) => v.subclass === "482")!.maxAgeExclusive).toBeNull();
  });

  it("has valid occupation data with a named assessing authority", () => {
    const codes = new Set<string>();
    for (const o of AU_OCCUPATIONS) {
      expect(o.anzsco).toMatch(/^\d{6}$/);
      expect(codes.has(o.anzsco)).toBe(false);
      codes.add(o.anzsco);
      expect(o.visas.length).toBeGreaterThan(0);
      for (const a of o.authorities) expect(AU_AUTHORITIES[a], a).toBeTruthy();
      if (o.visas.includes("189")) expect(o.lists).toContain("MLTSSL");
      if (o.visas.includes("482")) expect(o.lists).toContain("CSOL");
    }
    expect(getAuOccupation(PHYSIO)!.authorities).toEqual(["APC"]);
  });

  it("explains physiotherapy registration separately from the skills assessment", () => {
    const reg = auRegulationFor(getAuOccupation(PHYSIO)!)!;
    expect(reg.registeredBy).toMatch(/Physiotherapy Board of Australia/);
    expect(reg.howItWorks.join(" ")).toMatch(/Australian Physiotherapy Council/);
    expect(auRegulationFor(getAuOccupation(SOFTWARE)!)).toBeNull();
  });
});

describe("points estimate", () => {
  it("follows the Home Affairs points table", () => {
    // age 30 = 30, proficient = 10, 6 years overseas = 10, bachelor = 15, single = 10
    const pts = auSkilledPoints(profile());
    expect(pts.base).toBe(75);
    expect(pts.with190).toBe(80);
    expect(pts.with491).toBe(90);
  });
  it("uses the lowest IELTS component for the English level", () => {
    expect(auEnglishLevel(profile({ languageBand: 8, languageSubScores: { listening: 8, reading: 8, writing: 6.5, speaking: 8 } }))).toBe("competent");
    expect(auEnglishLevel(profile({ languageBand: 8 }))).toBe("superior");
    expect(auEnglishLevel(profile({ languageTest: "none", languageBand: 0 }))).toBe("none");
  });
  it("caps combined experience at 20 and adds extras and partner points", () => {
    const pts = auSkilledPoints(profile({ experienceYears: 10, maritalStatus: "married" }, { australianExperienceYears: 8, partner: "competent-english", extras: ["australian-study"] }));
    const line = (f: string) => pts.lines.find((l) => l.factor === f)!.points;
    expect(line("Skilled work experience")).toBe(20);
    expect(line("Partner")).toBe(5);
    expect(line("Australian study requirement")).toBe(5);
  });
  it("gives no age points at 45 and blocks points-tested visas", () => {
    const r = auSkilledResult(profile({ age: 46 }));
    expect(r.points.lines[0].points).toBe(0);
    expect(r.visas.find((v) => v.subclass === "189")!.status).toBe("not-available");
    expect(r.visas.find((v) => v.subclass === "482")!.blockers.join(" ")).not.toMatch(/under 45/);
  });
  it("feeds the shared points estimate for the pathway", () => {
    expect(pointsFor(profile(), pathway)!.total).toBe(75);
  });
});

describe("visa results", () => {
  it("finds the points-tested visas for a strong software engineer without a job offer", () => {
    const r = auSkilledResult(profile({ hasJobOffer: "no" }));
    expect(r.suitable).toEqual(expect.arrayContaining(["189", "190", "491"]));
    for (const s of ["494", "482", "186"]) expect(r.visas.find((v) => v.subclass === s)!.status).toBe("not-available");
  });
  it("respects occupations that aren't listed for a visa", () => {
    const r = auSkilledResult(profile({}, { anzsco: "251511" })); // Hospital Pharmacist: STSOL, no 189
    expect(r.visas.find((v) => v.subclass === "189")!.blockers.join(" ")).toMatch(/isn't listed/);
  });
  it("asks for an occupation when none is chosen and never claims eligibility", () => {
    const p = profile({}, { anzsco: "" });
    const a = assessPathway(p, pathway);
    expect(a.verdict!.reasons.join(" ")).toMatch(/Choose your occupation/);
    expect(JSON.stringify(a)).not.toMatch(/\byou are eligible\b|guarantee(d)? (an )?invitation/i);
    expect(auSkilledResult(p).visas.every((v) => v.status === "check")).toBe(true);
  });
  it("needs work when English or the skills assessment is missing", () => {
    const r = auSkilledResult(profile({ languageTest: "", languageBand: 0 }, { skillsAssessment: "no" }));
    expect(r.visas.find((v) => v.subclass === "190")!.status).toBe("needs-work");
    expect(r.missing).toEqual(expect.arrayContaining(["An English test result", "A positive skills assessment"]));
  });
  it("ranks in the normal assessment flow", () => {
    expect(assessAll(profile(), { country: "australia" }).map((a) => a.pathwaySlug)).toContain(AU_SKILLED_PATHWAY_SLUG);
  });
});

describe("product integration", () => {
  it("accepts the new answers in the saved profile", () => {
    expect(profileSchema.safeParse(profile()).success).toBe(true);
    expect(profileSchema.safeParse(profile({}, { nomination: "nope" as never })).success).toBe(false);
  });
  it("adds a summary to the free report without per-visa detail", () => {
    const free = buildFreeReport({ firstName: "Ada", profile: profile() });
    expect(free.australiaSkilled).toEqual(buildAuSkilledFree(profile()));
    expect(JSON.stringify(free.australiaSkilled)).not.toMatch(/blockers|chargeAud/);
    const notAu = buildFreeReport({ firstName: "Ada", profile: profile({ interestedCountries: ["canada"] }) });
    expect(notAu.australiaSkilled).toBeUndefined();
  });
  it("puts the full section in the paid report and PDF only with the eligibility report", () => {
    const paid = buildPremiumReport({ profile: profile(), pathwaySlug: AU_SKILLED_PATHWAY_SLUG, calculator: null, grants: ["bundle"], references: ["r"] });
    expect(paid.auSkilled!.visas).toHaveLength(6);
    expect(paid.auSkilled!.visas[0].chargeNgn).toBeGreaterThan(0);
    const budgetOnly = buildPremiumReport({ profile: profile(), pathwaySlug: AU_SKILLED_PATHWAY_SLUG, calculator: null, grants: ["budget_report"], references: ["r"] });
    expect(budgetOnly.auSkilled).toBeUndefined();
    const pdf = buildReportPdfBuffer(paid);
    expect(pdf.buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });
});
