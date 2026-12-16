import type { OccupationGroup, SourceLink } from "@/lib/types";

/**
 * Australia skilled migration: official reference data.
 *
 * Every figure here was read from the Department of Home Affairs on CHECKED_ON:
 * - occupations, lists, visas and assessing authorities: the skilled occupation list feed
 *   behind immi.homeaffairs.gov.au/visas/working-in-australia/skill-occupation-list
 * - points: the subclass 189, 190 and 491 points tables
 * - English levels: the competent, proficient and superior English pages
 * - visa charges: the Home Affairs visa pricing feed
 * Only a curated subset of the ~700 listed occupations is included. Anything not listed
 * here is sent to the official list rather than guessed.
 */

export const AU_SKILLED_PATHWAY_SLUG = "australia-skilled-migration";
export const AU_CHECKED_ON = "2026-12-16";

const HA = "https://immi.homeaffairs.gov.au";
export const AU_LINKS = {
  occupationList: { label: "Home Affairs: skilled occupation list", url: `${HA}/visas/working-in-australia/skill-occupation-list` },
  skillsAssessment: { label: "Home Affairs: skills assessment", url: `${HA}/visas/working-in-australia/skills-assessment` },
  pointsTable189: { label: "Home Affairs: points table (subclass 189)", url: `${HA}/visas/getting-a-visa/visa-listing/skilled-independent-189/points-table` },
  pointsCalculator: { label: "Home Affairs: points calculator", url: `${HA}/help-support/tools/points-calculator` },
  competentEnglish: { label: "Home Affairs: competent English", url: `${HA}/help-support/meeting-our-requirements/english-language/competent-english` },
  proficientEnglish: { label: "Home Affairs: proficient English", url: `${HA}/help-support/meeting-our-requirements/english-language/proficient-english` },
  superiorEnglish: { label: "Home Affairs: superior English", url: `${HA}/help-support/meeting-our-requirements/english-language/superior-english` },
  skillSelect: { label: "Home Affairs: SkillSelect", url: `${HA}/visas/working-in-australia/skillselect` },
  pricing: { label: "Home Affairs: visa pricing", url: `${HA}/visas/getting-a-visa/fees-and-charges/current-visa-pricing` },
  policyChanges: { label: "Home Affairs: migration policy changes", url: `${HA}/help-support/australian-government-migration-policy-changes` },
  v189: { label: "Home Affairs: subclass 189", url: `${HA}/visas/getting-a-visa/visa-listing/skilled-independent-189/points-tested` },
  v190: { label: "Home Affairs: subclass 190", url: `${HA}/visas/getting-a-visa/visa-listing/skilled-nominated-190` },
  v491: { label: "Home Affairs: subclass 491", url: `${HA}/visas/getting-a-visa/visa-listing/skilled-work-regional-provisional-491` },
  v494: { label: "Home Affairs: subclass 494", url: `${HA}/visas/getting-a-visa/visa-listing/skilled-employer-sponsored-regional-494/employer-sponsored-stream` },
  v482: { label: "Home Affairs: subclass 482 Core Skills", url: `${HA}/visas/getting-a-visa/visa-listing/skills-in-demand-visa-subclass-482/core-skills-stream` },
  v186: { label: "Home Affairs: subclass 186 Direct Entry", url: `${HA}/visas/getting-a-visa/visa-listing/employer-nomination-scheme-186/direct-entry-stream` },
} satisfies Record<string, SourceLink>;

export type AuList = "MLTSSL" | "STSOL" | "ROL" | "CSOL";
export type AuSubclass = "189" | "190" | "491" | "494" | "482" | "186";

export const AU_LIST_LABEL: Record<AuList, string> = {
  MLTSSL: "Medium and Long-term Strategic Skills List",
  STSOL: "Short-term Skilled Occupation List",
  ROL: "Regional Occupation List",
  CSOL: "Core Skills Occupation List",
};

