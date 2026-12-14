"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, FileText, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Input, NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PurchaseButton } from "@/components/premium/purchase-dialog";
import { LockedFeatureCard } from "@/components/premium/locked-feature-card";
import { Disclaimer } from "@/components/site/disclaimer";
import { LEVEL_STYLE } from "@/components/site/assessment-ui";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";
import { useEntitlements, generateReport } from "@/lib/payments-client";
import { assessAll, assessPathway, broadEligibilityLabel, closestAlternatives, LEVEL_LABEL, profileCompleteness } from "@/lib/eligibility";
import { evaluateBudgetGap, savingsPlan, householdFromApplicants, householdFromProfile, pathwayCostSummary } from "@/lib/costs";
import { pathways, getPathway } from "@/data/pathways";
import { countryName } from "@/data/countries";
import { products } from "@/data/products";
import { cn, formatNaira } from "@/lib/utils";

export function PlanView() {
  const hydrated = useHydrated();
  const router = useRouter();
  const profile = useAppState((s) => s.profile);
  const selected = useAppState((s) => s.selectedPathway);
  const calculator = useAppState((s) => s.calculator);
  const latestReportToken = useAppState((s) => s.latestReportToken);
  const ent = useEntitlements();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const pathway = getPathway(selected) ?? null;
  const completeness = profileCompleteness(profile);

  const preview = useMemo(() => {
    if (!pathway) return null;
    const a = assessPathway(profile, pathway);
    const calcMatch = calculator?.pathwaySlug === pathway.slug ? calculator : null;
    const cost = pathwayCostSummary(pathway, {
      household: calcMatch?.household ?? (calcMatch ? householdFromApplicants(calcMatch.applicants) : householdFromProfile(profile)),
      visaYears: calcMatch?.visaYears ?? pathway.defaultVisaYears ?? 1,
      rates: calcMatch?.rates,
      overrides: calcMatch?.overrides,
      includeProofOfFunds: calcMatch?.includeProofOfFunds ?? true,
    });
    const gap = evaluateBudgetGap(profile.budgetNgn, cost);
    const all = assessAll(profile);
    const realistic = all.filter((x) => x.level === "strong" || x.level === "possible").length;
    const gaps = a.checks.filter((c) => c.outcome !== "met").length;
    const alternatives = closestAlternatives(profile, pathway);
    return { a, cost, gap, t: cost.totals, realistic, gaps, alternatives };
  }, [pathway, profile, calculator]);

  if (!hydrated) return <div className="h-[500px] animate-pulse rounded-2xl bg-surface" aria-busy="true" />;

  if (!profile.updatedAt) {
    return (
      <Card className="mx-auto max-w-xl text-center">
        <CardHeader>
          <CardTitle className="text-lg">Start with your free migration report</CardTitle>
          <CardDescription>Answer a few quick questions first so we can build your personalised plan across all 5 countries.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild size="lg">
            <Link href="/eligibility">
              Get my free migration report <ArrowRight />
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
  const fullReport = products.bundle;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="pw">Main visa option for your budget and plan</Label>
            <NativeSelect
              id="pw"
              value={pathway?.slug ?? ""}
              onChange={(e) => {
                const p = getPathway(e.target.value);
                if (p) update((s) => ({ ...s, selectedPathway: p.slug, profile: { ...s.profile, preferredCountry: p.country } }));
              }}
            >
              <option value="">Choose an option...</option>
              {pathways.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {countryName(p.country)}: {p.shortName}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-wrap gap-2">
            {latestReportToken && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/report/${latestReportToken}`}>Open my saved report</Link>
              </Button>
            )}
            <Button asChild variant="outline" size="sm">
              <Link href="/eligibility">Edit answers ({completeness}%)</Link>
            </Button>
          </div>
        </CardHeader>
      </Card>

      {!pathway || !preview ? (
        <Alert variant="info">
          <p>Choose a visa option above to preview your numbers, or complete the short assessment to see your top matches across all 5 countries.</p>
        </Alert>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Preliminary check for {pathway.shortName}</CardDescription>
                <span className={cn("mt-1 w-fit rounded-full px-2.5 py-1 text-sm font-medium", LEVEL_STYLE[preview.a.level])}>{LEVEL_LABEL[preview.a.level]}</span>
              </CardHeader>
              <CardContent className="text-sm text-muted">{preview.gaps ? `${preview.gaps} requirement(s) to prepare` : "No obvious gaps found in your answers"}</CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>
                  Total financial preparation target
                </CardDescription>
                <p className="text-2xl font-semibold tabular-nums">{formatNaira(preview.t.grand)}</p>
              </CardHeader>
              <CardContent className="space-y-1 text-xs text-muted">
                <p>
                  Estimated expenses: {formatNaira(preview.t.spend)}
                  {preview.t.held > 0 ? ` · Proof of funds: ${formatNaira(preview.t.held)}` : ""}
                  {preview.t.overlap > 0 ? ` · Arrival costs counted once: −${formatNaira(preview.t.overlap)}` : ""}
                </p>
                {preview.t.unconfirmedCount > 0 && <p>{preview.t.unconfirmedCount} item(s) still need confirming and are not included yet.</p>}
                {preview.gap.hasBudget && !preview.gap.coversGrandTotal && (
                  <p className="font-medium text-warn-700">
                    Your budget ({formatNaira(profile.budgetNgn!)}) is {formatNaira(preview.gap.shortfallGrandNgn)} short of this estimate.
                  </p>
                )}
                <Link href={`/calculator?pathway=${pathway.slug}`} className="inline-block text-brand-700 hover:underline">
                  Adjust numbers in calculator
                </Link>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Planning timeline</CardDescription>
                <p className="text-2xl font-semibold">
                  {pathway.planningMonths[0]} to {pathway.planningMonths[1]} months
                </p>
              </CardHeader>
              <CardContent className="text-sm text-muted">Planning estimate, not an official government processing time.</CardContent>
            </Card>
          </div>

          <SavingsPlanCard key={pathway.slug} targetNgn={preview.t.grand} budgetNgn={profile.budgetNgn ?? 0} defaultMonths={pathway.planningMonths[0]} />

          {preview.alternatives.length > 0 && (
            <ClosestAlternatives current={pathway.shortName} alternatives={preview.alternatives} unlocked={ent.has("bundle")} />
          )}

          <Card className="overflow-hidden border-navy-950">
            <div className="grid gap-0 md:grid-cols-[1.3fr_1fr]">
              <div className="p-6 sm:p-8">
                <Badge variant="brand">
                  <Sparkles /> {ownsAny ? "Your unlocked access" : "One-time purchase"}
                </Badge>
                <h2 className="mt-3 text-2xl font-semibold tracking-tight">
                  {ent.has("bundle") ? "Your Full Migration Report is unlocked." : "Want a more detailed plan?"}
                </h2>
                <p className="mt-2 text-muted">
                  {ent.has("bundle")
                    ? "Generate or refresh your full report any time for free after updating your answers."
                    : "Get a full breakdown of your options across all 5 countries, estimated costs in naira, documents to prepare and step-by-step next steps."}
                </p>
                <ul className="mt-5 grid gap-2 sm:grid-cols-2">
                  {fullReport.includes.map((i) => (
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
                      {busy ? <Loader2 className="animate-spin" /> : <FileText />} Open my report
                    </Button>
                    {!ent.has("bundle") && (
                      <PurchaseButton productId="bundle" size="lg" variant="outline">
                        Upgrade to Full Report
                      </PurchaseButton>
                    )}
                    <Button asChild variant="ghost">
                      <Link href="/reports">View saved reports</Link>
                    </Button>
                  </>
                ) : (
                  <>
                    <p className="text-3xl font-semibold">{formatNaira(fullReport.priceNgn)}</p>
                    <p className="text-sm text-muted">One-time payment. No subscription.</p>
                    <PurchaseButton productId="bundle" size="lg" variant="brand" onOwned={createReport}>
                      Get my full report for ₦3,000
                    </PurchaseButton>
                  </>
                )}
                {ent.status === "loading" && <p className="text-xs text-muted">Checking your purchases...</p>}
                {ent.status === "error" && <p className="text-xs text-danger-600">{ent.error}</p>}
                {err && <p className="text-sm text-danger-600" role="alert">{err}</p>}
              </div>
            </div>
          </Card>
        </>
      )}

      <Disclaimer />
    </div>
  );
}

function AlternativeRow({ a }: { a: ReturnType<typeof closestAlternatives>[number] }) {
  const p = getPathway(a.pathwaySlug)!;
  const gaps = a.checks.filter((c) => c.outcome !== "met").length;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
      <div>
        <p className="font-medium text-navy-950">
          {countryName(p.country)}: {p.shortName}
        </p>
        <p className="text-sm text-muted">
          {broadEligibilityLabel(a)} · {gaps ? `${gaps} requirement(s) to prepare` : "No obvious gaps in your answers"}
        </p>
      </div>
      <Button variant="outline" size="sm" onClick={() => update((s) => ({ ...s, selectedPathway: p.slug, profile: { ...s.profile, preferredCountry: p.country } }))}>
        See my numbers
      </Button>
    </li>
  );
}

/** First alternative is free; the rest are only rendered for Full Migration Report owners. */
function ClosestAlternatives({
  current,
  alternatives,
  unlocked,
}: {
  current: string;
  alternatives: ReturnType<typeof closestAlternatives>;
  unlocked: boolean;
}) {
  const [first, ...rest] = alternatives;
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Routes you may be closer to</CardTitle>
          <CardDescription>
            Based on your answers, these look like a better fit right now than {current}. Preliminary only, not an eligibility decision.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-3">
            <AlternativeRow a={first} />
            {unlocked && rest.map((a) => <AlternativeRow key={a.pathwaySlug} a={a} />)}
          </ul>
        </CardContent>
      </Card>
      {!unlocked && rest.length > 0 && (
        <LockedFeatureCard
          title={`${rest.length} more route${rest.length > 1 ? "s" : ""} you may be closer to`}
          description="See every closer alternative we found for your profile, with what to prepare for each."
          highlights={["All closer routes across 5 countries", "Requirements to prepare for each", "Costs in naira"]}
        />
      )}
    </div>
  );
}

function SavingsPlanCard({ targetNgn, budgetNgn, defaultMonths }: { targetNgn: number; budgetNgn: number; defaultMonths: number }) {
  const [saved, setSaved] = useState(String(budgetNgn || ""));
  const [months, setMonths] = useState(String(Math.max(1, defaultMonths)));
  const plan = savingsPlan(targetNgn, Number(saved.replace(/[^0-9]/g, "")), Number(months));
  const readyBy = new Date();
  readyBy.setMonth(readyBy.getMonth() + plan.months);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Your savings plan</CardTitle>
        <CardDescription>How much to put aside each month to reach your financial preparation target.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="sp-saved">Already saved (₦)</Label>
          <Input id="sp-saved" inputMode="numeric" value={saved} onChange={(e) => setSaved(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sp-months">Months to get ready</Label>
          <Input id="sp-months" type="number" min={1} max={120} value={months} onChange={(e) => setMonths(e.target.value)} />
        </div>
        <div className="rounded-xl bg-surface p-4">
          {plan.remainingNgn === 0 ? (
            <p className="font-medium text-navy-950">Your savings already cover this target.</p>
          ) : (
            <>
              <p className="text-sm text-muted">Save about</p>
              <p className="text-2xl font-semibold tabular-nums">{formatNaira(plan.monthlyNgn)}/month</p>
              <p className="text-xs text-muted">
                {formatNaira(plan.remainingNgn)} to go · ready by {readyBy.toLocaleDateString("en-NG", { month: "long", year: "numeric" })}
              </p>
            </>
          )}
        </div>
        <p className="text-xs text-muted sm:col-span-3">
          Uses today&apos;s planning exchange rates. Fees and rates change, so recheck your target before you apply.
        </p>
      </CardContent>
    </Card>
  );
}
