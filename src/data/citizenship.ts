import type { CountrySlug, SourceLink } from "@/lib/types";

/**
 * Citizenship rules per country, shown as the last stage of each pathway's journey.
 *
 * Only rules read on the official page are written here, with the date they were checked.
 * Where the official page could not be read, `rules` is empty and the UI says the rules
 * are not yet confirmed and links to the official page instead.
 */
export interface CitizenshipInfo {
  /** One-line summary of the main residence rule. Empty when not yet confirmed. */
  summary: string;
  /** Other key conditions, in plain English. */
  rules: string[];
  source: SourceLink;
  /** Date the official page was read (ISO). Null when not yet confirmed. */
  checkedOn: string | null;
}

export const citizenshipByCountry: Record<CountrySlug, CitizenshipInfo> = {
  canada: {
    summary: "At least 1,095 days (3 years) physically in Canada in the 5 years before you apply, including at least 730 days as a permanent resident.",
    rules: [
      "Days in Canada before permanent residence (as a worker or student) count as half days, up to 365 days.",
      "Applicants aged 18 to 54 must show English or French at CLB 4 and pass the citizenship test.",
      "You may need to have filed Canadian taxes for at least 3 of the 5 years.",
    ],
    source: {
      label: "IRCC: Citizenship eligibility",
      url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/canadian-citizenship/become-canadian-citizen/eligibility.html",
    },
    checkedOn: "2026-12-14",
  },
  "united-kingdom": {
    summary: "Usually 5 years living in the UK, then 12 months with indefinite leave to remain (permanent residence) before applying.",
    rules: [
      "Skilled Worker holders can usually apply for indefinite leave to remain after 5 years on a qualifying visa.",
      "No more than 450 days outside the UK in the 5 years, and no more than 90 days in the last 12 months.",
      "Spouses of British citizens do not need to wait the 12 months after indefinite leave to remain.",
    ],
    source: { label: "GOV.UK: Apply for citizenship", url: "https://www.gov.uk/apply-citizenship-indefinite-leave-to-remain" },
    checkedOn: "2026-12-14",
  },
  australia: {
    summary: "Lived in Australia on a valid visa for the last 4 years, including the last 12 months as a permanent resident.",
    rules: [
      "No more than 12 months outside Australia in the 4 years, and no more than 90 days in the last 12 months.",
      "Children under 16 in your application must be permanent residents but do not need to meet the residence rule.",
    ],
    source: {
      label: "Home Affairs: Citizenship for permanent residents",
      url: "https://immi.homeaffairs.gov.au/citizenship/become-a-citizen/permanent-resident",
    },
    checkedOn: "2026-12-14",
  },
  "new-zealand": {
    summary: "",
    rules: [],
    source: {
      label: "NZ Government: Citizenship presence requirements",
      url: "https://www.govt.nz/browse/passports-citizenship-and-identity/nz-citizenship/requirements-for-nz-citizenship/presence-requirements/",
    },
    checkedOn: null,
  },
  germany: {
    summary: "",
    rules: [],
    source: { label: "Make it in Germany: Naturalisation", url: "https://www.make-it-in-germany.com/en/living-in-germany/discover-germany/naturalisation" },
    checkedOn: null,
  },
};
