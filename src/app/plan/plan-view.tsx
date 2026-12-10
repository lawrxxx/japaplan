"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BarChart3, Check, FileText, Loader2, Lock, Route, Sparkles, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PurchaseButton } from "@/components/premium/purchase-dialog";
import { Disclaimer } from "@/components/site/disclaimer";
import { LEVEL_STYLE } from "@/components/site/assessment-ui";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";
import { useEntitlements, generateReport } from "@/lib/payments-client";
import { assessAll, assessPathway, LEVEL_LABEL, profileCompleteness, pointsFor } from "@/lib/eligibility";
import { buildCostLines, defaultCalculatorState, totals } from "@/lib/costs";
import { pathways, getPathway } from "@/data/pathways";
import { countryName } from "@/data/countries";
import { products } from "@/data/products";
import { stagesFor } from "@/lib/roadmap";
import type { ProductId } from "@/lib/types";
import { cn, formatNaira } from "@/lib/utils";

/** Blurred placeholder rows — deliberately contains no premium data. */
function LockedRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="relative mt-4 select-none" aria-hidden>
      <div className="space-y-2.5 blur-[3px]">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-4">
            <div className="h-3 rounded bg-navy-500/20" style={{ width: `${55 + ((i * 13) % 35)}%` }} />
            <div className="h-3 w-16 rounded bg-navy-500/20" />
          </div>
        ))}
      </div>
      <div className="absolute inset-0 grid place-items-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border bg-white px-3 py-1 text-xs font-medium text-navy-800 shadow-[var(--shadow-card)]">
          <Lock className="size-3" /> Premium
        </span>
      </div>
    </div>
  );
}

