import type {
  CountrySlug,
  CurrentEducationLevel,
  EducationLevel,
  MigrationProfile,
  ProfessionalField,
  RegistrationStatus,
  SourceLink,
} from "./types";
import { countryName } from "@/data/countries";

export const CURRENT_EDUCATION_OPTIONS: { value: CurrentEducationLevel; label: string }[] = [
  { value: "secondary", label: "Secondary school (WAEC/NECO or equivalent)" },
  { value: "ond", label: "Ordinary National Diploma (OND)" },
  { value: "nce", label: "National Certificate in Education (NCE)" },
  { value: "hnd", label: "Higher National Diploma (HND)" },
  { value: "bachelors", label: "Bachelor's degree" },
  { value: "mbbs", label: "Medical degree (MBBS/MBChB or equivalent)" },
  { value: "bds", label: "Dental degree (BDS or equivalent)" },
  { value: "pgd", label: "Postgraduate Diploma (PGD)" },
  { value: "masters", label: "Master's degree" },
  { value: "doctorate", label: "Doctorate (PhD)" },
];

export const EDUCATION_LABEL: Record<EducationLevel, string> = {
  secondary: "Secondary school (WAEC/NECO or equivalent)",
  ond: "Ordinary National Diploma (OND)",
  nce: "National Certificate in Education (NCE)",
  hnd: "Higher National Diploma (HND)",
  bachelors: "Bachelor's degree",
  mbbs: "Medical degree (MBBS/MBChB or equivalent)",
  bds: "Dental degree (BDS or equivalent)",
  pgd: "Postgraduate Diploma (PGD)",
  masters: "Master's degree",
  doctorate: "Doctorate (PhD)",
  diploma: "Diploma / OND / NCE (earlier combined answer, please clarify)",
  bachelors_or_hnd_legacy: "Bachelor's degree or HND (earlier combined answer, please clarify)",
};

export const PROFESSIONAL_FIELD_OPTIONS: { value: ProfessionalField; label: string }[] = [
  { value: "none", label: "None (no regulated professional registration)" },
  { value: "medicine", label: "Medicine" },
  { value: "dentistry", label: "Dentistry" },
  { value: "nursing", label: "Nursing" },
  { value: "physiotherapy", label: "Physiotherapy" },
  { value: "pharmacy", label: "Pharmacy" },
  { value: "medical-laboratory-science", label: "Medical laboratory science" },
  { value: "radiography", label: "Radiography" },
  { value: "engineering", label: "Engineering" },
  { value: "teaching", label: "Teaching" },
  { value: "accounting", label: "Accounting" },
  { value: "law", label: "Law" },
  { value: "other", label: "Other regulated or professional occupation" },
];

export const PROFESSIONAL_FIELD_LABEL: Record<ProfessionalField, string> = {
  none: "None",
  medicine: "Medicine",
  dentistry: "Dentistry",
  nursing: "Nursing",
  physiotherapy: "Physiotherapy",
  pharmacy: "Pharmacy",
  "medical-laboratory-science": "Medical laboratory science",
  radiography: "Radiography",
  engineering: "Engineering",
  teaching: "Teaching",
  accounting: "Accounting",
  law: "Law",
  other: "Other regulated or professional occupation",
};

export const REGISTRATION_STATUS_LABEL: Record<Exclude<RegistrationStatus, "">, string> = {
  active: "Currently active",
  inactive: "Inactive or expired",
  "in-progress": "Application in progress",
  "not-registered": "Not registered yet",
};

export function isLegacyAmbiguousEducation(level: EducationLevel | ""): boolean {
  return level === "bachelors_or_hnd_legacy" || level === "diploma";
}

export function isPostSecondaryEducation(level: EducationLevel | ""): boolean {
  return Boolean(level && level !== "secondary");
}

export function effectiveProfessionalField(profile: MigrationProfile): ProfessionalField | "" {
  const explicit = profile.professional?.field;
  if (explicit) return explicit;
  if (profile.education === "mbbs") return "medicine";
  if (profile.education === "bds") return "dentistry";
  if (profile.occupation === "medical-doctor") return "medicine";
  if (profile.occupation === "nursing-midwifery") return "nursing";
  return "";
}

export function hasRegulatedProfession(profile: MigrationProfile): boolean {
  const field = effectiveProfessionalField(profile);
  return Boolean(field && field !== "none");
}

export function professionalFieldDisplay(profile: MigrationProfile): string {
  const field = effectiveProfessionalField(profile);
  if (!field || field === "none") return "No regulated profession selected";
  if (field === "other") {
    return profile.professional?.otherField?.trim() || "Other regulated profession";
  }
  return PROFESSIONAL_FIELD_LABEL[field];
}

