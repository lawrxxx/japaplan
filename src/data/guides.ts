import type { CountrySlug, SourceLink } from "@/lib/types";

export type GuideCategory = "pathway-explainer" | "cost-guide" | "comparison" | "preparation";

export const GUIDE_CATEGORY_LABEL: Record<GuideCategory, string> = {
  "pathway-explainer": "Pathway explainer",
  "cost-guide": "Cost guide",
  comparison: "Country comparison",
  preparation: "Preparation guide",
};

export interface GuideSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface MigrationGuide {
  slug: string;
  title: string;
  summary: string;
  category: GuideCategory;
  readingMinutes: number;
  updatedOn: string;
  coverCountry: CountrySlug;
  countries: CountrySlug[];
  relatedPathways: string[];
  keyTakeaways: string[];
  sections: GuideSection[];
  sources: SourceLink[];
}

export interface MigrationInterest {
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  href: string;
  filterKey: "work" | "permanent-residence" | "study" | "healthcare" | "no-job-offer" | "family";
  countries: CountrySlug[];
}

export const MIGRATION_INTERESTS: MigrationInterest[] = [
  {
    id: "work",
    title: "Move abroad for work",
    shortTitle: "Work visas",
    description: "Employer-sponsored work permits and skilled job routes across all five countries.",
    href: "/pathways?goal=work",
    filterKey: "work",
    countries: ["united-kingdom", "germany", "new-zealand", "australia", "canada"],
  },
  {
    id: "permanent-residence",
    title: "Find a route to permanent residence",
    shortTitle: "Permanent residence",
    description: "Points-based and occupation-led visas designed for long-term settlement.",
    href: "/pathways?goal=permanent-residence",
    filterKey: "permanent-residence",
    countries: ["canada", "australia", "new-zealand"],
  },
  {
    id: "study",
    title: "Study in another country",
    shortTitle: "Study routes",
    description: "University and college study permits with clear living-fund expectations.",
    href: "/pathways?goal=study",
    filterKey: "study",
    countries: ["canada", "united-kingdom", "australia"],
  },
  {
    id: "healthcare",
    title: "Healthcare careers abroad",
    shortTitle: "Healthcare",
    description: "Dedicated and priority routes for nurses, doctors and allied health workers.",
    href: "/pathways?goal=healthcare",
    filterKey: "healthcare",
    countries: ["united-kingdom", "new-zealand", "canada", "australia"],
  },
  {
    id: "no-job-offer",
    title: "Options without a job offer first",
    shortTitle: "No job offer",
    description: "Points and job-seeker visas you can pursue before securing an overseas employer.",
    href: "/pathways?goal=no-job-offer",
    filterKey: "no-job-offer",
    countries: ["canada", "australia", "germany"],
  },
  {
    id: "family",
    title: "Move with your partner or family",
    shortTitle: "Move with family",
    description: "Routes that allow dependants and explain what extra fees and funds apply.",
    href: "/pathways?goal=family",
    filterKey: "family",
    countries: ["canada", "united-kingdom", "australia", "new-zealand", "germany"],
  },
];

