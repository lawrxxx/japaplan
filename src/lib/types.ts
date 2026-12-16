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
export type PathwayCategory =
  | "study"
  | "work"
  | "skilled-pr"
  | "healthcare"
  | "family"
  | "business"
  | "graduate"
  | "regional"
  | "job-seeker"
  | "research"
  | "temporary";

/** Current availability status of an immigration programme. Closed, paused or replaced routes are never recommended as open options. */
export type ProgramStatus = "open" | "restricted" | "paused" | "closed" | "replaced";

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
  credentialEvaluationStatus?: "completed" | "in-progress" | "not-started" | "unsure" | "";
}

export interface ProfessionalBackground {
  field: ProfessionalField | "";
  otherField?: string;
  hasRegistration: "yes" | "no" | "";
  registrationBody?: string;
  registrationCountry?: string;
  registrationStatus?: RegistrationStatus;
  relevantExperienceYears?: number | null;
  examHistory?: string;
}

export interface LanguageSubScores {
  listening?: number | null;
  reading?: number | null;
  writing?: number | null;
  speaking?: number | null;
  testDate?: string;
  valid?: "yes" | "no" | "unsure" | "";
}

export interface EmploymentDetails {
  employmentType?: "full-time" | "part-time" | "self-employed" | "";
  paid?: "yes" | "no" | "";
  hasEvidence?: "yes" | "partial" | "no" | "";
}

export interface SponsorshipDetails {
  employerSponsored?: "yes" | "no" | "unsure" | "";
  employerAccredited?: "yes" | "no" | "unsure" | "";
  occupationCode?: string;
}

export interface FinancialDetails {
  currency?: "NGN" | "USD" | "GBP" | "CAD" | "EUR" | "AUD" | "NZD" | "";
  sourceOfFunds?: "personal-savings" | "salary-and-savings" | "family-sponsor" | "loan-or-scholarship" | "mixed" | "";
  canFundDependants?: "yes" | "no" | "unsure" | "";
}

export interface ImmigrationHistory {
  priorRefusal?: "yes" | "no" | "";
  priorOverstay?: "yes" | "no" | "";
  notes?: string;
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
  /**
   * What an accompanying partner pays for this fee. Omit to use `amount` when `perPerson` is set,
   * otherwise the partner's charge is shown as "requires confirmation". `null` = applies but unconfirmed.
   */
  partnerAmount?: number | null;
  /** Same as `partnerAmount`, for each dependent child. */
  childAmount?: number | null;
  /** true when one fee covers the whole family (no extra charge for family members). */
  coversFamily?: boolean;
  /** Maximum total for a family applying together (e.g. IRCC biometrics). */
  familyCap?: number;
  /** Defaults to "mandatory". */
  necessity?: CostNecessity;
  /** Plain-English condition for conditional or optional fees. */
  condition?: string;
  status: InfoStatus;
  sourceUrl: string;
}

/** How essential a cost is: always paid, paid only in some circumstances, or the applicant's choice. */
export type CostNecessity = "mandatory" | "conditional" | "optional";
/** When the money is used: before you travel, or after you arrive. */
export type CostPhase = "before" | "after";

/** Who is moving. The main applicant is always included. */
export interface Household {
  partner: boolean;
  children: number;
}

export interface FundsRequirement {
  amount: number;
  currency: ForeignCurrency;
  basis: string;
  /** Additional amount per extra family member, if the official rule publishes one */
  perAdditionalPerson?: number;
  /** true when funds may be required but the current amount has not been confirmed (amount is 0). */
  amountUnverified?: boolean;
  /** Official table by family size: index 0 = 1 person, index 1 = 2 people, and so on. */
  familyTable?: number[];
  /** Amount per extra family member beyond the last row of `familyTable`. */
  familyTableExtra?: number;
  /** Extra amount for an accompanying partner, where published. */
  perPartner?: number;
  /** Extra amount for each dependent child, where published. */
  perChild?: number;
  /** Extra amount for the first child when it differs from later children (e.g. UK Skilled Worker). */
  perFirstChild?: number;
  /** Who does not need to show these funds (makes the requirement conditional). */
  exemption?: string;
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
  assessment?: "rcip" | "au-skilled";
}

