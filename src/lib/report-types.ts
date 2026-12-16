import type {
  AssessmentVerdict,
  BroadEligibilityLabel,
  CheckOutcome,
  CostLine,
  CountrySlug,
  ExchangeRates,
  Household,
  MigrationProfile,
  PathwayAssessment,
  ProductId,
  ProgramStatus,
  RoadmapStageId,
  SourceLink,
} from "./types";
import type { PointsEstimate } from "./eligibility";
import type { CostTotals } from "./costs";
import type { QualificationAndLicensingSection, QualificationFreeSummary } from "./qualifications";
import type {
  CountryFamilyRules,
  CountrySettlementGuide,
  NigeriaPrepItem,
  RefusalTopic,
  StatusStageExplanation,
} from "@/data/immigration-knowledge";

export interface ReportAssessment extends PathwayAssessment {
  name: string;
  country: CountrySlug;
  category: string;
  programStatus: ProgramStatus;
  programStatusNote?: string;
  summary: string;
  languageSummary: string;
  financialSummary: string;
  dependantsSummary: string;
  permanentResidencePath: string;
  limitations: string[];
  verifiedOn: string | null;
  points: PointsEstimate | null;
  actions: string[];
  reason: string;
}

export interface CountryRecommendation {
  country: CountrySlug;
  countryName: string;
  reason: string;
  topPathwaySlug: string;
  topPathwayName: string;
  matchLabel: string;
  broadLabel: BroadEligibilityLabel;
  broadCostMinNgn: number;
  broadCostMaxNgn: number;
  officialUrl: string;
}

export interface FreeReportCountry {
  country: CountrySlug;
  countryName: string;
  matchLabel: BroadEligibilityLabel;
  summary: string;
}

export interface FreeReportOption {
  pathwaySlug: string;
  pathwayName: string;
  country: CountrySlug;
  countryName: string;
  matchLabel: BroadEligibilityLabel;
  overview: string;
  jobOfferNeeded: string;
}

export interface FreeReport {
  id: string;
  generatedAt: string;
  firstName: string;
  profileSummary: {
    label: string;
    value: string;
  }[];
  qualificationSummary?: QualificationFreeSummary;
  broadEligibility: {
    label: BroadEligibilityLabel;
    explanation: string;
  };
  countriesWorthExploring: FreeReportCountry[];
  possibleOptions: FreeReportOption[];
  costRange: {
    lowNgn: number;
    highNgn: number;
    note: string;
    /** The three headline figures for the closest option (missing on older free reports). */
    primary?: {
      pathwayName: string;
      householdLabel: string;
      expensesNgn: number;
      proofOfFundsNgn: number;
      fundsStatus: "known" | "none" | "unconfirmed";
      overlapNgn: number;
      targetNgn: number;
      unconfirmedCount: number;
    };
  };
  nextSteps: string[];
  /** Australia skilled migration summary, when Australia is one of the user's countries. */
  australiaSkilled?: AuSkilledFreeSummary;
  lockedPreview: {
    countriesCompared: number;
    pathwaysAnalysed: number;
    documentItemsCount: number;
    roadmapStagesCount: number;
  };
  disclaimer: string;
}

export interface EligibilityGapItem {
  factor: string;
  pathwayName: string;
  statusLabel: string;
  recommendation: string;
  evidenceNeeded?: string;
}

export interface EligibilitySection {
  summary: string;
  recommended: string[];
  recommendedCountries: CountryRecommendation[];
  assessments: ReportAssessment[];
  eligibilityGaps: EligibilityGapItem[];
}

export interface BudgetSection {
  pathwaySlug: string;
  pathwayName: string;
  applicants: number;
  /** Who the figures were worked out for (missing on reports saved before December 2026). */
  household?: Household;
  visaYears: number;
  rates: ExchangeRates;
  rateSourceNote: string;
  lines: CostLine[];
  totals: CostTotals;
  budgetNgn: number | null;
  shortfallNgn: number;
  monthsToTarget: number;
  monthlySavingsNgn: number;
  notes: string[];
}

export interface CategorisedDocumentItem {
  item: string;
  note?: string;
}

