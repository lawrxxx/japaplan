import type { Country, CountrySlug } from "@/lib/types";
import { OFFICIAL_SITES } from "./meta";

export const countries: Country[] = [
  {
    slug: "canada",
    name: "Canada",
    code: "CA",
    currency: "CAD",
    overview:
      "Canada offers permanent residence for skilled workers through Express Entry, community work-to-PR routes, and study permits for international students. Applications go online to Immigration, Refugees and Citizenship Canada (IRCC).",
    highlights: [
      "Express Entry ranks skilled workers by points and invites top profiles to apply for permanent residence",
      "Study permits require an acceptance letter from an approved Canadian school and proof that you can pay tuition and living costs",
      "Most applicants from Nigeria give fingerprints and a photo (biometrics) and take a medical exam",
    ],
    officialSite: { label: "Immigration, Refugees and Citizenship Canada (IRCC)", url: OFFICIAL_SITES.canada },
    sources: [
      { label: "IRCC official website", url: OFFICIAL_SITES.canada },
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
      "Most UK work visas require a job offer from an employer approved by the UK government to sponsor overseas workers. Student visas require a study offer letter called a CAS from a licensed university.",
    highlights: [
      "Skilled Worker and Health and Care Worker visas require a job offer from a licensed UK sponsor",
      "Health and Care Worker visas have lower visa fees and do not require the Immigration Health Surcharge",
      "Applicants from Nigeria staying more than 6 months need a tuberculosis (TB) test from an approved clinic",
    ],
    officialSite: { label: "UK Visas and Immigration (GOV.UK)", url: OFFICIAL_SITES["united-kingdom"] },
    sources: [
      { label: "UK Visas and Immigration", url: OFFICIAL_SITES["united-kingdom"] },
      { label: "UK visa fees table", url: "https://www.gov.uk/government/publications/visa-regulations-revised-table" },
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
      "Australia selects skilled migrants using a points test and official lists of occupations in demand. Student visas require an official enrolment offer (CoE) from an approved Australian school.",
    highlights: [
      "Skilled migration visas usually require a skills assessment for your occupation and at least 65 points",
      "State-nominated visas (Subclass 190) add extra points if a state or territory needs your profession",
      "Student visas require proof of tuition and living money, plus overseas student health cover",
    ],
    officialSite: { label: "Australian Department of Home Affairs", url: OFFICIAL_SITES.australia },
    sources: [
      { label: "Department of Home Affairs", url: OFFICIAL_SITES.australia },
      {
        label: "Current Australian visa fees",
        url: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/fees-and-charges/current-visa-pricing",
      },
    ],
    status: "needs-verification",
    verifiedOn: null,
  },
  {
    slug: "new-zealand",
    name: "New Zealand",
    code: "NZ",
    currency: "NZD",
    overview:
      "New Zealand offers work visas backed by accredited employers and clear pathways to residence for skilled workers and roles on its Green List. Applications are handled online by Immigration New Zealand.",
    highlights: [
      "The Accredited Employer Work Visa (AEWV) lets you work in New Zealand with a full-time job offer from an approved employer",
      "Green List roles offer either Straight to Residence (Tier 1) or Work to Residence after 24 months (Tier 2)",
      "The Skilled Migrant Category Resident Visa uses a 6-point system based on qualification, registration or pay, plus skilled work in New Zealand",
    ],
    officialSite: { label: "Immigration New Zealand", url: OFFICIAL_SITES["new-zealand"] },
    sources: [
      { label: "Immigration New Zealand", url: OFFICIAL_SITES["new-zealand"] },
      { label: "Accredited Employer Work Visa", url: "https://www.immigration.govt.nz/visas/accredited-employer-work-visa/" },
      { label: "Skilled Migrant Category Resident Visa", url: "https://www.immigration.govt.nz/visas/skilled-migrant-category-resident-visa/" },
      { label: "Green List roles", url: "https://www.immigration.govt.nz/work/requirements-for-work-visas/green-list-occupations-qualifications-and-skills/green-list-roles-jobs-we-need-people-for-in-new-zealand/" },
    ],
    status: "verified",
    verifiedOn: "2026-12-10",
  },
  {
    slug: "germany",
    name: "Germany",
    code: "DE",
    currency: "EUR",
    overview:
      "Germany welcomes skilled workers with recognised degrees or vocational training through the EU Blue Card, the Skilled Worker Visa, and the Opportunity Card (Chancenkarte) for job seekers.",
    highlights: [
      "The EU Blue Card suits university graduates (and experienced IT specialists) with a German job offer meeting the salary threshold",
      "The Opportunity Card (Chancenkarte) lets qualified people enter Germany for up to 1 year to look for a job without a job offer first",
      "National entry visa fees are low compared to other countries (EUR 75), though job seekers need proof of living funds in a blocked bank account",
    ],
    officialSite: { label: "Make it in Germany (German Federal Government)", url: OFFICIAL_SITES.germany },
    sources: [
      { label: "Make it in Germany official portal", url: OFFICIAL_SITES.germany },
      { label: "EU Blue Card", url: "https://www.make-it-in-germany.com/en/visa-recognition/visa-types/eu-blue-card" },
      { label: "Work Visa for Qualified Professionals", url: "https://www.make-it-in-germany.com/en/visa-recognition/visa-types/qualified-professionals" },
      { label: "Opportunity Card (Chancenkarte)", url: "https://www.make-it-in-germany.com/en/visa-recognition/opportunity-card/job-search" },
    ],
    status: "verified",
    verifiedOn: "2026-12-10",
  },
];

export function getCountry(slug: string): Country | undefined {
  return countries.find((c) => c.slug === slug);
}

export function countryName(slug: CountrySlug | ""): string {
  return countries.find((c) => c.slug === slug)?.name ?? "Not selected";
}

export function countryCode(slug: CountrySlug | string): string {
  return countries.find((c) => c.slug === slug)?.code ?? slug.slice(0, 2).toUpperCase();
}

export function countryInSentence(slug: CountrySlug | ""): string {
  if (slug === "united-kingdom") return "the United Kingdom";
  return countryName(slug);
}
