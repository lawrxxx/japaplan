import type {
  CalculatorState,
  DocumentStatus,
  MigrationProfile,
  PendingPayment,
  PurchaseReceipt,
} from "@/lib/types";
import { randomId } from "@/lib/utils";

export const SCHEMA_VERSION = 2;
export const STORAGE_KEY = "japaplan:state";

export interface SavedCalculation {
  id: string;
  label: string;
  pathwaySlug: string;
  totalNgn: number;
  heldNgn: number;
  createdAt: string;
  state: CalculatorState;
}

export interface LocalState {
  schemaVersion: number;
  /** anonymous identifier for this browser — attached to payments so purchases can be matched later */
  clientId: string;
  createdAt: string;
  profile: MigrationProfile;
  selectedPathway: string;
  calculator: CalculatorState | null;
  savedCalculations: SavedCalculation[];
  completedTasks: Record<string, string>;
  documents: Record<string, { status: DocumentStatus; note?: string; updatedAt: string }>;
  /** Cached receipts. NOT proof of payment — the server re-verifies each payment ID with the payment provider. */
  receipts: PurchaseReceipt[];
  pending: PendingPayment[];
  /** Last onboarding step the user was on, so they can pick up where they left off. */
  onboardingStep?: number;
  preferences: {
    email: string;
    storageNoticeDismissed: boolean;
    compare: [string, string];
  };
}

export function emptyProfile(): MigrationProfile {
  return {
    fullName: "",
    age: null,
    nationality: "Nigerian",
    residence: "Nigeria",
    education: "",
    occupation: "",
    occupationTitle: "",
    experienceYears: null,
    maritalStatus: "",
    dependants: 0,
    languageTest: "",
    languageBand: 0,
    budgetNgn: null,
    preferredCountry: "",
    objective: "",
    hasJobOffer: "",
    hasAdmission: "",
    targetMonths: 12,
    updatedAt: "",
  };
}

export function initialState(): LocalState {
  return {
    schemaVersion: SCHEMA_VERSION,
    clientId: randomId("jp"),
    createdAt: new Date().toISOString(),
    profile: emptyProfile(),
    selectedPathway: "",
    calculator: null,
    savedCalculations: [],
    completedTasks: {},
    documents: {},
    receipts: [],
    pending: [],
    preferences: { email: "", storageNoticeDismissed: false, compare: ["canada", "united-kingdom"] },
  };
}

/* ---------------------------- migrations ---------------------------- */

type Migration = (s: Record<string, unknown>) => Record<string, unknown>;

/**
 * Each entry upgrades data FROM that version to the next one.
 * v1 (pre-release) stored `tasks` as an array of ids and had no documents/savedCalculations.
 */
export const MIGRATIONS: Record<number, Migration> = {
  1: (s) => {
    const tasks = Array.isArray(s.tasks) ? (s.tasks as string[]) : [];
    const completedTasks: Record<string, string> = {};
    for (const id of tasks) completedTasks[id] = new Date(0).toISOString();
    const { tasks: _drop, ...rest } = s;
    void _drop;
    return { ...rest, completedTasks, documents: {}, savedCalculations: [], schemaVersion: 2 };
  },
};

export function migrate(raw: unknown): LocalState {
  const base = initialState();
  if (!raw || typeof raw !== "object") return base;
  let s = raw as Record<string, unknown>;
  let v = typeof s.schemaVersion === "number" ? s.schemaVersion : 1;
  if (v > SCHEMA_VERSION) {
    // Data from a newer app version: keep what we understand.
    v = SCHEMA_VERSION;
  }
  while (v < SCHEMA_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) break;
    s = m(s);
    v += 1;
  }
  // Merge with defaults so missing fields are always present.
  const merged: LocalState = {
    ...base,
    ...(s as Partial<LocalState>),
    profile: { ...base.profile, ...((s.profile as object) ?? {}) },
    preferences: { ...base.preferences, ...((s.preferences as object) ?? {}) },
    schemaVersion: SCHEMA_VERSION,
  };
  if (typeof merged.clientId !== "string" || !merged.clientId) merged.clientId = base.clientId;
  if (!Array.isArray(merged.receipts)) merged.receipts = [];
  if (!Array.isArray(merged.pending)) merged.pending = [];
  if (!Array.isArray(merged.savedCalculations)) merged.savedCalculations = [];
  return merged;
}
