"use client";

import { useState } from "react";
import Image from "next/image";
import type { PremiumReport, RcipSection } from "@/lib/report-types";
import { countryName } from "@/data/countries";
import { COUNTRY_MEDIA } from "@/data/country-media";
import { EDUCATION_LABEL, GERMAN_LABEL, occupationLabel, resultLabel } from "@/lib/eligibility";
import { languageLabel } from "@/lib/language";
import { COST_GROUPS, KIND_LABEL } from "@/lib/costs";
import { LEVEL_STYLE, OutcomeIcon } from "@/components/site/assessment-ui";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SourceList } from "@/components/site/info-status";
import { cn, formatDate, formatNaira } from "@/lib/utils";
import { Check, CheckCircle2, Circle, ExternalLink, FileCheck2, MapPin, Wallet } from "lucide-react";
import { getCommunity } from "@/data/rcip";

const GAP_LABEL = {
  met: "Looks ready",
  partial: "In progress (confirm on official page)",
  unknown: "Needs more details",
  "not-met": "Still needed",
} as const;

function RcipReport({ section }: { section: RcipSection }) {
  return (
    <>
      <Card className="border-navy-950">
        <CardHeader>
          <CardTitle className="font-display text-xl">Canada Rural Community Immigration Program (RCIP)</CardTitle>
          <CardDescription>
            Preliminary check: <strong className="text-navy-950">{section.verdict.label}</strong>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="list-inside list-disc space-y-1 text-sm text-navy-800">
            {section.verdict.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <div className="rounded-xl bg-info-50 p-3.5 text-sm text-info-700">
            <p className="font-medium">Transition from the pilot</p>
            <p className="mt-1">{section.transition.body.slice(0, 3).join(" ")}</p>
          </div>
          <p className="text-xs text-muted">{section.note}</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">RCIP requirement breakdown</CardTitle>
          <CardDescription>Each rule, where you stand based on your answers, and how to prepare.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {section.gaps.map((g) => (
            <div key={g.id} className="rounded-xl border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="flex items-center gap-2 font-medium">
                  <OutcomeIcon outcome={g.outcome} /> {g.title}
                </p>
                <span className="text-xs text-muted">{GAP_LABEL[g.outcome]}</span>
              </div>
              <p className="mt-1 text-xs text-muted">Rule: {g.rule}</p>
              <p className="mt-2 text-sm text-navy-800">{g.detail}</p>
              <p className="mt-2 text-sm text-navy-800">{g.meaning}</p>
              <ul className="mt-2 list-inside list-disc space-y-0.5 text-sm text-navy-800">
                {g.prepare.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              <a
                href={g.source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-xs text-brand-700 hover:underline"
              >
                <ExternalLink className="size-3" /> {g.source.label}
              </a>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">Participating communities</CardTitle>
          <CardDescription>Your preferred community first, then others in the same province, then the rest.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {section.communities.map((c) => (
            <div key={c.id} className={cn("rounded-xl border p-3.5", c.preferred && "border-brand-600 bg-brand-50/30")}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">
                  {c.name}, {c.province}
                </p>
                <div className="flex gap-1.5">
                  {c.preferred && <Badge variant="brand">Your choice</Badge>}
                  {c.sameProvince && <Badge variant="outline">Same province</Badge>}
                  <Badge variant="outline">{c.statusLabel}</Badge>
                </div>
              </div>
              {c.website && (
                <a
                  href={c.website.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-brand-700 hover:underline"
                >
                  {c.website.label}
                </a>
              )}
              {c.prioritySectors.length > 0 && (
                <p className="mt-1 text-xs text-muted">Priority sectors: {c.prioritySectors.join(", ")}</p>
              )}
              {c.toCheck.length > 0 && <p className="mt-1 text-xs text-muted">To check: {c.toCheck.join(", ")}.</p>}
            </div>
          ))}
        </CardContent>
      </Card>
    </>
  );
}

const SECTION_LINKS = [
  { id: "rep-profile", label: "Profile" },
  { id: "rep-countries", label: "Countries" },
  { id: "rep-pathways", label: "Pathways & Checks" },
  { id: "rep-costs", label: "Costs" },
  { id: "rep-docs", label: "Documents" },
  { id: "rep-plan", label: "Roadmap" },
  { id: "rep-next", label: "Next Steps" },
];

export function ReportContent({ report }: { report: PremiumReport }) {
  const [checkedDocs, setCheckedDocs] = useState<Record<string, boolean>>({});
  const p = report.profile;
  const countriesList = p.interestedCountries?.length
    ? p.interestedCountries.map((c) => countryName(c)).join(", ")
    : countryName(report.destination);
  const topActions = [...new Set((report.eligibility?.assessments ?? []).slice(0, 3).flatMap((a) => a.actions))].slice(0, 6);

  const toggleDoc = (doc: string) => {
    setCheckedDocs((prev) => ({ ...prev, [doc]: !prev[doc] }));
  };

  const budgetGroups = report.budget
    ? [
        ...COST_GROUPS.map((g) => ({
          label: g.title,
          amount: report.budget!.lines
            .filter((l) => g.categories.includes(l.category) && !l.isHeldFunds)
            .reduce((sum, l) => sum + l.amountNgn, 0),
          tone: "bg-brand-600",
        })),
        ...(report.budget.totals.held > 0
          ? [{ label: "Living funds held in your account", amount: report.budget.totals.held, tone: "bg-accent-500" }]
          : []),
      ].filter((g) => g.amount > 0)
    : [];
  const budgetGrand = report.budget?.totals.grand || 1;
  const docsReadyCount = report.roadmap
    ? report.roadmap.documents.filter((d) => checkedDocs[d]).length
    : 0;

  return (
    <div className="space-y-6">
      {/* Section jump navigation */}
      <nav aria-label="Report sections" className="overflow-x-auto rounded-2xl border bg-white p-2 shadow-[var(--shadow-soft)]">
        <ul className="flex min-w-max items-center gap-1">
          {SECTION_LINKS.map((item) => (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                className="inline-block rounded-xl px-3 py-1.5 text-xs font-medium text-navy-700 transition-colors hover:bg-surface hover:text-navy-950"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {/* 1. Your migration profile */}
      <Card id="rep-profile">
        <CardHeader>
          <CardTitle className="font-display text-xl">1. Your migration profile</CardTitle>
          <CardDescription>Details used when this report was prepared on {formatDate(report.generatedAt)}.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {report.qualificationAndLicensing?.needsClarification && report.qualificationAndLicensing.clarificationMessage && (
            <div className="rounded-xl border border-warn-200 bg-warn-50 p-3.5 text-sm text-warn-800" role="alert">
              {report.qualificationAndLicensing.clarificationMessage}
            </div>
          )}
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            {[
              ["Countries of interest", countriesList],
              ["Age", p.age != null ? `${p.age} years` : "Not given"],
              ["Highest qualification", p.education ? EDUCATION_LABEL[p.education] : "Not given"],
              ...(p.qualificationDetails?.exactTitle?.trim() ? [["Qualification title", p.qualificationDetails.exactTitle.trim()]] : []),
              ...(p.qualificationDetails?.fieldOfStudy?.trim() ? [["Field of study", p.qualificationDetails.fieldOfStudy.trim()]] : []),
              ...(p.qualificationDetails?.awardingInstitution?.trim() ? [["Awarding institution", p.qualificationDetails.awardingInstitution.trim()]] : []),
              ...(p.qualificationDetails?.countryObtained?.trim() ? [["Country obtained", p.qualificationDetails.countryObtained.trim()]] : []),
              ...(p.qualificationDetails?.yearCompleted ? [["Year completed", String(p.qualificationDetails.yearCompleted)]] : []),
              ...(report.qualificationAndLicensing?.regulatedProfession.applies
                ? [
                    ["Regulated profession", report.qualificationAndLicensing.regulatedProfession.professionLabel],
                    ["Current registration", report.qualificationAndLicensing.regulatedProfession.currentRegistrationSummary],
                  ]
                : []),
              ["Work field", occupationLabel(p)],
              ["Work experience", p.experienceYears != null ? `${p.experienceYears} year(s)` : "Not given"],
              ["English test", languageLabel(p)],
              ...(p.germanLevel && p.germanLevel !== "none" ? [["German level", GERMAN_LABEL[p.germanLevel]]] : []),
              ["Family moving with you", p.dependants === 0 ? "Just you" : `${p.dependants} family member(s)`],
              ["Available budget", p.budgetNgn != null ? formatNaira(p.budgetNgn) : "Not given"],
              ["Main focus country", countryName(report.destination)],
              ...(report.rcip && p.rcip ? [["Preferred rural community", getCommunity(p.rcip.community)?.name ?? "Not chosen"]] : []),
            ].map(([k, v]) => (
              <div key={k as string} className="flex justify-between gap-4 border-b pb-2">
                <dt className="text-muted">{k}</dt>
                <dd className="text-right font-medium text-navy-950">{v}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      {/* Academic qualification assessment & professional licensing */}
      {report.qualificationAndLicensing && (
        <Card id="rep-qualifications">
          <CardHeader>
            <CardTitle className="font-display text-xl">Qualification recognition and professional licensing</CardTitle>
            <CardDescription>
              How your academic qualification is assessed across your target countries, kept separate from professional registration and permission to practise.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <p className="text-sm leading-relaxed text-navy-800">{report.qualificationAndLicensing.academicOverview}</p>

            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-navy-700">
                Country-by-country academic credential assessment
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {report.qualificationAndLicensing.credentialAssessments.map((ca) => (
                  <div key={ca.country} className="rounded-xl border bg-surface/40 p-4 text-sm">
                    <p className="font-semibold text-navy-950">{ca.countryName}</p>
                    <p className="mt-1 text-xs font-medium text-muted">{ca.authority}</p>
                    <p className="mt-2 text-xs leading-relaxed text-navy-800">{ca.summary}</p>
                    <a
                      href={ca.source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
                    >
                      <ExternalLink className="size-3" /> {ca.source.label}
                    </a>
                  </div>
                ))}
              </div>
            </div>

            {report.qualificationAndLicensing.regulatedProfession.applies && (
              <div className="space-y-4 rounded-2xl border border-navy-950/15 bg-surface/50 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">
                      Regulated profession guidance: {report.qualificationAndLicensing.regulatedProfession.professionLabel}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      Current registration reported: {report.qualificationAndLicensing.regulatedProfession.currentRegistrationSummary}
                    </p>
                  </div>
                  <Badge variant="outline">Visa != licence to practise</Badge>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    ["1. Immigration eligibility", report.qualificationAndLicensing.regulatedProfession.fourPillars.immigrationEligibility],
                    ["2. Professional recognition", report.qualificationAndLicensing.regulatedProfession.fourPillars.professionalRecognition],
                    ["3. Professional registration", report.qualificationAndLicensing.regulatedProfession.fourPillars.professionalRegistration],
                    ["4. Permission to practise", report.qualificationAndLicensing.regulatedProfession.fourPillars.permissionToPractise],
                  ].map(([title, body]) => (
                    <div key={title} className="rounded-xl border bg-white p-3.5 text-xs">
                      <p className="font-semibold text-navy-950">{title}</p>
                      <p className="mt-1 leading-relaxed text-navy-800">{body}</p>
                    </div>
                  ))}
                </div>

                {report.qualificationAndLicensing.regulatedProfession.countryRegulators.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-navy-700">
                      Official regulatory bodies to check
                    </p>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {report.qualificationAndLicensing.regulatedProfession.countryRegulators.map((reg) => (
                        <div key={reg.country} className="rounded-xl border bg-white p-3 text-xs">
                          <p className="font-semibold text-navy-950">
                            {reg.countryName}: {reg.body}
                          </p>
                          <p className="mt-1 leading-relaxed text-muted">{reg.note}</p>
                          <a
                            href={reg.source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1.5 inline-flex items-center gap-1 font-medium text-brand-700 hover:underline"
                          >
                            <ExternalLink className="size-3" /> {reg.source.label}
                          </a>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 2. Recommended countries */}
      {report.eligibility && report.eligibility.recommendedCountries?.length > 0 && (
        <Card id="rep-countries">
          <CardHeader>
            <CardTitle className="font-display text-xl">2. Recommended countries</CardTitle>
            <CardDescription>
              Side-by-side view of how Canada, the UK, Australia, New Zealand and Germany compare for your profile.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {report.eligibility.recommendedCountries.map((c) => {
              const media = COUNTRY_MEDIA[c.country];
              return (
                <div
                  key={c.country}
                  className="flex flex-col gap-4 rounded-xl border bg-surface/35 p-4 sm:flex-row sm:items-start"
                >
                  <div className="relative h-24 w-full shrink-0 overflow-hidden rounded-lg bg-navy-900 sm:h-20 sm:w-28">
                    <Image
                      src={media.image}
                      alt={media.alt}
                      fill
                      sizes="120px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-display text-lg font-semibold text-navy-950">{c.countryName}</p>
                      <Badge variant={c.matchLabel === "Strong match" ? "brand" : "outline"}>{c.matchLabel}</Badge>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-navy-800">{c.reason}</p>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3.5 text-accent-600" />
                        Top option: <strong className="text-navy-900">{c.topPathwayName}</strong>
                      </span>
                      {c.broadCostMaxNgn > 0 && (
                        <span className="tabular-nums">
                          Broad range: <strong className="text-navy-900">{formatNaira(c.broadCostMinNgn)} to {formatNaira(c.broadCostMaxNgn)}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* 3 & 4. Possible migration pathways & requirements you may need to meet */}
      {report.eligibility && (
        <Card id="rep-pathways">
          <CardHeader>
            <CardTitle className="font-display text-xl">
              3. Possible migration pathways &amp; 4. Requirements you may need to meet
            </CardTitle>
            <CardDescription>{report.eligibility.summary}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {report.eligibility.assessments.map((a) => {
              const metChecks = a.checks.filter((c) => c.outcome === "met");
              const openChecks = a.checks.filter((c) => c.outcome !== "met");
              const isRec = report.eligibility!.recommended.includes(a.pathwaySlug);
              return (
                <div
                  key={a.pathwaySlug}
                  className={cn(
                    "rounded-2xl border p-5",
                    isRec ? "border-brand-600 bg-brand-50/20" : "bg-white",
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent-600">
                        {countryName(a.country)}
                      </p>
                      <p className="font-display text-lg font-semibold text-navy-950">{a.name}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {isRec && <Badge variant="brand">Top match</Badge>}
                      <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", LEVEL_STYLE[a.level])}>
                        {resultLabel(a)}
                      </span>
                    </div>
                  </div>
                  {a.reason && <p className="mt-2 text-sm leading-relaxed text-navy-800">{a.reason}</p>}

                  {/* Split: What you already meet vs What you still need */}
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <div className="rounded-xl bg-brand-50/55 p-3.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-brand-800">
                        Requirements you may already meet ({metChecks.length})
                      </p>
                      {metChecks.length > 0 ? (
                        <ul className="mt-2 space-y-1.5">
                          {metChecks.map((c) => (
                            <li key={c.factor} className="flex gap-2 text-xs leading-relaxed">
                              <OutcomeIcon outcome={c.outcome} />
                              <span>
                                <strong className="text-navy-950">{c.factor}:</strong>{" "}
                                <span className="text-navy-800">{c.detail}</span>
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-xs text-muted">Complete key steps on the right first.</p>
                      )}
                    </div>

                    <div className="rounded-xl bg-surface p-3.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-navy-800">
                        Requirements still to prepare ({openChecks.length})
                      </p>
                      {openChecks.length > 0 ? (
                        <ul className="mt-2 space-y-1.5">
                          {openChecks.map((c) => (
                            <li key={c.factor} className="flex gap-2 text-xs leading-relaxed">
                              <OutcomeIcon outcome={c.outcome} />
                              <span>
                                <strong className="text-navy-950">{c.factor}:</strong>{" "}
                                <span className="text-muted">{c.detail}</span>
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-xs text-brand-700">
                          Your profile meets all initial checks listed here. Confirm full rules on the official portal.
                        </p>
                      )}
                    </div>
                  </div>

                  {a.points && (
                    <div className="mt-4 rounded-xl border bg-surface p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
                        <span>Preliminary points estimate</span>
                        <span className="font-mono">
                          {a.points.total}{" "}
                          <span className="font-normal text-muted">/ pass mark {a.points.passMark}</span>
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-2">
                        <div
                          className="h-full rounded-full bg-brand-600"
                          style={{
                            width: `${Math.min(100, Math.round((a.points.total / Math.max(a.points.passMark, 1)) * 100))}%`,
                          }}
                        />
                      </div>
                      <ul className="mt-3 space-y-1">
                        {a.points.lines.map((l) => (
                          <li key={l.factor} className="flex justify-between gap-3 text-xs">
                            <span className="text-muted">
                              {l.factor}
                              {l.note ? ` (${l.note})` : ""}
                            </span>
                            <span className="whitespace-nowrap font-mono tabular-nums">
                              {l.points}/{l.max}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <a
                        href={a.points.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
                      >
                        <ExternalLink className="size-3" /> Confirm with the official government calculator
                      </a>
                    </div>
                  )}

                  {a.actions.length > 0 && (
                    <div className="mt-4 border-t pt-3.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                        Priority preparation steps
                      </p>
                      <ul className="mt-2 space-y-1 text-sm text-navy-800">
                        {a.actions.map((x) => (
                          <li key={x} className="flex gap-2">
                            <Check className="mt-0.5 size-4 shrink-0 text-brand-600" />
                            <span>{x}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {report.rcip && <RcipReport section={report.rcip} />}

      {/* 5. Estimated migration costs */}
      {report.budget && (
        <Card id="rep-costs">
          <CardHeader>
            <CardTitle className="font-display flex items-center gap-2 text-xl">
              <Wallet className="size-5 text-accent-600" /> 5. Estimated migration costs
            </CardTitle>
            <CardDescription>
              {report.budget.pathwayName} · {report.budget.applicants} person(s) · Planning rates: CAD ₦{report.budget.rates.CAD}, GBP ₦{report.budget.rates.GBP}, AUD ₦{report.budget.rates.AUD}, NZD ₦{report.budget.rates.NZD ?? 920}, EUR ₦{report.budget.rates.EUR ?? 1700}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Visual Cost Breakdown Bars */}
            {budgetGroups.length > 0 && (
              <div className="space-y-3 rounded-xl border bg-surface/60 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Cost breakdown by category</p>
                {budgetGroups.map((g) => {
                  const pct = Math.max(4, Math.round((g.amount / budgetGrand) * 100));
                  return (
                    <div key={g.label} className="space-y-1">
                      <div className="flex justify-between gap-3 text-xs">
                        <span className="font-medium text-navy-900">{g.label}</span>
                        <span className="font-mono tabular-nums text-navy-800">
                          {formatNaira(g.amount)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
                        <div className={cn("h-full rounded-full", g.tone)} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {(["official", "estimate", "variable"] as const).map((k) => {
              const items = report.budget!.lines.filter((l) => l.kind === k && !l.isHeldFunds);
              if (!items.length) return null;
              return (
                <div key={k}>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">{KIND_LABEL[k]}</p>
                  <ul className="mt-2 divide-y">
                    {items.map((l) => (
                      <li key={l.id} className="flex justify-between gap-4 py-2 text-sm">
                        <span>
                          {l.label}
                          {l.unverified && !l.edited && (
                            <span className="ml-1.5 text-xs text-muted">(enter current official fee in calculator)</span>
                          )}
                        </span>
                        <span className="whitespace-nowrap font-mono tabular-nums">{formatNaira(l.amountNgn)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}

            <div className="space-y-2 rounded-xl bg-navy-950 p-5 text-sm text-white">
              <div className="flex justify-between text-white/80">
                <span>Money you spend</span>
                <span className="font-mono tabular-nums text-white">{formatNaira(report.budget.totals.spend)}</span>
              </div>
              <div className="flex justify-between text-white/80">
                <span>Money you show to support yourself when you arrive</span>
                <span className="font-mono tabular-nums text-white">{formatNaira(report.budget.totals.held)}</span>
              </div>
              <div className="flex justify-between border-t border-white/15 pt-2.5 text-base font-semibold">
                <span>Total you need access to</span>
                <span className="font-mono tabular-nums text-accent-200">{formatNaira(report.budget.totals.grand)}</span>
              </div>
              {report.budget.budgetNgn != null && (
                <div className="flex justify-between text-xs text-white/70">
                  <span>Your current budget</span>
                  <span className="font-mono tabular-nums">{formatNaira(report.budget.budgetNgn)}</span>
                </div>
              )}
            </div>

            {report.budget.shortfallNgn > 0 ? (
              <div className="rounded-xl border border-warn-200 bg-warn-50 p-4 text-sm text-warn-700">
                To close the gap of <strong>{formatNaira(report.budget.shortfallNgn)}</strong> within {report.budget.monthsToTarget} months, aim to save{" "}
                <strong>{formatNaira(report.budget.monthlySavingsNgn)}</strong> per month.
              </div>
            ) : (
              <div className="rounded-xl border border-brand-200 bg-brand-50 p-4 text-sm text-brand-800">
                Your current budget covers this planning estimate.
              </div>
            )}

            <ul className="list-inside list-disc space-y-1 text-xs text-muted">
              {report.budget.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* 6. Documents to prepare & 7. Your personalised migration plan */}
      {report.roadmap && (
        <>
          <Card id="rep-docs">
            <CardHeader className="sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="font-display flex items-center gap-2 text-xl">
                  <FileCheck2 className="size-5 text-brand-700" /> 6. Documents to prepare
                </CardTitle>
                <CardDescription>Tick items off as you gather them so you stay ahead of deadlines.</CardDescription>
              </div>
              <Badge variant="outline" className="w-fit font-mono">
                {docsReadyCount}/{report.roadmap.documents.length} ready
              </Badge>
            </CardHeader>
            <CardContent>
              <ul className="grid gap-2 sm:grid-cols-2">
                {report.roadmap.documents.map((d) => {
                  const done = Boolean(checkedDocs[d]);
                  return (
                    <li key={d}>
                      <button
                        type="button"
                        onClick={() => toggleDoc(d)}
                        aria-pressed={done}
                        className={cn(
                          "flex w-full items-start gap-2.5 rounded-xl border p-3 text-left text-sm transition-colors",
                          done ? "border-brand-200 bg-brand-50/50 text-muted line-through" : "bg-white hover:bg-surface",
                        )}
                      >
                        {done ? (
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-600" />
                        ) : (
                          <Circle className="mt-0.5 size-4 shrink-0 text-navy-500/40" />
                        )}
                        <span>{d}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>

          <Card id="rep-plan">
            <CardHeader>
              <CardTitle className="font-display text-xl">7. Your personalised migration plan</CardTitle>
              <CardDescription>
                {report.roadmap.pathwayName}: {formatDate(report.roadmap.startDate)} to {formatDate(report.roadmap.targetDate)}. Target dates are for planning, not official government processing times.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="relative space-y-6 border-l-2 border-brand-200 pl-6">
                {report.roadmap.stages.map((s, i) => (
                  <li key={s.id} className="relative">
                    <span className="absolute -left-[33px] grid size-7 place-items-center rounded-full border-2 border-brand-600 bg-white font-mono text-xs font-semibold text-brand-700">
                      {i + 1}
                    </span>
                    <div className="rounded-xl border bg-surface/40 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-display text-base font-semibold text-navy-950">{s.title}</p>
                        <span className="font-mono text-xs text-muted">
                          {formatDate(s.start)} to {formatDate(s.end)}
                        </span>
                      </div>
                      <ul className="mt-3 space-y-2">
                        {s.tasks.map((t) => (
                          <li key={t.id} className="flex gap-2.5 text-sm">
                            <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent-500" />
                            <span>
                              <span className="text-navy-900">{t.title}</span>{" "}
                              {t.personal && (
                                <Badge variant="brand" className="ml-1">
                                  Priority for you
                                </Badge>
                              )}
                              {t.links && t.links.length > 0 && (
                                <span className="mt-0.5 block text-xs">
                                  {t.links.map((l, idx) => (
                                    <span key={l.url}>
                                      {idx > 0 && " · "}
                                      <a
                                        href={l.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-brand-700 hover:underline"
                                      >
                                        {l.label}
                                      </a>
                                    </span>
                                  ))}
                                </span>
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </>
      )}

      {/* 8. Next steps and official resources */}
      <Card id="rep-next">
        <CardHeader>
          <CardTitle className="font-display text-xl">8. Next steps and official resources</CardTitle>
          <CardDescription>Practical actions to take first and official government pages to confirm current rules.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {topActions.length > 0 && (
            <ol className="space-y-2 text-sm text-navy-800">
              {topActions.map((act, idx) => (
                <li key={act} className="flex gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface font-mono text-xs font-semibold text-navy-900">
                    {idx + 1}
                  </span>
                  <span className="pt-0.5">{act}</span>
                </li>
              ))}
            </ol>
          )}
          <div className="border-t pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Official government links</p>
            <SourceList sources={report.sources} />
          </div>
          <p className="text-xs text-muted">
            {report.dataset.basis} Last reviewed {formatDate(report.dataset.compiledOn)}.
          </p>
        </CardContent>
      </Card>

      <div className="rounded-xl border bg-surface p-4 text-xs leading-relaxed text-muted">{report.disclaimer}</div>
    </div>
  );
}