export interface Pathway {
  slug: string;
  country: CountrySlug;
  name: string;
  shortName: string;
  category: PathwayCategory;
  /** Availability status of this programme (defaults to "open" when omitted). */
  programStatus?: ProgramStatus;
  /** Short plain-English explanation when a route is restricted, paused, closed or replaced. */
  programStatusNote?: string;
  /** Plain-English explanation of whether and how this route can lead to permanent residence. */
  permanentResidencePath?: string;
  /** Key limitations or restrictions users should know up front. */
  limitations?: string[];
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
  /**
   * Non-government estimate ids that do not apply to this pathway, with the reason
   * (for example routes you apply for from inside the country, where no relocation flight is needed).
   */
  excludeEstimates?: { ids: string[]; reason: string };
  /** Typical visa length in years used for per-year charges (user can change it in the calculator). */
  defaultVisaYears: number;
  /** JapaPlan planning estimate of total preparation time, NOT an official processing time. */
  planningMonths: [number, number];
  sources: SourceLink[];
  status: InfoStatus;
  verifiedOn: string | null;
  /** Recommended next review date for internal maintenance tracking (ISO date). */
  nextReviewDate?: string;
  /** Concise audit log of recent notable changes to this pathway record. */
  changeHistory?: { date: string; summary: string }[];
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
  employmentDetails?: EmploymentDetails;
  maritalStatus: MaritalStatus | "";
  dependants: number;
  familyInDestination?: CountrySlug[];
  languageTest: "ielts" | "pte" | "toefl" | "celpip" | "oet" | "other" | "none" | "";
  languageBand: LanguageBand;
  languageSubScores?: LanguageSubScores;
  /** Optional German language level (CEFR), relevant when exploring Germany. */
  germanLevel?: "none" | "a1" | "a2" | "b1" | "b2" | "";
  budgetNgn: number | null;
  financialDetails?: FinancialDetails;
  preferredCountry: CountrySlug | "";
  /** Countries the user chose to explore (up to all 5). */
  interestedCountries?: CountrySlug[];
  objective: MigrationObjective | "";
  hasJobOffer: "yes" | "no" | "";
  sponsorshipDetails?: SponsorshipDetails;
  hasAdmission: "yes" | "no" | "";
  immigrationHistory?: ImmigrationHistory;
  targetMonths: number;
  /** Answers only asked for Canada's Rural Community Immigration Program. */
  rcip?: RcipAnswers;
  /** Answers only asked for Australia skilled migration (see src/lib/au-skilled-assessment.ts). */
  auSkilled?: AuSkilledAnswers;
  updatedAt: string;
}

export interface AuSkilledAnswers {
  /** ANZSCO code from src/data/au-skilled.ts, or "" when not chosen / not listed. */
  anzsco: string;
  skillsAssessment: "positive" | "applied" | "no" | "";
  /** Registration or licence to work, for regulated occupations. */
  registration: "yes" | "applied" | "no" | "";
  /** Years of skilled work in Australia in the last 10 years. */
  australianExperienceYears: number | null;
  partner: "skilled" | "competent-english" | "neither" | "citizen-or-pr" | "";
  /** Extra points claims the applicant says they can prove. */
  extras: ("specialist-education" | "australian-study" | "professional-year" | "community-language" | "regional-study")[];
  /** Open to state or regional nomination. */
  nomination: "190" | "491" | "either" | "no" | "";
  /** Preferred state or territory code, or "". */
  state: string;
  /** Is the job offer (if any) in regional Australia? */
  offerRegional: "yes" | "no" | "unsure" | "";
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

/** 5-tier requirement classification used in the paid Full Migration Report. */
export type DetailedCheckStatus =
  | "meets"
  | "likely-meets"
  | "requires-verification"
  | "does-not-meet"
  | "missing-info";

/** Broad preliminary eligibility label used in the Free Migration Report. */
export type BroadEligibilityLabel =
  | "Potentially suitable"
  | "Further assessment required"
  | "Currently appears challenging";

export interface EligibilityCheck {
  factor: string;
  outcome: CheckOutcome;
  detail: string;
  detailedStatus?: DetailedCheckStatus;
  evidenceNeeded?: string;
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
    | "contingency"
    | "tuition"
    | "funds";
  kind: "official" | "estimate" | "variable";
  /** mandatory, conditional or optional (older saved reports may not have it). */
  necessity?: CostNecessity;
  /** When it applies, for conditional and optional costs. */
  condition?: string;
  /** Paid before travel or after arrival. Used to avoid counting arrival costs twice against proof of funds. */
  phase?: CostPhase;
  /** Plain-English explanation of how the figure was worked out. */
  basis?: string;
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
  /** Partner and children moving with the main applicant. When absent, derived from `applicants`. */
  household?: Household;
  updatedAt: string;
}

export type DocumentStatus = "not-started" | "in-progress" | "ready";

export type ProductId = "eligibility_report" | "budget_report" | "roadmap" | "bundle";

export type PaymentProviderName = "paystack" | "bachs" | "crypto";

export interface PurchaseReceipt {
  reference: string;
  provider?: PaymentProviderName;
  productId: ProductId;
  amountKobo: number;
  currency: "NGN" | "USD";
  paidAt: string;
  verifiedAt: string;
  email?: string;
  /** products this purchase grants (bundle grants all) */
  grants: ProductId[];
}

export interface PendingPayment {
  /** Bachs checkout session ID (chk_...), Paystack reference (jp-ps-... / jp_...), or Crypto reference (jp-cry-...). */
  reference: string;
  provider?: PaymentProviderName;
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
  /** Hosted checkout URL so the buyer can resume an unexpired payment. */
  checkoutUrl?: string;
  /** ISO 8601 expiry timestamp returned by the provider. */
  expiresAt?: string;
}
