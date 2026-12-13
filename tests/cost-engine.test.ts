import { describe, expect, it } from "vitest";
import zlib from "node:zlib";
import { pathways, getPathway } from "@/data/pathways";
import { countries } from "@/data/countries";
import {
  buildCostLines,
  COST_GROUPS,
  defaultCalculatorState,
  feeBreakdown,
  householdFromProfile,
  householdSize,
  minimumOfficialNgn,
  pathwayCostSummary,
  totals,
} from "@/lib/costs";
import { DEFAULT_RATES } from "@/lib/rates";
import { emptyProfile } from "@/lib/storage/schema";
import { buildPremiumReport } from "@/lib/server/report-builder";
import { buildFreeReport } from "@/lib/server/free-report-builder";
import { buildReportPdfBuffer } from "@/lib/server/report-pdf";
import type { Household, MigrationProfile } from "@/lib/types";

const HOUSEHOLDS: Household[] = [
  { partner: false, children: 0 },
  { partner: true, children: 0 },
  { partner: false, children: 1 },
  { partner: true, children: 2 },
  { partner: true, children: 7 },
];

const ngn = (amount: number, cur: keyof typeof DEFAULT_RATES) => Math.round(amount * (DEFAULT_RATES[cur] as number));
const line = (slug: string, id: string, h: Household = HOUSEHOLDS[0]) =>
  pathwayCostSummary(getPathway(slug)!, { household: h }).lines.find((l) => l.id === id);

describe("Cost engine: every pathway in all five countries", () => {
  it("covers all five countries", () => {
    expect(new Set(pathways.map((p) => p.country))).toEqual(new Set(countries.map((c) => c.slug)));
    expect(pathways.length).toBeGreaterThanOrEqual(50);
  });

  for (const p of pathways) {
    describe(p.slug, () => {
      for (const h of HOUSEHOLDS) {
        const label = `${householdSize(h)} people (partner: ${h.partner}, children: ${h.children})`;
        it(`reconciles every figure for ${label}`, () => {
          const s = pathwayCostSummary(p, { household: h });
          const t = s.totals;
          // No duplicated line ids
          expect(new Set(s.lines.map((l) => l.id)).size).toBe(s.lines.length);
          for (const l of s.lines) {
            expect(Number.isFinite(l.amountNgn)).toBe(true);
            expect(Number.isInteger(l.amountNgn)).toBe(true);
            expect(l.amountNgn).toBeGreaterThanOrEqual(0);
            // Unconfirmed figures are never guessed
            if (l.unverified) expect(l.amountNgn).toBe(0);
            // Conversions use the planning rate exactly once
            if (l.original) expect(l.amountNgn).toBe(ngn(l.original.amount, l.original.currency));
            expect(["mandatory", "conditional", "optional"]).toContain(l.necessity);
            expect(["before", "after"]).toContain(l.phase);
          }
          // Category subtotals add up to estimated expenses; proof of funds is never in expenses
          const groupSum = COST_GROUPS.map((g) =>
            s.lines.filter((l) => g.categories.includes(l.category) && !l.isHeldFunds).reduce((a, l) => a + l.amountNgn, 0),
          ).reduce((a, b) => a + b, 0);
          expect(groupSum).toBe(t.spend);
          expect(t.spend).toBe(t.official + t.estimates + t.variable);
          expect(t.spend).toBe(t.mandatory + t.conditional + t.optional);
          expect(t.spend).toBe(t.beforeArrival + t.afterArrival);
          expect(t.held).toBe(s.lines.filter((l) => l.isHeldFunds).reduce((a, l) => a + l.amountNgn, 0));
          // Target = expenses + proof of funds − arrival costs that the funds already pay for
          expect(t.overlap).toBe(Math.min(t.held, t.afterArrival));
          expect(t.target).toBe(t.spend + t.held - t.overlap);
          expect(t.grand).toBe(t.target);
          expect(t.target).toBeGreaterThanOrEqual(Math.max(t.spend, t.held));
          // The summary and the raw engine agree
          const raw = totals(buildCostLines(p, { ...defaultCalculatorState(p, 1, h) }));
          expect(raw).toEqual(t);
          expect(s.expensesNgn).toBe(t.spend);
          expect(s.proofOfFundsNgn).toBe(t.held);
          expect(s.targetNgn).toBe(t.target);
          expect(minimumOfficialNgn(p, DEFAULT_RATES, 1, h)).toBe(t.official + t.held);
          // Family members are either costed or shown as requiring confirmation
          if (householdSize(h) > 1) {
            for (const fee of p.fees.filter((f) => !f.amountUnverified)) {
              const b = feeBreakdown(fee, h, s.visaYears);
              if (b.unconfirmed.length) expect(s.lines.some((l) => l.id === "official-family-fees" && l.unverified)).toBe(true);
            }
          }
        });
      }

      it("never lowers costs when family members are added", () => {
        const one = pathwayCostSummary(p, { household: HOUSEHOLDS[0] }).totals;
        const four = pathwayCostSummary(p, { household: HOUSEHOLDS[3] }).totals;
        expect(four.spend).toBeGreaterThanOrEqual(one.spend);
        expect(four.held).toBeGreaterThanOrEqual(one.held);
        expect(four.target).toBeGreaterThanOrEqual(one.target);
      });

      it("scales naira figures with the exchange rate", () => {
        const cur = getPathway(p.slug)!.fees[0]?.currency;
        if (!cur) return;
        const doubled = { ...DEFAULT_RATES, [cur]: (DEFAULT_RATES[cur] as number) * 2 };
        const a = pathwayCostSummary(p, { rates: DEFAULT_RATES }).lines;
        const b = pathwayCostSummary(p, { rates: doubled }).lines;
        for (const l of a.filter((x) => x.original?.currency === cur)) {
          expect(b.find((x) => x.id === l.id)!.amountNgn).toBe(Math.round(l.original!.amount * (doubled[cur] as number)));
        }
      });
    });
  }
});

