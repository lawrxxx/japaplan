import type {
  AssessmentVerdict,
  CheckOutcome,
  CostLine,
  CountrySlug,
  ExchangeRates,
  MigrationProfile,
  PathwayAssessment,
  ProductId,
  RoadmapStageId,
  SourceLink,
} from "./types";
import type { PointsEstimate } from "./eligibility";
import type { CostTotals } from "./costs";
import type { QualificationAndLicensingSection, QualificationFreeSummary } from "./qualifications";

export interface ReportAssessment extends PathwayAssessment {
  name: string;
  country: CountrySlug;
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
  broadCostMinNgn: number;
  broadCostMaxNgn: number;
  officialUrl: string;
}

export interface FreeReportCountry {
  country: CountrySlug;
  countryName: string;
  matchLabel: string;
  summary: string;
}

export interface FreeReportOption {
  pathwaySlug: string;
  pathwayName: string;
  country: CountrySlug;
  countryName: string;
  matchLabel: string;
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
  countriesWorthExploring: FreeReportCountry[];
  possibleOptions: FreeReportOption[];
  costRange: {
    lowNgn: number;
    highNgn: number;
    note: string;
  };
  nextSteps: string[];
  lockedPreview: {
    countriesCompared: number;
    pathwaysAnalysed: number;
    documentItemsCount: number;
    roadmapStagesCount: number;
  };
  disclaimer: string;
}

export interface EligibilitySection {
  summary: string;
  recommended: string[];
  recommendedCountries: CountryRecommendation[];
  assessments: ReportAssessment[];
}

export interface BudgetSection {
  pathwaySlug: string;
  pathwayName: string;
  applicants: number;
  visaYears: number;
  rates: ExchangeRates;
  lines: CostLine[];
  totals: CostTotals;
  budgetNgn: number | null;
  shortfallNgn: number;
  monthsToTarget: number;
  monthlySavingsNgn: number;
  notes: string[];
}

export interface RoadmapSection {
  pathwaySlug: string;
  pathwayName: string;
  startDate: string;
  targetDate: string;
  planningMonths: [number, number];
  stages: {
    id: RoadmapStageId;
    title: string;
    start: string;
    end: string;
    tasks: { id: string; title: string; personal: boolean; links?: SourceLink[] }[];
  }[];
  documents: string[];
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
  roadmap?: RoadmapSection;
  rcip?: RcipSection;
  sources: SourceLink[];
  dataset: { compiledOn: string; basis: string };
  disclaimer: string;
}

export const DISCLAIMER =
  "JapaPlan provides plain-English planning information and preliminary checks only. It does not issue visas, guarantee approval, or give legal immigration advice. Government fees, rules and processing times change often, so always confirm every detail on the official immigration website before you apply or pay.";
