import type {
  CalculatorState,
  CostLine,
  CostNecessity,
  ExchangeRates,
  Fee,
  FundsRequirement,
  Household,
  MigrationProfile,
  Pathway,
} from "./types";
import { estimateTemplates, type EstimateTemplate } from "@/data/estimates";
import { getPathway } from "@/data/pathways";
import { DEFAULT_RATES, toNaira } from "./rates";

/*
 * JapaPlan's single cost engine.
 *
 * Every surface (pathway pages, country pages, comparisons, the calculator, free reports,
 * full reports and PDFs) gets its figures from `buildCostLines` / `totals` / `pathwayCostSummary`.
 * Rules it follows:
 *  - Proof of funds is money you hold, never money spent. It is kept out of "estimated expenses".
 *  - Figures that are not confirmed are never shown as NGN 0 or guessed: the line is flagged
 *    `unverified` and every surface shows "requires confirmation".
 *  - Family members are costed from the published rule for each fee or funds table. Where no rule is
 *    published, their share is shown as a separate "requires confirmation" line.
 *  - The total financial preparation target counts arrival costs (first rent, settling-in) only once:
 *    the money you show as proof of funds is the money you live on after arrival.
 */

/* ---------------------------- household ---------------------------- */

/** Builds a household from a head count when no partner/children split is known. */
export function householdFromApplicants(applicants: number, partner?: boolean): Household {
  const n = Math.max(1, Math.floor(applicants || 1));
  const hasPartner = n > 1 && partner !== false;
  return { partner: hasPartner, children: Math.max(0, n - 1 - (hasPartner ? 1 : 0)) };
}

/**
 * Household from the questionnaire. `dependants` counts family members moving with the applicant.
 * A married or partnered applicant's first dependant is treated as the partner; everyone else as children.
 */
export function householdFromProfile(profile: Pick<MigrationProfile, "dependants" | "maritalStatus">): Household {
  const deps = Math.max(0, Math.floor(profile.dependants || 0));
  const partnered = profile.maritalStatus === "married" || profile.maritalStatus === "partner";
  const partner = partnered && deps > 0;
  return { partner, children: Math.max(0, deps - (partner ? 1 : 0)) };
}

export function householdSize(h: Household): number {
  return 1 + (h.partner ? 1 : 0) + Math.max(0, h.children);
}

function resolveHousehold(state: Pick<CalculatorState, "applicants" | "household">): Household {
  if (state.household) {
    const h = { partner: Boolean(state.household.partner), children: Math.max(0, Math.floor(state.household.children || 0)) };
    return h;
  }
  return householdFromApplicants(state.applicants);
}

export function describeHousehold(h: Household): string {
  const parts = ["you"];
  if (h.partner) parts.push("your partner");
  if (h.children > 0) parts.push(`${h.children} child${h.children > 1 ? "ren" : ""}`);
  if (parts.length === 1) return "you only";
  return parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1];
}

/* ----------------------------- fees ----------------------------- */

interface FeeBreakdown {
  /** Total in the fee's currency for everyone whose charge is known. */
  amount: number;
  /** Plain-English working, e.g. "CAD 990 × 2 adults + CAD 270 × 1 child". */
  basis: string;
  /** Family members whose charge for this fee is not confirmed. */
  unconfirmed: ("partner" | "child")[];
}

function memberCharge(fee: Fee, who: "partner" | "child"): number | null {
  if (fee.coversFamily) return 0;
  const explicit = who === "partner" ? fee.partnerAmount : fee.childAmount;
  if (explicit !== undefined) return explicit;
  if (fee.perPerson) return fee.amount;
  return null;
}