export function PlanView() {
  const hydrated = useHydrated();
  const router = useRouter();
  const profile = useAppState((s) => s.profile);
  const selected = useAppState((s) => s.selectedPathway);
  const calculator = useAppState((s) => s.calculator);
  const ent = useEntitlements();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const pathway = getPathway(selected) ?? null;
  const completeness = profileCompleteness(profile);

  const preview = useMemo(() => {
    if (!pathway) return null;
    const a = assessPathway(profile, pathway);
    const state = calculator?.pathwaySlug === pathway.slug ? calculator : defaultCalculatorState(pathway, 1 + (profile.dependants || 0));
    const t = totals(buildCostLines(pathway, state));
    const all = assessAll(profile);
    const realistic = all.filter((x) => x.level === "strong" || x.level === "possible").length;
    const gaps = a.checks.filter((c) => c.outcome !== "met").length;
    return { a, t, realistic, gaps, hasPoints: !!pointsFor(profile, pathway) };
  }, [pathway, profile, calculator]);

  if (!hydrated) return <div className="h-[600px] animate-pulse rounded-2xl bg-surface" aria-busy="true" />;

  if (!profile.updatedAt) {
    return (
      <Card className="mx-auto max-w-xl text-center">
        <CardHeader>
          <CardTitle className="text-lg">Let&apos;s create your profile first</CardTitle>
          <CardDescription>Your plan is built from your answers. It takes about 3 minutes.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href="/eligibility">
              Start the eligibility checker <ArrowRight />
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const createReport = async () => {
    setBusy(true);
    setErr("");
    const r = await generateReport();
    setBusy(false);
    if (r.ok) router.push(`/reports/${r.report.id}`);
    else setErr(r.message);
  };

  const ownsAny = ent.grants.length > 0;

  return (
    <div className="space-y-6">
      {/* pathway selection */}
      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="pw">Your pathway</Label>
            <NativeSelect
              id="pw"
              value={pathway?.slug ?? ""}
              onChange={(e) => {
                const p = getPathway(e.target.value);
                if (p) update((s) => ({ ...s, selectedPathway: p.slug, profile: { ...s.profile, preferredCountry: p.country } }));
              }}
            >
              <option value="">Choose a pathway…</option>
              {pathways.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {countryName(p.country)} — {p.shortName}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/eligibility">Edit profile ({completeness}%)</Link>
            </Button>
          </div>
        </CardHeader>
      </Card>

      {!pathway || !preview ? (
        <Alert variant="info">
          <p>Choose a pathway above to see your personalised plan preview. Not sure? Your eligibility results rank them for you.</p>
        </Alert>
      ) : (
        <>
          {/* free summary */}
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Match for {pathway.shortName}</CardDescription>
                <span className={cn("mt-1 w-fit rounded-full px-2.5 py-1 text-sm font-medium", LEVEL_STYLE[preview.a.level])}>{LEVEL_LABEL[preview.a.level]}</span>
              </CardHeader>
              <CardContent className="text-sm text-muted">{preview.gaps ? `${preview.gaps} area(s) to work on` : "No gaps found in your answers"}</CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Estimated total (incl. proof of funds)</CardDescription>
                <p className="text-2xl font-semibold tabular-nums">{formatNaira(preview.t.grand)}</p>
              </CardHeader>
              <CardContent className="text-sm text-muted">
                <Link href={`/calculator?pathway=${pathway.slug}`} className="text-brand-700 hover:underline">
                  Adjust in calculator
                </Link>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Planning window</CardDescription>
                <p className="text-2xl font-semibold">
                  {pathway.planningMonths[0]}–{pathway.planningMonths[1]} months
                </p>
              </CardHeader>
              <CardContent className="text-sm text-muted">A planning estimate, not an official processing time.</CardContent>
            </Card>
          </div>

          {/* bundle hero */}
          <Card className="overflow-hidden border-navy-950">
            <div className="grid gap-0 md:grid-cols-[1.3fr_1fr]">
              <div className="p-6 sm:p-8">
                <Badge variant="brand">
                  <Sparkles /> {ownsAny ? "Your purchases" : "Ready for you"}
                </Badge>
                <h2 className="mt-3 text-2xl font-semibold tracking-tight">
                  {ent.has("bundle") ? "Your complete migration plan is unlocked." : "Your personalised migration plan is ready."}
                </h2>
                <p className="mt-2 text-muted">
                  {ent.has("bundle")
                    ? "Generate your report any time — it's free to regenerate after you update your profile."
                    : "Get a clearer picture of your eligibility, costs and next steps — in one downloadable report."}
                </p>
                <ul className="mt-5 grid gap-2 sm:grid-cols-2">
                  {products.bundle.includes.map((i) => (
                    <li key={i} className="flex gap-2 text-sm text-navy-800">
                      <Check className="mt-0.5 size-4 shrink-0 text-brand-600" /> {i}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-col justify-center gap-3 border-t bg-surface p-6 sm:p-8 md:border-l md:border-t-0">
                {ownsAny ? (
                  <>
                    <Button size="lg" onClick={createReport} disabled={busy}>
                      {busy ? <Loader2 className="animate-spin" /> : <FileText />} Generate my report
                    </Button>
                    {!ent.has("bundle") && <PurchaseButton productId="bundle" size="lg" variant="outline" />}
                    <Button asChild variant="ghost">
                      <Link href="/reports">View saved reports</Link>
                    </Button>
                  </>
                ) : (
                  <>
                    <p className="text-3xl font-semibold">{formatNaira(products.bundle.priceNgn)}</p>
                    <p className="text-sm text-muted">One payment. No subscriptions.</p>
                    <PurchaseButton productId="bundle" size="lg" variant="brand" onOwned={createReport}>
                      Unlock complete plan
                    </PurchaseButton>
                  </>
                )}
                {ent.status === "loading" && <p className="text-xs text-muted">Confirming your purchases…</p>}
                {ent.status === "error" && <p className="text-xs text-danger-600">{ent.error}</p>}
                {err && <p className="text-sm text-danger-600" role="alert">{err}</p>}
              </div>
            </div>
          </Card>

          {/* individual previews */}
          <div className="grid gap-4 lg:grid-cols-3">
            {(
              [
                {
                  id: "eligibility_report" as ProductId,
                  icon: BarChart3,
                  teaser: [
                    `${pathways.length} pathways across 3 countries assessed`,
                    `${preview.realistic} pathway(s) look realistic for you`,
                    preview.hasPoints ? "Indicative points breakdown included" : "Gap-by-gap action list included",
                  ],
                },
                {
                  id: "budget_report" as ProductId,
                  icon: Wallet,
                  teaser: [
                    "Itemised costs grouped by type",
                    `Monthly savings target for your ${profile.targetMonths}-month goal`,
                    "Proof of funds separated from spending",
                  ],
                },
                {
                  id: "roadmap" as ProductId,
                  icon: Route,
                  teaser: [`Dated plan across all ${stagesFor(pathway).length} stages`, `${preview.gaps} personal task(s) from your gaps`, `${pathway.documents.length}-item document checklist`],
                },
              ] as const
            ).map((x) => {
              const p = products[x.id];
              const has = ent.has(x.id);
              return (
                <Card key={x.id} className="flex flex-col">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <span className="grid size-9 place-items-center rounded-xl bg-surface-2">
                        <x.icon className="size-4" />
                      </span>
                      {has ? <Badge variant="brand"><Check /> Unlocked</Badge> : <span className="text-sm font-semibold">{formatNaira(p.priceNgn)}</span>}
                    </div>
                    <CardTitle className="mt-3">{p.name}</CardTitle>
                    <CardDescription>{p.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col">
                    <ul className="space-y-1.5">
                      {x.teaser.map((t) => (
                        <li key={t} className="flex gap-2 text-sm text-navy-800">
                          <Check className="mt-0.5 size-4 shrink-0 text-brand-600" /> {t}
                        </li>
                      ))}
                    </ul>
                    {!has && <LockedRows />}
                    <div className="mt-auto pt-5">
                      {has ? (
                        <Button variant="outline" className="w-full" onClick={createReport} disabled={busy}>
                          Generate report
                        </Button>
                      ) : (
                        <PurchaseButton productId={x.id} variant="outline" className="w-full" onOwned={createReport} />
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}

      <Disclaimer />
    </div>
  );
}
