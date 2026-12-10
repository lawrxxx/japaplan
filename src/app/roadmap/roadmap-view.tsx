"use client";

import { useMemo } from "react";
import Link from "next/link";
import { CalendarDays, Lock } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PathwayPicker } from "@/components/site/pathway-picker";
import { StorageNotice } from "@/components/site/storage-notice";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";
import { getPathway } from "@/data/pathways";
import { STAGES, standardTasks } from "@/lib/roadmap";
import { useEntitlements } from "@/lib/payments-client";
import { useLatestRoadmapReport } from "@/lib/hooks";
import { cn, formatDate } from "@/lib/utils";
import type { RoadmapStageId } from "@/lib/types";

interface Task {
  id: string;
  stage: RoadmapStageId;
  title: string;
  personal?: boolean;
}

export function RoadmapView() {
  const hydrated = useHydrated();
  const selected = useAppState((s) => s.selectedPathway);
  const completed = useAppState((s) => s.completedTasks);
  const ent = useEntitlements();
  const pathway = getPathway(selected);
  const report = useLatestRoadmapReport(pathway?.slug);
  const premium = ent.has("roadmap") && report?.roadmap ? report.roadmap : null;

  const tasks: Task[] = useMemo(() => {
    if (!pathway) return [];
    const base: Task[] = standardTasks(pathway);
    if (!premium) return base;
    const personal = premium.stages.flatMap((s) => s.tasks.filter((t) => t.personal).map((t) => ({ id: t.id, stage: s.id, title: t.title, personal: true })));
    return [...personal, ...base];
  }, [pathway, premium]);

  if (!hydrated) return <div className="h-96 animate-pulse rounded-2xl bg-surface" />;

  const toggle = (id: string, done: boolean) =>
    update((s) => {
      const next = { ...s.completedTasks };
      if (done) next[id] = new Date().toISOString();
      else delete next[id];
      return { ...s, completedTasks: next };
    });

  const doneCount = tasks.filter((t) => completed[t.id]).length;
  const pct = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <StorageNotice />
      <Card>
        <CardContent className="grid gap-5 pt-5 sm:grid-cols-[1fr_1fr] sm:items-end sm:pt-6">
          <PathwayPicker value={selected} />
          {pathway && (
            <div>
              <div className="mb-2 flex justify-between text-sm">
                <span className="font-medium">
                  {doneCount} of {tasks.length} tasks complete
                </span>
                <span className="text-muted">{pct}%</span>
              </div>
              <Progress value={pct} />
            </div>
          )}
        </CardContent>
      </Card>

      {!pathway ? (
        <Card>
          <CardHeader>
            <CardTitle>Choose a pathway to see your roadmap</CardTitle>
            <CardDescription>Not sure which one? The eligibility checker will rank them for you.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/eligibility">Check my eligibility</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {!premium && (
            <Card className="border-dashed">
              <CardContent className="flex flex-col gap-4 pt-5 sm:flex-row sm:items-center sm:justify-between sm:pt-6">
                <div className="flex gap-3">
                  <Lock className="mt-0.5 size-4 shrink-0 text-muted" />
                  <div>
                    <p className="text-sm font-medium">This is the standard roadmap for {pathway.shortName}.</p>
                    <p className="text-sm text-muted">
                      {ent.has("roadmap")
                        ? "Generate your report to add target dates and personal tasks here."
                        : "The personalised roadmap adds target dates for each stage and extra tasks based on your gaps."}
                    </p>
                  </div>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href="/plan">{ent.has("roadmap") ? "Generate report" : "See personalised roadmap"}</Link>
                </Button>
              </CardContent>
            </Card>
          )}
          <ol className="space-y-4">
            {STAGES.map((stage) => {
              const items = tasks.filter((t) => t.stage === stage.id);
              const done = items.filter((t) => completed[t.id]).length;
              const dates = premium?.stages.find((s) => s.id === stage.id);
              const complete = items.length > 0 && done === items.length;
              return (
                <li key={stage.id}>
                  <Card className={cn(complete && "border-brand-200")}>
                    <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex gap-3">
                        <span className={cn("grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold", complete ? "bg-brand-600 text-white" : "bg-surface-2")}>{stage.index}</span>
                        <div>
                          <CardTitle>{stage.title}</CardTitle>
                          <CardDescription>{stage.description}</CardDescription>
                          {dates && (
                            <p className="mt-1 inline-flex items-center gap-1 text-xs text-brand-700">
                              <CalendarDays className="size-3.5" /> {formatDate(dates.start)} – {formatDate(dates.end)}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="text-xs text-muted sm:pt-1">
                        {done}/{items.length} done
                      </span>
                    </CardHeader>
                    <CardContent>
                      {items.length === 0 ? (
                        <p className="text-sm text-muted">No tasks for this stage on this pathway.</p>
                      ) : (
                        <ul className="space-y-1">
                          {items.map((t) => (
                            <li key={t.id}>
                              <label className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-surface">
                                <Checkbox checked={!!completed[t.id]} onCheckedChange={(v) => toggle(t.id, v === true)} className="mt-0.5" />
                                <span className={cn("text-[15px] leading-snug", completed[t.id] && "text-muted line-through")}>
                                  {t.title}
                                  {t.personal && <Badge variant="brand" className="ml-2 align-middle">For you</Badge>}
                                </span>
                              </label>
                            </li>
                          ))}
                        </ul>
                      )}
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}