export function registrationSummary(profile: MigrationProfile): string {
  const prof = profile.professional;
  const field = effectiveProfessionalField(profile);
  if (!field || field === "none") return "Not applicable";
  if (!prof || !prof.hasRegistration) return "Not stated yet";
  if (prof.hasRegistration === "no") return "Not currently registered with a professional body";
  const status =
    prof.registrationStatus && prof.registrationStatus in REGISTRATION_STATUS_LABEL
      ? REGISTRATION_STATUS_LABEL[prof.registrationStatus as Exclude<RegistrationStatus, "">]
      : "Status not stated";
  const parts = [status];
  if (prof.registrationBody?.trim()) parts.push(prof.registrationBody.trim());
  if (prof.registrationCountry?.trim()) parts.push(`in ${prof.registrationCountry.trim()}`);
  return parts.join(", ");
}

export interface CredentialAssessmentGuidance {
  country: CountrySlug;
  countryName: string;
  authority: string;
  summary: string;
  source: SourceLink;
}

export interface RegulatoryGuidanceItem {
  country: CountrySlug;
  countryName: string;
  body: string;
  note: string;
  source: SourceLink;
}

export interface QualificationFreeSummary {
  highestQualification: string;
  needsClarification: boolean;
  clarificationMessage?: string;
  relevanceSummary: string;
  recognitionNote: string;
  regulatedProfessionFlag: boolean;
}

export interface QualificationAndLicensingSection {
  highestQualification: string;
  qualificationDetailsLines: { label: string; value: string }[];
  needsClarification: boolean;
  clarificationMessage?: string;
  academicOverview: string;
  credentialAssessments: CredentialAssessmentGuidance[];
  regulatedProfession: {
    applies: boolean;
    professionLabel: string;
    currentRegistrationSummary: string;
    fourPillars: {
      immigrationEligibility: string;
      professionalRecognition: string;
      professionalRegistration: string;
      permissionToPractise: string;
    };
    countryRegulators: RegulatoryGuidanceItem[];
  };
  sources: SourceLink[];
}

const CREDENTIAL_SOURCES: Record<CountrySlug, { authority: string; source: SourceLink }> = {
  canada: {
    authority: "IRCC designated Educational Credential Assessment (ECA) organisations (such as WES, IQAS, ICAS, CES, or MCC for physicians and PEBC for pharmacists)",
    source: {
      label: "IRCC Educational Credential Assessment (ECA)",
      url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/documents/education-assessed.html",
    },
  },
  "united-kingdom": {
    authority: "UK ENIC (Ecctis) for academic comparability, alongside Home Office sponsor skill-level rules",
    source: {
      label: "GOV.UK Skilled Worker visa overview",
      url: "https://www.gov.uk/skilled-worker-visa",
    },
  },
  australia: {
    authority: "Designated Australian skills assessing authority for your occupation (for example VETASSESS, ACS, Engineers Australia, AMC, ADC, ANMAC, APC)",
    source: {
      label: "Home Affairs skills assessment guidance",
      url: "https://immi.homeaffairs.gov.au/visas/working-in-australia/skills-assessment",
    },
  },
  "new-zealand": {
    authority: "NZQA International Qualification Assessment (IQA), unless your qualification is on the List of Qualifications Exempt from Assessment",
    source: {
      label: "Immigration New Zealand qualification assessment",
      url: "https://www.immigration.govt.nz/new-zealand-visas/preparing-a-visa-application/education-quals-study/assessing-your-qualifications",
    },
  },
  germany: {
    authority: "Anabin database check or a Statement of Comparability from the Central Office for Foreign Education (ZAB)",
    source: {
      label: "Make it in Germany recognition of foreign qualifications",
      url: "https://www.make-it-in-germany.com/en/working-in-germany/recognition",
    },
  },
};

