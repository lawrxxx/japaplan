/**
 * Core domain types for JapaPlan.
 * These shapes are shared between the browser (local-first storage) and the
 * server (payment verification + premium report generation), so a future cloud
 * database can persist exactly the same records.
 */

export type CountrySlug = "canada" | "united-kingdom" | "australia" | "new-zealand" | "germany";
export type ForeignCurrency = "CAD" | "GBP" | "AUD" | "NZD" | "EUR";

/** "verified" is only used once a person has re-checked the figure against the official page on `verifiedOn`. */
export type InfoStatus = "verified" | "needs-verification";

export type MigrationObjective = "study" | "work" | "permanent-residence" | "healthcare-career" | "family";
export type PathwayCategory = "study" | "work" | "skilled-pr" | "healthcare";

export type CurrentEducationLevel =
  | "secondary"
  | "ond"
  | "nce"
  | "hnd"
  | "bachelors"
  | "mbbs"
  | "bds"
  | "pgd"
  | "masters"
  | "doctorate";

/**
 * Preserved legacy values from earlier combined dropdown options so existing user records
 * are never silently converted into a different qualification without clarification.
 */
export type LegacyEducationLevel = "diploma" | "bachelors_or_hnd_legacy";

export type EducationLevel = CurrentEducationLevel | LegacyEducationLevel;

export type ProfessionalField =
  | "medicine"
  | "dentistry"
  | "nursing"
  | "physiotherapy"
  | "pharmacy"
  | "medical-laboratory-science"
  | "radiography"
  | "engineering"
  | "teaching"
  | "accounting"
  | "law"
  | "other"
  | "none";

export type RegistrationStatus = "active" | "inactive" | "in-progress" | "not-registered" | "";

export interface QualificationDetails {
  exactTitle?: string;
  fieldOfStudy?: string;
  awardingInstitution?: string;
  countryObtained?: string;
  yearCompleted?: number | null;
}

export interface ProfessionalBackground {
  field: ProfessionalField | "";
  otherField?: string;
  hasRegistration: "yes" | "no" | "";
  registrationBody?: string;
  registrationCountry?: string;
  registrationStatus?: RegistrationStatus;
  relevantExperienceYears?: number | null;
}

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
  /**
   * true when the fee is known to apply but its current amount has not been confirmed on the
   * official page. `amount` is then 0 and the UI asks the user to enter it from the fee list.
   */
  amountUnverified?: boolean;
  status: InfoStatus;
  sourceUrl: string;
}

