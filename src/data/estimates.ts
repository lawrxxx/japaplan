import type { CostLine, CountrySlug, PathwayCategory } from "@/lib/types";

/**
 * Non-government costs. These are NOT official fees.
 * Defaults are rough starting figures in naira so the calculator is usable on first load.
 * Users are told to replace them with real quotes. Prices vary by provider, city and date.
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
    label: "English language test (IELTS / PTE / CELPIP / OET)",
    category: "exams",
    kind: "estimate",
    defaultNgn: 350000,
    note: "Check the current fee with the test provider in Nigeria. Retakes cost extra.",
  },
  {
    id: "est-eca",
    label: "Educational Credential Assessment (ECA) incl. transcript delivery",
    category: "assessment",
    kind: "estimate",
    defaultNgn: 450000,
    note: "Charged by the designated assessment organisation (e.g. WES) in CAD, plus courier fees from your school.",
    countries: ["canada"],
    categories: ["skilled-pr"],
  },
  {
    id: "est-skills-assessment",
    label: "Skills assessment (assessing authority)",
    category: "assessment",
    kind: "estimate",
    defaultNgn: 800000,
    note: "Set by the assessing authority for your occupation, usually charged in AUD.",
    countries: ["australia"],
    categories: ["skilled-pr", "work"],
  },
  {
    id: "est-regulator",
    label: "Professional registration & competence tests (e.g. NMC CBT/OSCE, GMC PLAB)",
    category: "assessment",
    kind: "estimate",
    defaultNgn: 900000,
    note: "Health regulators charge their own application and exam fees. Some employers reimburse them.",
    countries: ["united-kingdom"],
    categories: ["healthcare"],
  },
  {
    id: "est-documents",
    label: "Document processing (transcripts, notarisation, courier, translations, photos)",
    category: "documents",
    kind: "estimate",
    defaultNgn: 150000,
    note: "Depends on your school and how many documents need certifying.",
  },
  {
    id: "est-medical-ca",
    label: "Immigration medical exam (IRCC panel physician)",
    category: "medical",
    kind: "estimate",
    defaultNgn: 200000,
    note: "Paid directly to the panel physician in Nigeria.",
    countries: ["canada"],
  },
  {
    id: "est-tb-uk",
    label: "TB test at an approved clinic",
    category: "medical",
    kind: "estimate",
    defaultNgn: 120000,
    note: "Required for UK visas over 6 months for residents of Nigeria. Use a Home Office–approved clinic.",
    countries: ["united-kingdom"],
  },
  {
    id: "est-medical-au",
    label: "Health examinations (Bupa / panel clinic)",
    category: "medical",
    kind: "estimate",
    defaultNgn: 200000,
    note: "Paid to the approved panel clinic when Home Affairs requests health checks.",
    countries: ["australia"],
  },
  {
    id: "est-police",
    label: "Police character certificate",
    category: "police",
    kind: "estimate",
    defaultNgn: 60000,
    note: "Nigeria Police Force certificate, plus certificates from any other country you have lived in.",
  },
  {
    id: "var-flights",
    label: "One-way flight",
    category: "flights",
    kind: "variable",
    defaultNgn: 1500000,
    note: "Varies heavily by season, airline and how early you book. Per person.",
  },
  {
    id: "var-accommodation",
    label: "Initial accommodation (first month + deposit)",
    category: "accommodation",
    kind: "variable",
    defaultNgn: 2000000,
    note: "Depends on city and whether you share. Many people book short-term stays first.",
  },
  {
    id: "var-settlement",
    label: "Settlement costs (first 1–2 months of food, transport, phone, winter clothing)",
    category: "settlement",
    kind: "variable",
    defaultNgn: 1500000,
    note: "Your own estimate of living costs until your first income or stipend.",
  },
];