export function feeBreakdown(fee: Fee, household: Household, visaYears: number): FeeBreakdown {
  const years = fee.perYear ? Math.max(1, visaYears) : 1;
  const cur = fee.currency;
  const unconfirmed: ("partner" | "child")[] = [];
  const parts: string[] = [`${cur} ${fmt(fee.amount)} (you)`];
  let perYearTotal = fee.amount;
  if (household.partner) {
    const c = memberCharge(fee, "partner");
    if (c === null) unconfirmed.push("partner");
    else {
      perYearTotal += c;
      if (c > 0) parts.push(`${cur} ${fmt(c)} (partner)`);
    }
  }
  if (household.children > 0) {
    const c = memberCharge(fee, "child");
    if (c === null) unconfirmed.push("child");
    else {
      perYearTotal += c * household.children;
      if (c > 0) parts.push(`${cur} ${fmt(c)} × ${household.children} (child${household.children > 1 ? "ren" : ""})`);
    }
  }
  let amount = perYearTotal * years;
  let basis = parts.join(" + ") + (years > 1 ? ` × ${years} years` : "");
  if (fee.familyCap != null && amount > fee.familyCap) {
    amount = fee.familyCap;
    basis += ` = capped at ${cur} ${fmt(fee.familyCap)} for a family applying together`;
  }
  if (fee.coversFamily && householdSize(household) > 1) basis += " · one fee covers the family";
  return { amount, basis, unconfirmed };
}

/** Back-compatible helper: fee total for `applicants` people (partner first, then children). */
export function officialFeeAmount(fee: Fee, applicants: number, visaYears: number): number {
  return feeBreakdown(fee, householdFromApplicants(applicants), visaYears).amount;
}

/** Back-compatible helper kept for callers that only need the multiplier of a per-person fee. */
export function feeMultiplier(fee: Fee, applicants: number, visaYears: number): number {
  let m = 1;
  if (fee.perPerson) m *= Math.max(1, applicants);
  if (fee.perYear) m *= Math.max(1, visaYears);
  return m;
}

/* -------------------------- proof of funds -------------------------- */

interface FundsBreakdown {
  amount: number;
  basis: string;
  /** true when family members are moving but no official family amount is published. */
  familyUnconfirmed: boolean;
}

export function fundsBreakdown(f: FundsRequirement, household: Household): FundsBreakdown {
  const size = householdSize(household);
  const cur = f.currency;
  if (f.familyTable?.length) {
    const table = f.familyTable;
    if (size <= table.length) return { amount: table[size - 1], basis: `Official amount for a family of ${size}`, familyUnconfirmed: false };
    if (f.familyTableExtra != null) {
      const extra = (size - table.length) * f.familyTableExtra;
      return {
        amount: table[table.length - 1] + extra,
        basis: `Official amount for ${table.length} people + ${cur} ${fmt(f.familyTableExtra)} for each extra person`,
        familyUnconfirmed: false,
      };
    }
    return { amount: table[table.length - 1], basis: `Official amount for ${table.length} people`, familyUnconfirmed: true };
  }
  let amount = f.amount;
  const parts = [`${cur} ${fmt(f.amount)} (you)`];
  let familyUnconfirmed = false;
  if (size > 1) {
    if (f.perPartner != null || f.perChild != null || f.perFirstChild != null) {
      if (household.partner) {
        if (f.perPartner != null) {
          amount += f.perPartner;
          parts.push(`${cur} ${fmt(f.perPartner)} (partner)`);
        } else familyUnconfirmed = true;
      }
      for (let i = 0; i < household.children; i++) {
        const c = i === 0 && f.perFirstChild != null ? f.perFirstChild : f.perChild;
        if (c == null) {
          familyUnconfirmed = true;
          continue;
        }
        amount += c;
        parts.push(`${cur} ${fmt(c)} (child ${i + 1})`);
      }
    } else if (f.perAdditionalPerson != null) {
      amount += f.perAdditionalPerson * (size - 1);
      parts.push(`${cur} ${fmt(f.perAdditionalPerson)} × ${size - 1} (family)`);
    } else familyUnconfirmed = true;
  }
  return { amount, basis: parts.join(" + "), familyUnconfirmed };
}