describe("Cost engine: official family rules", () => {
  const family4: Household = { partner: true, children: 2 };

  it("Canada Express Entry uses the IRCC settlement funds table and per-member fees", () => {
    expect(line("canada-express-entry-fsw", "official-proof-of-funds", family4)!.original).toEqual({ amount: 28362, currency: "CAD" });
    expect(line("canada-express-entry-fsw", "official-proof-of-funds", { partner: true, children: 7 })!.original!.amount).toBe(40392 + 2 * 4112);
    expect(line("canada-express-entry-fsw", "ca-ee-processing", family4)!.original!.amount).toBe(990 * 2 + 270 * 2);
    expect(line("canada-express-entry-fsw", "ca-ee-rprf", family4)!.original!.amount).toBe(600 * 2);
    expect(line("canada-express-entry-fsw", "ca-biometrics", family4)!.original!.amount).toBe(170);
    expect(line("canada-express-entry-fsw", "ca-biometrics")!.original!.amount).toBe(85);
    expect(line("canada-express-entry-fsw", "official-proof-of-funds")!.necessity).toBe("conditional");
  });

  it("Canada study permit uses the September 2026 funds table", () => {
    expect(line("canada-study-permit", "official-proof-of-funds")!.original!.amount).toBe(23448);
    expect(line("canada-study-permit", "official-proof-of-funds", { partner: true, children: 1 })!.original!.amount).toBe(35888);
  });

  it("UK Skilled Worker adds dependant maintenance and child IHS", () => {
    expect(line("uk-skilled-worker", "official-proof-of-funds", family4)!.original!.amount).toBe(1270 + 285 + 315 + 200);
    expect(line("uk-skilled-worker", "uk-ihs", family4)!.original!.amount).toBe((1035 * 2 + 776 * 2) * 3);
    expect(line("uk-skilled-worker", "uk-sw-fee-3", family4)!.original!.amount).toBe(819 * 4);
  });

  it("UK Student shows unconfirmed dependant funds instead of guessing", () => {
    const s = pathwayCostSummary(getPathway("uk-student")!, { household: { partner: true, children: 0 } });
    expect(s.lines.find((l) => l.id === "official-proof-of-funds")!.original!.amount).toBe(10827);
    expect(s.lines.find((l) => l.id === "official-proof-of-funds-family")).toMatchObject({ unverified: true, amountNgn: 0 });
  });

  it("Australia applies partner and child charges where published", () => {
    expect(line("australia-skilled-independent-189", "au-189-base", { partner: true, children: 1 })!.original!.amount).toBe(6135 + 3070 + 1540);
    expect(line("australia-student-500", "official-proof-of-funds", family4)!.original!.amount).toBe(29710 + 10394 + 4449 * 2);
    // 491 family charges are now published on the Home Affairs pricing table.
    expect(line("australia-skilled-regional-491", "au-491-vac", family4)!.original!.amount).toBe(6140 + 3070 + 1535 * 2);
    expect(line("australia-skilled-regional-491", "official-family-fees", family4)).toBeUndefined();
  });

  it("New Zealand residence fees cover the whole family", () => {
    expect(line("nz-skilled-migrant", "nz-smc-fee", family4)!.original!.amount).toBe(6450);
    expect(line("nz-skilled-migrant", "official-family-fees", family4)).toBeUndefined();
  });

  it("Germany charges children half the national visa fee", () => {
    expect(line("de-eu-blue-card", "de-bluecard-visa", family4)!.original!.amount).toBe(75 * 2 + 37.5 * 2);
  });
});

