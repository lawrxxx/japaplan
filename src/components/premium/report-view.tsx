"use client";

import type { PremiumReport } from "@/lib/report-types";
import { countryName } from "@/data/countries";
import { EDUCATION_LABEL, occupationLabel, resultLabel } from "@/lib/eligibility";
import { languageLabel } from "@/lib/language";
import { KIND_LABEL } from "@/lib/costs";
import { LEVEL_STYLE, OutcomeIcon } from "@/components/site/assessment-ui";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SourceList } from "@/components/site/info-status";
import { cn, formatDate, formatNaira } from "@/lib/utils";
import { AlertTriangle, ExternalLink } from "lucide-react";
import type { RcipSection } from "@/lib/report-types";
import { getCommunity } from "@/data/rcip";

const GAP_LABEL = { met: "Appears to be in place", partial: "In progress — check the official rule", unknown: "Not enough information", "not-met": "Still outstanding" } as const;

function RcipReport({ section }: { section: RcipSection }) {
  return (
    <>
      <Card className="border-navy-950">
        <CardHeader>
          <CardTitle>Rural Community Immigration Program: your assessment</CardTitle>
          <CardDescription>Preliminary result: <strong className="text-navy-950">{section.verdict.label}</strong></CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="list-inside list-disc space-y-1 text-sm text-navy-800">
            {section.verdict.reasons.map((r) => <li key={r}>{r}</li>)}
          </ul>
          <div className="rounded-xl bg-info-50 p-3 text-sm text-info-700">
            <p className="font-medium">Transition from the pilot</p>
            <p className="mt-1">{section.transition.body.slice(0, 3).join(" ")}</p>
          </div>
          <p className="text-xs text-muted">{section.verificationNote}</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Requirement gap analysis</CardTitle>
          <CardDescription>Each requirement, where you stand based on your answers, and how to prepare.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {section.gaps.map((g) => (
            <div key={g.id} className="rounded-xl border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="flex items-center gap-2 font-medium"><OutcomeIcon outcome={g.outcome} /> {g.title}</p>
                <span className="text-xs text-muted">{GAP_LABEL[g.outcome]}</span>
              </div>
              <p className="mt-1 text-xs text-muted">Rule: {g.rule}</p>
              <p className="mt-2 text-sm text-navy-800">{g.detail}</p>
              <p className="mt-2 text-sm text-navy-800">{g.meaning}</p>
              <ul className="mt-2 list-inside list-disc space-y-0.5 text-sm text-navy-800">
                {g.prepare.map((x) => <li key={x}>{x}</li>)}
              </ul>
              <a href={g.source.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-brand-700 hover:underline">
                <ExternalLink className="size-3" /> {g.source.label}
              </a>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Community selection report</CardTitle>
          <CardDescription>Your preferred community first, then others in the same province, then the rest. What to check before you commit to each.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {section.communities.map((c) => (
            <div key={c.id} className={cn("rounded-xl border p-3", c.preferred && "border-brand-600")}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{c.name}, {c.province}</p>
                <div className="flex gap-1.5">
                  {c.preferred && <Badge variant="brand">Your choice</Badge>}
                  {c.sameProvince && <Badge variant="outline">Same province</Badge>}
                  <Badge variant="warn">{c.statusLabel}</Badge>
                </div>
              </div>
              {c.website && <a href={c.website.url} target="_blank" rel="noopener noreferrer" className="text-xs text-brand-700 hover:underline">{c.website.label}</a>}
              {c.prioritySectors.length > 0 && <p className="mt-1 text-xs text-muted">Priority sectors: {c.prioritySectors.join(", ")}</p>}
              {c.toCheck.length > 0 && (
                <p className="mt-1 text-xs text-muted">To check: {c.toCheck.join("; ")}.</p>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </>
  );
}

export function ReportContent({ report }: { report: PremiumReport }) {
  const p = report.profile;
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Your profile</CardTitle>
          <CardDescription>As entered when this report was generated on {formatDate(report.generatedAt)}.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            {[
              ["Age", p.age ?? "—"],
              ["Highest education", p.education ? EDUCATION_LABEL[p.education] : "—"],
              ["Occupation", occupationLabel(p)],
              ["Work experience", p.experienceYears != null ? `${p.experienceYears} year(s)` : "—"],
              ["Language", languageLabel(p)],
              ["Family moving with you", p.dependants],
              ["Budget", p.budgetNgn != null ? formatNaira(p.budgetNgn) : "—"],
              ["Destination", countryName(report.destination)],
              ...(report.rcip && p.rcip ? [["Preferred rural community", getCommunity(p.rcip.community)?.name ?? "Not chosen"]] : []),
            ].map(([k, v]) => (
              <div key={k as string} className="flex justify-between gap-4 border-b pb-2">
                <dt className="text-muted">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      {report.eligibility && (
        <Card>
          <CardHeader>
            <CardTitle>Eligibility assessment &amp; recommended pathways</CardTitle>
            <CardDescription>{report.eligibility.summary}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {report.eligibility.assessments.map((a) => (
              <div key={a.pathwaySlug} className={cn("rounded-xl border p-4", report.eligibility!.recommended.includes(a.pathwaySlug) && "border-brand-600")}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{a.name}</p>
                    <p className="text-xs text-muted">{countryName(a.country)}</p>
                  </div>
                  <div className="flex gap-2">
                    {report.eligibility!.recommended.includes(a.pathwaySlug) && <Badge variant="brand">Recommended</Badge>}
                    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", LEVEL_STYLE[a.level])}>{resultLabel(a)}</span>
                  </div>
                </div>
                <ul className="mt-3 space-y-1.5">
                  {a.checks.map((c) => (
                    <li key={c.factor} className="flex gap-2.5 text-sm">
                      <OutcomeIcon outcome={c.outcome} />
                      <span>
                        <span className="font-medium">{c.factor}:</span> <span className="text-muted">{c.detail}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                {a.points && (
                  <div className="mt-4 rounded-xl bg-surface p-3">
                    <div className="flex justify-between text-sm font-medium">
                      <span>Indicative points</span>
                      <span>
                        {a.points.total} <span className="font-normal text-muted">/ pass mark {a.points.passMark}</span>
                      </span>
                    </div>
                    <ul className="mt-2 space-y-1">
                      {a.points.lines.map((l) => (
                        <li key={l.factor} className="flex justify-between gap-3 text-xs">
                          <span className="text-muted">
                            {l.factor}
                            {l.note ? ` — ${l.note}` : ""}
                          </span>
                          <span className="whitespace-nowrap tabular-nums">
                            {l.points}/{l.max}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <a href={a.points.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs text-brand-700 hover:underline">
                      Check with the official calculator
                    </a>
                  </div>
                )}
                {a.actions.length > 0 && (
                  <div className="mt-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted">What to do next</p>
                    <ul className="mt-1.5 list-inside list-disc space-y-1 text-sm text-navy-800">
                      {a.actions.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {report.rcip && <RcipReport section={report.rcip} />}

      {report.budget && (
        <Card>
          <CardHeader>
            <CardTitle>Migration cost breakdown</CardTitle>
            <CardDescription>
              {report.budget.pathwayName} · {report.budget.applicants} person(s) · ₦{report.budget.rates.GBP}/GBP, ₦{report.budget.rates.CAD}/CAD, ₦{report.budget.rates.AUD}/AUD
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {(["official", "estimate", "variable"] as const).map((k) => {
              const items = report.budget!.lines.filter((l) => l.kind === k && !l.isHeldFunds);
              if (!items.length) return null;
              return (
                <div key={k}>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted">{KIND_LABEL[k]}</p>
                  <ul className="mt-2 divide-y">
                    {items.map((l) => (
                      <li key={l.id} className="flex justify-between gap-4 py-2 text-sm">
                        <span>
                          {l.label}
                          {l.unverified && !l.edited ? (
                            <span className="ml-1.5 inline-flex items-center gap-0.5 text-xs text-warn-700">
                              <AlertTriangle className="size-3" /> amount not verified — counted as ₦0
                            </span>
                          ) : l.status === "needs-verification" && (
                            <span className="ml-1.5 inline-flex items-center gap-0.5 text-xs text-warn-700">
                              <AlertTriangle className="size-3" /> verify
                            </span>
                          )}
                        </span>
                        <span className="whitespace-nowrap tabular-nums">{formatNaira(l.amountNgn)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
            <div className="space-y-2 rounded-xl bg-surface p-4 text-sm">
              <div className="flex justify-between"><span>Money you&apos;ll spend</span><span className="font-medium tabular-nums">{formatNaira(report.budget.totals.spend)}</span></div>
              <div className="flex justify-between"><span>Proof of funds to hold</span><span className="font-medium tabular-nums">{formatNaira(report.budget.totals.held)}</span></div>
              <div className="flex justify-between border-t pt-2 text-base"><span className="font-semibold">Total you need access to</span><span className="font-semibold tabular-nums">{formatNaira(report.budget.totals.grand)}</span></div>
              {report.budget.budgetNgn != null && (
                <div className="flex justify-between text-muted"><span>Your budget</span><span className="tabular-nums">{formatNaira(report.budget.budgetNgn)}</span></div>
              )}
            </div>
            {report.budget.shortfallNgn > 0 ? (
              <div className="rounded-xl border border-warn-200 bg-warn-50 p-4 text-sm text-warn-700">
                To close the gap of <strong>{formatNaira(report.budget.shortfallNgn)}</strong> within {report.budget.monthsToTarget} months, aim to save{" "}
                <strong>{formatNaira(report.budget.monthlySavingsNgn)}</strong> per month.
              </div>
            ) : (
              <div className="rounded-xl border border-brand-200 bg-brand-50 p-4 text-sm text-brand-800">Your budget covers this estimate.</div>
            )}
            <ul className="list-inside list-disc space-y-1 text-xs text-muted">
              {report.budget.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {report.roadmap && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Personalised roadmap &amp; timeline</CardTitle>
              <CardDescription>
                {report.roadmap.pathwayName}: {formatDate(report.roadmap.startDate)} → {formatDate(report.roadmap.targetDate)}. Dates are planning targets, not official processing times.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="relative space-y-6 border-l pl-6">
                {report.roadmap.stages.map((s, i) => (
                  <li key={s.id}>
                    <span className="absolute -left-3 grid size-6 place-items-center rounded-full border bg-white text-xs font-medium">{i + 1}</span>
                    <p className="font-medium">{s.title}</p>
                    <p className="text-xs text-muted">
                      {formatDate(s.start)} – {formatDate(s.end)}
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {s.tasks.map((t) => (
                        <li key={t.id} className="flex gap-2 text-sm">
                          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-navy-500" />
                          <span>
                            {t.title} {t.personal && <Badge variant="brand" className="ml-1">For you</Badge>}
                            {t.links && t.links.length > 0 && (
                              <span className="block text-xs">
                                {t.links.map((l, i) => (
                                  <span key={l.url}>
                                    {i > 0 && " · "}
                                    <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-brand-700 hover:underline">{l.label}</a>
                                  </span>
                                ))}
                              </span>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Document preparation checklist</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {report.roadmap.documents.map((d) => (
                  <li key={d} className="flex gap-2.5 text-sm">
                    <span className="mt-0.5 size-4 shrink-0 rounded border" /> {d}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Official references</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <SourceList sources={report.sources} />
          <p className="text-xs text-muted">
            {report.dataset.basis} Compiled {formatDate(report.dataset.compiledOn)}.
          </p>
        </CardContent>
      </Card>

      <div className="rounded-xl border bg-surface p-4 text-xs leading-relaxed text-muted">{report.disclaimer}</div>
    </div>
  );
}
