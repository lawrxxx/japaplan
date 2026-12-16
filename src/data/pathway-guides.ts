/**
 * Plain-language explanations shown at the top of each pathway page.
 * Written to help a first-time reader; they summarise, and do not replace, the official rules.
 */
export interface PathwayGuide {
  /** What this pathway is, in one or two everyday sentences. */
  meaning: string;
  /** Who this pathway usually suits. */
  whoItsFor: string[];
  /** Who should probably look at a different route. */
  notFor: string[];
  /** Leads to permanent residence directly, or is temporary. */
  leadsTo: string;
  /** Glossary ids worth explaining on this page. */
  terms: string[];
}

export const pathwayGuides: Record<string, PathwayGuide> = {
  "canada-express-entry-fsw": {
    meaning:
      "A way to move to Canada as a permanent resident based on your skills, without needing a job offer. You join an online pool, get a score, and Canada invites the highest-scoring people to apply.",
    whoItsFor: [
      "Graduates with at least one year of skilled, paid work in one occupation",
      "People who can score well in an English (or French) test",
      "People who can show the required settlement funds",
    ],
    notFor: ["People without skilled work experience yet", "Anyone who needs a decision quickly: being invited is not guaranteed and depends on your score"],
    leadsTo: "Permanent residence straight away if your application is approved.",
    terms: ["express-entry", "crs", "ita", "eca", "clb", "teer", "proof-of-funds", "copr"],
  },
  "canada-study-permit": {
    meaning: "Permission to study at an approved Canadian school. It is temporary and tied to your studies.",
    whoItsFor: ["People with (or applying for) an offer from a Canadian designated learning institution", "People who can pay tuition and show money for living costs"],
    notFor: ["People who mainly want to work: a study permit is for studying, with limited work rights"],
    leadsTo: "Temporary status. Some graduates later qualify for work or permanent residence routes, which have their own rules.",
    terms: ["dli", "pal", "proof-of-funds", "biometrics"],
  },
  "uk-skilled-worker": {
    meaning: "A UK work visa for people with a job offer from a UK employer that is licensed to sponsor visas.",
    whoItsFor: ["People with a qualifying job offer from a licensed UK sponsor", "Jobs that meet the route's skill and salary rules"],
    notFor: ["People without a job offer: you can't apply without a sponsor", "Anyone asked to pay for a visa sponsorship. Paying for sponsorship is not allowed."],
    leadsTo: "Temporary, but can lead to settlement (indefinite leave to remain) after a qualifying period if you meet the rules.",
    terms: ["sponsoring-employer", "cos", "licensed-sponsor", "ihs", "tb-test", "evisa"],
  },
  "uk-health-care-worker": {
    meaning:
      "A version of the UK Skilled Worker visa for eligible doctors, nurses, allied health professionals and some care roles working for the NHS or approved health and care employers. It usually has lower fees and no health surcharge.",
    whoItsFor: ["Nurses, midwives, doctors and eligible allied health professionals", "People willing to complete UK professional registration (for example NMC or GMC)"],
    notFor: ["Health workers whose role or employer is not on the eligible list. Check the official UK list first."],
    leadsTo: "Temporary, but can lead to settlement after a qualifying period if you meet the rules.",
    terms: ["sponsoring-employer", "cos", "regulator", "ihs", "tb-test"],
  },
  "uk-student": {
    meaning: "A UK visa to study at a university or college that is licensed to sponsor international students.",
    whoItsFor: ["People with an unconditional offer from a licensed UK student sponsor", "People who can pay fees and show money for living costs for the required period"],
    notFor: ["People mainly looking for work: work rights while studying are limited"],
    leadsTo: "Temporary. Some graduates can switch to other routes afterwards, subject to the rules at the time.",
    terms: ["cas", "licensed-sponsor", "proof-of-funds", "ihs", "tb-test"],
  },
  "australia-skilled-migration": {
    meaning:
      "One check across Australia's main skilled visas. Some are points-tested and need no employer (189, 190, 491); others need an Australian employer (494, 482, 186). They all start with an occupation on the right list and a skills assessment.",
    whoItsFor: ["Skilled workers with an occupation on Australia's lists", "People who want to see which skilled visa fits before paying for a skills assessment"],
    notFor: ["People who need certainty: meeting the requirements doesn't guarantee an invitation or a visa", "People whose occupation isn't on any skilled list"],
    leadsTo: "Permanent residence directly (189, 190, 186), or after 3 years in regional Australia through subclass 191 (491, 494), if eligible.",
    terms: ["skills-assessment", "eoi", "skillselect", "points-test", "immiaccount"],
  },
  "australia-skilled-independent-189": {
    meaning:
      "A permanent visa for skilled workers who are invited by Australia based on points. You don't need a job offer or a sponsor, but you need a positive skills assessment and enough points.",
    whoItsFor: ["People under the age limit with an occupation on the relevant skilled list", "People with strong English and skilled work experience"],
    notFor: ["People over the age limit", "People who need certainty: reaching the pass mark doesn't guarantee an invitation"],
    leadsTo: "Permanent residence if granted.",
    terms: ["skills-assessment", "eoi", "skillselect", "points-test", "immiaccount"],
  },
  "australia-student-500": {
    meaning: "An Australian visa to study a registered course at an approved provider.",
    whoItsFor: ["People with an offer for a CRICOS-registered course", "People who can show they genuinely intend to study and can pay for it"],
    notFor: ["People mainly looking for work: work rights while studying are limited"],
    leadsTo: "Temporary. Later routes depend on the rules when you finish.",
    terms: ["coe", "oshc", "cricos", "genuine-student", "immiaccount"],
  },
  "australia-skills-in-demand-482": {
    meaning: "An Australian work visa for people sponsored by an approved Australian employer for a specific job.",
    whoItsFor: ["People with a job offer from an approved Australian sponsor", "People whose occupation and experience meet the stream's requirements"],
    notFor: ["People without an employer willing to sponsor them"],
    leadsTo: "Temporary, with possible routes to permanent residence through employer sponsorship, subject to the rules.",
    terms: ["sponsoring-employer", "nomination", "skills-assessment", "immiaccount"],
  },
  "nz-aewv": {
    meaning: "New Zealand's main temporary work visa. You need a full-time job offer from an employer that Immigration New Zealand has accredited.",
    whoItsFor: ["Skilled workers who can secure a full-time job offer from an accredited New Zealand employer", "People looking to start working in New Zealand and build toward residence"],
    notFor: ["People without a job offer from an accredited employer"],
    leadsTo: "Temporary (up to 5 years depending on your role), and can lead to residence under the Skilled Migrant Category or Green List.",
    terms: ["accredited-employer", "green-list", "permanent-residence"],
  },
  "nz-skilled-migrant": {
    meaning: "A residence visa for skilled workers with a job or offer from an accredited employer who can reach 6 points from their qualification, registration, pay and New Zealand work experience.",
    whoItsFor: ["Graduates and professionals with a skilled job offer in New Zealand", "Workers already in New Zealand building skilled work experience"],
    notFor: ["People aged over 55 or without a qualifying skilled job offer in New Zealand"],
    leadsTo: "Permanent residence (resident visa that lets you live, work and study indefinitely).",
    terms: ["accredited-employer", "permanent-residence", "credential-assessment"],
  },
  "nz-green-list": {
    meaning: "A faster path to New Zealand residence for high-demand roles listed on New Zealand's Green List, such as doctors, nurses, engineers and IT specialists.",
    whoItsFor: ["People with a full-time job offer from an accredited employer in a Green List Tier 1 or Tier 2 role", "Healthcare, engineering, tech and construction specialists"],
    notFor: ["People whose job is not on the Green List or who are aged over 55"],
    leadsTo: "Straight to residence (Tier 1 roles) or residence after 24 months of eligible New Zealand work (Tier 2 roles).",
    terms: ["green-list", "accredited-employer", "regulator", "permanent-residence"],
  },
  "de-eu-blue-card": {
    meaning: "Germany's main work and residence permit for university graduates (and experienced IT specialists) with a German job offer above the salary threshold.",
    whoItsFor: ["Graduates with a recognised degree and a German job offer", "IT professionals with at least 3 years of recent university-level IT experience and a qualifying German job offer"],
    notFor: ["People without a German job offer or whose job offer is below the salary threshold"],
    leadsTo: "Residence permit with a faster track to permanent settlement in Germany.",
    terms: ["eu-blue-card", "anabin", "permanent-residence"],
  },
  "de-skilled-worker": {
    meaning: "A German work visa for people who have a recognised degree or 2-year vocational qualification and a qualified job offer in Germany.",
    whoItsFor: ["Qualified professionals and vocational workers with a German job offer", "Experienced workers who meet Germany's recognition or experience rules"],
    notFor: ["People without a German job offer"],
    leadsTo: "Temporary residence permit for work, which can lead to permanent settlement after meeting residence and contribution rules.",
    terms: ["anabin", "permanent-residence"],
  },
  "de-opportunity-card": {
    meaning: "A 1-year visa that lets you move to Germany to look for skilled work without having a job offer first. You qualify through a recognised qualification or Germany's 6-point grid.",
    whoItsFor: ["Graduates or trained professionals who want to search for jobs in Germany in person", "People who can show living money in a blocked bank account (about EUR 1,091 per month) and have English B2+ or German A1+"],
    notFor: ["People who cannot show the required living funds or do not have a recognised qualification / 6 points"],
    leadsTo: "Temporary (up to 1 year to look for work), designed to switch into an EU Blue Card or Skilled Worker permit once hired.",
    terms: ["opportunity-card", "blocked-account", "anabin", "eu-blue-card"],
  },
};
