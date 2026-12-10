/**
 * Core domain types for JapaPlan.
 * These shapes are shared between the browser (local-first storage) and the
 * server (payment verification + premium report generation), so a future cloud
 * database can persist exactly the same records.
 */

export type CountrySlug = "canada" | "united-kingdom" | "australia";
export type ForeignCurrency = "CAD" | "GBP" | "AUD";

/** "verified" is only used once a person has re-checked the figure against the official page on `verifiedOn`. */
export type InfoStatus = "verified" | "needs-verification";

export type MigrationObjective = "study" | "work" | "permanent-residence" | "healthcare-career" | "family";
export type PathwayCategory = "study" | "work" | "skilled-pr" | "healthcare";

export type EducationLevel = "secondary" | "diploma" | "bachelors" | "masters" | "doctorate";
export type MaritalStatus = "single" | "married" | "partner" | "divorced" | "widowed";
export type OccupationGroup =
  | "nursing-midwifery"
  | "medical-doctor"
  | "allied-health"
  | "technology"
  | "engineering"
  | "finance-business"
  | "education"
  | "skilled-trades"
  | "student"
  | "other";

/** IELTS-equivalent overall band bucket. 0 = no test taken yet. */
export type LanguageBand = 0 | 4.5 | 5.5 | 6 | 7 | 8;

export interface SourceLink {
  label: string;
  url: string;
}

export interface Fee {
  id: string;
  label: string;
  amount: number;
  currency: ForeignCurrency;
  /** e.g. "per person", "per year of visa" */
  per?: string;
  /** official = charged by the government; third-party = test centres, assessors, clinics */
  kind: "official" | "third-party";
  /** Multiply by number of years of the visa (e.g. UK immigration health surcharge) */
  perYear?: boolean;
  /** Multiply by number of people applying */
  perPerson?: boolean;
  note?: string;
  status: InfoStatus;
  sourceUrl: string;
}

export interface FundsRequirement {
  amount: number;
  currency: ForeignCurrency;
  basis: string;
  /** Additional amount per extra family member, if the official rule publishes one */
  perAdditionalPerson?: number;
  status: InfoStatus;
  sourceUrl: string;
}

export interface EligibilityRules {
  minAge?: number;
  /** Upper age limit published by the government (not a points-based soft limit). */
  maxAge?: number;
  minEducation?: EducationLevel;
  minExperienceYears?: number;
  /** IELTS-equivalent minimum overall band; 0 = no government minimum (institution sets it) */
  minLanguageBand: number;
  languageNote: string;
  requiresJobOffer?: boolean;
  requiresAdmission?: boolean;
  /** Occupations this pathway is built for. Empty/undefined = any eligible occupation. */
  occupations?: OccupationGroup[];
  pointsTest?: "canada-fsw" | "australia-skilled";
}

export interface Pathway {
  slug: string;
  country: CountrySlug;
  name: string;
  shortName: string;
  category: PathwayCategory;
  objectives: MigrationObjective[];
  summary: string;
  description: string;
  eligibility: string[];
  documents: string[];
  language: string;
  financial: string;
  dependants: string;
  steps: { stage: RoadmapStageId; title: string; detail?: string }[];
  fees: Fee[];
  proofOfFunds?: FundsRequirement;
  /** Typical visa length in years used for per-year charges (user can change it in the calculator). */
  defaultVisaYears: number;
  /** JapaPlan planning estimate of total preparation time, NOT an official processing time. */
  planningMonths: [number, number];
  sources: SourceLink[];
  status: InfoStatus;
  verifiedOn: string | null;
  rules: EligibilityRules;
}

export interface Country {
  slug: CountrySlug;
  name: string;
  code: string;
  currency: ForeignCurrency;
  overview: string;
  highlights: string[];
  officialSite: SourceLink;
  sources: SourceLink[];
  status: InfoStatus;
  verifiedOn: string | null;
}

export type RoadmapStageId =
  | "research"
  | "exams"
  | "documents"
  | "application-prep"
  | "submission"
  | "pre-departure"
  | "settlement";

/* ---------------- user data (local-first) ---------------- */

export interface MigrationProfile {
  fullName?: string;
  age: number | null;
  nationality: string;
  residence: string;
  education: EducationLevel | "";
  occupation: OccupationGroup | "";
  occupationTitle?: string;
  experienceYears: number | null;
  maritalStatus: MaritalStatus | "";
  dependants: number;
  languageTest: "ielts" | "pte" | "toefl" | "celpip" | "oet" | "other" | "none" | "";
  languageBand: LanguageBand;
  budgetNgn: number | null;
  preferredCountry: CountrySlug | "";
  objective: MigrationObjective | "";
  hasJobOffer: "yes" | "no" | "";
  hasAdmission: "yes" | "no" | "";
  targetMonths: number;
  updatedAt: string;
}

export type MatchLevel = "strong" | "possible" | "needs-work" | "not-yet";
export type CheckOutcome = "met" | "partial" | "not-met" | "unknown";

export interface EligibilityCheck {
  factor: string;
  outcome: CheckOutcome;
  detail: string;
}

export interface PathwayAssessment {
  pathwaySlug: string;
  level: MatchLevel;
  score: number;
  checks: EligibilityCheck[];
}

export interface ExchangeRates {
  CAD: number;
  GBP: number;
  AUD: number;
  updatedAt: string;
}

export interface CostLine {
  id: string;
  label: string;
  category:
    | "exams"
    | "assessment"
    | "application"
    | "documents"
    | "medical"
    | "police"
    | "flights"
    | "accommodation"
    | "settlement"
    | "funds";
  kind: "official" | "estimate" | "variable";
  amountNgn: number;
  /** true when the user replaced the default amount */
  edited?: boolean;
  original?: { amount: number; currency: ForeignCurrency };
  note?: string;
  status?: InfoStatus;
  sourceUrl?: string;
  /** proof of funds is money you must hold, not spend */
  isHeldFunds?: boolean;
}

export interface CalculatorState {
  pathwaySlug: string;
  applicants: number;
  visaYears: number;
  rates: ExchangeRates;
  /** user-entered overrides by line id (naira) */
  overrides: Record<string, number>;
  includeProofOfFunds: boolean;
  updatedAt: string;
}

export type DocumentStatus = "not-started" | "in-progress" | "ready";

export type ProductId = "eligibility_report" | "budget_report" | "roadmap" | "bundle";

export interface PurchaseReceipt {
  reference: string;
  productId: ProductId;
  amountKobo: number;
  currency: "NGN";
  paidAt: string;
  verifiedAt: string;
  email?: string;
  /** products this purchase grants (bundle grants all) */
  grants: ProductId[];
}

export interface PendingPayment {
  reference: string;
  productId: ProductId;
  createdAt: string;
  email: string;
  /** Payment method id the buyer picked (see src/data/payment-methods.ts). */
  method?: string;
  amountNgn?: number;
  /** Details Paystack returned for an in-app bank transfer (one-time account, not sensitive). */
  transfer?: { accountNumber: string; accountName?: string; bankName: string; expiresAt?: string; displayText?: string };
  /** Code Paystack returned for an in-app USSD payment. */
  ussd?: { code: string; displayText?: string };
}
