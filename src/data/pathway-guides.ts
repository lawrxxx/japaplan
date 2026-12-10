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
    notFor: ["People without a job offer: you can't apply without a sponsor", "Anyone offered a 'visa for a fee' — paying for sponsorship is not allowed"],
    leadsTo: "Temporary, but can lead to settlement (indefinite leave to remain) after a qualifying period if you meet the rules.",
    terms: ["sponsoring-employer", "cos", "licensed-sponsor", "ihs", "tb-test", "evisa"],
  },
  "uk-health-care-worker": {
    meaning:
      "A version of the UK Skilled Worker visa for eligible doctors, nurses, allied health professionals and some care roles working for the NHS or approved health and care employers. It usually has lower fees and no health surcharge.",
    whoItsFor: ["Nurses, midwives, doctors and eligible allied health professionals", "People willing to complete UK professional registration (e.g. NMC, GMC)"],
    notFor: ["Health workers whose role or employer isn't eligible for this route — check the official list"],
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
};
