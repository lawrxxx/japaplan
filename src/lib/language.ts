import type { LanguageBand, MigrationProfile } from "./types";

/**
 * Score options per test, mapped to JapaPlan's internal IELTS-equivalent buckets.
 * Comparisons are approximate — official concordance tables (and each immigration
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
    { band: 6, label: "6.0 – 6.5" },
    { band: 7, label: "7.0 – 7.5" },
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
    { band: 5.5, label: "43 – 49" },
    { band: 6, label: "50 – 64" },
    { band: 7, label: "65 – 78" },
    { band: 8, label: "79 or higher" },
  ],
  toefl: [
    { band: 4.5, label: "Below 46" },
    { band: 5.5, label: "46 – 59" },
    { band: 6, label: "60 – 93" },
    { band: 7, label: "94 – 109" },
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
    { band: 6, label: "About IELTS 6.0 – 6.5" },
    { band: 7, label: "About IELTS 7.0 – 7.5" },
    { band: 8, label: "About IELTS 8.0+" },
  ],
};

export const SCORE_HINT: Record<LanguageTest, string> = {
  ielts: "Use your overall band. Immigration routes often require a minimum in every skill too.",
  celpip: "Use your lowest level across listening, reading, writing and speaking. CELPIP is accepted for Canada; check other countries before relying on it.",
  pte: "Use your overall score. Score comparisons with IELTS are approximate. PTE isn't accepted for every route — check the pathway page.",
  toefl: "Use your total score on the 0–120 scale. Comparisons are approximate, and TOEFL isn't accepted for every route — check the pathway page.",
  oet: "Use your lowest grade across the four sub-tests. OET is mainly for healthcare professionals and isn't accepted for every route.",
  other: "Pick the closest IELTS equivalent using the comparison your test provider publishes.",
};

export function languageLabel(p: Pick<MigrationProfile, "languageTest" | "languageBand">): string {
  if (!p.languageTest || p.languageTest === "none" || p.languageBand === 0) return "No test taken yet";
  const opt = SCORE_OPTIONS[p.languageTest]?.find((o) => o.band === p.languageBand);
  return opt ? `${TEST_NAME[p.languageTest]}: ${opt.label}` : "—";
}
