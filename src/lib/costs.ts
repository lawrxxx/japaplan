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
    const scaledFunds =
      f.amountUnverified ? 0 : f.amount + (f.perAdditionalPerson && applicants > 1 ? f.perAdditionalPerson * (applicants - 1) : 0);
    lines.push({
      id,
      label: "Money you need to show to support yourself when you arrive",
      category: "funds",
      kind: "official",
      amountNgn: isEdited ? userValue : f.amountUnverified ? 0 : toNaira(scaledFunds, f.currency, rates),
      edited: isEdited || undefined,
      original: f.amountUnverified ? undefined : { amount: scaledFunds, currency: f.currency },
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

export function roundTo50k(n: number): number {
  return Math.max(0, Math.round(n / 50_000) * 50_000);
}

/** Official fees + required living funds for a quick budget check. Amounts that vary by applicant count as 0 until entered. */
export function minimumOfficialNgn(pathway: Pathway, rates: ExchangeRates = DEFAULT_RATES, applicants = 1): number {
  const years = pathway.defaultVisaYears || 1;
  let total = 0;
  for (const fee of pathway.fees) if (!fee.amountUnverified) total += toNaira(officialFeeAmount(fee, applicants, years), fee.currency, rates);
  if (pathway.proofOfFunds && !pathway.proofOfFunds.amountUnverified) {
    const scaled =
      pathway.proofOfFunds.amount +
      (pathway.proofOfFunds.perAdditionalPerson && applicants > 1
        ? pathway.proofOfFunds.perAdditionalPerson * (applicants - 1)
        : 0);
    total += toNaira(scaled, pathway.proofOfFunds.currency, rates);
  }
  return total;
}

export interface PathwayCostSummary {
  officialFeesNgn: number;
  proofOfFundsNgn: number;
  relocationEstimatesNgn: number;
  officialPlusFundsNgn: number;
  spendTotalNgn: number;
  grandTotalNgn: number;
  rangeLowNgn: number;
  rangeHighNgn: number;
  hasUnverifiedOfficialFees: boolean;
  hasUnverifiedProofOfFunds: boolean;
  hasProofOfFunds: boolean;
  applicants: number;
  visaYears: number;
  ratesDate: string;
  totals: CostTotals;
  lines: CostLine[];
}

/**
 * Single authoritative cost summary used across pathway cards, detail pages,
 * comparisons, plans, calculators, free reports and full reports so every surface
 * shows consistent, reconciled numbers.
 */
export function pathwayCostSummary(
  pathway: Pathway,
  opts: {
    applicants?: number;
    visaYears?: number;
    rates?: ExchangeRates;
    overrides?: Record<string, number>;
    includeProofOfFunds?: boolean;
  } = {},
): PathwayCostSummary {
  const applicants = Math.max(1, opts.applicants ?? 1);
  const visaYears = Math.max(1, opts.visaYears ?? pathway.defaultVisaYears ?? 1);
  const rates = opts.rates ?? DEFAULT_RATES;
  const state: CalculatorState = {
    pathwaySlug: pathway.slug,
    applicants,
    visaYears,
    rates,
    overrides: opts.overrides ?? {},
    includeProofOfFunds: opts.includeProofOfFunds ?? true,
    updatedAt: rates.updatedAt,
  };
  const lines = buildCostLines(pathway, state);
  const t = totals(lines);
  const hasUnverifiedOfficialFees = pathway.fees.some((f) => f.amountUnverified);
  const hasUnverifiedProofOfFunds = Boolean(pathway.proofOfFunds?.amountUnverified);
  const hasProofOfFunds = Boolean(pathway.proofOfFunds && !pathway.proofOfFunds.amountUnverified && t.held > 0);
  return {
    officialFeesNgn: t.official,
    proofOfFundsNgn: t.held,
    relocationEstimatesNgn: t.estimates + t.variable,
    officialPlusFundsNgn: t.official + t.held,
    spendTotalNgn: t.spend,
    grandTotalNgn: t.grand,
    rangeLowNgn: t.grand > 0 ? roundTo50k(t.grand * 0.9) : 0,
    rangeHighNgn: t.grand > 0 ? roundTo50k(t.grand * 1.15) : 0,
    hasUnverifiedOfficialFees,
    hasUnverifiedProofOfFunds,
    hasProofOfFunds,
    applicants,
    visaYears,
    ratesDate: rates.updatedAt,
    totals: t,
    lines,
  };
}

export interface BudgetGapSummary {
  hasBudget: boolean;
  coversGrandTotal: boolean;
  coversSpendTotal: boolean;
  shortfallGrandNgn: number;
  shortfallSpendNgn: number;
}

export function evaluateBudgetGap(
  budgetNgn: number | null | undefined,
  summary: Pick<PathwayCostSummary, "spendTotalNgn" | "grandTotalNgn">,
): BudgetGapSummary {
  if (budgetNgn == null || !Number.isFinite(budgetNgn) || budgetNgn <= 0) {
    return {
      hasBudget: false,
      coversGrandTotal: false,
      coversSpendTotal: false,
      shortfallGrandNgn: summary.grandTotalNgn,
      shortfallSpendNgn: summary.spendTotalNgn,
    };
  }
  return {
    hasBudget: true,
    coversGrandTotal: budgetNgn >= summary.grandTotalNgn,
    coversSpendTotal: budgetNgn >= summary.spendTotalNgn,
    shortfallGrandNgn: Math.max(0, summary.grandTotalNgn - budgetNgn),
    shortfallSpendNgn: Math.max(0, summary.spendTotalNgn - budgetNgn),
  };
}

/** Display groups for the calculator and budget report, in the order a person pays them. */
export const COST_GROUPS: { id: string; title: string; desc: string; categories: CostLine["category"][] }[] = [
  { id: "official", title: "Government visa fees", desc: "Fees paid directly to the immigration authority.", categories: ["application"] },
  { id: "exams", title: "Language tests", desc: "English or German tests paid to the exam centre.", categories: ["exams"] },
  { id: "assessment", title: "Degree and professional recognition fees", desc: "Fees paid to qualification assessors or professional regulators.", categories: ["assessment"] },
  { id: "documents", title: "Documents, verification and translation", desc: "Transcripts, notarisation, courier, translations and photos.", categories: ["documents"] },
  { id: "checks", title: "Medical, TB, insurance and police checks", desc: "Paid to approved panel clinics, insurers and the police.", categories: ["medical", "police"] },
  { id: "flights", title: "Flights", desc: "Depends on the airline, season and how early you book.", categories: ["flights"] },
  { id: "accommodation", title: "Accommodation deposits and first stay", desc: "Your first few weeks or first month of housing.", categories: ["accommodation"] },
  { id: "settlement", title: "Post-arrival registration and initial living costs", desc: "Food, transport, phone, SIM and essentials until you start earning.", categories: ["settlement"] },
  { id: "contingency", title: "Contingency buffer (optional reserve)", desc: "Buffer for exchange-rate shifts or unexpected application expenses.", categories: ["contingency"] },
];

export const KIND_LABEL: Record<CostLine["kind"], string> = {
  official: "Government fee",
  estimate: "Estimated cost",
  variable: "Variable / optional cost",
};

/**
 * Formats a cost line amount while ensuring unverified/missing official figures
 * are NEVER presented as NGN 0.
 */
export function formatCostLineAmount(line: CostLine, formatNairaFn: (n: number) => string): string {
  if (line.unverified && !line.edited) return "Confirm on official site";
  return formatNairaFn(line.amountNgn);
}

