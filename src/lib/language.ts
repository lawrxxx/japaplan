import type { LanguageBand, MigrationProfile } from "./types";

/**
 * Score options per test, mapped to JapaPlan's internal IELTS-equivalent buckets.
 * Comparisons are approximate. Official concordance tables (and each immigration
 * authority's own tables) are what count.
 *
 * CELPIP levels match Canadian Language Benchmark (CLB) levels.
 * Internal buckets: 6 ≈ CLB 7, 7 ≈ CLB 8, 8 ≈ CLB 9+ (used by the Canada FSW points estimate).
 */
export type LanguageTest = Exclude<MigrationProfile["languageTest"], "" | "none">;

export interface ScoreOption {
  band: Exclude<LanguageBand, 0>;
  label: string;
}

export const TEST_NAME: Record<LanguageTest, string> = {
  ielts: "IELTS",
  pte: "PTE Academic",
  toefl: "TOEFL iBT",
  celpip: "CELPIP-General",
  oet: "OET",
  other: "Other test",
};

export const SCORE_OPTIONS: Record<LanguageTest, ScoreOption[]> = {
  ielts: [
    { band: 4.5, label: "Below 5.5" },
    { band: 5.5, label: "5.5" },
    { band: 6, label: "6.0 to 6.5" },
    { band: 7, label: "7.0 to 7.5" },
    { band: 8, label: "8.0 or higher" },
  ],
  celpip: [
    { band: 4.5, label: "Level 5 or below" },
    { band: 5.5, label: "Level 6" },
    { band: 6, label: "Level 7" },
    { band: 7, label: "Level 8" },
    { band: 8, label: "Level 9 or higher" },
  ],
  pte: [
    { band: 4.5, label: "Below 43" },
    { band: 5.5, label: "43 to 49" },
    { band: 6, label: "50 to 64" },
    { band: 7, label: "65 to 78" },
    { band: 8, label: "79 or higher" },
  ],
  toefl: [
    { band: 4.5, label: "Below 46" },
    { band: 5.5, label: "46 to 59" },
    { band: 6, label: "60 to 93" },
    { band: 7, label: "94 to 109" },
    { band: 8, label: "110 or higher" },
  ],
  oet: [
    { band: 4.5, label: "Grade D or E" },
    { band: 5.5, label: "Grade C" },
    { band: 6, label: "Grade C+" },
    { band: 7, label: "Grade B" },
    { band: 8, label: "Grade A" },
  ],
  other: [
    { band: 4.5, label: "Below IELTS 5.5 equivalent" },
    { band: 5.5, label: "About IELTS 5.5" },
    { band: 6, label: "About IELTS 6.0 to 6.5" },
    { band: 7, label: "About IELTS 7.0 to 7.5" },
    { band: 8, label: "About IELTS 8.0+" },
  ],
};

export const SCORE_HINT: Record<LanguageTest, string> = {
  ielts: "Use your overall band. Many visa routes also require a minimum score in each skill.",
  celpip: "Use your lowest level across listening, reading, writing and speaking. CELPIP is accepted for Canada. Check other countries before relying on it.",
  pte: "Use your overall score. Comparisons with IELTS are approximate, and PTE is not accepted for every route, so check the pathway page.",
  toefl: "Use your total score out of 120. Comparisons are approximate, and TOEFL is not accepted for every route, so check the pathway page.",
  oet: "Use your lowest grade across the four parts. OET is mainly for healthcare workers and is not accepted for every route.",
  other: "Pick the closest IELTS level using your test provider's comparison table.",
};

export function languageLabel(p: Pick<MigrationProfile, "languageTest" | "languageBand">): string {
  if (!p.languageTest || p.languageTest === "none" || p.languageBand === 0) return "No test taken yet";
  const opt = SCORE_OPTIONS[p.languageTest]?.find((o) => o.band === p.languageBand);
  return opt ? `${TEST_NAME[p.languageTest]}: ${opt.label}` : "Not set";
}
