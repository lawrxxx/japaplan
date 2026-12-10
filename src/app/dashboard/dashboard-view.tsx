"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle, Clock, FileText, Loader2, Wallet } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { StorageNotice } from "@/components/site/storage-notice";
import { LEVEL_STYLE } from "@/components/site/assessment-ui";
import { useAppState, useHydrated } from "@/lib/storage/local-store";
import { useEntitlements, verifyPayment, dismissPending } from "@/lib/payments-client";
import { useReports } from "@/lib/hooks";
import { getPathway } from "@/data/pathways";
import { countryName } from "@/data/countries";
import { products } from "@/data/products";
import { assessPathway, EDUCATION_LABEL, LEVEL_LABEL, profileCompleteness } from "@/lib/eligibility";
import { stagesFor, standardTasks } from "@/lib/roadmap";
import { docKey } from "@/lib/documents";
import { cn, formatDate, formatNaira } from "@/lib/utils";

function Stat({ label, value, sub, pct }: { label: string; value: string; sub?: string; pct?: number }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardDescription>{label}</CardDescription>
        <p className="text-2xl font-semibold tabular-nums">{value}</p>
      </CardHeader>
      <CardContent className="space-y-2">
        {pct != null && <Progress value={pct} />}
        {sub && <p className="text-xs text-muted">{sub}</p>}
      </CardContent>
    </Card>
  );
}

