import type { Pathway, RoadmapStageId } from "./types";

export interface RoadmapStage {
  id: RoadmapStageId;
  index: number;
  title: string;
  description: string;
  /** share of the total planning time this stage typically takes (sums to 1) */
  weight: number;
}

export const STAGES: RoadmapStage[] = [
  { id: "research", index: 1, title: "Research and eligibility", description: "Pick a pathway and confirm you meet the core requirements.", weight: 0.1 },
  { id: "exams", index: 2, title: "Examinations and assessments", description: "Language tests, credential or skills assessments, professional exams.", weight: 0.25 },
  { id: "documents", index: 3, title: "Document preparation", description: "Collect, certify and organise every document you'll need.", weight: 0.15 },
  { id: "application-prep", index: 4, title: "Application preparation", description: "Offers, profiles, invitations and filling forms.", weight: 0.2 },
  { id: "submission", index: 5, title: "Application submission", description: "Pay fees, submit, biometrics and medicals.", weight: 0.15 },
  { id: "pre-departure", index: 6, title: "Pre-departure preparation", description: "Travel, accommodation and money.", weight: 0.1 },
  { id: "settlement", index: 7, title: "Settlement preparation", description: "Your first weeks in your new country.", weight: 0.05 },
];

export interface RoadmapTask {
  id: string;
  stage: RoadmapStageId;
  title: string;
  detail?: string;
  personal?: boolean;
}

/** General tasks that apply to everyone, regardless of pathway. */
const GENERAL: Omit<RoadmapTask, "id">[] = [
  { stage: "research", title: "Read the official guidance page for your chosen pathway end to end" },
  { stage: "documents", title: "Renew your international passport if it expires within 18 months" },
  { stage: "documents", title: "Request official transcripts and certificates from your schools" },
  { stage: "documents", title: "Make a secure digital folder (not in this app) for scanned documents" },
  { stage: "pre-departure", title: "Open a domiciliary account and plan how you'll move money legally" },
  { stage: "pre-departure", title: "Book temporary accommodation for your first weeks" },
  { stage: "settlement", title: "Keep certified copies of key documents in your hand luggage" },
];

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}

export function standardTasks(pathway: Pathway): RoadmapTask[] {
  const tasks: RoadmapTask[] = [
    ...pathway.steps.map((s) => ({ stage: s.stage, title: s.title, detail: s.detail })),
    ...GENERAL,
  ].map((t) => ({ ...t, id: `${pathway.slug}:${slugify(t.title)}` }));
  const order = new Map(STAGES.map((s) => [s.id, s.index]));
  return tasks.sort((a, b) => (order.get(a.stage) ?? 0) - (order.get(b.stage) ?? 0));
}

export function groupByStage<T extends { stage: RoadmapStageId }>(tasks: T[]): { stage: RoadmapStage; tasks: T[] }[] {
  return STAGES.map((stage) => ({ stage, tasks: tasks.filter((t) => t.stage === stage.id) }));
}
