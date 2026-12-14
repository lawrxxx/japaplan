import { describe, expect, it } from "vitest";
import { savingsPlan } from "@/lib/costs";

describe("savingsPlan", () => {
  it("splits the remaining amount over the months, rounding up", () => {
    expect(savingsPlan(10_000_000, 4_000_000, 7)).toEqual({ remainingNgn: 6_000_000, months: 7, monthlyNgn: 857_143 });
  });
  it("is zero when savings cover the target", () => {
    expect(savingsPlan(1_000_000, 2_000_000, 6).monthlyNgn).toBe(0);
  });
  it("guards bad input", () => {
    expect(savingsPlan(1_200_000, NaN, 0)).toEqual({ remainingNgn: 1_200_000, months: 1, monthlyNgn: 1_200_000 });
    expect(savingsPlan(1_200_000, -5, 12).monthlyNgn).toBe(100_000);
  });
});
