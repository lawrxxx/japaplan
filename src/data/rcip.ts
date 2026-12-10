import type { InfoStatus, RoadmapStage, SourceLink } from "@/lib/types";

/**
 * Canada — Rural Community Immigration Program (RCIP).
 *
 * WHAT THIS FILE CONTAINS AND WHERE IT CAME FROM
 * Everything here comes from a written brief that summarises IRCC's November 2026 announcement.
 * The official canada.ca pages could not be opened from the environment this was built in, so
 * NOTHING here has been checked against the live pages: every record is "needs-verification"
 * with verifiedOn: null, and the official links themselves have not been confirmed to load.
 *
 * Deliberately left out until someone reads the official pages:
 *  - minimum language scores, education levels, wage rules, occupation lists and exemptions
 *  - settlement-fund amounts and government fee amounts for this program
 *  - community websites, priority sectors, eligible occupations, designated employers, vacancies
 *
 * TO UPDATE: open each sourceUrl, confirm the text, fill in the empty fields with what the
 * official page says, then set status: "verified" and verifiedOn: "YYYY-MM-DD" on that record.
 * The UI shows whatever is filled in and falls back to "not published in JapaPlan yet" otherwise.
 */

const NV = "needs-verification" as const;

export const RCIP_SOURCES = {
  overview:
    "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/rural-franco-pilots/rural-immigration-program.html",
  eligibility:
    "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/rural-franco-pilots/rural-immigration-program/eligibility.html",
  workExperience:
    "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/rural-franco-pilots/rural-immigration/eligibility/work-experience.html",
  language:
    "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/rural-franco-pilots/rural-immigration/eligibility/language-test.html",
  education:
    "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/rural-franco-pilots/rural-immigration/eligibility/education-assessment.html",
  funds:
    "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/rural-franco-pilots/rural-immigration/eligibility/settlement-funds.html",
  announcement:
    "https://www.canada.ca/en/immigration-refugees-citizenship/news/2026/11/overview-of-the-rural-community-immigration-program.html",
  /** IRCC-wide pages already used elsewhere in JapaPlan. */
  fees: "https://ircc.canada.ca/english/information/fees/fees.asp",
  biometrics: "https://www.canada.ca/en/immigration-refugees-citizenship/campaigns/biometrics.html",
  medical: "https://www.canada.ca/en/immigration-refugees-citizenship/services/application/medical-police/medical-exams.html",
  police: "https://www.canada.ca/en/immigration-refugees-citizenship/services/application/medical-police/police-certificates.html",
} as const;

export const RCIP_LINKS: Record<keyof typeof RCIP_SOURCES, SourceLink> = {
  overview: { label: "Rural Community Immigration Program — overview (IRCC)", url: RCIP_SOURCES.overview },
  eligibility: { label: "RCIP eligibility (IRCC)", url: RCIP_SOURCES.eligibility },
  workExperience: { label: "RCIP work experience (IRCC)", url: RCIP_SOURCES.workExperience },
  language: { label: "RCIP language test (IRCC)", url: RCIP_SOURCES.language },
  education: { label: "RCIP education assessment (IRCC)", url: RCIP_SOURCES.education },
  funds: { label: "RCIP settlement funds (IRCC)", url: RCIP_SOURCES.funds },
  announcement: { label: "November 2026 announcement: overview of the RCIP (IRCC)", url: RCIP_SOURCES.announcement },
  fees: { label: "IRCC fee list", url: RCIP_SOURCES.fees },
  biometrics: { label: "Biometrics (IRCC)", url: RCIP_SOURCES.biometrics },
  medical: { label: "Medical exams (IRCC)", url: RCIP_SOURCES.medical },
  police: { label: "Police certificates (IRCC)", url: RCIP_SOURCES.police },
};

/** Record-level verification for everything in this file. */
export const RCIP_VERIFICATION: { status: InfoStatus; verifiedOn: string | null; linksChecked: boolean; note: string } = {
  status: NV,
  verifiedOn: null,
  linksChecked: false,
  note: "Not yet checked against the official IRCC pages, and the official links have not yet been confirmed to open. Confirm everything on canada.ca before you act.",
};