export interface AuOccupation {
  title: string;
  anzsco: string;
  group: OccupationGroup;
  lists: AuList[];
  /** Visas from AU_SUBCLASSES this occupation is listed for. */
  visas: AuSubclass[];
  /** Assessing authority codes, see AU_AUTHORITIES. */
  authorities: string[];
}

export const AU_OCCUPATIONS: AuOccupation[] = [
  { title: "Registered Nurse (Medical)", anzsco: "254418", group: "nursing-midwifery", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["ANMAC"] },
  { title: "Registered Nurse (Aged Care)", anzsco: "254412", group: "nursing-midwifery", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["ANMAC"] },
  { title: "Registered Nurse (Mental Health)", anzsco: "254422", group: "nursing-midwifery", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["ANMAC"] },
  { title: "Registered Nurse (Paediatrics)", anzsco: "254425", group: "nursing-midwifery", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["ANMAC"] },
  { title: "Registered Nurse (Surgical)", anzsco: "254424", group: "nursing-midwifery", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["ANMAC"] },
  { title: "Registered Nurse (Critical Care and Emergency)", anzsco: "254415", group: "nursing-midwifery", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["ANMAC"] },
  { title: "Midwife", anzsco: "254111", group: "nursing-midwifery", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["ANMAC"] },
  { title: "General Practitioner", anzsco: "253111", group: "medical-doctor", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["MedBA"] },
  { title: "Resident Medical Officer", anzsco: "253112", group: "medical-doctor", lists: ["CSOL", "STSOL"], visas: ["190", "491", "494", "482", "186"], authorities: ["MedBA"] },
  { title: "Medical Practitioners nec", anzsco: "253999", group: "medical-doctor", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["MedBA"] },
  { title: "Anaesthetist", anzsco: "253211", group: "medical-doctor", lists: ["CSOL", "ROL"], visas: ["491", "494", "482", "186"], authorities: ["MedBA"] },
  { title: "Paediatrician", anzsco: "253321", group: "medical-doctor", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["MedBA"] },
  { title: "Obstetrician and Gynaecologist", anzsco: "253913", group: "medical-doctor", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["MedBA"] },
  { title: "Psychiatrist", anzsco: "253411", group: "medical-doctor", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["MedBA"] },
  { title: "Surgeon (General)", anzsco: "253511", group: "medical-doctor", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["MedBA"] },
  { title: "Physiotherapist", anzsco: "252511", group: "allied-health", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["APC"] },
  { title: "Hospital Pharmacist", anzsco: "251511", group: "allied-health", lists: ["CSOL", "STSOL"], visas: ["190", "491", "494", "482", "186"], authorities: ["APharmC"] },
  { title: "Retail Pharmacist", anzsco: "251513", group: "allied-health", lists: ["CSOL", "STSOL"], visas: ["190", "491", "494", "482", "186"], authorities: ["APharmC"] },
  { title: "Medical Laboratory Scientist", anzsco: "234611", group: "allied-health", lists: ["MLTSSL"], visas: ["189", "190", "491", "494"], authorities: ["AIMS"] },
  { title: "Medical Diagnostic Radiographer", anzsco: "251211", group: "allied-health", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["ASMIRT"] },
  { title: "Occupational Therapist", anzsco: "252411", group: "allied-health", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["OTC"] },
  { title: "Dentist", anzsco: "252312", group: "allied-health", lists: ["CSOL", "ROL"], visas: ["491", "494", "482", "186"], authorities: ["ADC"] },
  { title: "Optometrist", anzsco: "251411", group: "allied-health", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["OCANZ"] },
  { title: "Speech Pathologist", anzsco: "252712", group: "allied-health", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["SPA"] },
  { title: "Dietitian", anzsco: "251111", group: "allied-health", lists: ["CSOL", "STSOL"], visas: ["190", "491", "494", "482", "186"], authorities: ["DAA"] },
  { title: "Software Engineer", anzsco: "261313", group: "technology", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["ACS"] },
  { title: "Developer Programmer", anzsco: "261312", group: "technology", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["ACS"] },
  { title: "Analyst Programmer", anzsco: "261311", group: "technology", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["ACS"] },
  { title: "ICT Business Analyst", anzsco: "261111", group: "technology", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["ACS"] },
  { title: "Systems Analyst", anzsco: "261112", group: "technology", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["ACS"] },
  { title: "Computer Network and Systems Engineer", anzsco: "263111", group: "technology", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["ACS"] },
  { title: "ICT Security Specialist", anzsco: "262112", group: "technology", lists: ["MLTSSL"], visas: ["189", "190", "491", "494"], authorities: ["ACS"] },
  { title: "Database Administrator", anzsco: "262111", group: "technology", lists: ["CSOL", "STSOL"], visas: ["190", "491", "494", "482", "186"], authorities: ["ACS"] },
  { title: "Data Scientist", anzsco: "224115", group: "technology", lists: ["CSOL"], visas: ["482", "186"], authorities: ["ACS"] },
  { title: "Civil Engineer", anzsco: "233211", group: "engineering", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["Engineers Australia"] },
  { title: "Electrical Engineer", anzsco: "233311", group: "engineering", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["Engineers Australia"] },
  { title: "Mechanical Engineer", anzsco: "233512", group: "engineering", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["Engineers Australia"] },
  { title: "Chemical Engineer", anzsco: "233111", group: "engineering", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["Engineers Australia"] },
  { title: "Petroleum Engineer", anzsco: "233612", group: "engineering", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["Engineers Australia"] },
  { title: "Mining Engineer (excluding Petroleum)", anzsco: "233611", group: "engineering", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["Engineers Australia"] },
  { title: "Structural Engineer", anzsco: "233214", group: "engineering", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["Engineers Australia"] },
  { title: "Electronics Engineer", anzsco: "233411", group: "engineering", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["Engineers Australia"] },
  { title: "Telecommunications Engineer", anzsco: "263311", group: "engineering", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494"], authorities: ["Engineers Australia"] },
  { title: "Engineering Technologist", anzsco: "233914", group: "engineering", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["Engineers Australia"] },
  { title: "Accountant (General)", anzsco: "221111", group: "finance-business", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["CAANZ", "CPAA", "IPA"] },
  { title: "Management Accountant", anzsco: "221112", group: "finance-business", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["CAANZ", "CPAA", "IPA"] },
  { title: "Taxation Accountant", anzsco: "221113", group: "finance-business", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["CAANZ", "CPAA", "IPA"] },
  { title: "External Auditor", anzsco: "221213", group: "finance-business", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["CAANZ", "CPAA", "IPA"] },
  { title: "Internal Auditor", anzsco: "221214", group: "finance-business", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["VETASSESS"] },
  { title: "Actuary", anzsco: "224111", group: "finance-business", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["VETASSESS"] },
  { title: "Management Consultant", anzsco: "224713", group: "finance-business", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["VETASSESS"] },
  { title: "Marketing Specialist", anzsco: "225113", group: "finance-business", lists: ["CSOL", "STSOL"], visas: ["190", "491", "494", "482", "186"], authorities: ["VETASSESS"] },
  { title: "Secondary School Teacher", anzsco: "241411", group: "education", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["AITSL"] },
  { title: "Early Childhood (Pre-primary School) Teacher", anzsco: "241111", group: "education", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["ACECQA"] },
  { title: "Primary School Teacher", anzsco: "241213", group: "education", lists: ["CSOL", "STSOL"], visas: ["190", "491", "494", "482", "186"], authorities: ["AITSL"] },
  { title: "Special Needs Teacher", anzsco: "241511", group: "education", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["AITSL"] },
  { title: "University Lecturer", anzsco: "242111", group: "education", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["VETASSESS"] },
  { title: "Electrician (General)", anzsco: "341111", group: "skilled-trades", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["TRA"] },
  { title: "Plumber (General)", anzsco: "334116", group: "skilled-trades", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["TRA"] },
  { title: "Carpenter", anzsco: "331212", group: "skilled-trades", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["TRA"] },
  { title: "Motor Mechanic (General)", anzsco: "321211", group: "skilled-trades", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["TRA"] },
  { title: "Welder (First Class)", anzsco: "322313", group: "skilled-trades", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["TRA"] },
  { title: "Chef", anzsco: "351311", group: "skilled-trades", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["TRA"] },
  { title: "Cook", anzsco: "351411", group: "skilled-trades", lists: ["CSOL", "STSOL"], visas: ["190", "491", "494", "482", "186"], authorities: ["TRA"] },
  { title: "Fitter (General)", anzsco: "323211", group: "skilled-trades", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["TRA"] },
  { title: "Social Worker", anzsco: "272511", group: "other", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["AASW"] },
  { title: "Surveyor", anzsco: "232212", group: "other", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["ISNSW"] },
  { title: "Architect", anzsco: "232111", group: "other", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["AACA"] },
  { title: "Agricultural Scientist", anzsco: "234112", group: "other", lists: ["MLTSSL"], visas: ["189", "190", "491", "494"], authorities: ["VETASSESS"] },
  { title: "Statistician", anzsco: "224116", group: "finance-business", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["VETASSESS"] },
  { title: "Economist", anzsco: "224311", group: "finance-business", lists: ["MLTSSL"], visas: ["189", "190", "491", "494"], authorities: ["VETASSESS"] },
  { title: "Solicitor", anzsco: "271311", group: "other", lists: ["CSOL", "MLTSSL"], visas: ["189", "190", "491", "494", "482", "186"], authorities: ["Legal admissions authority of a state or territory"] },];

export const AU_AUTHORITIES: Record<string, string> = {
  AACA: "Architects Accreditation Council of Australia",
  AASW: "Australian Association of Social Workers",
  ACECQA: "Australian Children's Education and Care Quality Authority",
  ACS: "Australian Computer Society",
  ADC: "Australian Dental Council",
  AIMS: "Australian Institute of Medical Scientists",
  AITSL: "Australian Institute for Teaching and School Leadership",
  ANMAC: "Australian Nursing & Midwifery Accreditation Council",
  APC: "Australian Physiotherapy Council",
  APharmC: "Australian Pharmacy Council",
  ASMIRT: "Australian Society of Medical Imagery and Radiation Therapy",
  CAANZ: "Chartered Accountants Australia and New Zealand",
  CPAA: "CPA Australia",
  DAA: "Dietitians Association of Australia",
  "Engineers Australia": "Engineers Australia",
  IPA: "Institute of Public Accountants",
  ISNSW: "Institution of Surveyors New South Wales",
  "Legal admissions authority of a state or territory": "The legal admissions authority of an Australian state or territory",
  MedBA: "Medical Board of Australia",
  OCANZ: "Optometry Council of Australia and New Zealand",
  OTC: "Occupational Therapy Council of Australia",
  SPA: "The Speech Pathology Association of Australia",
  TRA: "Trades Recognition Australia",
  VETASSESS: "Vocational Education and Training Assessment Services (VETASSESS)",
};

export function getAuOccupation(anzsco: string | undefined): AuOccupation | undefined {
  return anzsco ? AU_OCCUPATIONS.find((o) => o.anzsco === anzsco) : undefined;
}

/**
 * Occupations where you need a licence or registration to work, which is a separate step
 * from the migration skills assessment. Body names only; JapaPlan links to Home Affairs
 * rather than to pages it has not checked.
 */
export interface AuRegulation {
  /** Who registers or licenses you to work. */
  registeredBy: string;
  /** How the two steps relate, in plain English. */
  howItWorks: string[];
}

const AHPRA = (board: string) => `${board}, through the Australian Health Practitioner Regulation Agency (Ahpra)`;

export function auRegulationFor(o: AuOccupation): AuRegulation | null {
  const t = o.title.toLowerCase();
  if (t === "physiotherapist")
    return {
      registeredBy: AHPRA("the Physiotherapy Board of Australia"),
      howItWorks: [
        "Two separate things: a skills assessment for your visa, and registration so you can work as a physiotherapist.",
        "Skills assessment: done by the Australian Physiotherapy Council (APC), the assessing authority Home Affairs lists for physiotherapists. Your visa needs a positive result.",
        "Registration: you must be registered with the Physiotherapy Board of Australia through Ahpra before you can practise. A visa alone does not let you work as a physiotherapist.",
        "For overseas-trained physiotherapists the APC's assessment is also the usual route towards registration, and it can involve written and clinical exams. Check the APC's current process for your qualification before you book anything.",
        "Plan for both: the time and cost of the APC process, and registration, come before you can work in the role in Australia.",
      ],
    };
  if (o.group === "nursing-midwifery")
    return {
      registeredBy: AHPRA("the Nursing and Midwifery Board of Australia"),
      howItWorks: [
        "Skills assessment for your visa: ANMAC, the authority Home Affairs lists for nurses and midwives.",
        "Registration to work: the Nursing and Midwifery Board of Australia through Ahpra. You need it before you can work as a nurse or midwife.",
      ],
    };
  if (o.group === "medical-doctor")
    return {
      registeredBy: AHPRA("the Medical Board of Australia"),
      howItWorks: [
        "For doctors, Home Affairs accepts Ahpra medical registration as the skills assessment: general registration, or specialist registration that needs no further training or supervision.",
        "So registration comes first. You must hold it when you are invited to apply.",
      ],
    };
  const boards: Record<string, string> = {
    "Hospital Pharmacist": "the Pharmacy Board of Australia",
    "Retail Pharmacist": "the Pharmacy Board of Australia",
    "Medical Diagnostic Radiographer": "the Medical Radiation Practice Board of Australia",
    "Occupational Therapist": "the Occupational Therapy Board of Australia",
    Dentist: "the Dental Board of Australia",
    Optometrist: "the Optometry Board of Australia",
  };
  if (boards[o.title])
    return {
      registeredBy: AHPRA(boards[o.title]),
      howItWorks: [
        `Skills assessment for your visa: ${o.authorities.map((a) => AU_AUTHORITIES[a] ?? a).join(" or ")}.`,
        `Registration to work: ${AHPRA(boards[o.title])}. You need it before you can practise in Australia.`,
      ],
    };
  if (o.group === "education")
    return {
      registeredBy: "the teacher registration authority of the state or territory where you will teach",
      howItWorks: [
        `Skills assessment for your visa: ${o.authorities.map((a) => AU_AUTHORITIES[a] ?? a).join(" or ")}.`,
        "To teach in a school you also need registration with the teacher registration body of the state or territory where you work.",
      ],
    };
  if (o.title === "Electrician (General)" || o.title === "Plumber (General)")
    return {
      registeredBy: "the licensing authority of the state or territory where you will work",
      howItWorks: [
        "Skills assessment for your visa: Trades Recognition Australia (TRA).",
        "To work you also need a state or territory licence for your trade. Check with the licensing body where you plan to live.",
      ],
    };
  if (o.title === "Solicitor")
    return {
      registeredBy: "the legal admissions authority of an Australian state or territory",
      howItWorks: ["Home Affairs accepts admission to practise as a lawyer in an Australian state or territory as the skills assessment. You must be admitted when you are invited to apply."],
    };
  return null;
}

/* ------------------------------ Points test ------------------------------ */

/** From the Home Affairs points tables for subclasses 189, 190 and 491. */
export const AU_POINTS = {
  passMark: 65,
  age: [
    { min: 18, max: 24, points: 25 },
    { min: 25, max: 32, points: 30 },
    { min: 33, max: 39, points: 25 },
    { min: 40, max: 44, points: 15 },
  ],
  english: { competent: 0, proficient: 10, superior: 20 },
  overseasExperience: [
    { min: 8, points: 15 },
    { min: 5, points: 10 },
    { min: 3, points: 5 },
  ],
  australianExperience: [
    { min: 8, points: 20 },
    { min: 5, points: 15 },
    { min: 3, points: 10 },
    { min: 1, points: 5 },
  ],
  experienceCap: 20,
  qualification: { doctorate: 20, bachelor: 15, diplomaOrRecognised: 10 },
  specialistEducation: 10,
  australianStudy: 5,
  professionalYear: 5,
  communityLanguage: 5,
  regionalStudy: 5,
  partner: { skilled: 10, competentEnglish: 5, singleOrCitizenPartner: 10 },
  nomination190: 5,
  nomination491: 15,
} as const;

/** Minimum score in each of the 4 IELTS components (Home Affairs English pages). */
export const AU_ENGLISH_IELTS = { competent: 6, proficient: 7, superior: 8 } as const;

/* ------------------------------ Visa subclasses ------------------------------ */

export interface AuVisaInfo {
  subclass: AuSubclass;
  name: string;
  kind: "permanent" | "provisional" | "temporary";
  pointsTested: boolean;
  /** Upper age limit when invited/applying, or null when Home Affairs says there is none. */
  maxAgeExclusive: number | null;
  minExperienceYears: number;
  needsEmployer: boolean;
  needsNomination: "state" | "state-or-family" | null;
  /** Visa application charge, AUD, from the Home Affairs pricing feed. */
  charge: { main: number; adult: number; child: number };
  rules: string[];
  existingPathwaySlug?: string;
  source: SourceLink;
}

export const AU_VISAS: AuVisaInfo[] = [
  {
    subclass: "189",
    name: "Skilled Independent (subclass 189)",
    kind: "permanent",
    pointsTested: true,
    maxAgeExclusive: 45,
    minExperienceYears: 0,
    needsEmployer: false,
    needsNomination: null,
    charge: { main: 6135, adult: 3070, child: 1540 },
    rules: ["Under 45 when invited", "Occupation listed for subclass 189", "Suitable skills assessment when invited", "At least competent English when invited", "At least 65 points, and an invitation through SkillSelect"],
    existingPathwaySlug: "australia-skilled-independent-189",
    source: AU_LINKS.v189,
  },
  {
    subclass: "190",
    name: "Skilled Nominated (subclass 190)",
    kind: "permanent",
    pointsTested: true,
    maxAgeExclusive: 45,
    minExperienceYears: 0,
    needsEmployer: false,
    needsNomination: "state",
    charge: { main: 6140, adult: 3070, child: 1535 },
    rules: ["Under 45 when invited", "Occupation listed for subclass 190", "Suitable skills assessment", "At least competent English", "Nominated by a state or territory (adds 5 points)", "At least 65 points including nomination"],
    existingPathwaySlug: "australia-skilled-nominated-190",
    source: AU_LINKS.v190,
  },
  {
    subclass: "491",
    name: "Skilled Work Regional (subclass 491)",
    kind: "provisional",
    pointsTested: true,
    maxAgeExclusive: 45,
    minExperienceYears: 0,
    needsEmployer: false,
    needsNomination: "state-or-family",
    charge: { main: 6140, adult: 3070, child: 1535 },
    rules: ["Under 45 when invited", "Occupation listed for subclass 491", "Suitable skills assessment", "At least competent English", "Nominated by a state or territory, or sponsored by an eligible family member in a regional area (adds 15 points)", "At least 65 points including nomination"],
    existingPathwaySlug: "australia-skilled-regional-491",
    source: AU_LINKS.v491,
  },
  {
    subclass: "494",
    name: "Skilled Employer Sponsored Regional (subclass 494)",
    kind: "provisional",
    pointsTested: false,
    maxAgeExclusive: 45,
    minExperienceYears: 3,
    needsEmployer: true,
    needsNomination: null,
    charge: { main: 6140, adult: 3070, child: 1535 },
    rules: ["An employer in regional Australia nominates you", "Under 45 when you apply, unless exempt", "Skills assessment before you apply", "At least 3 years' full-time experience in the occupation", "At least competent English", "Permanent residence through subclass 191 after holding it for 3 years, if eligible"],
    source: AU_LINKS.v494,
  },
  {
    subclass: "482",
    name: "Skills in Demand, Core Skills stream (subclass 482)",
    kind: "temporary",
    pointsTested: false,
    maxAgeExclusive: null,
    minExperienceYears: 1,
    needsEmployer: true,
    needsNomination: null,
    charge: { main: 4015, adult: 4015, child: 1005 },
    rules: ["An approved Australian employer sponsors you", "Occupation on the Core Skills Occupation List", "At least 1 year of relevant work experience", "Meet the minimum English standard for this visa, unless exempt", "No age limit", "Skills assessment if your occupation requires one"],
    existingPathwaySlug: "australia-skills-in-demand-482",
    source: AU_LINKS.v482,
  },
  {
    subclass: "186",
    name: "Employer Nomination Scheme, Direct Entry (subclass 186)",
    kind: "permanent",
    pointsTested: false,
    maxAgeExclusive: 45,
    minExperienceYears: 3,
    needsEmployer: true,
    needsNomination: null,
    charge: { main: 6140, adult: 3070, child: 1535 },
    rules: ["An Australian employer nominates you for a permanent role", "Usually under 45 when you apply", "Positive skills assessment, unless exempt", "At least 3 years' relevant work experience, unless exempt", "At least competent English"],
    existingPathwaySlug: "australia-employer-nomination-186",
    source: AU_LINKS.v186,
  },
];

export function auVisa(subclass: AuSubclass): AuVisaInfo {
  return AU_VISAS.find((v) => v.subclass === subclass)!;
}

/** State and territory nomination agencies, as linked from the Home Affairs subclass 190 page. */
export const AU_STATE_AGENCIES: { code: string; name: string; url: string }[] = [
  { code: "ACT", name: "Australian Capital Territory", url: "https://www.act.gov.au/migration/home" },
  { code: "NSW", name: "New South Wales", url: "https://www.nsw.gov.au/visas-and-migration/skilled-visas/skilled-nominated-visa-subclass-190" },
  { code: "NT", name: "Northern Territory", url: "https://theterritory.com.au/migrate/migrate-to-work/northern-territory-government-visa-nomination" },
  { code: "QLD", name: "Queensland", url: "https://www.migration.qld.gov.au/" },
  { code: "SA", name: "South Australia", url: "https://migration.sa.gov.au/" },
  { code: "TAS", name: "Tasmania", url: "http://www.migration.tas.gov.au/" },
  { code: "VIC", name: "Victoria", url: "http://www.liveinvictoria.vic.gov.au/" },
  { code: "WA", name: "Western Australia", url: "http://www.migration.wa.gov.au/" },
];

/** Announced by government but not part of the visa rules JapaPlan checks. */
export const AU_ANNOUNCED_CHANGES = {
  pageUpdated: "2026-09-17",
  points: [
    "The government has announced its next stage of migration changes, aimed at lower net overseas migration (245,000 this financial year and 225,000 in 2027-28).",
    "It plans to update Ministerial Direction 119 so the skilled programme gives priority processing to key sectors, including healthcare, construction, education, law enforcement, defence, resources, agriculture, aquaculture and fishing.",
    "These announcements affect processing priority and overall numbers. They don't change the eligibility rules above. Check the Home Affairs page for updates before you apply.",
  ],
  source: AU_LINKS.policyChanges,
};
