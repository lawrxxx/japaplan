import type { CostLine, CostNecessity, CostPhase, CountrySlug, PathwayCategory } from "@/lib/types";

/**
 * Non-government costs. These are rough starting estimates in naira so the calculator is
 * useful straight away. Users can replace any number with their own quotes.
 */
export interface EstimateTemplate {
  id: string;
  label: string;
  category: CostLine["category"];
  kind: "estimate" | "variable";
  defaultNgn: number;
  note: string;
  countries?: CountrySlug[];
  categories?: PathwayCategory[];
  occupations?: string[];
  /** Pathway slugs this estimate never applies to. */
  excludeSlugs?: string[];
  /**
   * How the figure grows with the family:
   * main = main applicant only, adult = each adult (main + partner), person = everyone moving,
   * household = one amount for the whole family.
   */
  scale: "main" | "adult" | "person" | "household";
  /** Defaults to "mandatory". */
  necessity?: CostNecessity;
  /** Overrides `necessity` for particular pathway categories. */
  necessityByCategory?: Partial<Record<PathwayCategory, CostNecessity>>;
  /** Overrides `necessity` for particular countries. */
  necessityByCountry?: Partial<Record<CountrySlug, CostNecessity>>;
  condition?: string;
  phase: CostPhase;
  /** No reliable default exists (e.g. tuition): shown as "requires confirmation" until the user enters it. */
  requiresConfirmation?: boolean;
}

/** Date these non-government planning figures were last reviewed. */
export const ESTIMATES_REVIEWED_ON = "2026-12-11";