function credentialSummaryForCountry(country: CountrySlug, edu: EducationLevel | ""): string {
  if (isLegacyAmbiguousEducation(edu)) {
    return "Your earlier record combined multiple qualification types. Update your exact qualification first, as credential authorities assess diplomas, HNDs and university degrees differently.";
  }
  switch (country) {
    case "canada":
      if (edu === "hnd") {
        return "An HND is not automatically assessed as a 4-year Canadian bachelor's degree. Final Express Entry equivalency depends on your designated ECA body (such as WES, IQAS, ICAS or CES).";
      }
      if (edu === "mbbs" || edu === "bds") {
        return "A medical or dental degree does not automatically receive extra points or Canadian equivalence. Physicians generally use the Medical Council of Canada (MCC) for ECA, and final equivalency depends on the assessing body.";
      }
      if (edu === "ond" || edu === "nce") {
        return "OND and NCE qualifications are assessed as post-secondary credentials rather than university degrees. Final equivalency depends on your designated ECA report.";
      }
      if (edu === "pgd") {
        return "Whether a PGD counts toward two or more post-secondary credentials depends on your ECA report confirming both your PGD and earlier degree or diploma.";
      }
      if (edu === "secondary") {
        return "Secondary school alone is rarely competitive for Express Entry skilled routes, though an ECA confirms secondary equivalence where required for specific programs.";
      }
      return "Foreign university qualifications require a designated Educational Credential Assessment (ECA) to confirm Canadian equivalency for Express Entry.";

    case "united-kingdom":
      if (edu === "hnd") {
        return "UK work visas assess the sponsored job's skill level (RQF) rather than automatically equating an HND to a UK bachelor's degree. Check UK ENIC (Ecctis) if a university or employer asks for comparability.";
      }
      if (edu === "mbbs" || edu === "bds") {
        return "A foreign medical or dental degree is not automatically equivalent to UK registration. UK sponsorship for clinical roles requires verification with the GMC (doctors) or GDC (dentists) in addition to visa rules.";
      }
      return "UK work routes focus primarily on sponsor eligibility, role skill level and salary threshold. Ecctis (UK ENIC) may be required when proving degree comparability or English taught in a degree.";

    case "australia":
      if (edu === "hnd" || edu === "ond" || edu === "nce") {
        return "Australian skills assessing authorities do not automatically equate an HND, OND or NCE to an Australian bachelor's degree. Your occupation's assessing authority decides both skills suitability and points-test qualification level.";
      }
      if (edu === "mbbs" || edu === "bds") {
        return "Medical and dental degrees do not receive automatic Doctorate-level points in Australia. Final academic and clinical assessment is handled by the Australian Medical Council (AMC) or Australian Dental Council (ADC).";
      }
      return "Skilled visas require a positive skills assessment from the designated authority for your occupation, which also determines how your qualification counts for points.";

    case "new-zealand":
      if (edu === "hnd" || edu === "ond" || edu === "nce") {
        return "An HND, OND or NCE is not automatically equivalent to a New Zealand bachelor's degree (NZQCF Level 7). Check Immigration NZ's exempt list or apply for an NZQA International Qualification Assessment (IQA).";
      }
      if (edu === "mbbs" || edu === "bds") {
        return "Holding a medical or dental degree does not automatically grant NZ clinical registration or extra points. You must check NZQA requirements alongside Medical Council or Dental Council of New Zealand rules.";
      }
      return "Check whether your degree and awarding university appear on Immigration NZ's List of Qualifications Exempt from Assessment; otherwise an NZQA IQA is required to claim qualification points.";

    case "germany":
      if (edu === "hnd" || edu === "ond" || edu === "nce") {
        return "An HND, OND or NCE is not automatically recognised as a German university degree for an EU Blue Card. Check Anabin or request a ZAB Statement of Comparability, or check vocational qualification recognition under the Skilled Worker route.";
      }
      if (edu === "mbbs" || edu === "bds") {
        return "A foreign medical or dental degree requires formal German state-level recognition (Approbation) before practising clinically, separate from visa issuance.";
      }
      return "Your university and degree must be listed as recognised in the Anabin database (H+ institution and comparable degree) or confirmed with a ZAB Statement of Comparability.";
  }
}