/* ---------------------------- estimates ---------------------------- */

function templateApplies(t: EstimateTemplate, pathway: Pathway): boolean {
  if (t.countries && !t.countries.includes(pathway.country)) return false;
  if (t.categories && !t.categories.includes(pathway.category)) return false;
  if (t.excludeSlugs?.includes(pathway.slug)) return false;
  if (pathway.excludeEstimates?.ids.includes(t.id)) return false;
  return true;
}

function templateNecessity(t: EstimateTemplate, pathway: Pathway): CostNecessity {
  return t.necessityByCountry?.[pathway.country] ?? t.necessityByCategory?.[pathway.category] ?? t.necessity ?? "mandatory";
}

function templateUnits(t: EstimateTemplate, h: Household): { units: number; label: string } {
  const adults = 1 + (h.partner ? 1 : 0);
  switch (t.scale) {
    case "main":
      return { units: 1, label: "main applicant" };
    case "adult":
      return { units: adults, label: adults > 1 ? `${adults} adults` : "1 adult" };
    case "person": {
      const n = householdSize(h);
      return { units: n, label: n > 1 ? `${n} people` : "1 person" };
    }
    default:
      return { units: 1, label: "whole household" };
  }
}

/* ---------------------------- cost lines ---------------------------- */

export function defaultCalculatorState(pathway: Pathway, applicants = 1, household?: Household): CalculatorState {
  const h = household ?? householdFromApplicants(applicants);
  return {
    pathwaySlug: pathway.slug,
    applicants: householdSize(h),
    household: h,
    visaYears: pathway.defaultVisaYears || 1,
    rates: { ...DEFAULT_RATES },
    overrides: {},
    includeProofOfFunds: true,
    updatedAt: new Date().toISOString(),
  };
}

function edit(overrides: Record<string, number>, id: string): number | undefined {
  const v = overrides[id];
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined;
}

const MEMBER_WORDS = { partner: "your partner", child: "your children" } as const;

