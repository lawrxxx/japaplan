import type { Pathway, RoadmapStageId, SourceLink } from "./types";

/**
 * Plain-language "why" and "how" for roadmap tasks, matched by what the task is about.
 * General guidance only: exact rules, amounts and timings come from the official links.
 */
export interface TaskGuide {
  why: string;
  how: string[];
  /** glossary ids for terms used by this task */
  terms: string[];
  /** official links from the pathway's sources that relate to this task */
  links: SourceLink[];
}

interface Rule {
  test: RegExp;
  why: string;
  how: string[];
  terms?: string[];
  source?: RegExp;
}

const RULES: Rule[] = [
  {
    test: /language test|english test|prove your english|english \(approved/i,
    why: "Almost every route needs proof of your English from a test the government accepts. Your score can also decide your points or which school will take you.",
    how: [
      "Check which tests and which version (e.g. General Training or Academic) your pathway accepts on the official page.",
      "Find your target score for each skill, not only the overall score.",
      "Book early: test dates in Lagos and Abuja fill up. Leave time for a retake.",
      "Keep your test report number. Results usually expire after about 2 years.",
    ],
    terms: ["clb"],
    source: /language|english/i,
  },
  {
    test: /educational credential assessment|\(ECA\)/i,
    why: "Canada needs an independent check that your Nigerian degree or diploma is equal to a Canadian one before it can count for points.",
    how: [
      "Choose one of the organisations IRCC designates for ECAs (listed on the official page).",
      "Ask your school to send sealed transcripts directly to that organisation, if it requires this.",
      "Pay the organisation's own fee and track the request; it can take several weeks or months.",
    ],
    terms: ["eca", "credential-assessment"],
    source: /credential|eca/i,
  },
  {
    test: /skills assessment/i,
    why: "Australia's skilled visas need the authority for your occupation to confirm your qualifications and experience match the job.",
    how: [
      "Find your occupation and its assessing authority on the official occupation list.",
      "Read that authority's own requirements: they differ for each profession.",
      "Prepare certified copies of qualifications and detailed employment references.",
    ],
    terms: ["skills-assessment"],
    source: /occupation|skill/i,
  },
  {
    test: /competence test|NMC CBT|PLAB|regulator/i,
    why: "Health professionals must be registered with the UK regulator for their profession before they can work in a regulated role.",
    how: [
      "Identify your regulator (for example NMC for nurses and midwives, GMC for doctors).",
      "Follow the regulator's own application steps and fees on its official website.",
      "Talk to your employer: many NHS employers support exam and registration costs.",
    ],
    terms: ["regulator"],
  },
  {
    test: /reference letters|work references/i,
    why: "Every job you claim as experience must be proven. Officers look for exact duties, hours, pay and dates.",
    how: [
      "Ask each employer for a letter on company letterhead, signed, with contact details.",
      "Make sure it lists your job title, main duties, hours per week, salary and start/end dates.",
      "If an employer won't help, keep payslips, contracts and tax records as backup evidence.",
    ],
  },
  {
    test: /proof of (settlement )?funds|maintenance funds|financial capacity|proof of funds/i,
    why: "You must show you can support yourself (and your family) without public help. Missing or unclear funds is a common reason for refusal.",
    how: [
      "Check the exact amount and how long the money must be held on the official page, as these amounts change.",
      "Keep the money in an account in your (or an allowed sponsor's) name and avoid large unexplained deposits.",
      "Ask your bank for official statements and a signed bank letter close to when you apply.",
    ],
    terms: ["proof-of-funds"],
    source: /fund|money|financial/i,
  },
  {
    test: /TB test/i,
    why: "Nigerian residents applying to come to the UK for more than 6 months usually need a tuberculosis test certificate from an approved clinic.",
    how: [
      "Book only at a clinic on the UK government's approved list.",
      "Bring your passport and the clinic's required photos and pay the clinic's fee.",
      "Keep the certificate safe. It is normally valid for 6 months, so time it with your application.",
    ],
    terms: ["tb-test"],
    source: /tb/i,
  },
  {
    test: /police certificate/i,
    why: "Governments check your character. You need police records from the countries you have lived in.",
    how: [
      "Check which countries you need certificates for, based on where and how long you have lived there.",
      "In Nigeria, apply through the official police channel and allow time for processing.",
      "Note the expiry date, as certificates are usually only accepted if recent.",
    ],
    terms: ["police-certificate"],
    source: /police|character/i,
  },
  {
    test: /biometrics/i,
    why: "Your fingerprints and photo are needed to confirm your identity.",
    how: [
      "Book an appointment at the visa application centre after you submit (or as instructed).",
      "Bring your passport and appointment confirmation.",
      "Keep the receipt to show you completed this step.",
    ],
    terms: ["biometrics"],
    source: /biometric/i,
  },
  {
    test: /medical|health (check|examination)/i,
    why: "Most longer visas need a medical exam by a doctor the government approves, to meet health requirements.",
    how: [
      "Only use a panel physician or clinic approved by the destination government.",
      "Bring your passport, any glasses or medical records, and the reference from your application.",
      "Results are sent to the government directly. Keep any receipt you are given.",
    ],
    source: /medical|health/i,
  },
  {
    test: /certificate of sponsorship|CoS\b|job offer|employer nomination|licensed sponsors|apply for roles/i,
    why: "Work routes need a real job offer from an employer the government has approved to sponsor workers.",
    how: [
      "Search the official register of licensed sponsors (UK) or check the employer is an approved sponsor (Australia).",
      "Never pay anyone for a job offer or a certificate of sponsorship. That is a common scam.",
      "Check that the salary and job code meet the route's rules before you accept.",
    ],
    terms: ["sponsoring-employer", "cos", "licensed-sponsor", "nomination"],
  },
  {
    test: /\bCAS\b|letter of acceptance|unconditional offer|apply to (schools|your provider)|accept your offer/i,
    why: "Student visas need an offer from a school the government has approved for international students.",
    how: [
      "Confirm the school is on the official list (licensed sponsor, DLI or CRICOS).",
      "Meet the offer conditions (documents, English, deposit) so it becomes unconditional.",
      "Keep the reference number the school issues, as you will need it for the visa form.",
    ],
    terms: ["cas", "dli", "coe", "cricos"],
  },
  {
    test: /\bCoE\b|OSHC/i,
    why: "Your Australian school issues a Confirmation of Enrolment once you accept and pay a deposit, and you need health cover for your stay.",
    how: ["Pay the deposit your offer letter asks for.", "Buy Overseas Student Health Cover for your whole visa period.", "Save the CoE code for your visa application."],
    terms: ["coe", "oshc"],
  },
  {
    test: /attestation letter|PAL/i,
    why: "Many study permit applicants now need a letter from the province or territory where they will study.",
    how: ["Ask your school how to get the attestation letter for your programme.", "Check on the official page whether your programme is exempt."],
    terms: ["pal"],
  },
  {
    test: /DLI|designated learning|shortlist (programmes|courses|registered)/i,
    why: "Only approved schools can accept international students, so start with schools that are on the official list.",
    how: [
      "Use the official list for your destination (DLI list, licensed sponsors, or CRICOS).",
      "Compare total cost (fees plus living costs), entry requirements and intake dates.",
      "Be careful with agents who charge high fees or promise guaranteed visas.",
    ],
    terms: ["dli", "cricos", "licensed-sponsor"],
  },
  {
    test: /express entry profile/i,
    why: "Entering the Express Entry pool is how you become eligible to be invited. It is free and is not yet an application.",
    how: [
      "Create your account on IRCC's official website only.",
      "Enter your details exactly as they appear on your documents.",
      "Keep your profile updated, as a new test score or more experience can raise your score.",
    ],
    terms: ["express-entry", "crs", "noc", "teer"],
    source: /express entry/i,
  },
  {
    test: /invitation to apply|\bITA\b|wait for an invitation/i,
    why: "You can only apply after you are invited. Invitations go to the highest-scoring profiles in each draw.",
    how: [
      "Keep collecting documents while you wait so you can submit quickly.",
      "Watch official draw results, and work on raising your score if you are below recent cut-offs.",
      "Note the deadline once invited, as you have a limited time to submit.",
    ],
    terms: ["ita", "crs", "points-test"],
  },
  {
    test: /expression of interest|EOI|SkillSelect/i,
    why: "In Australia you must submit an Expression of Interest and be invited before you can apply for this visa.",
    how: [
      "Lodge your EOI in SkillSelect on the official website.",
      "Only claim points you can prove with documents.",
      "Update your EOI if your English score or experience improves.",
    ],
    terms: ["eoi", "skillselect", "points-test"],
    source: /point|skill/i,
  },
  {
    test: /points|CRS score|67-point/i,
    why: "Points-based routes rank people by score. Knowing your score early tells you whether this route is realistic.",
    how: [
      "Use the government's own calculator, not a third-party one.",
      "See which factor would add the most points. Often it is a higher English score.",
      "Keep evidence for every point you claim.",
    ],
    terms: ["points-test", "crs"],
    source: /point|factor/i,
  },
  {
    test: /occupation (is|on)|occupation is eligible|occupation is skilled|role is eligible|TEER/i,
    why: "Many routes are only open to certain jobs. Checking this first saves you money and time.",
    how: [
      "Find the official job code that best matches your actual duties (not just your job title).",
      "Check it against the official list or rules for your pathway.",
      "Check any salary rules that apply to that job.",
    ],
    terms: ["teer", "noc"],
  },
  {
    test: /study plan|genuine student/i,
    why: "Officers want to understand why you chose this course and how it fits your plans.",
    how: [
      "Explain your education and work so far, why this course and school, and your plans after.",
      "Be specific and honest; don't copy templates.",
      "Make sure it matches your other documents.",
    ],
    terms: ["genuine-student"],
  },
  {
    test: /submit|lodge|apply online|pay the (visa )?fee|pay fees|pay the charge/i,
    why: "This is the formal application. Mistakes or missing documents can lead to delays or refusal, and fees are usually not refunded.",
    how: [
      "Apply only on the official government website (never through an unofficial link).",
      "Check every answer against your documents before you pay.",
      "Pay the official fee and save the payment confirmation and application number.",
    ],
    terms: ["ihs", "immiaccount"],
    source: /fee|pric/i,
  },
  {
    test: /COPR|decision|first entry|entry window/i,
    why: "Your visa has dates. You must travel within them.",
    how: ["Check the start date and any 'enter by' date on your visa or approval.", "Book refundable travel until you have your approval in hand."],
    terms: ["copr", "evisa"],
  },
  {
    test: /SIN|Medicare|Tax File Number|GP|bank account|eVisa|enrol/i,
    why: "Registering for tax, health and banking early helps you work, get paid and get medical care.",
    how: ["Use only official government websites to register.", "Keep your passport, visa and address proof together for these appointments."],
    terms: ["evisa"],
  },
  {
    test: /passport/i,
    why: "Most countries need your passport to be valid for your whole stay, and renewal in Nigeria can take time.",
    how: ["Check your passport expiry date.", "Renew through the official Nigeria Immigration Service portal if it expires soon."],
  },
  {
    test: /transcripts|certificates from your schools/i,
    why: "Schools, assessors and visa officers often need official transcripts, and Nigerian schools can take weeks to send them.",
    how: ["Request transcripts early and ask how they are sent (sealed, or directly to the organisation).", "Keep copies of every request and receipt."],
  },
  {
    test: /domiciliary|move money/i,
    why: "You'll need to pay foreign fees and may need to show funds in a foreign currency.",
    how: ["Open a domiciliary account with your bank.", "Use only legal channels to buy and move foreign currency, and keep the records."],
    terms: ["domiciliary-account"],
  },
];

/** Guidance for the Rural Community Immigration Program stages (see src/data/rcip.ts). */
const RCIP_STAGE_GUIDE: Partial<Record<RoadmapStageId, { why: string; how: string[] }>> = {
  "rcip-understand": {
    why: "The RCIP works differently from points-based routes: everything starts with a job offer in a participating community. Knowing this first saves time and money.",
    how: ["Read IRCC's RCIP overview and the November 2026 announcement.", "Note that the old pilot's rules don't automatically apply to the permanent program.", "Be wary of anyone selling a guaranteed job or recommendation."],
  },
  "rcip-communities": {
    why: "Each participating community runs its own part of the program, so choosing where to focus shapes your whole job search.",
    how: ["Use the JapaPlan community directory to shortlist one or two communities.", "Check each one's participation status and official instructions on IRCC's pages.", "Think about climate, family needs and whether your occupation is in demand there."],
  },
  "rcip-employers": {
    why: "Only job offers from employers designated by the community qualify.",
    how: ["Find each community's official list of designated employers.", "Note which ones hire in your occupation.", "Never pay an employer or agent for a job offer."],
  },
  "rcip-job-offer": {
    why: "A valid job offer from a designated employer is the starting point of the program.",
    how: ["Apply through official job postings and keep copies of every application.", "Before you accept, confirm with the community that the employer is designated.", "Keep your offer letter safe: you'll need it for the recommendation and your PR application."],
  },
  "rcip-experience": {
    why: "You need at least 1 year (1,560 hours) of related work in the previous 3 years, subject to exemptions, and you must prove it.",
    how: ["List each job with dates and weekly hours.", "Ask employers for letters showing duties, hours, pay and dates.", "Check IRCC's work-experience page for what counts and any exemptions."],
  },
  "rcip-language": {
    why: "An approved English or French test result is required. Not every English test is accepted.",
    how: ["Check IRCC's approved test list and the minimum result before booking.", "Book early and leave time for a retake.", "Keep your test report number."],
  },
  "rcip-education": {
    why: "You need a Canadian credential or a foreign equivalent; foreign credentials are usually proved with an ECA where required.",
    how: ["Check the education requirement on IRCC's page.", "Choose an organisation IRCC designates for ECAs.", "Ask your school early for transcripts."],
  },
  "rcip-funds": {
    why: "You may need to show you can support yourself and your family when you arrive.",
    how: ["Check IRCC's settlement-funds page for whether it applies to you and the amount.", "Keep the money in an account with official statements.", "Plan it separately from fees: it's money you show, not spend."],
  },
  "rcip-recommendation": {
    why: "You need the community's recommendation certificate before you can apply to IRCC for permanent residence.",
    how: ["Follow the community's own application instructions.", "Have your job offer, references, test result and education documents ready.", "Apply through the community directly, not through someone promising a recommendation."],
  },
  "rcip-apply": {
    why: "This is your permanent residence application to IRCC, so accuracy and completeness matter.",
    how: ["Use IRCC's current RCIP instructions and checklist.", "Pay fees from IRCC's fee list and save every receipt.", "Give biometrics and complete medicals and police certificates when asked."],
  },
  "rcip-settle": {
    why: "Smaller communities often have local settlement services that can help you find housing and register for services.",
    how: ["Plan travel and first housing with your employer.", "Look up the community's newcomer settlement services.", "Carry key documents in your hand luggage."],
  },
};

const RCIP_STAGE_TERMS: Partial<Record<RoadmapStageId, string[]>> = {
  "rcip-employers": ["designated-employer"],
  "rcip-job-offer": ["designated-employer"],
  "rcip-recommendation": ["community-recommendation"],
  "rcip-language": ["clb"],
  "rcip-education": ["eca"],
  "rcip-funds": ["proof-of-funds"],
  "rcip-apply": ["biometrics", "copr"],
};

const STAGE_DEFAULT: Partial<Record<RoadmapStageId, { why: string; how: string[] }>> = {
  research: { why: "Getting this right first avoids paying for tests or applications you don't need.", how: ["Read the official guidance for your pathway.", "Write down anything you're unsure about and check it on the official page."] },
  exams: { why: "Test and assessment results are evidence your application depends on.", how: ["Check which providers are accepted.", "Book early and keep all result reference numbers."] },
  documents: { why: "Complete, consistent documents make your application stronger.", how: ["Collect originals and make clear scans.", "Store scans somewhere secure, not in this app."] },
  "application-prep": { why: "Preparing well means you can apply quickly when the time comes.", how: ["Gather everything the official checklist asks for.", "Double-check names and dates match across documents."] },
  submission: { why: "This is when you pay and submit, so accuracy matters.", how: ["Apply only on the official website.", "Save every receipt and reference number."] },
  "pre-departure": { why: "Good planning makes your first weeks easier and cheaper.", how: ["Book flexible travel and short-term accommodation.", "Carry key documents in your hand luggage."] },
  settlement: { why: "These first steps help you start work or study and access services.", how: ["Register with the official services in your first weeks.", "Keep copies of all documents."] },
  ...RCIP_STAGE_GUIDE,
};

export function guideFor(task: { stage: RoadmapStageId; title: string; links?: SourceLink[] }, pathway?: Pathway): TaskGuide {
  // Pathway-specific stages carry their own guidance for the pathway's own steps.
  const ownStep = !!pathway?.roadmapStages && pathway.steps.some((s) => s.title === task.title);
  const stageGuide = STAGE_DEFAULT[task.stage] ?? STAGE_DEFAULT.research!;
  const rule = ownStep ? undefined : RULES.find((r) => r.test.test(task.title));
  const base = rule ?? { ...stageGuide, terms: RCIP_STAGE_TERMS[task.stage] ?? [] };
  const sources = pathway?.sources ?? [];
  let links = task.links?.length ? task.links : rule?.source ? sources.filter((s) => rule.source!.test(s.label) || rule.source!.test(s.url)) : [];
  if (!links.length && sources[0]) links = [sources[0]];
  return { why: base.why, how: base.how, terms: rule?.terms ?? base.terms ?? [], links: links.slice(0, 3) };
}
