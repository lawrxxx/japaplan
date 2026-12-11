"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, ExternalLink, Lock } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PathwayPicker } from "@/components/site/pathway-picker";
import { StorageNotice } from "@/components/site/storage-notice";
import { LockedFeatureCard } from "@/components/premium/locked-feature-card";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";
import { getPathway } from "@/data/pathways";
import { stagesFor, standardTasks } from "@/lib/roadmap";
import { useEntitlements } from "@/lib/payments-client";
import { useLatestRoadmapReport } from "@/lib/hooks";
import { cn, formatDate } from "@/lib/utils";
import type { Pathway, RoadmapStageId, SourceLink } from "@/lib/types";
import { guideFor } from "@/lib/task-guide";
import { Term } from "@/components/site/term";

function TaskDetails({ task, pathway, open }: { task: { stage: RoadmapStageId; title: string; personal?: boolean; links?: SourceLink[] }; pathway: Pathway; open?: boolean }) {
  const g = guideFor(task, pathway);
  return (
    <details open={open} className="mt-1.5 text-sm">
      <summary className="cursor-pointer text-xs font-medium text-brand-700">What, why and how</summary>
      <div className="mt-2 space-y-2.5 rounded-lg bg-surface p-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-navy-700">What</p>
          <p className="text-navy-800">{task.title}.</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-navy-700">Why it matters</p>
          <p className="text-navy-800">{g.why}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-navy-700">How to do it</p>
          <ul className="mt-0.5 list-inside list-disc space-y-0.5 text-navy-800">
            {g.how.map((h) => <li key={h}>{h}</li>)}
          </ul>
        </div>
        {g.terms.length > 0 && (
          <p className="text-xs text-muted">
            Terms:{" "}
            {g.terms.map((id, i) => (
              <span key={id}>
                {i > 0 && ", "}
                <Term id={id} />
              </span>
            ))}
          </p>
        )}
        {g.links.length > 0 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {g.links.map((l) => (
              <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
                Official: {l.label} <ExternalLink className="size-3" />
              </a>
            ))}
          </div>
        )}
        <p className="text-[11px] text-muted">General guidance. Check the official page for the current rules, fees and timings.</p>
      </div>
    </details>
  );
}

interface Task {
  id: string;
  stage: RoadmapStageId;
  title: string;
  personal?: boolean;
  links?: SourceLink[];
}

