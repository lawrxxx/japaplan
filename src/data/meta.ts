/**
 * Internal dataset metadata.
 * Keep official source URLs and update dates here for internal checks.
 */
export const DATASET_COMPILED_ON = "2026-12-10";
export const DATASET_BASIS =
  "Prepared from official government immigration websites. Always check the official link before you apply or pay any government fee, as rules and fees can change.";

export const OFFICIAL_SITES = {
  canada: "https://www.canada.ca/en/immigration-refugees-citizenship.html",
  "united-kingdom": "https://www.gov.uk/government/organisations/uk-visas-and-immigration",
  australia: "https://immi.homeaffairs.gov.au/",
  "new-zealand": "https://www.immigration.govt.nz/",
  germany: "https://www.make-it-in-germany.com/en/",
} as const;
