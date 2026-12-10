"use client";

import type { PremiumReport } from "@/lib/report-types";
import { getState, replaceState, resetState } from "./local-store";
import { idbAll, idbClear, idbDelete, idbGet, idbPut, REPORTS } from "./idb";
import { migrate, type LocalState } from "./schema";

/**
 * Data access boundary.
 *
 * The UI talks to `repo`, never to localStorage/IndexedDB directly for reports & backups.
 * To add accounts + a cloud database later, implement this interface with API calls
 * (e.g. CloudRepository) and swap the export below so components stay unchanged.
 */
export interface DataRepository {
  saveReport(report: PremiumReport): Promise<void>;
  getReport(id: string): Promise<PremiumReport | undefined>;
  listReports(): Promise<PremiumReport[]>;
  deleteReport(id: string): Promise<void>;
  exportAll(): Promise<ExportBundle>;
  importAll(bundle: unknown): Promise<void>;
  resetAll(): Promise<void>;
}

export interface ExportBundle {
  app: "japaplan";
  exportedAt: string;
  state: LocalState;
  reports: PremiumReport[];
}

class LocalRepository implements DataRepository {
  saveReport(report: PremiumReport) {
    return idbPut(REPORTS, report);
  }
  getReport(id: string) {
    return idbGet<PremiumReport>(REPORTS, id);
  }
  async listReports() {
    const all = await idbAll<PremiumReport>(REPORTS);
    return all.sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
  }
  deleteReport(id: string) {
    return idbDelete(REPORTS, id);
  }
  async exportAll(): Promise<ExportBundle> {
    return { app: "japaplan", exportedAt: new Date().toISOString(), state: getState(), reports: await this.listReports() };
  }
  async importAll(bundle: unknown) {
    if (!bundle || typeof bundle !== "object" || (bundle as ExportBundle).app !== "japaplan") {
      throw new Error("This file is not a JapaPlan backup.");
    }
    const b = bundle as ExportBundle;
    const state = migrate(b.state);
    replaceState(state);
    if (Array.isArray(b.reports)) {
      for (const r of b.reports) if (r && typeof r.id === "string") await idbPut(REPORTS, r);
    }
  }
  async resetAll() {
    resetState();
    await idbClear(REPORTS);
  }
}

export const repo: DataRepository = new LocalRepository();