export function DashboardView() {
  const hydrated = useHydrated();
  const s = useAppState((x) => x);
  const ent = useEntitlements();
  const reports = useReports();
  const [checking, setChecking] = useState("");
  const [pendingMsg, setPendingMsg] = useState<Record<string, string>>({});
  const [confirmed, setConfirmed] = useState("");

  const pathway = getPathway(s.selectedPathway);
  const tasks = useMemo(() => (pathway ? standardTasks(pathway) : []), [pathway]);
  if (!hydrated) return <div className="h-[600px] animate-pulse rounded-2xl bg-surface" />;

  const completeness = profileCompleteness(s.profile);
  const done = tasks.filter((t) => s.completedTasks[t.id]);
  const outstanding = tasks.filter((t) => !s.completedTasks[t.id]);
  const docs = pathway ? pathway.documents.map((d) => s.documents[docKey(pathway.slug, d)]?.status ?? "not-started") : [];
  const docsReady = docs.filter((d) => d === "ready").length;
  const assessment = pathway && s.profile.updatedAt ? assessPathway(s.profile, pathway) : null;
  const currentStage = outstanding[0] ? stagesFor(pathway).find((st) => st.id === outstanding[0].stage) : null;

  const confirmedNote = confirmed ? (
    <Card className="border-brand-200 bg-brand-50">
      <CardContent className="flex flex-col gap-3 pt-5 text-sm text-brand-800 sm:flex-row sm:items-center sm:justify-between sm:pt-6" role="status">
        <span>{confirmed}</span>
        <Button asChild size="sm">
          <Link href="/reports">Open my reports</Link>
        </Button>
      </CardContent>
    </Card>
  ) : null;
  const pendingCard = s.pending.length > 0 && (
        <Card className="border-warn-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="size-4 text-warn-700" /> Payments awaiting confirmation
            </CardTitle>
            <CardDescription>Bank transfers can take a few minutes. Check the status here — nothing unlocks until the payment is confirmed. If you didn&apos;t finish paying, you can dismiss it.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {s.pending.map((p) => (
              <div key={p.reference} className="flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium">{products[p.productId].name}</p>
                  <p className="font-mono text-xs text-muted">{p.reference} · {formatDate(p.createdAt)}</p>
                  {pendingMsg[p.reference] && <p className="mt-1 text-xs text-navy-700">{pendingMsg[p.reference]}</p>}
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={checking === p.reference}
                    onClick={async () => {
                      setChecking(p.reference);
                      const r = await verifyPayment(p.reference);
                      setChecking("");
                      if (r.status === "success") setConfirmed(`Payment confirmed — ${products[r.receipt.productId].name} is unlocked.`);
                      else setPendingMsg((m) => ({ ...m, [p.reference]: r.message }));
                    }}
                  >
                    {checking === p.reference && <Loader2 className="animate-spin" />} Check status
                  </Button>
                  {p.checkoutUrl && p.expiresAt && Date.parse(p.expiresAt) > Date.now() && (
                    <Button asChild size="sm" variant="outline">
                      <a href={p.checkoutUrl}>Continue payment</a>
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => dismissPending(p.reference)}>
                    Dismiss
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      );

  if (!s.profile.updatedAt && !s.selectedPathway) {
    return (
      <div className="space-y-6">
        {confirmedNote}
        {pendingCard}
        <Card className="mx-auto max-w-xl text-center">
          <CardHeader>
            <CardTitle className="text-lg">Your dashboard is empty for now</CardTitle>
            <CardDescription>Start with the eligibility checker — it takes about 3 minutes and everything is saved on this device.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col justify-center gap-2 sm:flex-row">
            <Button asChild>
              <Link href="/eligibility">Start planning</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/settings">Restore from backup</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <StorageNotice />

      {confirmedNote}
        {pendingCard}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Profile" value={`${completeness}%`} pct={completeness} sub={completeness < 100 ? "Complete your profile for better results" : "Complete"} />
        <Stat label="Roadmap tasks" value={`${done.length}/${tasks.length || 0}`} pct={tasks.length ? (done.length / tasks.length) * 100 : 0} sub={currentStage ? `Current stage: ${currentStage.title}` : pathway ? "All tasks complete" : "Choose a pathway"} />
        <Stat label="Documents ready" value={`${docsReady}/${docs.length}`} pct={docs.length ? (docsReady / docs.length) * 100 : 0} />
        <Stat label="Purchased features" value={String(ent.grants.filter((g) => g !== "bundle").length)} sub={ent.has("bundle") ? "Complete bundle" : ent.status === "loading" ? "Checking…" : undefined} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardDescription>Selected destination &amp; pathway</CardDescription>
                <CardTitle className="mt-1 text-lg">{pathway ? pathway.name : "No pathway selected"}</CardTitle>
                <p className="text-sm text-muted">{pathway ? countryName(pathway.country) : countryName(s.profile.preferredCountry)}</p>
              </div>
              {assessment && <span className={cn("w-fit rounded-full px-2.5 py-1 text-xs font-medium", LEVEL_STYLE[assessment.level])}>{LEVEL_LABEL[assessment.level]}</span>}
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {pathway ? (
                <>
                  <Button asChild size="sm"><Link href="/plan">View my plan</Link></Button>
                  <Button asChild size="sm" variant="outline"><Link href={`/countries/${pathway.country}/${pathway.slug}`}>Requirements</Link></Button>
                  <Button asChild size="sm" variant="ghost"><Link href="/eligibility?step=result">Change pathway</Link></Button>
                </>
              ) : (
                <Button asChild size="sm"><Link href="/eligibility?step=result">Choose a pathway</Link></Button>
              )}
            </CardContent>
          </Card>

          {pathway && (
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle>Next tasks</CardTitle>
                <Link href="/roadmap" className="text-sm text-brand-700 hover:underline">Full roadmap</Link>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-2">
                  {outstanding.slice(0, 5).map((t) => (
                    <li key={t.id} className="flex gap-2.5 text-sm">
                      <Circle className="mt-0.5 size-4 shrink-0 text-navy-500/50" /> {t.title}
                    </li>
                  ))}
                  {outstanding.length === 0 && <li className="text-sm text-muted">Nothing outstanding — well done.</li>}
                </ul>
                {done.length > 0 && (
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted">Recently completed</p>
                    <ul className="mt-2 space-y-1.5">
                      {done
                        .sort((a, b) => (s.completedTasks[b.id] ?? "").localeCompare(s.completedTasks[a.id] ?? ""))
                        .slice(0, 4)
                        .map((t) => (
                          <li key={t.id} className="flex gap-2.5 text-sm text-muted">
                            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-600" /> {t.title}
                          </li>
                        ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Saved calculations</CardTitle>
              <Link href="/calculator" className="text-sm text-brand-700 hover:underline">Calculator</Link>
            </CardHeader>
            <CardContent>
              {s.savedCalculations.length === 0 ? (
                <p className="text-sm text-muted">No saved calculations yet.</p>
              ) : (
                <ul className="divide-y">
                  {s.savedCalculations.slice(0, 5).map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span className="flex items-center gap-2">
                        <Wallet className="size-4 text-muted" /> {c.label}
                      </span>
                      <span className="tabular-nums">{formatNaira(c.totalNgn + c.heldNgn)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Migration profile</CardTitle>
              <Link href="/eligibility" className="text-sm text-brand-700 hover:underline">Edit</Link>
            </CardHeader>
            <CardContent>
              <dl className="space-y-2 text-sm">
                {[
                  ["Age", s.profile.age ?? "—"],
                  ["Education", s.profile.education ? EDUCATION_LABEL[s.profile.education] : "—"],
                  ["Experience", s.profile.experienceYears != null ? `${s.profile.experienceYears} yrs` : "—"],
                  ["Budget", s.profile.budgetNgn != null ? formatNaira(s.profile.budgetNgn) : "—"],
                  ["Destination", countryName(s.profile.preferredCountry)],
                ].map(([k, v]) => (
                  <div key={k as string} className="flex justify-between gap-3">
                    <dt className="text-muted">{k}</dt>
                    <dd className="text-right font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Saved reports</CardTitle>
              <Link href="/reports" className="text-sm text-brand-700 hover:underline">All</Link>
            </CardHeader>
            <CardContent>
              {reports === null ? (
                <div className="h-10 animate-pulse rounded bg-surface" />
              ) : reports.length === 0 ? (
                <p className="text-sm text-muted">No reports yet.</p>
              ) : (
                <ul className="space-y-2">
                  {reports.slice(0, 4).map((r) => (
                    <li key={r.id}>
                      <Link href={`/reports/${r.id}`} className="flex items-center gap-2 text-sm hover:text-brand-700">
                        <FileText className="size-4 text-muted" /> {countryName(r.destination)} report · {formatDate(r.generatedAt)}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Purchased features</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {(["eligibility_report", "budget_report", "roadmap"] as const).map((id) => (
                <div key={id} className="flex items-center justify-between text-sm">
                  <span>{products[id].short}</span>
                  {ent.has(id) ? <Badge variant="brand">Unlocked</Badge> : <Badge variant="outline">{formatNaira(products[id].priceNgn)}</Badge>}
                </div>
              ))}
              {!ent.has("bundle") && (
                <Button asChild className="mt-2 w-full" variant="outline">
                  <Link href="/plan">
                    Unlock complete plan <ArrowRight />
                  </Link>
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
