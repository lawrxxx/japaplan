import type { CountrySlug, MigrationProfile, Pathway, SourceLink } from "@/lib/types";

/**
 * Centralised immigration knowledge base for:
 *  - Family migration across all five countries
 *  - Conditional Nigeria-specific document and test preparation
 *  - Settlement, post-arrival essentials and status progression (Temporary -> PR -> Citizenship)
 *  - Refusals, inadmissibility, appeals and qualified legal adviser registries
 *  - Information maintenance review cadence
 */

/* ============================== FAMILY MIGRATION ============================== */

export interface CountryFamilyRules {
  country: CountrySlug;
  countryName: string;
  partnerRecognition: string;
  dependantChildren: string;
  spouseWorkRights: string;
  childStudyRights: string;
  financialImpact: string;
  parentMigration: string;
  settlementNotes: string;
  source: SourceLink;
}

export const FAMILY_RULES_BY_COUNTRY: Record<CountrySlug, CountryFamilyRules> = {
  canada: {
    country: "canada",
    countryName: "Canada",
    partnerRecognition: "Recognises legally married spouses and common-law partners who have lived together continuously for at least 12 months.",
    dependantChildren: "Unmarried children under age 22 (or older if financially dependent due to a physical or mental condition). Non-accompanying children must still be declared and medically examined.",
    spouseWorkRights: "Spouses of permanent residence applicants gain full work rights upon landing. Spousal Open Work Permits for temporary work and study permit holders are restricted by occupation tier and study level under current IRCC rules.",
    childStudyRights: "Dependent children of most work and study permit holders can attend Canadian public primary and secondary schools.",
    financialImpact: "Each family member increases Express Entry settlement funds, study living funds and federal processing fees.",
    parentMigration: "The Parents and Grandparents Program (PGP) is intake-capped and lottery-based; the Super Visa offers long-term multi-year visits with mandatory private health insurance.",
    settlementNotes: "Accompanying dependants on Express Entry, PNP, AIP or RCIP receive permanent residence at the same time as the principal applicant.",
    source: { label: "IRCC Family Sponsorship & Dependants", url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/family-sponsorship.html" },
  },
  "united-kingdom": {
    country: "united-kingdom",
    countryName: "United Kingdom",
    partnerRecognition: "Recognises legally married spouses, civil partners and unmarried partners who have been in a genuine relationship similar to marriage for at least 2 years.",
    dependantChildren: "Children under 18 at initial application. Where only one parent is relocating, the Home Office applies strict sole-responsibility or serious-compelling-reasons tests.",
    spouseWorkRights: "Eligible Skilled Worker and Global Talent dependant partners receive full work rights (excluding working as a professional sportsperson). Care Worker (SOC 6135/6136) and most taught-Master's Student visas do NOT allow new dependants.",
    childStudyRights: "Dependent children can attend UK state schools while holding valid dependant leave.",
    financialImpact: "Each dependant pays their own visa application fee, full Immigration Health Surcharge (unless Health & Care exempt) and additional maintenance funds.",
    parentMigration: "The UK Adult Dependent Relative visa has an extremely high threshold requiring proven long-term personal care unavailable in the home country.",
    settlementNotes: "Eligible Skilled Worker and Partner dependants typically qualify for Indefinite Leave to Remain (ILR) after 5 years of qualifying continuous residence.",
    source: { label: "GOV.UK Family & Dependant Visas", url: "https://www.gov.uk/uk-family-visa" },
  },
  australia: {
    country: "australia",
    countryName: "Australia",
    partnerRecognition: "Recognises married spouses and de facto partners (usually 12+ months living together, unless the relationship is officially registered in an eligible Australian state).",
    dependantChildren: "Children under 18, or aged 18 to 23 who remain wholly or substantially financially dependent on the parent.",
    spouseWorkRights: "Partners included on Subclass 189, 190, 491, 186 and 482 visas generally receive full work rights; Student 500 dependant work hours depend on whether the student is in coursework or research.",
    childStudyRights: "Permanent visa children attend Australian public schools free; temporary visa children (such as Subclass 482 or 500) may pay state public school tuition fees depending on the state.",
    financialImpact: "Secondary applicants add significant visa application charges, plus a potential second visa charge if adult dependants lack Functional English.",
    parentMigration: "Parent visas exist (Contributory and Non-Contributory) but involve very high fees or multi-decade waiting queues.",
    settlementNotes: "Dependants included on Subclass 189, 190 or 186 receive permanent residence directly; Subclass 491 dependants transition together to Subclass 191.",
    source: { label: "Home Affairs Including Family Members", url: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing" },
  },
  "new-zealand": {
    country: "new-zealand",
    countryName: "New Zealand",
    partnerRecognition: "Requires verifiable proof of living together in a genuine and stable relationship (marriage alone without living together is generally not enough).",
    dependantChildren: "Dependent children aged 24 or under who are single and financially reliant on the parent (age 19 or under for some temporary visas).",
    spouseWorkRights: "Partner work rights under AEWV depend on the main worker's occupation skill level and wage threshold; partners of Skilled Migrant and Green List residents gain open work rights.",
    childStudyRights: "Dependent children of eligible work visa and resident visa holders qualify as domestic students at New Zealand state schools.",
    financialImpact: "Each partner or child submits a separate linked application with its own visa fee, medical exam and living-cost budgeting.",
    parentMigration: "New Zealand operates a capped Parent Resident Visa ballot with high sponsor income requirements, plus a Parent Retirement Resident Visa.",
    settlementNotes: "Partners and dependent children included in a Skilled Migrant or Green List application obtain residence alongside the principal applicant.",
    source: { label: "Immigration NZ Family Visas", url: "https://www.immigration.govt.nz/new-zealand-visas/preparing-a-visa-application/support-family" },
  },
  germany: {
    country: "germany",
    countryName: "Germany",
    partnerRecognition: "Germany generally requires a legally valid marriage or registered civil partnership for family reunification; unmarried partners do not qualify for standard spouse reunification.",
    dependantChildren: "Unmarried minor children under age 18. Children aged 16 to 17 joining later without both parents may face strict German C1 language rules.",
    spouseWorkRights: "Spouses joining skilled workers, EU Blue Card holders or researchers generally receive unrestricted permission to work in Germany.",
    childStudyRights: "Children have access to Germany's public schools and Kita (daycare) system once registered locally.",
    financialImpact: "Sponsor must prove sufficient household income and adequate apartment living space without claiming public welfare. Nigerian civil certificates typically require German embassy verification.",
    parentMigration: "Skilled Immigration Act reforms created narrow options to bring parents of certain skilled workers who first obtained permits from March 2024 onward, provided full financial livelihood and private health insurance are secured (private insurance for older parents is often expensive).",
    settlementNotes: "Spouses can build independent residence rights and apply for a Settlement Permit once German residence and language requirements are met.",
    source: { label: "Make it in Germany: Family Reunification", url: "https://www.make-it-in-germany.com/en/living-in-germany/family-reunification/spouses-non-eu-countries" },
  },
};

export const FAMILY_CUSTODY_AND_CONSENT_NOTES: string[] = [
  "Children from previous relationships: Immigration authorities require clear proof of legal custody and formal notarised consent from the non-accompanying biological parent (or a court order granting sole custody) before issuing a visa for a minor child.",
  "Non-accompanying dependants: Even if your spouse or child is not travelling with you now, you MUST still declare them honestly on your application. Omitting a family member can permanently bar you from sponsoring them later and can be treated as misrepresentation.",
  "Unmarried and de facto partners: Rules differ sharply across destinations. Canada, the UK, Australia and New Zealand recognise documented cohabiting partners under strict evidence rules, while Germany generally requires legal marriage.",
];

/* ============================== NIGERIA-SPECIFIC PREPARATION ============================== */

export interface NigeriaPrepItem {
  id: string;
  title: string;
  appliesWhen: string;
  guidance: string;
  countries?: CountrySlug[];
  categories?: Pathway["category"][];
  requiresFamily?: boolean;
  requiresRegulated?: boolean;
}

export const NIGERIA_PREP_ITEMS: NigeriaPrepItem[] = [
  {
    id: "ng-passport",
    title: "Valid Nigerian international passport",
    appliesWhen: "All destinations and visa routes",
    guidance: "Ensure your e-passport has at least 12 to 24 months validity remaining (especially for multi-year visas) and matches your name across certificates, bank accounts and civil records.",
  },
  {
    id: "ng-transcripts",
    title: "Official academic certificates and sealed university/polytechnic transcripts",
    appliesWhen: "Post-secondary skilled, study and professional routes",
    guidance: "Nigerian universities and polytechnics often take several weeks or months to process transcripts and verification letters for WES, Ecctis, NZQA or ZAB. Request them early and check whether your institution sends transcripts electronically.",
  },
  {
    id: "ng-police",
    title: "Nigeria Police Character Certificate (POSSAP / Force CID Alagbon)",
    appliesWhen: "Permanent residence, work, healthcare, family and long-stay visas",
    guidance: "Apply through the official Nigeria Police Force portal (POSSAP) or Force CID Alagbon, Lagos, with biometric fingerprint capture. Do not apply too early because police clearances typically expire within 3 to 6 months for visa filing.",
  },
  {
    id: "ng-uk-tb",
    title: "UK-approved Tuberculosis (TB) screening certificate",
    appliesWhen: "United Kingdom visas longer than 6 months for residents of Nigeria",
    guidance: "Must be taken ONLY at a UK Home Office-approved clinic (IOM Migration Health Assessment Centre in Lagos or Abuja). Certificates from non-approved Nigerian hospitals are rejected. Valid for 6 months.",
    countries: ["united-kingdom"],
  },
  {
    id: "ng-panel-medical",
    title: "Immigration panel medical exam (IOM / approved panel physician)",
    appliesWhen: "Canada, Australia and New Zealand visas",
    guidance: "Use only an official IRCC, Home Affairs or Immigration NZ panel physician (such as IOM Lagos/Abuja or listed clinics). Bring your passport and any requested IME/HAP/eMedical referral letter.",
    countries: ["canada", "australia", "new-zealand"],
  },
  {
    id: "ng-biometrics",
    title: "Visa Application Centre (VFS / TLScontact / Embassy) biometrics",
    appliesWhen: "All destinations after online submission or appointment booking",
    guidance: "Canada (VFS Global), UK (VFS/TLScontact), Australia (VFS biometrics) and Germany (Consulate General Lagos / Embassy Abuja) require in-person fingerprint and photo capture. German national visa appointment waitlists in Nigeria can be several months, so join the official waitlist early.",
  },
  {
    id: "ng-proof-of-funds",
    title: "Verifiable bank statements and lawful source-of-funds trail",
    appliesWhen: "Routes with settlement funds, study funds or German blocked account (Sperrkonto)",
    guidance: "Avoid sudden unexplained lump-sum deposits right before applying. Keep 4 to 6 months of clean bank statements, salary inflows, fixed-deposit letters or documented asset-sale evidence. For Germany's Student Visa or Opportunity Card, transfer funds into an approved German blocked account (Sperrkonto) well ahead of your embassy date.",
  },
  {
    id: "ng-employment",
    title: "Employer reference letters, payslips, contracts and tax records",
    appliesWhen: "Skilled work and permanent residence routes",
    guidance: "Prepare detailed reference letters on company letterhead stating your job title, exact start/end dates, weekly hours, salary and actual day-to-day duties matching your occupation code, backed by payslips, bank salary credits, employment contracts and PAYE/tax receipts.",
    categories: ["skilled-pr", "work", "healthcare", "regional"],
  },
  {
    id: "ng-civil",
    title: "NPC birth certificates, registry marriage certificate and affidavits",
    appliesWhen: "All applicants (and especially family/partner applications or German document verification)",
    guidance: "Use National Population Commission (NPC) birth certificates or attestations of birth and federal/registry marriage certificates rather than informal church or mosque certificates alone. Keep consistent name spellings and court-stamped change-of-name documents plus newspaper publication where names differ.",
  },
  {
    id: "ng-legalisation",
    title: "Document authentication, Federal Ministry legalisation and certified translations",
    appliesWhen: "Germany visas, foreign credential checks or non-English documents",
    guidance: "Documents not in English (or German for Germany) require certified translations. Germany frequently conducts formal verification of Nigerian civil documents through the Embassy/Consulate, which adds extra processing time and verification fees.",
    countries: ["germany"],
  },
  {
    id: "ng-custody",
    title: "Child custody orders and non-accompanying parent consent",
    appliesWhen: "Applicants with dependent children, especially from a previous relationship",
    guidance: "Prepare notarised parental consent forms, copies of the other parent's ID, or certified court custody orders well before filing.",
    requiresFamily: true,
  },
  {
    id: "ng-good-standing",
    title: "Certificate of Good Standing from Nigerian professional regulator",
    appliesWhen: "Regulated professions (MDCN, NMCN, PCN, MRTB, COREN, TRCN, ICAN, etc.)",
    guidance: "Destination regulators almost always request a Letter or Certificate of Good Standing sent directly from your Nigerian council. Check council processing times and keep your annual practising licence current before requesting verification.",
    requiresRegulated: true,
  },
];

export function nigeriaPrepForProfile(profile: MigrationProfile, pathway: Pathway): NigeriaPrepItem[] {
  const hasFamily = (profile.dependants ?? 0) > 0 || profile.maritalStatus === "married" || profile.maritalStatus === "partner";
  const hasRegulated = Boolean(profile.professional?.field && profile.professional.field !== "none");
  return NIGERIA_PREP_ITEMS.filter((item) => {
    if (item.countries && !item.countries.includes(pathway.country)) return false;
    if (item.categories && !item.categories.includes(pathway.category)) return false;
    if (item.requiresFamily && !hasFamily) return false;
    if (item.requiresRegulated && !hasRegulated) return false;
    return true;
  });
}

/* ============================== SETTLEMENT & POST-ARRIVAL ============================== */

export interface StatusStageExplanation {
  stage: string;
  whatItMeans: string;
  typicalRightsAndLimits: string;
}

export const IMMIGRATION_STATUS_LADDER: StatusStageExplanation[] = [
  {
    stage: "Temporary visa / entry clearance",
    whatItMeans: "Permission to travel to and stay in a country for a fixed purpose and fixed period (such as studying, visiting, or sponsored work).",
    typicalRightsAndLimits: "Usually tied to specific work, study or employer conditions. Does NOT guarantee permanent residence and requires renewal or switching before expiry.",
  },
  {
    stage: "Residence permit (temporary or provisional)",
    whatItMeans: "A renewable card or digital status letting you live in the country for a defined period (for example German Aufenthaltserlaubnis or Australian Subclass 491).",
    typicalRightsAndLimits: "Often carries conditions on employer, region or income. Missing renewal deadlines or breaching conditions can end your lawful stay.",
  },
  {
    stage: "Permanent residence (PR / ILR / Settlement Permit)",
    whatItMeans: "Long-term right to live, work and study without employer sponsorship or visa expiry (Canadian PR, UK ILR, Australian PR, NZ Resident/Permanent Resident, German Niederlassungserlaubnis).",
    typicalRightsAndLimits: "Grants access to most public healthcare and social benefits, but still requires maintaining residency obligations (and avoiding serious offences) and does not grant a passport or full voting rights.",
  },
  {
    stage: "Citizenship",
    whatItMeans: "Full legal membership of the destination country after meeting physical presence, good character, language and civic/integration test rules.",
    typicalRightsAndLimits: "Entitles you to apply for that country's passport and vote. Check dual-citizenship rules (all five JapaPlan countries permit dual citizenship with Nigeria under current rules, subject to specific legal conditions).",
  },
];

export interface CountrySettlementGuide {
  country: CountrySlug;
  countryName: string;
  firstWeekTasks: string[];
  taxAndSocialId: string;
  healthcareAndInsurance: string;
  employerChangeRules: string;
  prAndCitizenshipPath: string;
  source: SourceLink;
}

export const SETTLEMENT_BY_COUNTRY: Record<CountrySlug, CountrySettlementGuide> = {
  canada: {
    country: "canada",
    countryName: "Canada",
    firstWeekTasks: [
      "Complete port-of-entry landing and verify your COPR, work permit or study permit has zero spelling or condition errors before leaving the airport.",
      "Apply for a Social Insurance Number (SIN) at Service Canada.",
      "Open a Canadian bank account and register for provincial health insurance (note any provincial waiting period).",
    ],
    taxAndSocialId: "Social Insurance Number (SIN) is required before working or receiving salary; file annual federal/provincial tax returns with CRA.",
    healthcareAndInsurance: "Provincial public healthcare (such as OHIP, MSP, AHCIP) covers eligible residents; buy private bridge insurance if your province has a waiting period.",
    employerChangeRules: "Closed (employer-specific) work permit holders CANNOT switch employers until a new work permit is approved (or authorised under IRCC public policy). PR holders can work freely for any employer.",
    prAndCitizenshipPath: "Permanent residents can apply for Canadian citizenship after 1,095 days (3 years) physically present in Canada within the preceding 5 years, filing required taxes and passing language/citizenship tests.",
    source: { label: "IRCC Prepare for Life in Canada", url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/new-immigrants/prepare-life-canada.html" },
  },
  "united-kingdom": {
    country: "united-kingdom",
    countryName: "United Kingdom",
    firstWeekTasks: [
      "Confirm access to your UKVI eVisa digital status account and generate share codes for your employer and landlord.",
      "Apply for a National Insurance (NI) number if not automatically printed on your immigration record.",
      "Register with a local GP (doctor) clinic and set up a UK bank account.",
    ],
    taxAndSocialId: "National Insurance (NI) number and HMRC PAYE tax registration; keep payslips and P60s carefully for future ILR applications.",
    healthcareAndInsurance: "NHS access is covered through the Immigration Health Surcharge (or Health & Care exemption); register with an NHS GP promptly.",
    employerChangeRules: "Skilled Worker and Health & Care Worker holders must apply to update their visa with a new Certificate of Sponsorship BEFORE starting work for a different employer.",
    prAndCitizenshipPath: "Most Skilled Worker, Health & Care and Family routes qualify for ILR after 5 continuous years (Global Talent / Innovator Founder in 3 years), plus Life in the UK test and English B1. British citizenship typically follows 12 months after ILR (or immediately if married to a British citizen).",
    source: { label: "GOV.UK Indefinite Leave to Remain", url: "https://www.gov.uk/indefinite-leave-to-remain" },
  },
  australia: {
    country: "australia",
    countryName: "Australia",
    firstWeekTasks: [
      "Apply online for a Tax File Number (TFN) through the Australian Taxation Office.",
      "Enrol in Medicare (for PR holders and eligible visas) or maintain compliant private health cover (OVHC/OSHC) for temporary visas.",
      "Open an Australian bank account and set up a superannuation fund with your employer.",
    ],
    taxAndSocialId: "Tax File Number (TFN) with the ATO and superannuation retirement account.",
    healthcareAndInsurance: "Permanent residents receive Medicare; temporary Student (500) and Skills in Demand (482) visa holders must maintain compliant private health insurance as a mandatory visa condition.",
    employerChangeRules: "Subclass 482 holders have up to 180 days at a time (365 days total across visa validity) to find a new approved sponsor if employment ends, and must follow occupation conditions.",
    prAndCitizenshipPath: "Permanent residents generally qualify for Australian citizenship after 4 years of lawful residence including at least 12 months as a permanent resident, plus the citizenship test.",
    source: { label: "Home Affairs Settling in Australia", url: "https://immi.homeaffairs.gov.au/settling-in-australia" },
  },
  "new-zealand": {
    country: "new-zealand",
    countryName: "New Zealand",
    firstWeekTasks: [
      "Apply for an IRD tax number with Inland Revenue so you are not taxed at the high non-declaration rate.",
      "Open a New Zealand bank account and verify your visa conditions via RealMe / Immigration Online.",
      "Enrol with a local medical centre (GP) if eligible for publicly funded healthcare (work visas of 2+ years and residents).",
    ],
    taxAndSocialId: "Inland Revenue Department (IRD) number; residents can also join KiwiSaver retirement savings.",
    healthcareAndInsurance: "Residents and work visa holders with 2+ years continuous validity generally qualify for publicly funded healthcare; shorter work visas and students require private medical insurance.",
    employerChangeRules: "AEWV holders are tied to their accredited employer, role and location; changing employers requires applying for a Job Change variation before switching.",
    prAndCitizenshipPath: "After holding a Resident Visa for 2 years and meeting travel/commitment rules, residents can apply for a Permanent Resident Visa (no travel expiry). Citizenship generally requires 5 years as a resident.",
    source: { label: "Live & Work New Zealand", url: "https://www.live-work.immigration.govt.nz/" },
  },
  germany: {
    country: "germany",
    countryName: "Germany",
    firstWeekTasks: [
      "Complete mandatory local address registration (Anmeldung) at the Burgeramt within 14 days of moving into your apartment.",
      "Receive your Tax ID (Steuer-ID) by post and activate your German statutory or private health insurance.",
      "Book your appointment with the local Foreigners Authority (Auslanderbehorde) to convert your entry visa into a residence permit card (eAT) before the entry visa expires.",
    ],
    taxAndSocialId: "Steuer-ID (Tax ID) and Sozialversicherungsnummer (social security number) issued automatically after Anmeldung and health insurance registration.",
    healthcareAndInsurance: "Health insurance (statutory GKV or compliant private PKV) is legally mandatory from day one for everyone living in Germany.",
    employerChangeRules: "EU Blue Card and Skilled Worker holders must notify or obtain approval from the Auslanderbehorde when changing employers during the initial restricted period (commonly the first 12 months).",
    prAndCitizenshipPath: "Skilled workers can apply for a Settlement Permit (Niederlassungserlaubnis) after 3 years (or 21 to 27 months for EU Blue Card holders depending on German A1/B1 level). Naturalisation as a German citizen is generally possible after 5 years of lawful residence with German B1 and financial self-sufficiency.",
    source: { label: "Make it in Germany: Living & Settling", url: "https://www.make-it-in-germany.com/en/living-in-germany" },
  },
};

/* ============================== REFUSALS & IMMIGRATION PROBLEMS ============================== */

export interface RefusalTopic {
  title: string;
  explanation: string;
  practicalCaution: string;
}

export const REFUSAL_TOPICS: RefusalTopic[] = [
  {
    title: "Incomplete applications and inconsistent documents",
    explanation: "Missing forms, unsigned letters, uncertified translations or contradictory dates and job titles between your CV, employment letters and application forms are among the most common reasons for refusal.",
    practicalCaution: "Cross-check every name, date of birth, work date and employer detail across all documents before paying non-refundable government fees.",
  },
  {
    title: "Insufficient or poorly explained financial evidence",
    explanation: "Officers regularly refuse applications where bank balances briefly spiked right before filing (lump-sum deposits without explanation), statements are outdated, or sponsor relationships are undocumented.",
    practicalCaution: "Maintain transparent, seasoned funds with clear documentation of salary savings, investments or lawful asset sales.",
  },
  {
    title: "Misrepresentation and document fraud",
    explanation: "Submitting forged bank statements, fake job offers, altered transcripts or omitting a prior visa refusal or family member is treated as serious misrepresentation, carrying bans of up to 5 years (Canada), 10 years (UK) or 3 to 10 years (Australia).",
    practicalCaution: "Never allow an agent to alter documents or hide past refusals on your behalf. You remain legally responsible for everything submitted in your name.",
  },
  {
    title: "Previous visa refusals, overstays and admissibility issues",
    explanation: "Prior refusals, visa overstays, criminal convictions or certain serious medical conditions must be declared honestly across all five countries (note that Canada, the UK, Australia and New Zealand share immigration data under Five Eyes agreements).",
    practicalCaution: "Request your official refusal reasons (such as GCMS notes for Canada or refusal notices) and address the root cause before reapplying.",
  },
  {
    title: "Appeals, administrative reviews, reconsideration and restoration",
    explanation: "Not every refused visa has a right of appeal. Depending on the country and route, options may include administrative review (for caseworker error), judicial review, reconsideration, restoration of status (if inside the country within a strict deadline), or submitting a stronger fresh application.",
    practicalCaution: "Deadlines for appeals, administrative reviews and status restoration are strict (often 14 to 90 days). Seek regulated legal advice immediately if you face a refusal, ban, overstay or removal notice.",
  },
];

export const LICENSED_ADVISER_REGISTRIES: { country: string; body: string; url: string }[] = [
  { country: "Canada", body: "College of Immigration and Citizenship Consultants (CICC) or Canadian provincial law societies", url: "https://college-ic.ca/" },
  { country: "United Kingdom", body: "Immigration Advice Authority (IAA, formerly OISC) or Solicitors Regulation Authority (SRA)", url: "https://www.gov.uk/find-an-immigration-adviser" },
  { country: "Australia", body: "Office of the Migration Agents Registration Authority (OMARA)", url: "https://www.mara.gov.au/" },
  { country: "New Zealand", body: "Immigration Advisers Authority (IAA New Zealand)", url: "https://www.iaa.govt.nz/" },
  { country: "Germany", body: "Rechtsanwaltskammer (licensed German Fachanwalt fur Migrationsrecht / immigration lawyers)", url: "https://www.brak.de/" },
];

/* ============================== MAINTENANCE SCHEDULE ============================== */

export const MAINTENANCE_SCHEDULE: { area: string; cadence: string; scope: string }[] = [
  { area: "Programme availability & caps", cadence: "Weekly", scope: "Open/paused/closed status for pilots, draws, provincial streams and intake caps." },
  { area: "Salary & financial thresholds", cadence: "Monthly or on announcement", scope: "UK going rates, Germany EU Blue Card thresholds, Canada LICO settlement funds, blocked account amounts." },
  { area: "Occupation lists", cadence: "Monthly or on update", scope: "Australia CSOL/MLTSSL, NZ Green List, UK Immigration Salary List, Canada category-based NOCs." },
  { area: "Government fees", cadence: "Monthly or on update", scope: "IRCC, Home Office/IHS, Home Affairs, Immigration NZ and German mission fees." },
  { area: "Professional regulators", cadence: "Quarterly", scope: "GMC, NMC, HCPC, MCC, AMC, AHPRA, MCNZ, Approbation and credential evaluation rules." },
  { area: "Core educational guides", cadence: "Every 6 months", scope: "Nigeria document preparation, family consent rules, settlement guides and refusal explanations." },
];
