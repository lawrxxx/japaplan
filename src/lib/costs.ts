import type { CalculatorState, CostLine, ExchangeRates, Fee, Pathway } from "./types";
import { estimateTemplates } from "@/data/estimates";
import { DEFAULT_RATES, toNaira } from "./rates";

export function feeMultiplier(fee: Fee, applicants: number, visaYears: number): number {
  let m = 1;
  if (fee.perPerson) m *= Math.max(1, applicants);
  if (fee.perYear) m *= Math.max(1, visaYears);
  return m;
}

export function officialFeeAmount(fee: Fee, applicants: number, visaYears: number): number {
  // IRCC biometrics: per person, capped for families applying together
  if (fee.id === "ca-biometrics") return Math.min(fee.amount * Math.max(1, applicants), 170);
  return fee.amount * feeMultiplier(fee, applicants, visaYears);
}

export function defaultCalculatorState(pathway: Pathway, applicants = 1): CalculatorState {
  return {
    pathwaySlug: pathway.slug,
    applicants,
    visaYears: pathway.defaultVisaYears || 1,
    rates: { ...DEFAULT_RATES },
    overrides: {},
    includeProofOfFunds: true,
    updatedAt: new Date().toISOString(),
  };
}

export function buildCostLines(pathway: Pathway, state: CalculatorState): CostLine[] {
  const { rates, applicants, visaYears, overrides } = state;
  const lines: CostLine[] = [];

  for (const fee of pathway.fees) {
    const amt = officialFeeAmount(fee, applicants, visaYears);
    const multipliers: string[] = [];
    if (fee.perPerson && applicants > 1) multipliers.push(`× ${applicants} people`);
    if (fee.perYear) multipliers.push(`× ${visaYears} year(s)`);
    const edited = overrides[fee.id];
    const isEdited = typeof edited === "number" && Number.isFinite(edited);
    lines.push({
      id: fee.id,
      label: fee.label,
      category: fee.kind === "official" ? "application" : "assessment",
      kind: "official",
      amountNgn: isEdited ? edited : fee.amountUnverified ? 0 : toNaira(amt, fee.currency, rates),
      edited: isEdited || undefined,
      original: fee.amountUnverified ? undefined : { amount: amt, currency: fee.currency },
      note: [fee.amountUnverified ? "" : multipliers.join(" "), fee.note].filter(Boolean).join(" · ") || undefined,
      status: fee.status,
      sourceUrl: fee.sourceUrl,
      unverified: fee.amountUnverified || undefined,
    });
  }

  const matching = estimateTemplates.filter(
    (t) =>
      (!t.countries || t.countries.includes(pathway.country)) &&
      (!t.categories || t.categories.includes(pathway.category)),
  );
  for (const t of matching) {
    const perPerson = t.category === "flights" || t.category === "medical" || t.category === "police";
    const base = t.defaultNgn * (perPerson ? Math.max(1, applicants) : 1);
    const userValue = overrides[t.id];
    lines.push({
      id: t.id,
      label: t.label,
      category: t.category,
      kind: t.kind,
      amountNgn: typeof userValue === "number" && Number.isFinite(userValue) ? userValue : base,
      note: t.note + (perPerson && applicants > 1 ? ` Default × ${applicants} people.` : ""),
    });
  }

  if (pathway.proofOfFunds && state.includeProofOfFunds) {
    const f = pathway.proofOfFunds;
    const id = "official-proof-of-funds";
    const userValue = overrides[id];
    const isEdited = typeof userValue === "number" && Number.isFinite(userValue);
    lines.push({
      id,
      label: "Proof of funds (money you must show, not spend)",
      category: "funds",
      kind: "official",
      amountNgn: isEdited ? userValue : f.amountUnverified ? 0 : toNaira(f.amount, f.currency, rates),
      edited: isEdited || undefined,
      original: f.amountUnverified ? undefined : { amount: f.amount, currency: f.currency },
      note: f.basis,
      status: f.status,
      sourceUrl: f.sourceUrl,
      isHeldFunds: true,
      unverified: f.amountUnverified || undefined,
    });
  }
  return lines;
}

export interface CostTotals {
  official: number;
  estimates: number;
  variable: number;
  spend: number;
  held: number;
  grand: number;
}

export function totals(lines: CostLine[]): CostTotals {
  const sum = (f: (l: CostLine) => boolean) => lines.filter(f).reduce((s, l) => s + l.amountNgn, 0);
  const official = sum((l) => l.kind === "official" && !l.isHeldFunds);
  const estimates = sum((l) => l.kind === "estimate");
  const variable = sum((l) => l.kind === "variable");
  const held = sum((l) => !!l.isHeldFunds);
  const spend = official + estimates + variable;
  return { official, estimates, variable, spend, held, grand: spend + held };
}

/** Official fees + proof of funds for a quick budget sanity check. Unconfirmed amounts count as 0. */
export function minimumOfficialNgn(pathway: Pathway, rates: ExchangeRates = DEFAULT_RATES, applicants = 1): number {
  const years = pathway.defaultVisaYears || 1;
  let total = 0;
  for (const fee of pathway.fees) if (!fee.amountUnverified) total += toNaira(officialFeeAmount(fee, applicants, years), fee.currency, rates);
  if (pathway.proofOfFunds && !pathway.proofOfFunds.amountUnverified) total += toNaira(pathway.proofOfFunds.amount, pathway.proofOfFunds.currency, rates);
  return total;
}

/** Display groups for the calculator and budget report, in the order a person pays them. */
export const COST_GROUPS: { id: string; title: string; desc: string; categories: CostLine["category"][] }[] = [
  { id: "official", title: "Official visa fees", desc: "Charged by the government, from the official fee tables.", categories: ["application"] },
  { id: "exams", title: "Exams", desc: "Language tests and similar exams, paid to the test provider.", categories: ["exams"] },
  { id: "assessment", title: "Credential and skills assessments", desc: "Paid to assessment bodies or professional regulators.", categories: ["assessment"] },
  { id: "documents", title: "Document processing", desc: "Transcripts, certification, courier, translations, photos.", categories: ["documents"] },
  { id: "checks", title: "Medical and police checks", desc: "Paid to approved clinics and the police.", categories: ["medical", "police"] },
  { id: "flights", title: "Flights", desc: "Depends on season, airline and how early you book.", categories: ["flights"] },
  { id: "accommodation", title: "Accommodation", desc: "Your first weeks or months of housing.", categories: ["accommodation"] },
  { id: "settlement", title: "Settlement", desc: "Living costs while you settle in.", categories: ["settlement"] },
];

export const KIND_LABEL: Record<CostLine["kind"], string> = {
  official: "Official fee",
  estimate: "Your estimate",
  variable: "Variable expense",
};