export const RCIP_PATHWAY_SLUG = "canada-rcip";

export const RCIP_COPY = {
  heading: "Build your future in rural Canada.",
  subheading:
    "Explore immigration opportunities in smaller Canadian communities and discover whether this pathway could suit your experience.",
  simple:
    "Canada's Rural Community Immigration Program gives eligible skilled workers an opportunity to become permanent residents by taking a job with an approved employer in a participating smaller community.",
  needs: "You need a qualifying job offer from a designated employer and a recommendation from the participating community before you can apply for permanent residence.",
  notAutomatic:
    "This is not an automatic visa route. Using it does not guarantee you a job, a community recommendation or permanent residence. Employers choose who to hire, communities choose who to recommend, and IRCC makes the final decision.",
  employers:
    "You cannot use just any job offer. Your employer must be approved to participate in the program by the relevant community.",
};

/* ------------------------------------------------------------------ */
/* Transition from the pilot                                           */
/* ------------------------------------------------------------------ */

export const RCIP_TRANSITION = {
  announcedOn: "2026-11-09",
  pilotClosesOn: "2027-01-01",
  title: "From pilot to permanent program",
  body: [
    "On November 9, 2026, Canada announced that the Rural Community Immigration Pilot is becoming a permanent Rural Community Immigration Program.",
    "The previous pilot is scheduled to close on January 1, 2027.",
    "JapaPlan describes the permanent program. Rules that applied under the pilot do not automatically apply to the permanent program: check the current IRCC pages for the program you are applying under.",
    "If you were already working with a community or employer under the pilot, ask them and check IRCC's guidance about how the change affects you.",
  ],
  source: RCIP_LINKS.announcement,
  status: NV as InfoStatus,
  verifiedOn: null as string | null,
};

/* ------------------------------------------------------------------ */
/* Requirements                                                        */
/* ------------------------------------------------------------------ */

export type RcipRequirementId = "job-offer" | "recommendation" | "experience" | "language" | "education" | "funds";

export interface RcipRequirement {
  id: RcipRequirementId;
  title: string;
  /** The requirement as given in our source, with no added numbers. */
  rule: string;
  meaning: string;
  prepare: string[];
  source: SourceLink;
  status: InfoStatus;
  verifiedOn: string | null;
}

