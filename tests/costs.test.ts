import { describe, expect, it } from "vitest";
import { buildCostLines, defaultCalculatorState, officialFeeAmount, totals } from "@/lib/costs";
import { getPathway } from "@/data/pathways";

describe("cost calculator", () => {
  it("multiplies the UK health surcharge by years and people", () => {
    const p = getPathway("uk-skilled-worker")!;
    const ihs = p.fees.find((f) => f.id === "uk-ihs")!;
    expect(officialFeeAmount(ihs, 2, 3)).toBe(ihs.amount * 6);
  });
  it("caps Canadian biometrics for families", () => {
    const p = getPathway("canada-study-permit")!;
    const bio = p.fees.find((f) => f.id === "ca-biometrics")!;
    expect(officialFeeAmount(bio, 4, 1)).toBe(170);
  });
  it("keeps proof of funds out of money spent", () => {
    const p = getPathway("uk-student")!;
    const state = defaultCalculatorState(p);
    const lines = buildCostLines(p, state);
    const t = totals(lines);
    expect(t.held).toBeGreaterThan(0);
    expect(t.grand).toBe(t.spend + t.held - t.overlap);
    expect(lines.every((l) => ["official", "estimate", "variable"].includes(l.kind))).toBe(true);
  });
  it("applies user edits and flags edited official fees", () => {
    const p = getPathway("canada-express-entry-fsw")!;
    const state = { ...defaultCalculatorState(p), overrides: { "est-language-test": 123, "ca-ee-processing": 1 } };
    const lines = buildCostLines(p, state);
    expect(lines.find((l) => l.id === "est-language-test")!.amountNgn).toBe(123);
    const fee = lines.find((l) => l.id === "ca-ee-processing")!;
    expect(fee.amountNgn).toBe(1);
    expect(fee.edited).toBe(true);
    expect(fee.kind).toBe("official");
    const untouched = buildCostLines(p, defaultCalculatorState(p)).find((l) => l.id === "ca-ee-processing")!;
    expect(untouched.edited).toBeUndefined();
  });
});