export function RoadmapView() {
  const hydrated = useHydrated();
  const selected = useAppState((s) => s.selectedPathway);
  const completed = useAppState((s) => s.completedTasks);
  const ent = useEntitlements();
  const unlocked = ent.has("roadmap") || ent.has("bundle");
  const pathway = getPathway(selected);
  const report = useLatestRoadmapReport(pathway?.slug);
  const premium = unlocked && report?.roadmap ? report.roadmap : null;

  const tasks: Task[] = useMemo(() => {
    if (!pathway) return [];
    const base: Task[] = standardTasks(pathway);
    if (!premium) return base;
    const personal = premium.stages.flatMap((s) => s.tasks.filter((t) => t.personal).map((t) => ({ id: t.id, stage: s.id, title: t.title, personal: true, links: t.links })));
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
  const stages = stagesFor(pathway);
  const stageOrder = new Map(stages.map((s) => [s.id, s.index]));
  const nextTask = [...tasks].sort((a, b) => (stageOrder.get(a.stage) ?? 0) - (stageOrder.get(b.stage) ?? 0)).find((t) => !completed[t.id]);
  const firstStage = stages[0];
  const firstStagePreview = firstStage ? tasks.filter((t) => t.stage === firstStage.id).slice(0, 2) : [];

  return (
    <div className="space-y-6">
      {unlocked && <StorageNotice />}
      <Card>
        <CardContent className="grid gap-5 pt-5 sm:grid-cols-[1fr_1fr] sm:items-end sm:pt-6">
          <PathwayPicker value={selected} />
          {pathway && unlocked && (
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
          {pathway && !unlocked && (
            <div className="flex items-center justify-between rounded-xl border bg-surface/60 px-4 py-3 text-sm">
              <span className="text-muted">Full roadmap length</span>
              <Badge variant="outline">
                {stages.length} stages · {tasks.length} steps
              </Badge>
            </div>
          )}
        </CardContent>
      </Card>

      {!pathway ? (
        <Card>
          <CardHeader>
            <CardTitle>Choose a pathway to preview its roadmap</CardTitle>
            <CardDescription>Not sure which one? The free assessment will rank the best options for you.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/eligibility">Get my free report</Link>
            </Button>
          </CardContent>
        </Card>
      ) : unlocked ? (
        <>
          {!premium && (
            <Card className="border-dashed">
              <CardContent className="flex flex-col gap-4 pt-5 sm:flex-row sm:items-center sm:justify-between sm:pt-6">
                <div className="flex gap-3">
                  <Lock className="mt-0.5 size-4 shrink-0 text-muted" />
                  <div>
                    <p className="text-sm font-medium">Generate your latest report to add target dates and personal gap tasks here.</p>
                    <p className="text-sm text-muted">Your Full Migration Report access is active.</p>
                  </div>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href="/plan">Refresh full report</Link>
                </Button>
              </CardContent>
            </Card>
          )}
          {nextTask ? (
            <Card className="border-brand-600">
              <CardHeader>
                <Badge variant="brand" className="w-fit">Your next step</Badge>
                <CardTitle className="mt-1 text-lg">{nextTask.title}</CardTitle>
                <CardDescription>
                  Stage {stageOrder.get(nextTask.stage)} of {stages.length}: {stages.find((s) => s.id === nextTask.stage)?.title}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <TaskDetails task={nextTask} pathway={pathway} open />
                <Button size="sm" onClick={() => toggle(nextTask.id, true)}>
                  Mark as done <ArrowRight />
                </Button>
              </CardContent>
            </Card>
          ) : (
            tasks.length > 0 && (
              <Card className="border-brand-200 bg-brand-50">
                <CardContent className="pt-5 text-sm text-brand-800 sm:pt-6">All tasks are marked done. Keep checking the official pages for updates before you travel.</CardContent>
              </Card>
            )
          )}
          <ol className="space-y-4">
            {stages.map((stage) => {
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
                              <CalendarDays className="size-3.5" /> {formatDate(dates.start)} to {formatDate(dates.end)}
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
                            <li key={t.id} className="flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-surface/60">
                              <Checkbox
                                id={`task-${t.id}`}
                                checked={!!completed[t.id]}
                                onCheckedChange={(v) => toggle(t.id, v === true)}
                                className="mt-0.5"
                              />
                              <div className="min-w-0 flex-1">
                                <label htmlFor={`task-${t.id}`} className={cn("cursor-pointer text-[15px] leading-snug", completed[t.id] && "text-muted line-through")}>
                                  {t.title}
                                </label>
                                <span className="ml-2 inline-flex gap-1 align-middle">
                                  {t.personal && <Badge variant="brand">For you</Badge>}
                                  {nextTask?.id === t.id && <Badge variant="outline">Next</Badge>}
                                  {completed[t.id] && <span className="text-xs text-brand-700">Done {formatDate(completed[t.id])}</span>}
                                </span>
                                {t.links && t.links.length > 0 && (
                                  <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                                    {t.links.map((l) => (
                                      <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline">
                                        <ExternalLink className="size-3" /> {l.label}
                                      </a>
                                    ))}
                                  </span>
                                )}
                                <TaskDetails task={t} pathway={pathway} />
                              </div>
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
      ) : (
        <div className="space-y-5">
          {firstStage && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-600 text-sm font-semibold text-white">1</span>
                    <div>
                      <CardTitle>Stage 1 starter checklist: {firstStage.title}</CardTitle>
                      <CardDescription>{firstStage.description} (Progress saves automatically on this device.)</CardDescription>
                    </div>
                  </div>
                  <Badge variant="outline">
                    {firstStagePreview.filter((t) => completed[t.id]).length}/{firstStagePreview.length} done
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {firstStagePreview.map((t) => (
                    <li key={t.id} className="flex items-start gap-3 rounded-xl border bg-white px-4 py-3 text-sm font-medium text-navy-900">
                      <Checkbox
                        id={`free-task-${t.id}`}
                        checked={!!completed[t.id]}
                        onCheckedChange={(v) => toggle(t.id, v === true)}
                        className="mt-0.5"
                      />
                      <label
                        htmlFor={`free-task-${t.id}`}
                        className={cn("flex-1 cursor-pointer leading-snug", completed[t.id] && "text-muted line-through")}
                      >
                        {t.title}
                      </label>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {stages.slice(1).map((stage) => (
              <div key={stage.id} className="flex items-start gap-3 rounded-xl border border-dashed bg-surface/50 p-4">
                <Lock className="mt-0.5 size-4 shrink-0 text-muted" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">Stage {stage.index}</p>
                  <p className="text-sm font-medium text-navy-950">{stage.title}</p>
                </div>
              </div>
            ))}
          </div>

          <LockedFeatureCard
            title={`Unlock all ${stages.length} stages and ${tasks.length} step-by-step actions for ${pathway.shortName}`}
            description="Your free view lets you start Stage 1 right away. Unlock your Full Migration Report to get the complete stage-by-stage checklist, What/Why/How action guides, personal gap tasks and target dates."
            highlights={[
              `All ${stages.length} stages (${tasks.length} ordered steps) with progress tracking`,
              "Detailed What, why and how guides with official links",
              "Personal gap tasks and estimated target dates from your profile",
              "Includes 5-country comparison, itemised budget and PDF report",
            ]}
          />
        </div>
      )}
    </div>
  );
}