export const RCIP_REQUIREMENTS: RcipRequirement[] = [
  {
    id: "job-offer",
    title: "Job offer from a designated employer",
    rule: "A valid job offer from a designated employer in a participating community.",
    meaning:
      "An employer in one of the participating communities must offer you a job, and that employer must have been approved (designated) by the community to take part in the program. A job offer from any other employer does not count.",
    prepare: [
      "Choose one or two communities that fit your occupation and family plans.",
      "Find the community's official list of designated employers and its job postings.",
      "Apply to those employers directly. Never pay anyone for a job offer.",
      "Before you accept, confirm with the community that the employer is designated for this program.",
    ],
    source: RCIP_LINKS.eligibility,
    status: NV,
    verifiedOn: null,
  },
  {
    id: "recommendation",
    title: "Community recommendation certificate",
    rule: "A valid community recommendation certificate.",
    meaning:
      "After you have a qualifying job offer, the participating community decides whether to recommend you. You need its recommendation certificate before you can apply to IRCC for permanent residence.",
    prepare: [
      "Read the community's own application instructions and selection criteria.",
      "Have your job offer, work references, language result and education documents ready.",
      "Apply for the recommendation through the community, not through an agent who promises one.",
    ],
    source: RCIP_LINKS.eligibility,
    status: NV,
    verifiedOn: null,
  },
  {
    id: "experience",
    title: "Recent related work experience",
    rule: "At least one year of related work experience (1,560 hours) within the previous three years, subject to applicable exemptions.",
    meaning:
      "In the three years before you apply, you need at least one year (1,560 hours) of work experience related to the job you've been offered. IRCC's page explains what counts and which exemptions apply.",
    prepare: [
      "List every job from the last three years with start and end dates and hours per week.",
      "Ask employers for reference letters showing your duties, hours, pay and dates.",
      "Check IRCC's work-experience page to see what counts and whether any exemption could apply to you.",
    ],
    source: RCIP_LINKS.workExperience,
    status: NV,
    verifiedOn: null,
  },
  {
    id: "language",
    title: "Approved English or French test",
    rule: "An approved English or French language test.",
    meaning:
      "You must take a language test that IRCC approves for this program and meet its minimum result. JapaPlan has not yet verified the minimum score or the list of approved tests, so check both on IRCC's language page before you book.",
    prepare: [
      "Check which tests are approved on IRCC's page before you book: not every English test is accepted.",
      "Find the minimum result that applies to the job you've been offered.",
      "Book early and keep your test report number.",
    ],
    source: RCIP_LINKS.language,
    status: NV,
    verifiedOn: null,
  },
  {
    id: "education",
    title: "Education",
    rule: "An eligible Canadian educational credential or a foreign equivalent.",
    meaning:
      "You need a Canadian educational credential, or a foreign one (for example from Nigeria) that is shown to be equivalent. Foreign credentials are usually proved with an Educational Credential Assessment (ECA). IRCC's page sets out the level required.",
    prepare: [
      "Check the education level required on IRCC's education page.",
      "If your qualifications are from outside Canada, find out whether you need an ECA and which organisations IRCC accepts.",
      "Ask your school early for transcripts: assessments can take weeks or months.",
    ],
    source: RCIP_LINKS.education,
    status: NV,
    verifiedOn: null,
  },
  {
    id: "funds",
    title: "Settlement funds, where required",
    rule: "Sufficient settlement funds where required.",
    meaning:
      "You may need to show you have enough money to support yourself and your family when you arrive. Whether you must show it, and how much, is set by IRCC. JapaPlan has not yet verified the amounts.",
    prepare: [
      "Check on IRCC's settlement-funds page whether this applies to you and how much is needed for your family size.",
      "Keep the money in an account you can get official statements for.",
      "Plan this separately from your fees: it is money you show, not money you spend.",
    ],
    source: RCIP_LINKS.funds,
    status: NV,
    verifiedOn: null,
  },
];

/* ------------------------------------------------------------------ */
/* Communities                                                         */
/* ------------------------------------------------------------------ */

export type CommunityStatus = "confirmed" | "expected";

export const COMMUNITY_STATUS_LABEL: Record<CommunityStatus, string> = {
  confirmed: "Confirmed participant",
  expected: "Expected participant — not yet confirmed",
};

export interface DesignatedEmployer {
  name: string;
  occupation: string;
  jobTitle: string;
  vacancyUrl: string | null;
  source: SourceLink;
  verifiedOn: string;
}

export interface RcipCommunity {
  id: string;
  name: string;
  province: string;
  provinceCode: string;
  status: CommunityStatus;
  statusNote: string;
  /** Official community website for the program. null until confirmed from an official source. */
  website: SourceLink | null;
  prioritySectors: string[];
  eligibleOccupations: string[];
  /** Only employers confirmed on an official community list, with the date they were checked. */
  designatedEmployers: DesignatedEmployer[];
  applicationInstructions: SourceLink | null;
  verifiedOn: string | null;
}

const EXPECTED_NOTE =
  "Took part in the previous pilot and is expected to take part in the permanent program, according to IRCC's November 2026 announcement. Not yet confirmed. Its requirements, employers and vacancies under the permanent program may differ from the pilot.";

function expected(id: string, name: string, province: string, provinceCode: string): RcipCommunity {
  return {
    id,
    name,
    province,
    provinceCode,
    status: "expected",
    statusNote: EXPECTED_NOTE,
    website: null,
    prioritySectors: [],
    eligibleOccupations: [],
    designatedEmployers: [],
    applicationInstructions: null,
    verifiedOn: null,
  };
}

