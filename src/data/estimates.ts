import type { CostLine, CountrySlug, PathwayCategory } from "@/lib/types";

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
}

export const estimateTemplates: EstimateTemplate[] = [
  {
    id: "est-language-test",
    label: "Language test (IELTS, PTE, CELPIP, OET or German exam)",
    category: "exams",
    kind: "estimate",
    defaultNgn: 350000,
    note: "Check the current fee with the test centre in Nigeria. Retakes cost extra.",
  },
  {
    id: "est-eca",
    label: "Degree check for Canada (ECA) and school transcript courier",
    category: "assessment",
    kind: "estimate",
    defaultNgn: 450000,
    note: "Paid to an approved assessment body (such as WES) in CAD, plus courier fees from your school.",
    countries: ["canada"],
    categories: ["skilled-pr"],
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
  },
  {
    id: "est-documents",
    label: "Document costs (transcripts, certification, courier, translations, photos)",
    category: "documents",
    kind: "estimate",
    defaultNgn: 150000,
    note: "Depends on your university and how many documents need stamping or translating.",
  },
  {
    id: "est-medical-ca",
    label: "Medical exam at an approved Canadian panel clinic",
    category: "medical",
    kind: "estimate",
    defaultNgn: 200000,
    note: "Paid directly to the approved clinic in Nigeria.",
    countries: ["canada"],
  },
  {
    id: "est-tb-uk",
    label: "Tuberculosis (TB) test at an approved clinic",
    category: "medical",
    kind: "estimate",
    defaultNgn: 120000,
    note: "Required for UK visas longer than 6 months for residents of Nigeria. Use a UK-approved clinic.",
    countries: ["united-kingdom"],
  },
  {
    id: "est-medical-au",
    label: "Health checks at an approved clinic",
    category: "medical",
    kind: "estimate",
    defaultNgn: 200000,
    note: "Paid to the approved clinic when Australia requests your health exam.",
    countries: ["australia"],
  },
  {
    id: "est-medical-nz",
    label: "Medical exam and chest X-ray for New Zealand",
    category: "medical",
    kind: "estimate",
    defaultNgn: 220000,
    note: "Paid to an Immigration New Zealand panel physician.",
    countries: ["new-zealand"],
  },
  {
    id: "est-health-ins-de",
    label: "Travel and initial health insurance for Germany",
    category: "medical",
    kind: "estimate",
    defaultNgn: 180000,
    note: "Germany requires proof of valid health insurance before issuing an entry visa.",
    countries: ["germany"],
  },
  {
    id: "est-police",
    label: "Police character certificate",
    category: "police",
    kind: "estimate",
    defaultNgn: 60000,
    note: "Nigeria Police Force certificate, plus one from any other country where you have lived long-term.",
  },
  {
    id: "var-flights",
    label: "One-way flight",
    category: "flights",
    kind: "variable",
    defaultNgn: 1500000,
    note: "Changes by season, airline and how early you book. Per person.",
  },
  {
    id: "var-accommodation",
    label: "First place to stay (first month rent and deposit)",
    category: "accommodation",
    kind: "variable",
    defaultNgn: 2000000,
    note: "Depends on the city and whether you share. Many newcomers book a short stay first.",
  },
  {
    id: "var-settlement",
    label: "Settling-in costs (first 1 to 2 months of food, transport, phone and warm clothes)",
    category: "settlement",
    kind: "variable",
    defaultNgn: 1500000,
    note: "Your estimate of everyday living costs until your first salary arrives.",
  },
  {
    id: "var-contingency",
    label: "Emergency and exchange-rate contingency buffer",
    category: "contingency",
    kind: "variable",
    defaultNgn: 800000,
    note: "Optional reserve for exchange-rate shifts, document re-submissions or unexpected arrival expenses.",
  },
];