export function buildCostLines(pathway: Pathway, state: CalculatorState): CostLine[] {
  const { rates, overrides } = state;
  const visaYears = Math.max(1, state.visaYears || 1);
  const h = resolveHousehold(state);
  const lines: CostLine[] = [];
  const familyFeeGaps = new Map<string, Set<"partner" | "child">>();

  for (const fee of pathway.fees) {
    const b = feeBreakdown(fee, h, visaYears);
    const userValue = edit(overrides, fee.id);
    const isEdited = userValue !== undefined;
    if (b.unconfirmed.length) familyFeeGaps.set(fee.label, new Set(b.unconfirmed));
    lines.push({
      id: fee.id,
      label: fee.label,
      category: "application",
      kind: "official",
      necessity: fee.necessity ?? "mandatory",
      condition: fee.condition,
      phase: "before",
      amountNgn: isEdited ? userValue : fee.amountUnverified ? 0 : toNaira(b.amount, fee.currency, rates),
      edited: isEdited || undefined,
      original: fee.amountUnverified ? undefined : { amount: b.amount, currency: fee.currency },
      basis: fee.amountUnverified ? "Current amount not confirmed. Check the official fee page." : b.basis,
      note: fee.note,
      status: fee.status,
      sourceUrl: fee.sourceUrl,
      unverified: fee.amountUnverified || undefined,
    });
  }

  if (familyFeeGaps.size) {
    const id = "official-family-fees";
    const userValue = edit(overrides, id);
    const who = new Set<"partner" | "child">();
    familyFeeGaps.forEach((s) => s.forEach((w) => who.add(w)));
    const whoText = [...who].map((w) => MEMBER_WORDS[w]).join(" and ");
    lines.push({
      id,
      label: `Government fees for ${whoText}`,
      category: "application",
      kind: "official",
      necessity: "mandatory",
      phase: "before",
      amountNgn: userValue ?? 0,
      edited: userValue !== undefined || undefined,
      basis: `Family members usually pay their own charges for: ${[...familyFeeGaps.keys()].join("; ")}. We have not confirmed these amounts, so they are not in the total yet.`,
      note: "Check the official fee page and enter the total for your family.",
      status: "needs-verification",
      sourceUrl: pathway.fees[0]?.sourceUrl,
      unverified: true,
    });
  }

  for (const t of estimateTemplates.filter((x) => templateApplies(x, pathway))) {
    const u = templateUnits(t, h);
    const base = t.requiresConfirmation ? 0 : t.defaultNgn * u.units;
    const userValue = edit(overrides, t.id);
    lines.push({
      id: t.id,
      label: t.label,
      category: t.category,
      kind: t.kind,
      necessity: templateNecessity(t, pathway),
      condition: t.condition,
      phase: t.phase,
      amountNgn: userValue ?? base,
      edited: userValue !== undefined || undefined,
      basis: t.requiresConfirmation
        ? "No standard figure. Enter your own amount."
        : u.units > 1
          ? `JapaPlan planning figure ₦${fmt(t.defaultNgn)} × ${u.label}`
          : `JapaPlan planning figure for the ${u.label}`,
      note: t.note,
      unverified: t.requiresConfirmation || undefined,
    });
  }

  if (pathway.proofOfFunds && state.includeProofOfFunds) {
    const f = pathway.proofOfFunds;
    const b = fundsBreakdown(f, h);
    const id = "official-proof-of-funds";
    const userValue = edit(overrides, id);
    lines.push({
      id,
      label: "Money you need to show to support yourself when you arrive",
      category: "funds",
      kind: "official",
      necessity: f.exemption ? "conditional" : "mandatory",
      condition: f.exemption,
      phase: "after",
      amountNgn: userValue ?? (f.amountUnverified ? 0 : toNaira(b.amount, f.currency, rates)),
      edited: userValue !== undefined || undefined,
      original: f.amountUnverified ? undefined : { amount: b.amount, currency: f.currency },
      basis: f.amountUnverified ? "Current amount not confirmed. Check the official page." : b.basis,
      note: f.basis,
      status: f.status,
      sourceUrl: f.sourceUrl,
      isHeldFunds: true,
      unverified: f.amountUnverified || undefined,
    });
    if (b.familyUnconfirmed && !f.amountUnverified) {
      const fid = "official-proof-of-funds-family";
      const fv = edit(overrides, fid);
      lines.push({
        id: fid,
        label: "Extra money to show for your family members",
        category: "funds",
        kind: "official",
        necessity: f.exemption ? "conditional" : "mandatory",
        phase: "after",
        amountNgn: fv ?? 0,
        edited: fv !== undefined || undefined,
        basis: "The extra amount for family members is not confirmed, so it is not in the total yet.",
        note: "Check the official page for the amount for each partner or child.",
        status: f.status,
        sourceUrl: f.sourceUrl,
        isHeldFunds: true,
        unverified: true,
      });
    }
  }
  return lines;
}

/* ------------------------------ totals ------------------------------ */

export interface CostTotals {
  /** Government fees (excluding proof of funds). */
  official: number;
  estimates: number;
  variable: number;
  /** Estimated expenses: everything you pay, excluding proof of funds. */
  spend: number;
  /** Required proof of funds (money you hold, not spend). */
  held: number;
  /** Arrival costs that the proof of funds also pays for, so they are not counted twice. */
  overlap: number;
  /** Total financial preparation target = spend + held − overlap. */
  target: number;
  /** Same as `target` (kept for older callers). */
  grand: number;
  mandatory: number;
  conditional: number;
  optional: number;
  beforeArrival: number;
  afterArrival: number;
  /** Lines whose amount still needs confirming (not included in the totals). */
  unconfirmedCount: number;
}