export const estimateTemplates: EstimateTemplate[] = [
  {
    id: "est-language-test",
    label: "Language test (IELTS, PTE, CELPIP, OET or German exam)",
    category: "exams",
    kind: "estimate",
    defaultNgn: 350000,
    note: "Check the current fee with the test centre in Nigeria. Retakes cost extra.",
    scale: "main",
    phase: "before",
    necessityByCategory: { family: "conditional", graduate: "conditional", temporary: "conditional", business: "conditional" },
    condition: "Needed when your route sets a language requirement. Partners only pay if they also take a test (for example to claim points).",
  },
  {
    id: "est-eca",
    label: "Degree check for Canada (ECA) and school transcript courier",
    category: "assessment",
    kind: "estimate",
    defaultNgn: 450000,
    note: "Paid to an approved assessment body (such as WES) in CAD, plus courier fees from your school.",
    countries: ["canada"],
    categories: ["skilled-pr", "regional", "healthcare"],
    excludeSlugs: ["canada-quebec-skilled-worker"],
    scale: "main",
    phase: "before",
    condition: "Needed for a degree earned outside Canada.",
  },
  {
    id: "est-skills-assessment",
    label: "Skills assessment for Australia",
    category: "assessment",
    kind: "estimate",
    defaultNgn: 800000,
    note: "Set by the assessing body for your occupation, usually paid in AUD.",
    countries: ["australia"],
    categories: ["skilled-pr", "work"],
    scale: "main",
    phase: "before",
  },
  {
    id: "est-nzqa",
    label: "Qualification check for New Zealand (NZQA IQA, if needed)",
    category: "assessment",
    kind: "estimate",
    defaultNgn: 700000,
    note: "Only needed if your degree is not on Immigration New Zealand's list of exempt qualifications.",
    countries: ["new-zealand"],
    categories: ["skilled-pr", "work"],
    scale: "main",
    phase: "before",
    necessity: "conditional",
    condition: "Only if your qualification is not on Immigration New Zealand's exempt list.",
  },
  {
    id: "est-de-recognition",
    label: "Degree or qualification check for Germany (ZAB / recognition)",
    category: "assessment",
    kind: "estimate",
    defaultNgn: 380000,
    note: "Statement of Comparability (ZAB) or formal recognition fee in EUR, plus certified translations if required.",
    countries: ["germany"],
    categories: ["skilled-pr", "work"],
    scale: "main",
    phase: "before",
  },
  {
    id: "est-regulator",
    label: "Professional registration and exams (for example NMC or GMC)",
    category: "assessment",
    kind: "estimate",
    defaultNgn: 900000,
    note: "Healthcare regulators charge their own registration and exam fees. Some UK employers refund these.",
    countries: ["united-kingdom"],
    categories: ["healthcare"],
    scale: "main",
    phase: "before",
  },
  {
    id: "est-tuition",
    label: "Tuition fees (first year or first payment)",
    category: "tuition",
    kind: "estimate",
    defaultNgn: 0,
    note: "Set by your school, so there is no standard figure. Enter the amount from your offer or admission letter. Canada's proof of funds does not include tuition, and the UK and Australia also expect you to show unpaid first-year fees.",
    categories: ["study"],
    excludeSlugs: ["de-vocational-training"],
    scale: "main",
    phase: "before",
    necessityByCountry: { germany: "conditional" },
    condition: "Most German public universities charge only a semester contribution; some states and private schools charge tuition.",
    requiresConfirmation: true,
  },
  {
    id: "est-documents",
    label: "Document costs (transcripts, certification, courier, translations, photos)",
    category: "documents",
    kind: "estimate",
    defaultNgn: 150000,
    note: "Depends on your university and how many documents need stamping or translating.",
    scale: "household",
    phase: "before",
  },
  {
    id: "est-medical-ca",
    label: "Medical exam at an approved Canadian panel clinic",
    category: "medical",
    kind: "estimate",
    defaultNgn: 200000,
    note: "Paid directly to the approved clinic in Nigeria.",
    countries: ["canada"],
    scale: "person",
    phase: "before",
  },
  {
    id: "est-tb-uk",
    label: "Tuberculosis (TB) test at an approved clinic",
    category: "medical",
    kind: "estimate",
    defaultNgn: 120000,
    note: "Required for UK visas longer than 6 months for residents of Nigeria. Use a UK-approved clinic.",
    countries: ["united-kingdom"],
    scale: "person",
    phase: "before",
  },
  {
    id: "est-medical-au",
    label: "Health checks at an approved clinic",
    category: "medical",
    kind: "estimate",
    defaultNgn: 200000,
    note: "Paid to the approved clinic when Australia requests your health exam.",
    countries: ["australia"],
    scale: "person",
    phase: "before",
  },
  {
    id: "est-medical-nz",
    label: "Medical exam and chest X-ray for New Zealand",
    category: "medical",
    kind: "estimate",
    defaultNgn: 220000,
    note: "Paid to an Immigration New Zealand panel physician.",
    countries: ["new-zealand"],
    scale: "person",
    phase: "before",
  },
  {
    id: "est-health-ins-de",
    label: "Travel and initial health insurance for Germany",
    category: "medical",
    kind: "estimate",
    defaultNgn: 180000,
    note: "Germany requires proof of valid health insurance before issuing an entry visa.",
    countries: ["germany"],
    scale: "person",
    phase: "before",
  },
  {
    id: "est-police",
    label: "Police character certificate",
    category: "police",
    kind: "estimate",
    defaultNgn: 60000,
    note: "Nigeria Police Force certificate, plus one from any other country where you have lived long-term.",
    scale: "adult",
    phase: "before",
    condition: "Each adult (18 or over) needs one.",
  },
  {
    id: "var-flights",
    label: "One-way flight",
    category: "flights",
    kind: "variable",
    defaultNgn: 1500000,
    note: "Changes by season, airline and how early you book. Same planning figure for each person; child fares can be lower.",
    scale: "person",
    phase: "before",
  },
  {
    id: "var-accommodation",
    label: "First place to stay (first month rent and deposit)",
    category: "accommodation",
    kind: "variable",
    defaultNgn: 2000000,
    note: "Depends on the city and whether you share. One figure for the household; a family usually needs a bigger place, so replace it with a real quote.",
    scale: "household",
    phase: "after",
  },
  {
    id: "var-settlement",
    label: "Settling-in costs (first 1 to 2 months of food, transport, phone and warm clothes)",
    category: "settlement",
    kind: "variable",
    defaultNgn: 1500000,
    note: "Your estimate of everyday living costs until your first salary arrives. Same planning figure for each person moving.",
    scale: "person",
    phase: "after",
  },
  {
    id: "var-contingency",
    label: "Emergency and exchange-rate contingency buffer",
    category: "contingency",
    kind: "variable",
    defaultNgn: 800000,
    note: "Optional reserve for exchange-rate shifts, document re-submissions or unexpected arrival expenses.",
    scale: "household",
    phase: "before",
    necessity: "optional",
    condition: "Your choice. Recommended, but not required by any government.",
  },
];

