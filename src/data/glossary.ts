/**
 * Plain-language explanations of immigration terms used across JapaPlan.
 * These are general explanations to help people follow official guidance. Always read the official page for the exact rule.
 */
export interface GlossaryTerm {
  id: string;
  term: string;
  /** One sentence, shown inline. */
  short: string;
  /** A little more context, shown on the glossary page and in the pop-up. */
  long?: string;
  country?: "canada" | "united-kingdom" | "australia" | "new-zealand" | "germany";
}

export const glossary: GlossaryTerm[] = [
  {
    id: "rcip",
    term: "Rural Community Immigration Program (RCIP)",
    country: "canada",
    short: "A Canadian route to permanent residence for skilled workers who take a job with an approved employer in a participating smaller community.",
    long: "You need a job offer from a designated employer and a recommendation from the community before you apply to IRCC. It replaced the Rural Community Immigration Pilot, which is scheduled to close on January 1, 2027.",
  },
  {
    id: "designated-employer",
    term: "Designated employer",
    country: "canada",
    short: "An employer that a participating community has approved to hire people through the Rural Community Immigration Program.",
    long: "A job offer only counts for the RCIP if it comes from a designated employer. Check the community's official list before you accept an offer.",
  },
  {
    id: "community-recommendation",
    term: "Community recommendation",
    country: "canada",
    short: "A certificate from a participating community saying it recommends you for permanent residence under the RCIP.",
    long: "You usually apply for it after you have a qualifying job offer. You need a valid recommendation before you apply to IRCC.",
  },
  {
    id: "express-entry",
    term: "Express Entry",
    country: "canada",
    short: "Canada's online system for managing applications for some permanent residence programmes.",
    long: "You create a profile, get a score, and wait. Canada regularly invites the people it selects from the pool to apply. Being in the pool is not an application: you only apply after you're invited.",
  },
  {
    id: "permanent-residence",
    term: "Permanent residence (PR)",
    short: "Permission to live in a country long-term, with no end date tied to a job or a course.",
    long: "Permanent residents can usually live, work and study freely, but are not citizens. Rules for keeping PR status differ by country.",
  },
  {
    id: "proof-of-funds",
    term: "Proof of funds",
    short: "Bank evidence that you have enough money to support yourself (and family) when you arrive.",
    long: "The money usually has to be yours (or a permitted sponsor's), held for a set period, and available to use. Funds you show are generally kept, not spent on fees. Exact amounts and holding periods are set by each government and change.",
  },
  {
    id: "credential-assessment",
    term: "Credential assessment",
    short: "An official check by an approved organisation that compares your degree or diploma to the destination country's standard.",
    long: "Canada calls this an Educational Credential Assessment (ECA). Australia uses a skills assessment by an assessing authority linked to your occupation. You usually pay the assessing body directly, and it can take weeks to months.",
  },
  {
    id: "eca",
    term: "ECA (Educational Credential Assessment)",
    country: "canada",
    short: "A report from a Canada-approved organisation saying what your foreign qualification is equal to in Canada.",
  },
  {
    id: "skills-assessment",
    term: "Skills assessment",
    country: "australia",
    short: "An assessment by the authority for your occupation confirming your qualifications and experience fit that job in Australia.",
  },
  {
    id: "sponsoring-employer",
    term: "Sponsoring employer",
    short: "An employer that has official permission from the government to hire workers from abroad and supports their visa.",
    long: "In the UK the employer must hold a sponsor licence; in Australia the employer must be an approved sponsor and nominate you. A job offer from an employer without that permission usually cannot be used for these visas.",
  },
  {
    id: "cos",
    term: "Certificate of Sponsorship (CoS)",
    country: "united-kingdom",
    short: "A reference number your UK employer gives you after offering you the job. You need it to apply for a work visa.",
  },
  {
    id: "cas",
    term: "CAS (Confirmation of Acceptance for Studies)",
    country: "united-kingdom",
    short: "A reference number your UK university gives you once you have an unconditional offer. You need it to apply for a Student visa.",
  },
  {
    id: "ihs",
    term: "Immigration Health Surcharge (IHS)",
    country: "united-kingdom",
    short: "A UK charge paid with your visa application that gives you access to the National Health Service (NHS).",
    long: "It is usually charged per person, per year of the visa, and paid upfront. Some health and care workers are exempt or get a refund. Always check the official guidance.",
  },
  {
    id: "licensed-sponsor",
    term: "Licensed sponsor",
    country: "united-kingdom",
    short: "A UK employer or school that the Home Office allows to sponsor visas. The government publishes the list.",
  },
  {
    id: "dli",
    term: "DLI (Designated Learning Institution)",
    country: "canada",
    short: "A Canadian school approved to accept international students. Your study permit needs an offer from one.",
  },
  {
    id: "pal",
    term: "PAL / TAL (attestation letter)",
    country: "canada",
    short: "A letter from a Canadian province or territory that many study permit applicants now need, confirming a place within that province's limit.",
  },
  {
    id: "teer",
    term: "TEER",
    country: "canada",
    short: "Canada's way of grouping jobs by the training, education, experience and responsibilities they need. Express Entry uses it to decide which jobs count as skilled.",
  },
  {
    id: "noc",
    term: "NOC (National Occupational Classification)",
    country: "canada",
    short: "Canada's official list of job codes. You match your work to a NOC code and its TEER category.",
  },
  {
    id: "clb",
    term: "CLB (Canadian Language Benchmark)",
    country: "canada",
    short: "Canada's scale for English ability. Your IELTS, CELPIP or PTE scores are converted to a CLB level.",
  },
  {
    id: "crs",
    term: "CRS (Comprehensive Ranking System)",
    country: "canada",
    short: "The score Express Entry gives your profile. Canada invites people above a cut-off that changes with each draw.",
  },
  {
    id: "ita",
    term: "ITA (Invitation to Apply)",
    country: "canada",
    short: "The message Canada sends inviting you to submit a full permanent residence application. You then have a limited time to apply.",
  },
  {
    id: "copr",
    term: "COPR",
    country: "canada",
    short: "Confirmation of Permanent Residence: the document you receive when your Canadian PR application is approved, before you land.",
  },
  {
    id: "biometrics",
    term: "Biometrics",
    short: "Your fingerprints and photo, taken at a visa application centre as part of the application.",
  },
  {
    id: "eoi",
    term: "EOI (Expression of Interest)",
    country: "australia",
    short: "A profile you submit in Australia's SkillSelect system saying you'd like to be considered for a skilled visa. It is not a visa application.",
  },
  {
    id: "skillselect",
    term: "SkillSelect",
    country: "australia",
    short: "Australia's online system where skilled workers lodge an Expression of Interest and may be invited to apply.",
  },
  {
    id: "points-test",
    term: "Points test",
    short: "A scoring system where you earn points for things like age, English, education and experience. You need at least the pass mark to be considered.",
    long: "Reaching the pass mark doesn't guarantee an invitation: invitations often go to people with higher scores.",
  },
  {
    id: "coe",
    term: "CoE (Confirmation of Enrolment)",
    country: "australia",
    short: "A document your Australian school issues after you accept your offer and pay a deposit. You need it for the Student visa.",
  },
  {
    id: "oshc",
    term: "OSHC (Overseas Student Health Cover)",
    country: "australia",
    short: "Health insurance international students in Australia must buy for their whole stay.",
  },
  {
    id: "cricos",
    term: "CRICOS",
    country: "australia",
    short: "Australia's official register of schools and courses allowed to enrol international students.",
  },
  {
    id: "genuine-student",
    term: "Genuine Student requirement",
    country: "australia",
    short: "You must show you really intend to study in Australia, usually through a written statement and evidence.",
  },
  {
    id: "immiaccount",
    term: "ImmiAccount",
    country: "australia",
    short: "The Australian Department of Home Affairs online account where you lodge and track visa applications.",
  },
  {
    id: "nomination",
    term: "Nomination",
    country: "australia",
    short: "The employer's application asking the government to approve you for a specific job. It comes before or alongside your visa application.",
  },
  {
    id: "tb-test",
    term: "TB test",
    short: "A tuberculosis screening at an approved clinic. Nigerian applicants for longer UK visas usually need one.",
  },
  {
    id: "police-certificate",
    term: "Police certificate",
    short: "An official record from the police showing whether you have a criminal record, for each country you've lived in for a set period.",
  },
  {
    id: "dependant",
    term: "Dependant",
    short: "A family member (usually a spouse/partner or child) who applies to come with you on your visa.",
  },
  {
    id: "evisa",
    term: "eVisa",
    country: "united-kingdom",
    short: "An online record of your UK immigration status that replaces physical cards for most people.",
  },
  {
    id: "regulator",
    term: "Professional regulator",
    short: "The official body that licenses your profession, for example the NMC for nurses or the GMC for doctors in the UK.",
  },
  {
    id: "domiciliary-account",
    term: "Domiciliary account",
    short: "A Nigerian bank account that holds foreign currency such as dollars or pounds.",
  },
  {
    id: "accredited-employer",
    term: "Accredited employer (New Zealand)",
    country: "new-zealand",
    short: "A New Zealand employer approved by Immigration New Zealand to hire workers from overseas.",
    long: "You need a job offer from an accredited employer for the Accredited Employer Work Visa, Skilled Migrant Category and Green List residence routes.",
  },
  {
    id: "green-list",
    term: "Green List (New Zealand)",
    country: "new-zealand",
    short: "New Zealand's official list of high-demand jobs that offer faster pathways to residence.",
    long: "Tier 1 Green List roles let you apply straight for residence with an eligible job offer. Tier 2 roles let you apply for residence after 24 months of eligible work in New Zealand.",
  },
  {
    id: "eu-blue-card",
    term: "EU Blue Card",
    country: "germany",
    short: "Germany's work and residence permit for university graduates (and experienced IT specialists) with a qualifying job offer.",
    long: "Your German job offer must meet the published minimum annual salary threshold for regular or shortage jobs.",
  },
  {
    id: "opportunity-card",
    term: "Opportunity Card (Chancenkarte)",
    country: "germany",
    short: "A 1-year visa that lets qualified workers move to Germany to search for a skilled job without a job offer first.",
    long: "You qualify either with a fully recognised qualification or through Germany's 6-point grid, plus proof of living funds in a blocked bank account.",
  },
  {
    id: "blocked-account",
    term: "Blocked bank account (Sperrkonto)",
    country: "germany",
    short: "A special German bank account where you deposit your own living money and withdraw a fixed monthly amount after you arrive.",
    long: "Germany uses this as proof that you can support yourself while studying or searching for work on an Opportunity Card.",
  },
  {
    id: "anabin",
    term: "Anabin / ZAB degree check",
    country: "germany",
    short: "Germany's official system for checking whether a foreign university and degree match German standards.",
    long: "If your degree is not listed in Anabin, you can apply to ZAB (Central Office for Foreign Education) for a Statement of Comparability.",
  },
];

export const glossaryById: Record<string, GlossaryTerm> = Object.fromEntries(glossary.map((g) => [g.id, g]));