const REGULATORS_BY_FIELD: Partial<Record<ProfessionalField, Partial<Record<CountrySlug, { body: string; note: string; source: SourceLink }>>>> = {
  medicine: {
    canada: {
      body: "Medical Council of Canada (MCC) & provincial medical regulatory authorities",
      note: "Source verification via physiciansapply.ca, MCC exams and provincial licensing are required before independent clinical practice.",
      source: { label: "Medical Council of Canada (MCC)", url: "https://mcc.ca/" },
    },
    "united-kingdom": {
      body: "General Medical Council (GMC)",
      note: "International medical graduates typically need primary medical qualification verification, English test (IELTS/OET), PLAB or accepted postgraduate qualification, and GMC registration with a licence to practise.",
      source: { label: "General Medical Council (GMC)", url: "https://www.gmc-uk.org/registration-and-licensing/join-the-register" },
    },
    australia: {
      body: "Medical Board of Australia (Ahpra) & Australian Medical Council (AMC)",
      note: "Requires AMC primary source verification, assessment pathway (Standard, Competent Authority or Specialist), English standards and Ahpra registration.",
      source: { label: "Australian Medical Council (AMC)", url: "https://www.amc.org.au/" },
    },
    "new-zealand": {
      body: "Medical Council of New Zealand (MCNZ)",
      note: "Doctors must obtain registration through an MCNZ pathway (such as NZREX, Comparable Health System or Vocational) before practising.",
      source: { label: "Medical Council of New Zealand", url: "https://www.mcnz.org.nz/" },
    },
    germany: {
      body: "State licensing authorities (Approbation)",
      note: "Requires equivalence check of medical training, general German (typically B2) plus Fachsprachpruefung (medical German C1) for Approbation.",
      source: { label: "Recognition in Germany (Medicine)", url: "https://www.anerkennung-in-deutschland.de/html/en/index.php" },
    },
  },
  dentistry: {
    canada: {
      body: "National Dental Examining Board of Canada (NDEB) & provincial dental regulators",
      note: "Foreign dental graduates must complete the NDEB equivalency process or an accredited qualifying program and register provincially.",
      source: { label: "NDEB Canada", url: "https://ndeb-bned.ca/" },
    },
    "united-kingdom": {
      body: "General Dental Council (GDC)",
      note: "Overseas dentists generally require GDC Overseas Registration Exam (ORE) or recognised route before registering to practise.",
      source: { label: "General Dental Council (GDC)", url: "https://www.gdc-uk.org/registration" },
    },
    australia: {
      body: "Australian Dental Council (ADC) & Dental Board of Australia (Ahpra)",
      note: "Requires ADC qualification assessment and examinations before applying for Ahpra dental registration.",
      source: { label: "Australian Dental Council (ADC)", url: "https://www.adc.org.au/" },
    },
    "new-zealand": {
      body: "Dental Council of New Zealand",
      note: "Requires prescribed qualification or NZDREX examination and Dental Council registration.",
      source: { label: "Dental Council of New Zealand", url: "https://www.dcnz.org.nz/" },
    },
    germany: {
      body: "State dental licensing authorities (Approbation)",
      note: "Requires formal qualification equivalence assessment and medical German language proficiency before practising.",
      source: { label: "Recognition in Germany (Dentistry)", url: "https://www.anerkennung-in-deutschland.de/html/en/index.php" },
    },
  },
  nursing: {
    canada: {
      body: "NNAS & provincial nursing regulators (e.g. CNO, BCCNM)",
      note: "Foreign nurses need credential review, language scores, NCLEX-RN and provincial registration before working as an RN.",
      source: { label: "NNAS Canada", url: "https://www.nnas.ca/" },
    },
    "united-kingdom": {
      body: "Nursing and Midwifery Council (NMC)",
      note: "Requires NMC eligibility check, approved English score (IELTS/OET), CBT and OSCE before NMC PIN registration.",
      source: { label: "NMC UK Registration", url: "https://www.nmc.org.uk/registration/joining-the-register/register-nurse-midwife/trained-outside-uk/" },
    },
    australia: {
      body: "Nursing and Midwifery Board of Australia (Ahpra) & ANMAC",
      note: "Ahpra handles nursing registration (Outcomes-Based Assessment / NCLEX + OSCE where applicable); ANMAC handles migration skills assessments.",
      source: { label: "Nursing and Midwifery Board (Ahpra)", url: "https://www.nursingmidwiferyboard.gov.au/" },
    },
    "new-zealand": {
      body: "Nursing Council of New Zealand (NCNZ)",
      note: "Requires international qualification verification (CGFNS), English test and NCNZ competence assessment before practising.",
      source: { label: "Nursing Council of New Zealand", url: "https://www.nursingcouncil.org.nz/" },
    },
    germany: {
      body: "State nursing recognition authorities (Anerkennung)",
      note: "Requires nursing qualification recognition (full or partial with adaptation period) and German language proficiency (typically B2).",
      source: { label: "Recognition in Germany (Nursing)", url: "https://www.anerkennung-in-deutschland.de/html/en/index.php" },
    },
  },
  physiotherapy: {
    canada: {
      body: "Canadian Alliance of Physiotherapy Regulators (CAPR) & provincial colleges",
      note: "Requires credentialling assessment, Physiotherapy Competency Examination and provincial registration.",
      source: { label: "CAPR Canada", url: "https://www.alliancept.org/" },
    },
    "united-kingdom": {
      body: "Health and Care Professions Council (HCPC)",
      note: "Physiotherapists must be registered with the HCPC via the international route before using the protected title.",
      source: { label: "HCPC International Registration", url: "https://www.hcpc-uk.org/registration/getting-on-the-register/international-applications/" },
    },
    australia: {
      body: "Australian Physiotherapy Council (APC) & Physiotherapy Board of Australia (Ahpra)",
      note: "APC conducts skills/qualification assessments and clinical assessments; Ahpra grants registration to practise.",
      source: { label: "Australian Physiotherapy Council", url: "https://physiocouncil.com.au/" },
    },
    "new-zealand": {
      body: "Physiotherapy Board of New Zealand",
      note: "Overseas physiotherapists must meet qualification, English and competence requirements with the Board before practising.",
      source: { label: "Physiotherapy Board of New Zealand", url: "https://www.physioboard.org.nz/" },
    },
    germany: {
      body: "State health profession recognition offices",
      note: "Physiotherapy is regulated in Germany and requires formal Anerkennung and German language skills before practising.",
      source: { label: "Recognition in Germany", url: "https://www.anerkennung-in-deutschland.de/html/en/index.php" },
    },
  },
  pharmacy: {
    canada: {
      body: "Pharmacy Examining Board of Canada (PEBC) & provincial pharmacy colleges",
      note: "PEBC evaluates pharmacy degrees and runs qualifying exams; provincial regulatory bodies grant licences to practise.",
      source: { label: "PEBC Canada", url: "https://pebc.ca/" },
    },
    "united-kingdom": {
      body: "General Pharmaceutical Council (GPhC)",
      note: "Overseas pharmacists outside the EEA generally complete the OSPAP programme, foundation training and registration assessment.",
      source: { label: "GPhC Overseas Pharmacists", url: "https://www.pharmacyregulation.org/pharmacists/registering-pharmacist/overseas-non-eea-qualified-pharmacists" },
    },
    australia: {
      body: "Australian Pharmacy Council (APC) & Pharmacy Board of Australia (Ahpra)",
      note: "Requires APC eligibility check and OPRA/KAPS examination stream, followed by supervised practice and Ahpra registration.",
      source: { label: "Australian Pharmacy Council", url: "https://www.pharmacycouncil.org.au/" },
    },
    "new-zealand": {
      body: "Pharmacy Council of New Zealand",
      note: "Requires APC/OPRA assessment stream, English proficiency and Pharmacy Council registration steps.",
      source: { label: "Pharmacy Council of New Zealand", url: "https://pharmacycouncil.org.nz/" },
    },
    germany: {
      body: "State pharmacy licensing authorities (Approbation)",
      note: "Pharmacy is strictly regulated in Germany and requires Approbation and advanced German language skills.",
      source: { label: "Recognition in Germany", url: "https://www.anerkennung-in-deutschland.de/html/en/index.php" },
    },
  },
  "medical-laboratory-science": {
    canada: {
      body: "Canadian Society for Medical Laboratory Science (CSMLS) & provincial colleges",
      note: "Prior Learning Assessment and national certification exams are required in regulated provinces.",
      source: { label: "CSMLS Certification", url: "https://www.csmls.org/" },
    },
    "united-kingdom": {
      body: "Health and Care Professions Council (HCPC)",
      note: "Biomedical Scientists must hold HCPC registration before practising under the protected title in the UK.",
      source: { label: "HCPC International Registration", url: "https://www.hcpc-uk.org/registration/getting-on-the-register/international-applications/" },
    },
    australia: {
      body: "Australian Institute of Medical and Clinical Scientists (AIMS)",
      note: "AIMS handles migration skills assessments for Medical Laboratory Scientists.",
      source: { label: "AIMS Skills Assessment", url: "https://www.aims.org.au/" },
    },
    "new-zealand": {
      body: "Medical Sciences Council of New Zealand",
      note: "Medical laboratory scientists must be registered with the Medical Sciences Council to practise in New Zealand.",
      source: { label: "Medical Sciences Council NZ", url: "https://www.mscouncil.org.nz/" },
    },
    germany: {
      body: "State health profession recognition offices",
      note: "Check regulated medical laboratory technician (MTL) recognition requirements via Anerkennung in Deutschland.",
      source: { label: "Recognition in Germany", url: "https://www.anerkennung-in-deutschland.de/html/en/index.php" },
    },
  },
  radiography: {
    canada: {
      body: "CAMRT & provincial medical radiation technologist regulators",
      note: "Requires credential assessment, national certification exam and provincial registration where regulated.",
      source: { label: "CAMRT Canada", url: "https://www.camrt.ca/" },
    },
    "united-kingdom": {
      body: "Health and Care Professions Council (HCPC)",
      note: "Diagnostic and therapeutic radiographers must register with the HCPC before practising in the UK.",
      source: { label: "HCPC International Registration", url: "https://www.hcpc-uk.org/registration/getting-on-the-register/international-applications/" },
    },
    australia: {
      body: "Medical Radiation Practice Board of Australia (Ahpra) & ASMIRT",
      note: "Requires qualification assessment and Ahpra registration to practise.",
      source: { label: "Medical Radiation Practice Board (Ahpra)", url: "https://www.medicalradiationpracticeboard.gov.au/" },
    },
    "new-zealand": {
      body: "Medical Radiation Technologists Board (MRTB NZ)",
      note: "Requires registration and an annual practising certificate from MRTB NZ.",
      source: { label: "MRTB New Zealand", url: "https://www.mrtboard.org.nz/" },
    },
    germany: {
      body: "State health profession recognition offices",
      note: "Medical radiology technologist (MTR) roles are regulated and require state recognition and German proficiency.",
      source: { label: "Recognition in Germany", url: "https://www.anerkennung-in-deutschland.de/html/en/index.php" },
    },
  },
  engineering: {
    canada: {
      body: "Provincial engineering associations (Engineers Canada)",
      note: "You can work in some engineering support roles without a licence, but using the title Professional Engineer (P.Eng.) requires provincial licensing.",
      source: { label: "Engineers Canada", url: "https://engineerscanada.ca/" },
    },
    "united-kingdom": {
      body: "Engineering Council UK (optional Chartered status)",
      note: "Most UK engineering jobs do not require a statutory licence to start working, though Chartered (CEng/IEng) status can help progression.",
      source: { label: "Engineering Council UK", url: "https://www.engc.org.uk/" },
    },
    australia: {
      body: "Engineers Australia (migration skills assessment) & state registration schemes",
      note: "Engineers Australia assesses engineering qualifications/CDR for migration; certain states (e.g. Queensland, Victoria, NSW) also require statutory registration for specific roles.",
      source: { label: "Engineers Australia", url: "https://www.engineersaustralia.org.au/" },
    },
    "new-zealand": {
      body: "Engineering New Zealand",
      note: "Chartered Professional Engineer (CPEng) registration is required for certain sign-off responsibilities and Green List pathways.",
      source: { label: "Engineering New Zealand", url: "https://www.engineeringnz.org/" },
    },
    germany: {
      body: "State Chambers of Engineers (Ingenieurkammern)",
      note: "You can often work in engineering roles with a recognised degree, but using the protected title 'Ingenieur' requires state recognition.",
      source: { label: "Recognition in Germany", url: "https://www.anerkennung-in-deutschland.de/html/en/index.php" },
    },
  },
  teaching: {
    canada: {
      body: "Provincial teacher certification bodies (e.g. OCT in Ontario)",
      note: "Public school teaching requires provincial teacher certification separate from immigration approval.",
      source: { label: "IRCC & provincial certification info", url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/new-immigrants/prepare-life-canada/prepare-work/credential-assessment.html" },
    },
    "united-kingdom": {
      body: "Teaching Regulation Agency (QTS in England)",
      note: "Check eligibility for Qualified Teacher Status (QTS) for overseas trained teachers in England (Scotland, Wales and NI have separate bodies).",
      source: { label: "GOV.UK QTS for overseas teachers", url: "https://www.gov.uk/government/publications/awarding-qualified-teacher-status-to-overseas-teachers" },
    },
    australia: {
      body: "AITSL (skills assessment) & state teacher registration boards",
      note: "AITSL conducts migration skills assessments; state teacher registration is required to teach in schools.",
      source: { label: "AITSL Skills Assessment", url: "https://www.aitsl.edu.au/migrate-to-australia" },
    },
    "new-zealand": {
      body: "Teaching Council of Aotearoa New Zealand",
      note: "Requires NZQA qualification assessment (unless exempt) and Teaching Council registration plus practising certificate.",
      source: { label: "Teaching Council of Aotearoa NZ", url: "https://teachingcouncil.nz/" },
    },
    germany: {
      body: "State Ministries of Education (Kultusministerien)",
      note: "State school teaching is strictly regulated by each German federal state and requires high-level German (usually C1/C2).",
      source: { label: "Recognition in Germany", url: "https://www.anerkennung-in-deutschland.de/html/en/index.php" },
    },
  },
  accounting: {
    canada: {
      body: "CPA Canada & provincial CPA bodies",
      note: "General accounting/finance roles may not need a licence, but using the CPA designation or signing audits requires provincial CPA recognition.",
      source: { label: "CPA Canada International Candidates", url: "https://www.cpacanada.ca/" },
    },
    "united-kingdom": {
      body: "ACCA / ICAEW / CIMA (professional bodies)",
      note: "General accounting roles do not require a statutory licence, while statutory audit and regulated practice require recognised membership.",
      source: { label: "GOV.UK Skilled Worker overview", url: "https://www.gov.uk/skilled-worker-visa" },
    },
    australia: {
      body: "CPA Australia, CA ANZ or IPA",
      note: "One of these three bodies provides migration skills assessments for accountants; statutory audit/tax agent work requires separate registration.",
      source: { label: "Home Affairs skills assessment", url: "https://immi.homeaffairs.gov.au/visas/working-in-australia/skills-assessment" },
    },
    "new-zealand": {
      body: "CA ANZ / CPA Australia",
      note: "General accounting roles do not require statutory licensing, while qualified auditor status requires separate licensing.",
      source: { label: "Immigration New Zealand", url: "https://www.immigration.govt.nz/" },
    },
    germany: {
      body: "Wirtschaftsprueferkammer / Steuerberaterkammer (regulated audit/tax titles)",
      note: "Corporate finance roles are open without licensing, while regulated tax advisor and statutory auditor titles require German exams.",
      source: { label: "Recognition in Germany", url: "https://www.anerkennung-in-deutschland.de/html/en/index.php" },
    },
  },
  law: {
    canada: {
      body: "National Committee on Accreditation (NCA) & provincial law societies",
      note: "Foreign law graduates must complete NCA assessment/exams, bar admission and licensing to practise law.",
      source: { label: "Federation of Law Societies (NCA)", url: "https://nca.legal/" },
    },
    "united-kingdom": {
      body: "Solicitors Regulation Authority (SQE) / Bar Standards Board",
      note: "Foreign lawyers seeking to practise as solicitors in England and Wales generally qualify via the Solicitors Qualifying Examination (SQE).",
      source: { label: "SRA SQE Route", url: "https://www.sra.org.uk/become-solicitor/sqe/" },
    },
    australia: {
      body: "State Legal Admissions Boards",
      note: "Requires assessment of overseas law degree, academic/practical bridging subjects and state admission before practising.",
      source: { label: "Law Council of Australia", url: "https://lawcouncil.au/" },
    },
    "new-zealand": {
      body: "New Zealand Council of Legal Education & NZ Law Society",
      note: "Requires overseas law qualification assessment, NZ Law and Practice exams and admission before holding a practising certificate.",
      source: { label: "New Zealand Law Society", url: "https://www.lawsociety.org.nz/" },
    },
    germany: {
      body: "State Justice Examination Offices (Rechtsanwaltskammer)",
      note: "Practising German law is tightly regulated and generally requires German legal qualifications or specific foreign-lawyer registration.",
      source: { label: "Recognition in Germany", url: "https://www.anerkennung-in-deutschland.de/html/en/index.php" },
    },
  },
};

function genericRegulatorFor(country: CountrySlug): { body: string; note: string; source: SourceLink } {
  switch (country) {
    case "canada":
      return {
        body: "Relevant provincial or territorial regulatory body",
        note: "Regulated occupations in Canada are licensed at the provincial level. Confirm licensing rules before relying on a job offer.",
        source: {
          label: "Job Bank Canada regulated occupations",
          url: "https://www.jobbank.gc.ca/trend-analysis/search-occupations",
        },
      };
    case "united-kingdom":
      return {
        body: "UK regulated professions register",
        note: "Check whether your profession is regulated in the UK and what registration is needed before working in that role.",
        source: {
          label: "UK Regulated Professions Register",
          url: "https://www.regulated-professions.service.gov.uk/",
        },
      };
    case "australia":
      return {
        body: "Relevant Australian skills assessing authority & state/national licensing board",
        note: "Skills assessment for migration is separate from occupational licensing required to practise in Australia.",
        source: CREDENTIAL_SOURCES.australia.source,
      };
    case "new-zealand":
      return {
        body: "New Zealand occupational registration authority",
        note: "Check Immigration New Zealand's occupational registration list to confirm whether registration is required before visa approval or work.",
        source: {
          label: "INZ occupational registration",
          url: "https://www.immigration.govt.nz/new-zealand-visas/preparing-a-visa-application/working-in-nz/occupational-registration",
        },
      };
    case "germany":
      return {
        body: "Competent German state recognition authority (Anerkennung)",
        note: "Use the official Recognition Finder to confirm whether your occupation is regulated in Germany and which authority handles licensing.",
        source: {
          label: "Recognition in Germany Finder",
          url: "https://www.anerkennung-in-deutschland.de/html/en/index.php",
        },
      };
  }
}

export function buildQualificationFreeSummary(profile: MigrationProfile): QualificationFreeSummary {
  const edu = profile.education;
  const highestQualification = edu ? EDUCATION_LABEL[edu] : "Not given";
  const needsClarification = isLegacyAmbiguousEducation(edu);
  const regulated = hasRegulatedProfession(profile);

  let clarificationMessage: string | undefined;
  if (edu === "bachelors_or_hnd_legacy") {
    clarificationMessage =
      "Your earlier saved record used a combined Bachelor's degree / HND option. Update your assessment to select Bachelor's degree or HND separately before relying on a detailed eligibility assessment.";
  } else if (edu === "diploma") {
    clarificationMessage =
      "Your earlier saved record used a combined Diploma option. Update your assessment to select OND, NCE or HND separately for a more accurate assessment.";
  }

  let relevanceSummary = "Your academic qualification is evaluated alongside your work experience, language score and destination rules.";
  if (needsClarification) {
    relevanceSummary =
      "Because your earlier record used a combined qualification option, JapaPlan has not assumed an equivalency yet. Clarify your exact qualification to unlock an accurate breakdown.";
  } else if (edu === "hnd") {
    relevanceSummary =
      "An HND is treated separately from a bachelor's degree. Final immigration equivalency depends on each destination country's credential assessment authority.";
  } else if (edu === "ond" || edu === "nce") {
    relevanceSummary =
      "An OND or NCE is a post-secondary diploma/certificate rather than a university degree. Skilled work and study routes will assess it based on official credential rules.";
  } else if (edu === "mbbs" || edu === "bds") {
    relevanceSummary =
      "Medical and dental degrees are assessed separately from professional licences and do not automatically earn extra immigration points. Final equivalency depends on each country's assessment body.";
  } else if (edu === "secondary") {
    relevanceSummary =
      "With secondary school (WAEC/NECO) as your highest qualification, study routes or specific skilled trade/work pathways with qualifying experience are usually the main starting options.";
  } else if (edu === "pgd") {
    relevanceSummary =
      "A Postgraduate Diploma is assessed alongside your earlier qualification. Whether it adds extra points depends on the destination country's credential authority.";
  } else if (edu === "bachelors" || edu === "masters" || edu === "doctorate") {
    relevanceSummary =
      "University degrees are widely recognised across skilled migration pathways, subject to official foreign credential assessment where required.";
  }

  const recognitionNote = regulated
    ? `Because your background involves ${professionalFieldDisplay(profile).toLowerCase()}, professional recognition and licensing in your destination country are separate from visa eligibility. A visa does not automatically grant permission to practise.`
    : "Most destination countries require formal academic credential assessment (such as ECA, NZQA, skills assessment or Anabin/ZAB) for foreign qualifications.";

  return {
    highestQualification,
    needsClarification,
    clarificationMessage,
    relevanceSummary,
    recognitionNote,
    regulatedProfessionFlag: regulated,
  };
}

export function buildQualificationAndLicensingSection(
  profile: MigrationProfile,
  targetCountries: CountrySlug[],
): QualificationAndLicensingSection {
  const countriesToCover: CountrySlug[] = targetCountries.length
    ? targetCountries
    : ["canada", "united-kingdom", "australia", "new-zealand", "germany"];

  const freeSummary = buildQualificationFreeSummary(profile);
  const details = profile.qualificationDetails;
  const qualificationDetailsLines: { label: string; value: string }[] = [
    { label: "Highest completed qualification", value: freeSummary.highestQualification },
    ...(details?.exactTitle?.trim() ? [{ label: "Qualification title", value: details.exactTitle.trim() }] : []),
    ...(details?.fieldOfStudy?.trim() ? [{ label: "Field of study", value: details.fieldOfStudy.trim() }] : []),
    ...(details?.awardingInstitution?.trim() ? [{ label: "Awarding institution", value: details.awardingInstitution.trim() }] : []),
    ...(details?.countryObtained?.trim() ? [{ label: "Country obtained", value: details.countryObtained.trim() }] : []),
    ...(details?.yearCompleted ? [{ label: "Year completed", value: String(details.yearCompleted) }] : []),
  ];

  const credentialAssessments: CredentialAssessmentGuidance[] = countriesToCover.map((c) => ({
    country: c,
    countryName: countryName(c),
    authority: CREDENTIAL_SOURCES[c].authority,
    summary: credentialSummaryForCountry(c, profile.education),
    source: CREDENTIAL_SOURCES[c].source,
  }));

  const field = effectiveProfessionalField(profile);
  const applies = Boolean(field && field !== "none");
  const professionLabel = professionalFieldDisplay(profile);
  const currentRegSummary = registrationSummary(profile);
  const hasActiveHomeReg =
    profile.professional?.hasRegistration === "yes" && profile.professional?.registrationStatus === "active";

  const countryRegulators: RegulatoryGuidanceItem[] = applies
    ? countriesToCover.map((c) => {
        const specific = field ? REGULATORS_BY_FIELD[field]?.[c] : undefined;
        const chosen = specific ?? genericRegulatorFor(c);
        return {
          country: c,
          countryName: countryName(c),
          body: chosen.body,
          note: chosen.note,
          source: chosen.source,
        };
      })
    : [];

  const fourPillars = {
    immigrationEligibility: applies
      ? `Your academic qualification (${freeSummary.highestQualification}) and work experience determine whether you may qualify for a visa pathway. This is assessed by the destination country's immigration authority, not the professional regulator.`
      : "Your academic qualification and work experience are checked against each immigration pathway's published rules.",
    professionalRecognition: applies
      ? `Before practising in ${professionLabel.toLowerCase()}, the destination regulator must assess whether your foreign qualification and training meet local professional standards. Holding a degree does not guarantee automatic recognition.`
      : "Non-regulated occupations generally do not require a statutory professional licence, though employers may still ask for academic credential verification.",
    professionalRegistration: applies
      ? hasActiveHomeReg
        ? `You reported an active registration (${currentRegSummary}). An active licence in your home country is helpful evidence of standing, but it does not transfer automatically abroad. You must complete the destination country's registration steps, exams and language standards.`
        : `You do not currently report an active professional registration (${currentRegSummary}). Many destination regulators ask for proof of home-country registration, good standing or supervised practice, so check whether you need to activate or complete registration first.`
      : "No separate statutory professional registration was indicated.",
    permissionToPractise: applies
      ? `Receiving a visa does not automatically grant permission to practise in ${professionLabel.toLowerCase()}. You can only practise legally under a protected title after completing the destination country's licensing and registration process.`
      : "Check whether your specific job title requires any local certification or membership in your target city or province.",
  };

  const sourceMap = new Map<string, SourceLink>();
  for (const ca of credentialAssessments) sourceMap.set(ca.source.url, ca.source);
  for (const reg of countryRegulators) sourceMap.set(reg.source.url, reg.source);

  return {
    highestQualification: freeSummary.highestQualification,
    qualificationDetailsLines,
    needsClarification: freeSummary.needsClarification,
    clarificationMessage: freeSummary.clarificationMessage,
    academicOverview: freeSummary.relevanceSummary,
    credentialAssessments,
    regulatedProfession: {
      applies,
      professionLabel,
      currentRegistrationSummary: currentRegSummary,
      fourPillars,
      countryRegulators,
    },
    sources: [...sourceMap.values()],
  };
}

export interface RegulatedProfessionEntry {
  field: Exclude<ProfessionalField, "none" | "other">;
  label: string;
  regulators: {
    country: CountrySlug;
    countryName: string;
    body: string;
    note: string;
    source: SourceLink;
  }[];
}

const DIRECTORY_FIELDS: Exclude<ProfessionalField, "none" | "other">[] = [
  "medicine",
  "dentistry",
  "nursing",
  "physiotherapy",
  "pharmacy",
  "medical-laboratory-science",
  "radiography",
  "engineering",
  "teaching",
  "accounting",
  "law",
];

const DIRECTORY_COUNTRIES: CountrySlug[] = ["canada", "united-kingdom", "australia", "new-zealand", "germany"];

export function getRegulatedProfessionsDirectory(): RegulatedProfessionEntry[] {
  return DIRECTORY_FIELDS.map((field) => ({
    field,
    label: PROFESSIONAL_FIELD_LABEL[field],
    regulators: DIRECTORY_COUNTRIES.map((c) => {
      const info = REGULATORS_BY_FIELD[field]?.[c] ?? genericRegulatorFor(c);
      return {
        country: c,
        countryName: countryName(c),
        body: info.body,
        note: info.note,
        source: info.source,
      };
    }),
  }));
}

