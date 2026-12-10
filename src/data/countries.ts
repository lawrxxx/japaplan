import type { Country, CountrySlug } from "@/lib/types";
import { OFFICIAL_SITES } from "./meta";

export const countries: Country[] = [
  {
    slug: "canada",
    name: "Canada",
    code: "CA",
    currency: "CAD",
    overview:
      "Canada runs points-based permanent residence programmes managed through Express Entry, alongside study permits for international students. Applications are made online to Immigration, Refugees and Citizenship Canada (IRCC).",
    highlights: [
      "Express Entry ranks skilled worker profiles and invites the highest-ranked to apply for permanent residence",
      "Study permits require an acceptance letter from a designated learning institution",
      "Biometrics are collected for most applicants",
    ],
    officialSite: { label: "Immigration, Refugees and Citizenship Canada", url: OFFICIAL_SITES.canada },
    sources: [
      { label: "IRCC home", url: OFFICIAL_SITES.canada },
      { label: "IRCC fee list", url: "https://ircc.canada.ca/english/information/fees/fees.asp" },
    ],
    status: "needs-verification",
    verifiedOn: null,
  },
  {
    slug: "united-kingdom",
    name: "United Kingdom",
    code: "GB",
    currency: "GBP",
    overview:
      "The UK uses sponsored visa routes: most work visas need a job offer from a Home Office–licensed employer, and student visas need a Confirmation of Acceptance for Studies (CAS) from a licensed university. Most applicants also pay the Immigration Health Surcharge.",
    highlights: [
      "Skilled Worker and Health and Care Worker visas need an approved employer sponsor",
      "Student visas need a CAS from a licensed student sponsor",
      "Applicants from Nigeria staying more than 6 months need a TB test from an approved clinic",
    ],
    officialSite: { label: "UK Visas and Immigration", url: OFFICIAL_SITES["united-kingdom"] },
    sources: [
      { label: "UK Visas and Immigration", url: OFFICIAL_SITES["united-kingdom"] },
      { label: "Home Office fees table", url: "https://www.gov.uk/government/publications/visa-regulations-revised-table" },
      { label: "Immigration Health Surcharge", url: "https://www.gov.uk/healthcare-immigration-application" },
      { label: "TB test for a UK visa", url: "https://www.gov.uk/tb-test-visa" },
    ],
    status: "needs-verification",
    verifiedOn: null,
  },
  {
    slug: "australia",
    name: "Australia",
    code: "AU",
    currency: "AUD",
    overview:
      "Australia's skilled migration programme uses a points test and occupation lists, with invitations issued through SkillSelect. Student visas need a Confirmation of Enrolment (CoE) from a registered provider. Visas are managed by the Department of Home Affairs.",
    highlights: [
      "Skilled visas use a points test and require a positive skills assessment",
      "Student visas need a Confirmation of Enrolment and proof of financial capacity",
      "Visa application charges are reviewed each financial year (1 July)",
    ],
    officialSite: { label: "Department of Home Affairs — Immigration and citizenship", url: OFFICIAL_SITES.australia },
    sources: [
      { label: "Home Affairs immigration", url: OFFICIAL_SITES.australia },
      {
        label: "Current visa pricing",
        url: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/fees-and-charges/current-visa-pricing",
      },
    ],
    status: "needs-verification",
    verifiedOn: null,
  },
];

export function getCountry(slug: string): Country | undefined {
  return countries.find((c) => c.slug === slug);
}

export function countryName(slug: CountrySlug | ""): string {
  return countries.find((c) => c.slug === slug)?.name ?? "—";
}