describe("Cost engine: expenses, funds and target are kept apart", () => {
  it("counts arrival costs once against proof of funds", () => {
    const s = pathwayCostSummary(getPathway("uk-student")!);
    const arrival = s.lines.filter((l) => !l.isHeldFunds && l.phase === "after").reduce((a, l) => a + l.amountNgn, 0);
    expect(arrival).toBeGreaterThan(0);
    expect(s.overlapNgn).toBe(Math.min(arrival, s.proofOfFundsNgn));
    expect(s.targetNgn).toBe(s.expensesNgn + s.proofOfFundsNgn - s.overlapNgn);
  });

  it("asks for tuition rather than inventing it", () => {
    for (const p of pathways.filter((x) => x.category === "study" && x.slug !== "de-vocational-training")) {
      expect(line(p.slug, "est-tuition")).toMatchObject({ unverified: true, amountNgn: 0 });
    }
    expect(line("de-vocational-training", "est-tuition")).toBeUndefined();
  });

  it("drops relocation costs for routes you apply for from inside the country", () => {
    for (const slug of ["canada-pgwp", "uk-graduate", "nz-post-study-work", "canada-express-entry-cec", "australia-temporary-graduate-485"]) {
      expect(line(slug, "var-flights")).toBeUndefined();
      expect(line(slug, "var-settlement")).toBeUndefined();
    }
  });

  it("marks optional and conditional costs", () => {
    expect(line("uk-skilled-worker", "var-contingency")!.necessity).toBe("optional");
    expect(line("uk-family-partner", "est-language-test")!.necessity).toBe("conditional");
    expect(line("uk-skilled-worker", "est-language-test")!.necessity).toBe("mandatory");
  });

  it("scales per-person estimates with the family", () => {
    expect(line("uk-skilled-worker", "var-flights", { partner: true, children: 2 })!.amountNgn).toBe(1_500_000 * 4);
    expect(line("uk-skilled-worker", "est-police", { partner: true, children: 2 })!.amountNgn).toBe(60_000 * 2);
    expect(line("uk-skilled-worker", "var-accommodation", { partner: true, children: 2 })!.amountNgn).toBe(2_000_000);
  });
});

describe("Cost engine: reports use the same figures", () => {
  const profile = (p: Partial<MigrationProfile>): MigrationProfile => ({
    ...emptyProfile(),
    age: 31,
    education: "bachelors",
    occupation: "technology",
    experienceYears: 5,
    languageTest: "ielts",
    languageBand: 7,
    budgetNgn: 20_000_000,
    preferredCountry: "canada",
    objective: "permanent-residence",
    updatedAt: "2026-12-11",
    ...p,
  });

  it("reads the family from the questionnaire", () => {
    expect(householdFromProfile({ dependants: 3, maritalStatus: "married" })).toEqual({ partner: true, children: 2 });
    expect(householdFromProfile({ dependants: 2, maritalStatus: "single" })).toEqual({ partner: false, children: 2 });
    expect(householdFromProfile({ dependants: 0, maritalStatus: "married" })).toEqual({ partner: false, children: 0 });
  });

  it("full report, free report and pathway summary agree for a family of four", () => {
    const pr = profile({ maritalStatus: "married", dependants: 3 });
    const slug = "canada-express-entry-fsw";
    const report = buildPremiumReport({ profile: pr, pathwaySlug: slug, calculator: null, grants: ["bundle"], references: ["r"] });
    const s = pathwayCostSummary(getPathway(slug)!, { household: householdFromProfile(pr) });
    expect(report.budget!.household).toEqual({ partner: true, children: 2 });
    expect(report.budget!.totals).toEqual(s.totals);
    expect(report.budget!.shortfallNgn).toBe(Math.max(0, s.targetNgn - 20_000_000));

    const free = buildFreeReport({ firstName: "Ada", profile: pr });
    const primary = free.costRange.primary!;
    const ps = pathwayCostSummary(pathways.find((p) => p.name === primary.pathwayName)!, { household: householdFromProfile(pr) });
    expect(primary.targetNgn).toBe(ps.targetNgn);
    expect(primary.expensesNgn).toBe(ps.expensesNgn);
    expect(primary.proofOfFundsNgn).toBe(ps.proofOfFundsNgn);
  });

  it("prints the three figures in the PDF", () => {
    const report = buildPremiumReport({
      profile: profile({}),
      pathwaySlug: "uk-student",
      calculator: null,
      grants: ["bundle"],
      references: ["r"],
    });
    const { buffer } = buildReportPdfBuffer(report, { firstName: "Ada", reference: "r" });
    const raw = buffer.toString("latin1");
    const text = [...raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)]
      .map((m) => {
        try {
          return zlib.inflateSync(Buffer.from(m[1], "latin1")).toString("latin1");
        } catch {
          return m[1];
        }
      })
      .join("\n");
    expect(text).toContain("1. Estimated expenses");
    expect(text).toContain("2. Required proof of funds");
    expect(text).toContain("3. Total financial preparation target");
  });
});