export function totals(lines: CostLine[]): CostTotals {
  const sum = (f: (l: CostLine) => boolean) => lines.filter(f).reduce((s, l) => s + (Number.isFinite(l.amountNgn) ? l.amountNgn : 0), 0);
  const spendLine = (l: CostLine) => !l.isHeldFunds;
  const official = sum((l) => spendLine(l) && l.kind === "official");
  const estimates = sum((l) => spendLine(l) && l.kind === "estimate");
  const variable = sum((l) => spendLine(l) && l.kind === "variable");
  const held = sum((l) => !!l.isHeldFunds);
  const spend = official + estimates + variable;
  const afterArrival = sum((l) => spendLine(l) && l.phase === "after");
  const overlap = Math.min(held, afterArrival);
  const target = spend + held - overlap;
  return {
    official,
    estimates,
    variable,
    spend,
    held,
    overlap,
    target,
    grand: target,
    mandatory: sum((l) => spendLine(l) && (l.necessity ?? "mandatory") === "mandatory"),
    conditional: sum((l) => spendLine(l) && l.necessity === "conditional"),
    optional: sum((l) => spendLine(l) && l.necessity === "optional"),
    beforeArrival: spend - afterArrival,
    afterArrival,
    unconfirmedCount: lines.filter((l) => l.unverified && !l.edited).length,
  };
}

/** Fills fields that reports saved before this engine existed do not have. */
export function normaliseTotals(t: Partial<CostTotals> & { spend: number; held: number; grand: number }): CostTotals {
  const overlap = t.overlap ?? Math.max(0, t.spend + t.held - t.grand);
  return {
    official: t.official ?? 0,
    estimates: t.estimates ?? 0,
    variable: t.variable ?? 0,
    spend: t.spend,
    held: t.held,
    overlap,
    target: t.target ?? t.grand,
    grand: t.grand,
    mandatory: t.mandatory ?? t.spend,
    conditional: t.conditional ?? 0,
    optional: t.optional ?? 0,
    beforeArrival: t.beforeArrival ?? t.spend,
    afterArrival: t.afterArrival ?? 0,
    unconfirmedCount: t.unconfirmedCount ?? 0,
  };
}

function fmt(n: number): string {
  return n.toLocaleString("en-NG", { maximumFractionDigits: 2 });
}

/**
 * Recomputes a saved calculation with the current engine so saved figures never drift from what the
 * calculator shows. Falls back to the stored figures if the pathway no longer exists.
 */
export function savedCalculationTarget(c: { pathwaySlug: string; state: CalculatorState; totalNgn: number; heldNgn: number }): number {
  const p = getPathway(c.pathwaySlug);
  if (!p) return c.totalNgn + c.heldNgn;
  return totals(buildCostLines(p, c.state)).target;
}

export function roundTo50k(n: number): number {
  return Math.max(0, Math.round(n / 50_000) * 50_000);
}

/**
 * Government fees + required proof of funds for a quick budget check (no relocation estimates).
 * Uses the same engine as every other surface. Unconfirmed amounts count as 0 and are flagged elsewhere.
 */
export function minimumOfficialNgn(
  pathway: Pathway,
  rates: ExchangeRates = DEFAULT_RATES,
  applicants = 1,
  household?: Household,
): number {
  const s = pathwayCostSummary(pathway, { rates, applicants, household });
  return s.officialFeesNgn + s.proofOfFundsNgn;
}

export type FundsStatus = "known" | "none" | "unconfirmed";

