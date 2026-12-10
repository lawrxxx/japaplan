"use client";

import { useEffect, useState } from "react";
import { repo } from "./storage/repository";
import type { PremiumReport } from "./report-types";

/** Latest saved report that contains a roadmap for the given pathway. */
export function useLatestRoadmapReport(pathwaySlug: string | undefined) {
  const [report, setReport] = useState<PremiumReport | null>(null);
  useEffect(() => {
    if (!pathwaySlug) return;
    repo
      .listReports()
      .then((all) => setReport(all.find((r) => r.roadmap?.pathwaySlug === pathwaySlug) ?? null))
      .catch(() => setReport(null));
  }, [pathwaySlug]);
  return report;
}

export function useReports() {
  const [reports, setReports] = useState<PremiumReport[] | null>(null);
  useEffect(() => {
    repo.listReports().then(setReports).catch(() => setReports([]));
  }, []);
  return reports;
}
