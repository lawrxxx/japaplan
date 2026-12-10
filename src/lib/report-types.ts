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

export interface ReportAssessment extends PathwayAssessment {
  name: string;
  country: CountrySlug;
  points: PointsEstimate | null;
  actions: string[];
}

export interface EligibilitySection {
  summary: string;
  recommended: string[];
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
  /** Requirement-by-requirement gap analysis, in the order the program works. */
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
  /** Community selection report: preferred community first, then the same province, then the rest. */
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
  verificationNote: string;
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
  budget?: BudgetSection;
  roadmap?: RoadmapSection;
  /** Present when the report's pathway is Canada's Rural Community Immigration Program. */
  rcip?: RcipSection;
  sources: SourceLink[];
  dataset: { compiledOn: string; basis: string };
  disclaimer: string;
}

export const DISCLAIMER =
  "JapaPlan provides educational information and planning tools only. It does not issue visas, guarantee immigration approval, replace official government guidance, or provide regulated immigration advice or representation. Fees, requirements and processing times change often — always confirm every requirement on the official government website before you apply or pay.";
