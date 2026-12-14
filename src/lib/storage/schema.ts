import type {
  CalculatorState,
  DocumentStatus,
  MigrationProfile,
  PendingPayment,
  PurchaseReceipt,
} from "@/lib/types";
import { randomId } from "@/lib/utils";
import { DEFAULT_RATES } from "@/lib/rates";

export const SCHEMA_VERSION = 4;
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
  /** Anonymous identifier for this browser, attached to payments and lead records. */
  clientId: string;
  createdAt: string;
  profile: MigrationProfile;
  selectedPathway: string;
  calculator: CalculatorState | null;
  savedCalculations: SavedCalculation[];
  completedTasks: Record<string, string>;
  documents: Record<string, { status: DocumentStatus; note?: string; updatedAt: string }>;
  /** Cached receipts. Not proof of payment. The server re-checks each ID with Bachs. */
  receipts: PurchaseReceipt[];
  pending: PendingPayment[];
  /** Last assessment step the user was on, so they can pick up where they left off. */
  onboardingStep?: number;
  /** Secure token for the user's saved online report (/report/[token]). */
  latestReportToken?: string;
  preferences: {
    firstName: string;
    email: string;
    whatsapp: string;
    storageNoticeDismissed: boolean;
    compare: [string, string];
    /** Pathway slugs picked for the route comparison (up to 3). */
    compareRoutes: string[];
  };
}

export function emptyProfile(): MigrationProfile {
  return {
    fullName: "",
    age: null,
    nationality: "Nigerian",
    residence: "Nigeria",
    education: "",
    qualificationDetails: {
      exactTitle: "",
      fieldOfStudy: "",
      awardingInstitution: "",
      countryObtained: "",
      yearCompleted: null,
    },
    professional: {
      field: "",
      otherField: "",
      hasRegistration: "",
      registrationBody: "",
      registrationCountry: "",
      registrationStatus: "",
      relevantExperienceYears: null,
    },
    occupation: "",
    occupationTitle: "",
    experienceYears: null,
    maritalStatus: "",
    dependants: 0,
    languageTest: "",
    languageBand: 0,
    germanLevel: "",
    budgetNgn: null,
    preferredCountry: "",
    interestedCountries: [],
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
    latestReportToken: "",
    preferences: { firstName: "", email: "", whatsapp: "", storageNoticeDismissed: false, compare: ["canada", "united-kingdom"], compareRoutes: [] },
  };
}

/* ---------------------------- migrations ---------------------------- */

type Migration = (s: Record<string, unknown>) => Record<string, unknown>;

export const MIGRATIONS: Record<number, Migration> = {
  1: (s) => {
    const tasks = Array.isArray(s.tasks) ? (s.tasks as string[]) : [];
    const completedTasks: Record<string, string> = {};
    for (const id of tasks) completedTasks[id] = new Date(0).toISOString();
    const { tasks: _drop, ...rest } = s;
    void _drop;
    return { ...rest, completedTasks, documents: {}, savedCalculations: [], schemaVersion: 2 };
  },
  2: (s) => {
    const profile = (s.profile && typeof s.profile === "object" ? s.profile : {}) as Record<string, unknown>;
    const pref = typeof profile.preferredCountry === "string" && profile.preferredCountry ? [profile.preferredCountry] : [];
    return {
      ...s,
      profile: { ...profile, interestedCountries: Array.isArray(profile.interestedCountries) ? profile.interestedCountries : pref, germanLevel: profile.germanLevel ?? "" },
      schemaVersion: 3,
    };
  },
  3: (s) => {
    // Preserve earlier combined "Bachelor's degree / HND" selections as ambiguous rather than
    // silently assigning them to either Bachelor's degree or HND.
    const profile = (s.profile && typeof s.profile === "object" ? s.profile : {}) as Record<string, unknown>;
    const preservedEducation = profile.education === "bachelors" ? "bachelors_or_hnd_legacy" : profile.education;
    return {
      ...s,
      profile: {
        ...profile,
        education: preservedEducation,
      },
      schemaVersion: 4,
    };
  },
};

export function migrate(raw: unknown): LocalState {
  const base = initialState();
  if (!raw || typeof raw !== "object") return base;
  let s = raw as Record<string, unknown>;
  let v = typeof s.schemaVersion === "number" ? s.schemaVersion : 1;
  if (v > SCHEMA_VERSION) {
    v = SCHEMA_VERSION;
  }
  while (v < SCHEMA_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) break;
    s = m(s);
    v += 1;
  }
  const rawCalc = s.calculator as Partial<CalculatorState> | null | undefined;
  const calc = rawCalc && typeof rawCalc === "object" && rawCalc.rates ? { ...rawCalc, rates: { ...DEFAULT_RATES, ...rawCalc.rates } } as CalculatorState : null;

  const merged: LocalState = {
    ...base,
    ...(s as Partial<LocalState>),
    calculator: calc,
    profile: { ...base.profile, ...((s.profile as object) ?? {}) },
    preferences: { ...base.preferences, ...((s.preferences as object) ?? {}) },
    schemaVersion: SCHEMA_VERSION,
  };
  if (typeof merged.clientId !== "string" || !merged.clientId) merged.clientId = base.clientId;
  if (!Array.isArray(merged.receipts)) merged.receipts = [];
  if (!Array.isArray(merged.pending)) merged.pending = [];
  if (!Array.isArray(merged.savedCalculations)) merged.savedCalculations = [];
  if (!Array.isArray(merged.profile.interestedCountries)) merged.profile.interestedCountries = [];
  if (!Array.isArray(merged.preferences.compareRoutes)) merged.preferences.compareRoutes = [];
  return merged;
}