export const RCIP_COMMUNITIES: RcipCommunity[] = [
  expected("pictou-county", "Pictou County", "Nova Scotia", "NS"),
  expected("north-bay", "North Bay", "Ontario", "ON"),
  expected("sudbury", "Sudbury", "Ontario", "ON"),
  expected("timmins", "Timmins", "Ontario", "ON"),
  expected("sault-ste-marie", "Sault Ste. Marie", "Ontario", "ON"),
  expected("thunder-bay", "Thunder Bay", "Ontario", "ON"),
  expected("steinbach", "Steinbach", "Manitoba", "MB"),
  expected("altona-rhineland", "Altona/Rhineland", "Manitoba", "MB"),
  expected("brandon", "Brandon", "Manitoba", "MB"),
  expected("moose-jaw", "Moose Jaw", "Saskatchewan", "SK"),
  expected("claresholm", "Claresholm", "Alberta", "AB"),
  expected("west-kootenay", "West Kootenay", "British Columbia", "BC"),
  expected("north-okanagan-shuswap", "North Okanagan Shuswap", "British Columbia", "BC"),
  expected("peace-liard", "Peace Liard", "British Columbia", "BC"),
];

export function getCommunity(id: string | undefined | null): RcipCommunity | undefined {
  return id ? RCIP_COMMUNITIES.find((c) => c.id === id) : undefined;
}

export const RCIP_PROVINCES = [...new Set(RCIP_COMMUNITIES.map((c) => c.province))];

/** All employers across communities (only verified entries are ever stored). */
export function allDesignatedEmployers(): (DesignatedEmployer & { communityId: string; communityName: string })[] {
  return RCIP_COMMUNITIES.flatMap((c) => c.designatedEmployers.map((e) => ({ ...e, communityId: c.id, communityName: c.name })));
}

/* ------------------------------------------------------------------ */
/* Roadmap                                                             */
/* ------------------------------------------------------------------ */

export const RCIP_STAGES: RoadmapStage[] = [
  { id: "rcip-understand", index: 1, title: "Understand the program", description: "Learn how the RCIP works and what it does not promise.", weight: 0.05, absorbs: ["research"] },
  { id: "rcip-communities", index: 2, title: "Identify suitable participating communities", description: "Shortlist communities that fit your work and family.", weight: 0.07 },
  { id: "rcip-employers", index: 3, title: "Research designated employers", description: "Find employers each community has approved.", weight: 0.08 },
  { id: "rcip-job-offer", index: 4, title: "Find a qualifying job offer", description: "Apply to designated employers and secure an offer.", weight: 0.2 },
  { id: "rcip-experience", index: 5, title: "Prepare work experience evidence", description: "Reference letters and proof of hours.", weight: 0.07, absorbs: ["documents"] },
  { id: "rcip-language", index: 6, title: "Complete language testing", description: "Take an approved English or French test.", weight: 0.1, absorbs: ["exams"] },
  { id: "rcip-education", index: 7, title: "Obtain an educational credential assessment where required", description: "Prove your education is equivalent.", weight: 0.1 },
  { id: "rcip-funds", index: 8, title: "Prepare settlement funds", description: "Build and document the money you may need to show.", weight: 0.06 },
  { id: "rcip-recommendation", index: 9, title: "Obtain community recommendation", description: "Apply to the community for its recommendation.", weight: 0.09 },
  { id: "rcip-apply", index: 10, title: "Prepare and submit your permanent residence application", description: "Apply to IRCC, pay fees, give biometrics and complete medicals.", weight: 0.13, absorbs: ["application-prep", "submission"] },
  { id: "rcip-settle", index: 11, title: "Prepare for relocation and settlement", description: "Travel, housing and your first weeks.", weight: 0.05, absorbs: ["pre-departure", "settlement"] },
];
