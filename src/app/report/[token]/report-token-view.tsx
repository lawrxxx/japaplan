"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy, Download, ExternalLink, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { ReportContent } from "@/components/premium/report-view";
import { Disclaimer } from "@/components/site/disclaimer";
import type { FreeReport, PremiumReport } from "@/lib/report-types";
import { products } from "@/data/products";
import { downloadReportPdf } from "@/lib/pdf";
import { formatDate, formatNaira } from "@/lib/utils";
import { update } from "@/lib/storage/local-store";
import type { MigrationProfile } from "@/lib/types";

interface AccessResponse {
  token: string;
  firstName: string;
  email: string;
  profile: MigrationProfile;
  pathwaySlug: string;
  freeReport: FreeReport;
  unlocked: boolean;
  unlockedReference: string | null;
  fullReport: PremiumReport | null;
  createdAt: string;
  error?: string;
}

export function ReportTokenView({ token }: { token: string }) {
  const [data, setData] = useState<AccessResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/reports/access/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (res) => {
        const body = (await res.json()) as AccessResponse;
        if (!active) return;
        if (!res.ok || !body.freeReport) {
          setError(body.error || "We could not load this report link.");
        } else {
          setData(body);
          update((s) => ({
            ...s,
            latestReportToken: body.token,
            profile: s.profile.updatedAt ? s.profile : body.profile,
            selectedPathway: s.selectedPathway || body.pathwaySlug,
            preferences: {
              ...s.preferences,
              firstName: s.preferences.firstName || body.firstName,
              email: s.preferences.email || body.email,
            },
          }));
        }
      })
      .catch(() => {
        if (active) setError("Could not load your report. Check your connection and refresh.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard unavailable.
    }
  };

  if (loading) {
    return <div className="mx-auto h-96 max-w-4xl animate-pulse rounded-2xl bg-surface" aria-busy="true" />;
  }

  if (error || !data) {
    return (
      <Card className="mx-auto max-w-xl text-center">
        <CardHeader>
          <CardTitle>Report link not found</CardTitle>
          <CardDescription>{error || "We could not find a saved report for this link."}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild>
            <Link href="/eligibility">Create a new free report</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/settings">Restore a paid purchase</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const r = data.freeReport;
  const checkoutHref = `/checkout?product=bundle&report=${encodeURIComponent(data.token)}`;

  // If the user has a verified Bachs purchase unlocking the Full Migration Report, display it cleanly!
  if (data.unlocked && data.fullReport) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-col gap-3 rounded-2xl border border-brand-600 bg-brand-50/60 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Badge variant="brand">
              <Check /> Full Migration Report unlocked
            </Badge>
            <h2 className="mt-2 text-lg font-semibold text-navy-950">Hi {data.firstName}, your complete plan is ready.</h2>
            <p className="text-xs text-muted">
              Generated {formatDate(data.fullReport.generatedAt)} · Payment verified ({data.unlockedReference})
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => downloadReportPdf(data.fullReport!)}>
              <Download /> Download PDF
            </Button>
            <Button variant="outline" onClick={copyLink}>
              <Copy /> {copied ? "Link copied" : "Copy saved link"}
            </Button>
          </div>
        </div>
        <ReportContent report={data.fullReport} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Saved link banner */}
      <div className="flex flex-col gap-3 rounded-2xl border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm">
          <p className="font-medium text-navy-950">Hi {r.firstName}, your Free Migration Report is saved here.</p>
          <p className="text-xs text-muted">
            We sent this secure link to <span className="font-medium text-navy-800">{data.email}</span> so you can come back on any device.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={copyLink}>
            <Copy /> {copied ? "Link copied" : "Copy report link"}
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/eligibility">Update my answers</Link>
          </Button>
        </div>
      </div>

      {/* 1. Your profile */}
      <Card>
        <CardHeader>
          <CardTitle>1. Your profile</CardTitle>
          <CardDescription>Prepared on {formatDate(r.generatedAt)} based on your answers.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            {r.profileSummary.map((row) => (
              <div key={row.label} className="flex justify-between gap-4 border-b pb-2">
                <dt className="text-muted">{row.label}</dt>
                <dd className="text-right font-medium text-navy-950">{row.value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      {/* 2. Countries worth exploring */}
      <Card>
        <CardHeader>
          <CardTitle>2. Countries worth exploring</CardTitle>
          <CardDescription>How the five supported destinations match your current details and rough starting costs.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {r.countriesWorthExploring.map((c) => (
            <div key={c.country} className="rounded-xl border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/countries/${c.country}`} className="text-base font-semibold text-navy-950 hover:text-brand-700">
                  {c.countryName}
                </Link>
                <Badge variant={c.matchLabel === "Strong match" ? "brand" : "outline"}>{c.matchLabel}</Badge>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-navy-800">{c.reason}</p>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span>
                  Top option: <strong className="text-navy-900">{c.topPathwayName}</strong>
                </span>
                {c.broadCostMaxNgn > 0 && (
                  <span>
                    Broad range: {formatNaira(c.broadCostMinNgn)} to {formatNaira(c.broadCostMaxNgn)}
                  </span>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* 3. Possible migration options */}
      <Card>
        <CardHeader>
          <CardTitle>3. Possible migration options</CardTitle>
          <CardDescription>Preliminary matches based on your profile. These are planning guides, not visa decisions.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {r.possibleOptions.map((opt) => (
            <div key={opt.pathwaySlug} className="rounded-xl border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-muted">{opt.countryName}</p>
                  <Link href={`/countries/${opt.country}/${opt.pathwaySlug}`} className="font-semibold text-navy-950 hover:text-brand-700">
                    {opt.pathwayName}
                  </Link>
                </div>
                <Badge variant={opt.matchLabel === "Strong match" ? "brand" : "outline"}>{opt.matchLabel}</Badge>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-navy-800">{opt.whyRecommended}</p>
              <dl className="mt-3 grid gap-2 text-xs text-muted sm:grid-cols-2">
                <div>
                  <dt className="font-medium text-navy-800">Job offer</dt>
                  <dd>{opt.jobOfferNeeded}</dd>
                </div>
                <div>
                  <dt className="font-medium text-navy-800">Language</dt>
                  <dd>{opt.languageSummary}</dd>
                </div>
              </dl>
              {opt.officialUrl && (
                <a
                  href={opt.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
                >
                  <ExternalLink className="size-3" /> Official government page
                </a>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* 4. Estimated costs */}
      <Card>
        <CardHeader>
          <CardTitle>4. Estimated costs</CardTitle>
          <CardDescription>{r.estimatedCosts.includesHeldFundsNote}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-xl bg-surface p-4">
            <p className="text-xs text-muted">Broad total estimate across your top options</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-navy-950">
              {formatNaira(r.estimatedCosts.lowNgn)} to {formatNaira(r.estimatedCosts.highNgn)}
            </p>
          </div>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="bg-surface text-left text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Option</th>
                  <th className="px-4 py-2.5 text-right font-medium">Estimated spend</th>
                  <th className="px-4 py-2.5 text-right font-medium">Living funds to show</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {r.estimatedCosts.breakdown.map((row) => (
                  <tr key={`${row.countryName}-${row.pathwayName}`}>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-navy-950">{row.pathwayName}</p>
                      <p className="text-xs text-muted">{row.countryName}</p>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatNaira(row.spendEstimateNgn)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{row.heldFundsNgn > 0 ? formatNaira(row.heldFundsNgn) : "Not fixed"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">
            Want to test different exchange rates or family sizes?{" "}
            <Link href="/calculator" className="font-medium text-brand-700 hover:underline">
              Open the free cost calculator
            </Link>
            .
          </p>
        </CardContent>
      </Card>

      {/* 5. Documents you may need */}
      <Card>
        <CardHeader>
          <CardTitle>5. Documents you may need</CardTitle>
          <CardDescription>General checklist to start gathering early before applying.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2 text-sm text-navy-800">
            {r.documentsNeeded.map((d) => (
              <li key={d} className="flex gap-2.5">
                <Check className="mt-0.5 size-4 shrink-0 text-brand-600" />
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {/* 6. What to do next */}
      <Card>
        <CardHeader>
          <CardTitle>6. What to do next</CardTitle>
          <CardDescription>Practical steps you can take right away.</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="space-y-2.5 text-sm text-navy-800">
            {r.nextSteps.map((s, idx) => (
              <li key={s} className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">
                  {idx + 1}
                </span>
                <span className="pt-0.5">{s}</span>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      {/* Upgrade CTA to the single ₦3,000 Full Migration Report */}
      <Card className="overflow-hidden border-2 border-navy-950 shadow-[var(--shadow-raised)]">
        <div className="grid md:grid-cols-[1.35fr_1fr]">
          <div className="p-6 sm:p-8">
            <Badge variant="brand">
              <Sparkles /> Optional upgrade
            </Badge>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-navy-950">Want a more detailed plan?</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Get a full breakdown of your options across all 5 countries, requirements you may need to meet, itemised naira costs with a monthly savings target, tailored document checklist, dated step-by-step plan and downloadable PDF.
            </p>
            <ul className="mt-4 space-y-2 text-sm text-navy-800">
              {products.bundle.includes.slice(0, 6).map((item) => (
                <li key={item} className="flex gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-brand-600" /> {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col justify-center gap-3 border-t bg-surface p-6 sm:p-8 md:border-l md:border-t-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">Full Migration Report</p>
            <p className="text-3xl font-semibold text-navy-950">{formatNaira(products.bundle.priceNgn)}</p>
            <p className="text-xs text-muted">One-time payment. No subscription. Unlocks this report immediately after payment verification.</p>
            <Button asChild size="lg" variant="brand" className="mt-1 w-full">
              <Link href={checkoutHref}>
                <Lock /> Get my full report for ₦3,000 <ArrowRight />
              </Link>
            </Button>
            <p className="flex items-center justify-center gap-1.5 text-xs text-muted">
              <ShieldCheck className="size-3.5" /> Secure naira checkout via Bachs
            </p>
          </div>
        </div>
      </Card>

      <Alert variant="info">
        <p className="text-xs leading-relaxed">{r.disclaimer}</p>
      </Alert>
      <Disclaimer />
    </div>
  );
}