export interface DocumentChecklistSection {
  pathwayName: string;
  available: CategorisedDocumentItem[];
  toObtain: CategorisedDocumentItem[];
  requiresVerification: CategorisedDocumentItem[];
  nigeriaPreparation: NigeriaPrepItem[];
}

export interface FamilyAnalysisSection {
  applies: boolean;
  summary: string;
  countryRules: CountryFamilyRules[];
  custodyAndConsentNotes: string[];
}

export interface SettlementAndRisksSection {
  primaryCountry: CountrySettlementGuide;
  statusLadder: StatusStageExplanation[];
  prProgressionNote: string;
  priorHistoryAlert: string | null;
  refusalTopics: RefusalTopic[];
  licensedAdvisers: { country: string; body: string; url: string }[];
}

export interface RoadmapSection {
  pathwaySlug: string;
  pathwayName: string;
  startDate: string;
  targetDate: string;
  planningMonths: [number, number];
  timelineDisclaimer: string;
  stages: {
    id: RoadmapStageId;
    title: string;
    start: string;
    end: string;
    tasks: { id: string; title: string; personal: boolean; links?: SourceLink[] }[];
  }[];
  documents: string[];
}

export interface AuSkilledFreeSummary {
  occupationTitle: string | null;
  /** Lists the occupation is on, e.g. ["MLTSSL", "CSOL"]. */
  occupationLists: string[];
  englishLabel: string;
  points: { base: number; with190: number; with491: number; passMark: number; incomplete: boolean };
  /** Subclasses that may suit, e.g. ["189", "190"]. */
  suitable: string[];
  missingCount: number;
  checkedOn: string;
}

export interface AuSkilledSection {
  occupation: { title: string; anzsco: string; lists: string[]; visas: string[]; authorities: { code: string; name: string }[] } | null;
  englishLabel: string;
  points: { lines: { factor: string; points: number; note?: string }[]; base: number; with190: number; with491: number; passMark: number; incomplete: boolean };
  visas: {
    subclass: string;
    name: string;
    kind: string;
    statusLabel: string;
    status: string;
    points: number | null;
    blockers: string[];
    todo: string[];
    rules: string[];
    chargeAud: number;
    chargeNgn: number;
    householdChargeAud: number;
    householdChargeNgn: number;
    source: SourceLink;
  }[];
  regulation: { registeredBy: string; howItWorks: string[] } | null;
  states: { code: string; name: string; url: string; preferred: boolean }[];
  missing: string[];
  nextSteps: { title: string; link?: SourceLink }[];
  announced: { pageUpdated: string; points: string[]; source: SourceLink };
  rateNote: string;
  checkedOn: string;
  sources: SourceLink[];
}

export interface RcipSection {
  verdict: AssessmentVerdict;
  gaps: {
    id: string;
    title: string;
    rule: string;
    outcome: CheckOutcome;
    detail: string;
    meaning: string;
    prepare: string[];
    source: SourceLink;
  }[];
  communities: {
    id: string;
    name: string;
    province: string;
    statusLabel: string;
    preferred: boolean;
    sameProvince: boolean;
    website: SourceLink | null;
    prioritySectors: string[];
    eligibleOccupations: string[];
    designatedEmployers: number;
    toCheck: string[];
  }[];
  transition: { announcedOn: string; pilotClosesOn: string; body: string[]; source: SourceLink };
  note: string;
}

export interface PremiumReport {
  id: string;
  references: string[];
  products: ProductId[];
  generatedAt: string;
  profile: MigrationProfile;
  destination: CountrySlug | "";
  pathwaySlug: string;
  eligibility?: EligibilitySection;
  qualificationAndLicensing?: QualificationAndLicensingSection;
  budget?: BudgetSection;
  documentChecklist?: DocumentChecklistSection;
  familyAnalysis?: FamilyAnalysisSection;
  roadmap?: RoadmapSection;
  settlementAndRisks?: SettlementAndRisksSection;
  rcip?: RcipSection;
  auSkilled?: AuSkilledSection;
  sources: SourceLink[];
  dataset: { compiledOn: string; basis: string };
  disclaimer: string;
}

export const DISCLAIMER =
  "JapaPlan provides plain-English planning information and preliminary checks only. It does not issue visas, guarantee approval, or give legal immigration advice. Government fees, rules and processing times change often, so always confirm every detail on the official immigration website before you apply or pay.";