export const MIGRATION_GUIDES: MigrationGuide[] = [
  {
    slug: "routes-without-a-job-offer",
    title: "Visa routes you can explore without a job offer first",
    summary:
      "Compare Canada's Express Entry Federal Skilled Worker route, Australia's Subclass 189 visa and Germany's Opportunity Card if you do not have an employer abroad yet.",
    category: "pathway-explainer",
    readingMinutes: 5,
    updatedOn: "2026-12-10",
    coverCountry: "germany",
    countries: ["canada", "australia", "germany"],
    relatedPathways: [
      "canada-express-entry-fsw",
      "australia-skilled-independent-189",
      "de-opportunity-card",
    ],
    keyTakeaways: [
      "Only a small number of work and residence routes let you apply without a confirmed overseas job offer.",
      "Canada (Express Entry FSW) and Australia (Subclass 189) use competitive selection systems, so meeting the minimum pass mark does not guarantee an invitation.",
      "Germany's Opportunity Card lets qualified applicants enter Germany for up to 1 year to look for skilled work, provided they show enough living funds.",
    ],
    sections: [
      {
        heading: "Why most work visas ask for an employer first",
        paragraphs: [
          "In the United Kingdom and New Zealand, main skilled work visas require a confirmed job offer from a government-licensed or accredited employer before you apply.",
          "If you do not have an overseas offer yet, it usually helps to look at countries that run points-based selection or a formal job-seeker entry permit.",
        ],
      },
      {
        heading: "Canada: Express Entry (Federal Skilled Worker)",
        paragraphs: [
          "The Federal Skilled Worker program lets eligible professionals enter the Express Entry pool without a Canadian job offer. You need qualifying skilled work experience, an approved English or French test score, an Educational Credential Assessment (ECA) for foreign degrees and proof of settlement funds.",
          "Meeting the 67-point initial grid lets you enter the pool, where candidates are ranked using the Comprehensive Ranking System (CRS). Invitations depend on draw cut-offs published by IRCC.",
        ],
      },
      {
        heading: "Australia: Skilled Independent visa (Subclass 189)",
        paragraphs: [
          "Australia's Subclass 189 visa leads directly to permanent residence and does not require employer or state sponsorship. Your occupation must be on the relevant skilled occupation list, you must be under 45 when invited, and you need a positive skills assessment plus an approved English score.",
          "The pass mark is 65 points, though invitation rounds are competitive and often select higher-scoring profiles depending on occupation demand.",
        ],
      },
      {
        heading: "Germany: Opportunity Card (Chancenkarte)",
        paragraphs: [
          "Germany's Opportunity Card allows skilled workers from outside the EU to travel to Germany for up to 12 months to search for qualified employment. You can qualify either with a fully recognised degree or vocational qualification, or through the points criteria covering qualifications, experience, age and language.",
          "Applicants must prove they can cover living expenses for their stay, commonly using a blocked bank account (Sperrkonto) or a formal declaration of commitment.",
        ],
      },
    ],
    sources: [
      { label: "IRCC Express Entry overview", url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry.html" },
      { label: "Australian Home Affairs Subclass 189", url: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/skilled-independent-189" },
      { label: "Make it in Germany: Opportunity Card", url: "https://www.make-it-in-germany.com/en/visa-residence/types/job-search-opportunity-card" },
    ],
  },
  {
    slug: "relocation-costs-explained-in-naira",
    title: "Relocation costs in naira: money you spend vs money you show",
    summary:
      "A clear breakdown of the two separate buckets of money needed to relocate, so you do not confuse visa application fees with proof of living funds.",
    category: "cost-guide",
    readingMinutes: 4,
    updatedOn: "2026-12-10",
    coverCountry: "canada",
    countries: ["canada", "united-kingdom", "australia", "new-zealand", "germany"],
    relatedPathways: [
      "canada-express-entry-fsw",
      "canada-study-permit",
      "uk-skilled-worker",
      "de-opportunity-card",
    ],
    keyTakeaways: [
      "Always separate non-refundable spending (visa fees, tests, flights) from living funds that remain your own money in your bank account.",
      "Exchange rates move often, so plan with a buffer rather than assuming today's rate will hold until you apply.",
      "Bringing a spouse or children increases both government fees and required settlement funds on most routes.",
    ],
    sections: [
      {
        heading: "Bucket 1: Money you spend and do not get back",
        paragraphs: [
          "This includes official visa application fees, biometric charges, health surcharges (such as the UK Immigration Health Surcharge on standard work and study routes), language tests, degree or skills assessments, medical exams, police clearances and flights.",
          "Most government application fees are non-refundable even if a visa is refused, which is why checking requirements carefully before paying matters.",
        ],
      },
      {
        heading: "Bucket 2: Money you show to support yourself when you arrive",
        paragraphs: [
          "Several routes ask for proof that you have enough savings to support yourself and any accompanying family members when you arrive. Examples include Canada's Express Entry settlement funds, study permit living funds and Germany's blocked account for the Opportunity Card.",
          "This money stays yours to live on after arrival, though immigration officers look closely at whether the funds are genuinely available and unencumbered.",
        ],
      },
      {
        heading: "How to budget realistically from Nigeria",
        paragraphs: [
          "Because foreign currency fees are priced in CAD, GBP, AUD, NZD or EUR, naira costs shift whenever exchange rates move. Use the JapaPlan cost calculator to test a conservative exchange rate and see how much you would need to save monthly over 12 to 24 months.",
        ],
        bullets: [
          "Check whether your chosen route waives health surcharges (for example, the UK Health and Care Worker route does not charge the Immigration Health Surcharge).",
          "Confirm whether your family members add per-person visa fees and higher bank-balance requirements.",
          "Budget separately for initial rent deposits and 1 to 2 months of settling-in costs on arrival.",
        ],
      },
    ],
    sources: [
      { label: "IRCC Proof of Funds", url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/documents/proof-funds.html" },
      { label: "GOV.UK Immigration Health Surcharge", url: "https://www.gov.uk/healthcare-immigration-application" },
      { label: "Make it in Germany: Blocked Account", url: "https://www.make-it-in-germany.com/en/visa-residence/types/job-search-opportunity-card" },
    ],
  },
  {
    slug: "common-migration-planning-mistakes",
    title: "Seven common mistakes people make when planning a move abroad",
    summary:
      "Practical pitfalls that cost applicants months of delay or wasted money across Canada, the UK, Australia, New Zealand and Germany.",
    category: "preparation",
    readingMinutes: 5,
    updatedOn: "2026-12-10",
    coverCountry: "united-kingdom",
    countries: ["canada", "united-kingdom", "australia", "new-zealand", "germany"],
    relatedPathways: [
      "uk-skilled-worker",
      "uk-health-care-worker",
      "nz-aewv",
      "australia-skilled-independent-189",
    ],
    keyTakeaways: [
      "Never pay any agent or individual for a job offer or Certificate of Sponsorship.",
      "Start slow paperwork early, especially university transcripts, credential assessments and occupational registration.",
      "Always verify whether an overseas employer is officially licensed or accredited before investing time in an offer.",
    ],
    sections: [
      {
        heading: "1. Paying for job offers or sponsorship letters",
        paragraphs: [
          "Legitimate employers in the UK, New Zealand, Canada, Australia and Germany do not sell visa sponsorship. Paying for a UK Certificate of Sponsorship or a fake job offer violates immigration law and can result in a long ban.",
        ],
      },
      {
        heading: "2. Applying to unaccredited or unlicensed employers",
        paragraphs: [
          "In the UK, an employer must appear on the official Home Office Register of Licensed Sponsors. In New Zealand, the employer must be on Immigration New Zealand's Accredited Employer list before you can apply for an Accredited Employer Work Visa.",
        ],
      },
      {
        heading: "3. Waiting until the last minute for transcripts and assessments",
        paragraphs: [
          "Requesting official transcripts from Nigerian universities, completing a Canadian ECA, securing an Australian skills assessment or checking German degree recognition in Anabin/ZAB can take several weeks or months. Starting these early keeps your timeline realistic.",
        ],
      },
      {
        heading: "4. Booking the wrong version of an English test",
        paragraphs: [
          "Different visas require specific test formats. For example, Canada Express Entry accepts IELTS General Training or CELPIP-General (not IELTS Academic), while UK visas require approved Secure English Language Tests (such as IELTS for UKVI or OET for eligible healthcare roles).",
        ],
      },
      {
        heading: "5. Treating minimum points as a guaranteed invitation",
        paragraphs: [
          "Reaching 65 points for Australia or 67 points for Canada's FSW grid makes you eligible to submit an expression of interest or profile, not guaranteed to receive an invitation to apply.",
        ],
      },
    ],
    sources: [
      { label: "GOV.UK Register of Licensed Sponsors", url: "https://www.gov.uk/government/publications/register-of-licensed-sponsors-workers" },
      { label: "Immigration New Zealand: Check an Accredited Employer", url: "https://www.immigration.govt.nz/new-zealand-visas/preparing-a-visa-application/working-in-nz/check-if-an-employer-is-accredited" },
      { label: "IRCC Language testing for Express Entry", url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/documents/language-requirements.html" },
    ],
  },
  {
    slug: "documents-to-prepare-early",
    title: "Documents to start gathering months before you apply",
    summary:
      "Which everyday records take the longest to obtain, and how to organise your paperwork cleanly before opening a visa application.",
    category: "preparation",
    readingMinutes: 4,
    updatedOn: "2026-12-10",
    coverCountry: "australia",
    countries: ["canada", "united-kingdom", "australia", "new-zealand", "germany"],
    relatedPathways: [
      "canada-express-entry-fsw",
      "australia-skilled-independent-189",
      "de-eu-blue-card",
      "nz-skilled-migrant",
    ],
    keyTakeaways: [
      "Passport renewal, university transcripts and employer reference letters are the most common bottlenecks.",
      "Keep consistent names and dates across every certificate, passport and employment letter.",
      "Leave time-sensitive documents like police certificates and medical exams until the official portal tells you to complete them.",
    ],
    sections: [
      {
        heading: "Documents to gather first (slowest lead times)",
        paragraphs: [
          "Start with documents that take weeks to issue or verify and do not expire quickly:",
        ],
        bullets: [
          "Valid international passport with plenty of remaining validity (ideally 2 or more years).",
          "Degree certificates and sealed academic transcripts from every post-secondary institution attended.",
          "Detailed work reference letters on company letterhead showing job title, dates, weekly hours, salary and core duties.",
          "Pay slips, tax records or bank salary credits that back up your work history.",
        ],
      },
      {
        heading: "Assessments and recognition checks",
        paragraphs: [
          "Depending on your target country, you may need formal recognition of your qualification or profession before applying: an Educational Credential Assessment (ECA) for Canada, a skills assessment for Australia, Anabin/ZAB recognition for Germany, or professional registration for regulated roles like nursing and engineering.",
        ],
      },
      {
        heading: "Documents to wait on until you are close to applying",
        paragraphs: [
          "Police character certificates, medical exams from approved panel physicians and recent bank statements have strict validity windows. Check your chosen country's official checklist so you do not pay for them too early and watch them expire.",
        ],
      },
    ],
    sources: [
      { label: "IRCC Express Entry document checklist", url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/documents.html" },
      { label: "Australian Home Affairs skills assessments", url: "https://immi.homeaffairs.gov.au/visas/working-in-australia/skills-assessment" },
      { label: "Make it in Germany: Recognition of qualifications", url: "https://www.make-it-in-germany.com/en/working-in-germany/recognition" },
    ],
  },
  {
    slug: "comparing-australia-and-new-zealand",
    title: "Australia vs New Zealand for skilled workers",
    summary:
      "How points-based skilled migration in Australia compares with New Zealand's Accredited Employer Work Visa, Skilled Migrant Category and Green List.",
    category: "comparison",
    readingMinutes: 5,
    updatedOn: "2026-12-10",
    coverCountry: "new-zealand",
    countries: ["australia", "new-zealand"],
    relatedPathways: [
      "australia-skilled-independent-189",
      "australia-skills-in-demand-482",
      "nz-aewv",
      "nz-green-list",
      "nz-skilled-migrant",
    ],
    keyTakeaways: [
      "Australia offers direct points-based permanent residence without a job offer (Subclass 189) if your occupation is in demand and you are under 45.",
      "New Zealand's main work and residence pathways are built around a full-time job offer from an accredited employer.",
      "If your profession is on New Zealand's Green List Tier 1 (Straight to Residence), New Zealand can offer a very clear residence route once you hold an eligible offer.",
    ],
    sections: [
      {
        heading: "Job offer vs independent application",
        paragraphs: [
          "The biggest practical difference between Australia and New Zealand is how you enter. Australia lets eligible skilled professionals apply independently via Subclass 189 without an employer, alongside employer-sponsored routes like Subclass 482.",
          "In New Zealand, the Accredited Employer Work Visa (AEWV), Skilled Migrant Category (6-point system) and Green List pathways all require a qualifying job offer from an accredited New Zealand employer.",
        ],
      },
      {
        heading: "Age limits and occupation lists",
        paragraphs: [
          "Australia's main points-based permanent visa (Subclass 189) requires applicants to be under 45 at the time of invitation. New Zealand's main skilled residence pathways generally have an age limit of 55 or under when applying.",
          "Both countries publish official occupation lists. Check whether your role appears on Australia's skilled occupation lists or New Zealand's Green List before committing to either country.",
        ],
      },
      {
        heading: "How to choose between them",
        paragraphs: [
          "If you are under 45 with strong English scores and want to apply without waiting for an overseas job offer, Australia's skilled routes are often worth checking first. If your occupation is on New Zealand's Green List (especially healthcare, engineering, IT or construction roles) and you are actively applying to accredited employers, New Zealand can be a strong fit.",
        ],
      },
    ],
    sources: [
      { label: "Immigration New Zealand: Green List roles", url: "https://www.immigration.govt.nz/new-zealand-visas/preparing-a-visa-application/working-in-nz/qualifications-for-work/green-list-occupations" },
      { label: "Immigration New Zealand: Skilled Migrant Category", url: "https://www.immigration.govt.nz/new-zealand-visas/visas/visa/skilled-migrant-category-resident-visa" },
      { label: "Australian Home Affairs Skilled Occupation List", url: "https://immi.homeaffairs.gov.au/visas/working-in-australia/skill-occupation-list" },
    ],
  },
  {
    slug: "germany-opportunity-card-vs-eu-blue-card",
    title: "Germany's Opportunity Card vs the EU Blue Card",
    summary:
      "When to apply directly for an EU Blue Card with a job contract, and when the Opportunity Card (Chancenkarte) makes sense as a job-search entry route.",
    category: "comparison",
    readingMinutes: 4,
    updatedOn: "2026-12-10",
    coverCountry: "germany",
    countries: ["germany"],
    relatedPathways: ["de-eu-blue-card", "de-opportunity-card", "de-skilled-worker"],
    keyTakeaways: [
      "The EU Blue Card requires a concrete German job offer meeting the official salary threshold and leads relatively quickly to permanent residence.",
      "The Opportunity Card lets you enter Germany for up to 1 year to look for skilled work without a job offer first, provided you show proof of living funds.",
      "IT specialists with relevant professional experience can qualify for an EU Blue Card even without a university degree under Germany's updated rules.",
    ],
    sections: [
      {
        heading: "When the EU Blue Card fits best",
        paragraphs: [
          "If you already have a binding job offer in Germany that meets the annual salary threshold published by the German government, the EU Blue Card is usually the most direct route. It applies to university graduates with a recognised degree, as well as experienced IT specialists meeting the official experience rule.",
          "English is widely used in German tech, engineering and multinational teams, so German language skills are not mandatory for the initial Blue Card application (though learning German helps you settle and qualify faster for permanent residence).",
        ],
      },
      {
        heading: "When the Opportunity Card (Chancenkarte) makes sense",
        paragraphs: [
          "If you do not yet have a job contract in Germany and want to interview in person and network locally, the Opportunity Card grants up to 12 months of residence to find qualified employment, including permitted part-time work and trial jobs.",
          "You will need to meet either full qualification recognition or the 6-point criteria (combining education, work experience, age and English or German language) plus proof that you can finance your living costs.",
        ],
      },
      {
        heading: "First step for both routes: check degree recognition",
        paragraphs: [
          "Before booking any embassy appointment, check whether your university and degree are listed as recognised in Germany's official Anabin database. If your degree is not listed directly, you may need a Statement of Comparability from the Central Office for Foreign Education (ZAB).",
        ],
      },
    ],
    sources: [
      { label: "Make it in Germany: EU Blue Card", url: "https://www.make-it-in-germany.com/en/visa-residence/types/eu-blue-card" },
      { label: "Make it in Germany: Opportunity Card", url: "https://www.make-it-in-germany.com/en/visa-residence/types/job-search-opportunity-card" },
      { label: "Make it in Germany: Skilled Worker Visa", url: "https://www.make-it-in-germany.com/en/visa-residence/types/work-qualified-professionals" },
    ],
  },
  {
    slug: "family-and-partner-migration-guide",
    title: "Moving with a spouse, partner or children across all 5 countries",
    summary:
      "How Canada, the UK, Australia, New Zealand and Germany handle married and unmarried partners, dependent children, custody consent, spouse work rights and extra funds.",
    category: "preparation",
    readingMinutes: 6,
    updatedOn: "2026-12-10",
    coverCountry: "canada",
    countries: ["canada", "united-kingdom", "australia", "new-zealand", "germany"],
    relatedPathways: [
      "canada-family-sponsorship",
      "uk-family-partner",
      "australia-partner-309-100",
      "nz-partner-residence",
      "de-family-reunification",
    ],
    keyTakeaways: [
      "Unmarried partners are recognised in Canada, the UK, Australia and New Zealand with strong cohabitation proof, while Germany generally requires legal marriage.",
      "Always declare every spouse and dependent child (even if they are not travelling with you now) to avoid misrepresentation or losing future sponsorship rights.",
      "Bringing children from a previous relationship requires legal custody proof or notarised consent from the other biological parent.",
    ],
    sections: [
      {
        heading: "Married vs unmarried and de facto partners",
        paragraphs: [
          "Each destination defines qualifying partners differently. Canada (12+ months common-law), Australia (12+ months de facto or registered partnership), the UK (2+ years genuine relationship akin to marriage) and New Zealand (verifiable living together) recognise unmarried partners only when supported by dated evidence such as joint leases, shared bank accounts and official correspondence.",
          "Germany generally requires a legally recognised marriage or registered partnership for family reunification, and Nigerian marriage certificates typically undergo formal verification through the German mission.",
        ],
      },
      {
        heading: "Dependent children, custody and non-accompanying dependants",
        paragraphs: [
          "Age limits for dependent children differ by country: under 18 in the UK and Germany, under 22 in Canada, under 18 (or 18 to 23 if financially dependent) in Australia, and up to 24 (if single and reliant) in New Zealand.",
          "If a child is from a previous relationship, immigration officers require legal custody orders or notarised consent from the non-accompanying parent. Even when family members stay behind initially, you must declare them honestly on your forms.",
        ],
      },
      {
        heading: "Work rights, schooling and added financial requirements",
        paragraphs: [
          "Spouse work rights vary sharply by visa category. Permanent residence routes usually grant open work rights to spouses, whereas temporary study or care routes (such as UK Care Worker visas and most taught Master's Student visas) restrict dependants or spouse work permits.",
          "Every accompanying dependant increases visa fees, health surcharges or insurance, medical exams and proof-of-funds thresholds. Budget for the full family before choosing a route.",
        ],
      },
    ],
    sources: [
      { label: "IRCC Family Sponsorship", url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/family-sponsorship.html" },
      { label: "GOV.UK Family Visas", url: "https://www.gov.uk/uk-family-visa" },
      { label: "Make it in Germany: Family Reunification", url: "https://www.make-it-in-germany.com/en/living-in-germany/family-reunification/spouses-non-eu-countries" },
    ],
  },
  {
    slug: "nigeria-document-and-visa-preparation",
    title: "Nigeria-specific document, test and verification checklist",
    summary:
      "What applicants preparing from Nigeria actually need (and when): transcripts, POSSAP police clearance, IOM medicals, UK TB tests, proof of funds and embassy document verification.",
    category: "preparation",
    readingMinutes: 6,
    updatedOn: "2026-12-10",
    coverCountry: "united-kingdom",
    countries: ["canada", "united-kingdom", "australia", "new-zealand", "germany"],
    relatedPathways: [
      "canada-express-entry-fsw",
      "uk-skilled-worker",
      "australia-skilled-independent-189",
      "de-opportunity-card",
    ],
    keyTakeaways: [
      "Requirements depend on your exact destination and visa route; not every Nigerian applicant needs the same medical exam, TB test or credential assessment.",
      "Start university/polytechnic transcript requests and Nigerian regulator Good Standing letters earliest because they take the longest.",
      "Keep bank statements clean for 4 to 6 months and avoid unexplained lump-sum deposits right before filing.",
    ],
    sections: [
      {
        heading: "Documents to start first (longest waiting times)",
        paragraphs: [
          "Request official academic transcripts and verification responses from your Nigerian university, polytechnic or college early, as institutions often take weeks or months to dispatch records to WES, Ecctis, NZQA or ZAB.",
          "If you work in a regulated profession (medicine, nursing, pharmacy, physiotherapy, medical lab science, engineering, teaching or accounting), confirm how your Nigerian regulatory council issues Letters of Good Standing directly to overseas regulators.",
        ],
      },
      {
        heading: "Destination-specific medicals, TB tests and biometrics",
        paragraphs: [
          "A UK Tuberculosis (TB) certificate is mandatory for UK visas longer than 6 months for residents of Nigeria and MUST be taken at an approved IOM clinic in Lagos or Abuja.",
          "Canada, Australia and New Zealand use their own designated panel physicians (such as IOM Lagos/Abuja) for full medical exams when required. Do not take a generic hospital test or an early police certificate that will expire before submission.",
        ],
        bullets: [
          "Nigeria Police Character Certificate: apply via POSSAP / Force CID Alagbon close to submission (typically valid 3 to 6 months).",
          "Civil documents: use National Population Commission (NPC) birth certificates and registry marriage certificates with consistent name spellings.",
          "Germany appointments: Embassy/Consulate waitlists in Lagos and Abuja and civil document verification can take several months.",
        ],
      },
      {
        heading: "Proof of funds, employment letters and source of funds",
        paragraphs: [
          "Visa officers look for consistent, verifiable financial history rather than last-minute deposits. Back up your bank statements with payslips, employment contracts, tax receipts (PAYE) or documented asset sales.",
          "Employment reference letters for skilled routes must state your job title, exact start and end dates, weekly hours, salary and real duties matching the relevant occupation classification.",
        ],
      },
    ],
    sources: [
      { label: "GOV.UK TB testing in Nigeria", url: "https://www.gov.uk/government/publications/tuberculosis-test-for-a-uk-visa-clinics-in-nigeria" },
      { label: "IRCC Panel Physicians", url: "https://secure.cic.gc.ca/PanelPhysician-MedecinDesigne/en/Home" },
      { label: "Make it in Germany: Visa Process", url: "https://www.make-it-in-germany.com/en/visa-residence/procedure" },
    ],
  },
  {
    slug: "settlement-permits-pr-and-citizenship",
    title: "Temporary visa vs residence permit, permanent residence and citizenship",
    summary:
      "Understand what changes after you land abroad: address registration, tax IDs, healthcare, employer restrictions, and how long-term settlement actually works.",
    category: "pathway-explainer",
    readingMinutes: 5,
    updatedOn: "2026-12-10",
    coverCountry: "new-zealand",
    countries: ["canada", "united-kingdom", "australia", "new-zealand", "germany"],
    relatedPathways: [
      "canada-express-entry-fsw",
      "uk-skilled-worker",
      "australia-skilled-nominated-190",
      "nz-skilled-migrant",
      "de-eu-blue-card",
    ],
    keyTakeaways: [
      "Not every visa leads to permanent residence; always check whether your route counts toward settlement before paying fees.",
      "Employer-sponsored visas restrict changing jobs until a new sponsorship or variation is approved.",
      "First-week essentials (SIN/NI/TFN/IRD/Anmeldung and health insurance) protect both your income and your lawful immigration status.",
    ],
    sections: [
      {
        heading: "The four stages of legal status abroad",
        paragraphs: [
          "1. Temporary visa: allows entry for a fixed study, work or visit purpose under strict conditions. 2. Residence permit: a renewable permission to live in the country (for example Germany's Aufenthaltserlaubnis or Australia's provisional Subclass 491).",
          "3. Permanent residence (PR / ILR / Settlement Permit): lets you live and work indefinitely without employer sponsorship, subject to residency rules. 4. Citizenship: full legal membership and passport eligibility after meeting residence, character, language and civic test rules.",
        ],
      },
      {
        heading: "First-month arrival checklist by country",
        paragraphs: [
          "Your first two weeks abroad set up your tax, banking and healthcare records. In Canada apply for your SIN and provincial health card; in the UK confirm your eVisa share code, NI number and GP registration; in Australia get your TFN, Medicare/private cover and super fund; in New Zealand get your IRD number; in Germany complete mandatory Anmeldung (address registration) within 14 days, activate mandatory health insurance and book your Foreigners Authority card appointment.",
        ],
      },
      {
        heading: "Protecting your status while working or studying",
        paragraphs: [
          "Never assume you can switch employers freely on a sponsored work permit (such as UK Skilled Worker, NZ AEWV, Canada closed work permit or initial German work permits). Check renewal deadlines months in advance and keep copies of every payslip, tax return and entry/exit date for future permanent residence applications.",
        ],
      },
    ],
    sources: [
      { label: "IRCC Prepare for Life in Canada", url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/new-immigrants/prepare-life-canada.html" },
      { label: "GOV.UK Indefinite Leave to Remain", url: "https://www.gov.uk/indefinite-leave-to-remain" },
      { label: "Make it in Germany: Settlement Permit", url: "https://www.make-it-in-germany.com/en/visa-residence/living-permanently/settlement-permit" },
    ],
  },
  {
    slug: "understanding-visa-refusals-and-risks",
    title: "Visa refusals, misrepresentation, inadmissibility and when to get legal advice",
    summary:
      "Common reasons visas are refused, how misrepresentation bans work, why prior refusals must always be declared, and where to find licensed immigration advisers.",
    category: "preparation",
    readingMinutes: 5,
    updatedOn: "2026-12-10",
    coverCountry: "australia",
    countries: ["canada", "united-kingdom", "australia", "new-zealand", "germany"],
    relatedPathways: [
      "canada-study-permit",
      "uk-skilled-worker",
      "australia-student-500",
    ],
    keyTakeaways: [
      "Never submit altered bank statements, fake employer letters or hidden refusal history; misrepresentation bans can last 5 to 10 years.",
      "Canada, the UK, Australia and New Zealand share immigration data, so undeclared prior refusals are routinely detected.",
      "If you have a refusal, overstay, criminal record or medical inadmissibility concern, consult a licensed immigration lawyer or regulated adviser.",
    ],
    sections: [
      {
        heading: "Why applications get refused",
        paragraphs: [
          "Most refusals stem from incomplete paperwork, unverified or sudden lump-sum bank deposits, inconsistent dates across forms and letters, weak proof of genuine work/study purpose, or failing to meet an objective rule such as minimum language bands or sponsor licence validity.",
        ],
      },
      {
        heading: "Misrepresentation, overstays and admissibility",
        paragraphs: [
          "Misrepresentation (including mistakes submitted by an unlicensed agent in your name) can trigger multi-year entry bans across Canada, the UK, Australia, New Zealand and the Schengen area. Always review every page submitted in your application personally.",
          "Criminal records, prior visa overstays and certain serious medical conditions require honest disclosure and often specialist legal preparation before applying.",
        ],
      },
      {
        heading: "Appeals, reviews, reapplication and licensed help",
        paragraphs: [
          "Not every refusal carries a right of appeal. Depending on the country, you may be able to request official refusal notes (such as Canada GCMS notes), seek administrative review for caseworker error, apply for restoration of status within strict deadlines, or address the refusal grounds in a stronger new application.",
          "JapaPlan provides educational planning tools, not legal representation. For complex histories, verify your adviser is officially licensed with CICC (Canada), IAA/SRA (UK), OMARA (Australia), IAA (New Zealand) or a German Rechtsanwaltskammer.",
        ],
      },
    ],
    sources: [
      { label: "CICC Find an Immigration Consultant (Canada)", url: "https://college-ic.ca/" },
      { label: "GOV.UK Find an Immigration Adviser", url: "https://www.gov.uk/find-an-immigration-adviser" },
      { label: "OMARA Register (Australia)", url: "https://www.mara.gov.au/" },
      { label: "IAA Register (New Zealand)", url: "https://www.iaa.govt.nz/" },
    ],
  },
];

export function getGuide(slug: string): MigrationGuide | undefined {
  return MIGRATION_GUIDES.find((g) => g.slug === slug);
}

export function guidesForCountry(country: CountrySlug): MigrationGuide[] {
  return MIGRATION_GUIDES.filter((g) => g.countries.includes(country));
}

export function guidesForPathway(pathwaySlug: string, country: CountrySlug): MigrationGuide[] {
  const direct = MIGRATION_GUIDES.filter((g) => g.relatedPathways.includes(pathwaySlug));
  if (direct.length >= 2) return direct.slice(0, 3);
  const byCountry = MIGRATION_GUIDES.filter((g) => g.countries.includes(country) && !direct.some((d) => d.slug === g.slug));
  return [...direct, ...byCountry].slice(0, 3);
}