export interface FundsRequirement {
  amount: number;
  currency: ForeignCurrency;
  basis: string;
  /** Additional amount per extra family member, if the official rule publishes one */
  perAdditionalPerson?: number;
  /** true when funds may be required but the current amount has not been confirmed (amount is 0). */
  amountUnverified?: boolean;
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
  /** Use a pathway-specific assessment instead of the generic checks (see src/lib/rcip-assessment.ts). */
  assessment?: "rcip";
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
  steps: { stage: RoadmapStageId; title: string; detail?: string; links?: SourceLink[] }[];
  /** Pathway-specific roadmap stages. Omit to use the standard seven stages. */
  roadmapStages?: RoadmapStage[];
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

export type StandardStageId =
  | "research"
  | "exams"
  | "documents"
  | "application-prep"
  | "submission"
  | "pre-departure"
  | "settlement";

/** Stages of the Rural Community Immigration Program roadmap (see src/data/rcip.ts). */
export type RcipStageId =
  | "rcip-understand"
  | "rcip-communities"
  | "rcip-employers"
  | "rcip-job-offer"
  | "rcip-experience"
  | "rcip-language"
  | "rcip-education"
  | "rcip-funds"
  | "rcip-recommendation"
  | "rcip-apply"
  | "rcip-settle";

export type RoadmapStageId = StandardStageId | RcipStageId;

export interface RoadmapStage {
  id: RoadmapStageId;
  index: number;
  title: string;
  description: string;
  /** share of the total planning time this stage typically takes (sums to 1) */
  weight: number;
  /** For pathway-specific stages: which standard stages' general tasks belong here. */
  absorbs?: StandardStageId[];
}

/* ---------------- user data (local-first) ---------------- */

export interface MigrationProfile {
  fullName?: string;
  age: number | null;
  nationality: string;
  residence: string;
  education: EducationLevel | "";
  qualificationDetails?: QualificationDetails;
  professional?: ProfessionalBackground;
  occupation: OccupationGroup | "";
  occupationTitle?: string;
  experienceYears: number | null;
  maritalStatus: MaritalStatus | "";
  dependants: number;
  languageTest: "ielts" | "pte" | "toefl" | "celpip" | "oet" | "other" | "none" | "";
  languageBand: LanguageBand;
  /** Optional German language level (CEFR), relevant when exploring Germany. */
  germanLevel?: "none" | "a1" | "a2" | "b1" | "b2" | "";
  budgetNgn: number | null;
  preferredCountry: CountrySlug | "";
  /** Countries the user chose to explore (up to all 5). */
  interestedCountries?: CountrySlug[];
  objective: MigrationObjective | "";
  hasJobOffer: "yes" | "no" | "";
  hasAdmission: "yes" | "no" | "";
  targetMonths: number;
  /** Answers only asked for Canada's Rural Community Immigration Program. */
  rcip?: RcipAnswers;
  updatedAt: string;
}

export type YesNoUnsure = "yes" | "no" | "unsure" | "";

export interface RcipAnswers {
  /** Is the job offer from an employer designated by the participating community? */
  employerDesignated: YesNoUnsure;
  /** Community id from src/data/rcip.ts, or "" for not sure. */
  community: string;
  /** Community recommendation: yes / applied (waiting) / no. */
  recommendation: "yes" | "applied" | "no" | "";
  /** At least 1 year (1,560 hours) of related work in the previous 3 years? */
  recentExperience: YesNoUnsure;
  /** Has an Educational Credential Assessment (or Canadian credential)? */
  educationAssessed: YesNoUnsure;
  /** Savings the user could show as settlement funds, in naira. */
  settlementFundsNgn: number | null;
}

export type MatchLevel = "strong" | "possible" | "needs-work" | "not-yet";
export type CheckOutcome = "met" | "partial" | "not-met" | "unknown";

export interface EligibilityCheck {
  factor: string;
  outcome: CheckOutcome;
  detail: string;
}

/** Pathway-specific result wording, used where the standard match levels would overstate certainty. */
export interface AssessmentVerdict {
  id: string;
  label: string;
  /** Plain-language explanation of why the user got this result. */
  reasons: string[];
}

export interface PathwayAssessment {
  pathwaySlug: string;
  level: MatchLevel;
  score: number;
  checks: EligibilityCheck[];
  verdict?: AssessmentVerdict;
}

export interface ExchangeRates {
  CAD: number;
  GBP: number;
  AUD: number;
  NZD: number;
  EUR: number;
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
  /** the official amount is not confirmed yet; the user should enter it */
  unverified?: boolean;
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
  /** Bachs checkout session ID (chk_…) or legacy Paystack reference (jp_…). */
  reference: string;
  productId: ProductId;
  createdAt: string;
  email: string;
  /** Payment method id the buyer picked (see src/data/payment-methods.ts). */
  method?: string;
  /** Base product price in NGN (excluding processing fee). */
  amountNgn?: number;
  /** Published processing fee in NGN shown to the buyer before redirect. */
  feeNgn?: number;
  /** Total in NGN (product price + processing fee). */
  totalNgn?: number;
  /** Bachs hosted checkout URL so the buyer can resume an unexpired payment. */
  checkoutUrl?: string;
  /** ISO 8601 expiry timestamp returned by Bachs. */
  expiresAt?: string;
}
