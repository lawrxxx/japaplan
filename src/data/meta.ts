/**
 * Dataset metadata.
 *
 * IMPORTANT: Every fee and rule in /src/data was compiled from the last-known figures
 * published on the official government sites listed in each record. They have NOT been
 * re-checked live against those pages, so every record ships with
 * status "needs-verification" and verifiedOn: null.
 *
 * To mark a record verified: open each sourceUrl, confirm every figure, update the value
 * if needed, then set status: "verified" and verifiedOn: "YYYY-MM-DD" on that record.
 */
export const DATASET_COMPILED_ON = "2026-12-10";
export const DATASET_BASIS =
  "Compiled from last-known figures published on official government immigration websites. Not yet re-verified against the live pages.";

export const OFFICIAL_SITES = {
  canada: "https://www.canada.ca/en/immigration-refugees-citizenship.html",
  "united-kingdom": "https://www.gov.uk/government/organisations/uk-visas-and-immigration",
  australia: "https://immi.homeaffairs.gov.au/",
} as const;