/** Whether a pathway has a proof-of-funds rule, and whether its amount is confirmed. */
export function fundsStatus(pathway: Pathway): FundsStatus {
  if (!pathway.proofOfFunds) return "none";
  return pathway.proofOfFunds.amountUnverified ? "unconfirmed" : "known";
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
  /** Figure 1: estimated expenses (money spent). Same as spendTotalNgn. */
  expensesNgn: number;
  /** Arrival costs covered by the proof of funds (counted once). */
  overlapNgn: number;
  /** Figure 3: total financial preparation target. Same as grandTotalNgn. */
  targetNgn: number;
  /** Number of items still needing confirmation (not in the totals). */
  unconfirmedCount: number;
  fundsStatus: FundsStatus;
  household: Household;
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
    household?: Household;
  } = {},
): PathwayCostSummary {
  const household = opts.household ?? householdFromApplicants(opts.applicants ?? 1);
  const applicants = householdSize(household);
  const visaYears = Math.max(1, opts.visaYears ?? pathway.defaultVisaYears ?? 1);
  const rates = opts.rates ?? DEFAULT_RATES;
  const state: CalculatorState = {
    pathwaySlug: pathway.slug,
    applicants,
    visaYears,
    rates,
    overrides: opts.overrides ?? {},
    includeProofOfFunds: opts.includeProofOfFunds ?? true,
    household,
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
    expensesNgn: t.spend,
    overlapNgn: t.overlap,
    targetNgn: t.target,
    unconfirmedCount: t.unconfirmedCount,
    fundsStatus: fundsStatus(pathway),
    household,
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
  { id: "tuition", title: "Tuition", desc: "School fees set by your institution (study routes only).", categories: ["tuition"] },
  { id: "exams", title: "Language tests", desc: "English or German tests paid to the exam centre.", categories: ["exams"] },
  { id: "assessment", title: "Degree and professional recognition fees", desc: "Fees paid to qualification assessors or professional regulators.", categories: ["assessment"] },
  { id: "documents", title: "Documents, verification and translation", desc: "Transcripts, notarisation, courier, translations and photos.", categories: ["documents"] },
  { id: "checks", title: "Medical, TB, insurance and police checks", desc: "Paid to approved panel clinics, insurers and the police.", categories: ["medical", "police"] },
  { id: "flights", title: "Flights", desc: "Depends on the airline, season and how early you book.", categories: ["flights"] },
  { id: "accommodation", title: "Accommodation deposits and first stay", desc: "Your first few weeks or first month of housing.", categories: ["accommodation"] },
  { id: "settlement", title: "Post-arrival registration and initial living costs", desc: "Food, transport, phone, SIM and essentials until you start earning.", categories: ["settlement"] },
  { id: "contingency", title: "Contingency buffer (optional reserve)", desc: "Buffer for exchange-rate shifts or unexpected application expenses.", categories: ["contingency"] },
];

export const NECESSITY_LABEL: Record<CostNecessity, string> = {
  mandatory: "Required",
  conditional: "Depends on your situation",
  optional: "Optional",
};

export const UNCONFIRMED_TEXT = "Requires confirmation";

/** Plain-English definitions shared by every surface that shows the three headline figures. */
export const FIGURE_EXPLAINERS = {
  expenses: "Money you will actually spend: government fees, tests, checks, travel and your first weeks after arrival.",
  funds: "Money you must show in your bank account. It stays yours and is not a fee.",
  target: "How much you should have ready in total. Your first weeks' living costs come out of the money you show, so they are only counted once.",
} as const;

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
  if (line.unverified && !line.edited) return line.kind === "official" ? "Confirm on official site" : UNCONFIRMED_TEXT;
  return formatNairaFn(line.amountNgn);
}


export interface SavingsPlan {
  remainingNgn: number;
  months: number;
  monthlyNgn: number;
}

/** Monthly saving needed to reach `targetNgn` within `months` (minimum 1), starting from `savedNgn`. */
export function savingsPlan(targetNgn: number, savedNgn: number, months: number): SavingsPlan {
  const m = Math.max(1, Math.round(months || 0));
  const remainingNgn = Math.max(0, Math.round(targetNgn - Math.max(0, savedNgn || 0)));
  return { remainingNgn, months: m, monthlyNgn: Math.ceil(remainingNgn / m) };
}
