"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  FileCheck2,
  Globe2,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { ReportContent } from "@/components/premium/report-view";
import { Disclaimer } from "@/components/site/disclaimer";
import { DestinationStamp, SectionEyebrow } from "@/components/site/brand-visuals";
import { COUNTRY_MEDIA } from "@/data/country-media";
import type { FreeReport, PremiumReport } from "@/lib/report-types";
import { products } from "@/data/products";
import { downloadReportPdf } from "@/lib/pdf";
import { cn, formatDate, formatNaira } from "@/lib/utils";
import { update } from "@/lib/storage/local-store";
import type { MigrationProfile } from "@/lib/types";

type EmailStatus = "queued" | "accepted" | "delivered" | "bounced" | "failed" | "simulated" | "unconfigured" | null;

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
  emailDeliveryStatus?: EmailStatus;
  emailDeliveryError?: string | null;
  createdAt: string;
  error?: string;
}

function emailStatusCopy(status: EmailStatus, email: string, error?: string | null) {
  switch (status) {
    case "delivered":
      return {
        tone: "success" as const,
        title: `Report link delivered to ${email}`,
        detail: "You can open this link again from your inbox on any phone or computer.",
      };
    case "accepted":
    case "queued":
      return {
        tone: "success" as const,
        title: `Report link sent to ${email}`,
        detail: "Our email service accepted your message. Check your inbox or spam folder in a moment.",
      };
    case "simulated":
      return {
        tone: "info" as const,
        title: `Preview mode (no live email sent to ${email})`,
        detail: "Copy your report link below to keep it handy while running in local preview mode.",
      };
    case "unconfigured":
      return {
        tone: "warn" as const,
        title: `Email delivery is currently paused on this server`,
        detail: `Your report is safely loaded here. Copy this page link so you do not lose it${error ? ` (${error})` : ""}.`,
      };
    case "bounced":
    case "failed":
      return {
        tone: "warn" as const,
        title: `We could not deliver your report email to ${email}`,
        detail: error || "Try resending below, or copy this link so you can come back later.",
      };
    default:
      return {
        tone: "info" as const,
        title: `Your report is saved at this secure link`,
        detail: `Use Resend email to send another copy to ${email}, or copy this page link directly.`,
      };
  }
}

export function ReportTokenView({ token }: { token: string }) {
  const [data, setData] = useState<AccessResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendFeedback, setResendFeedback] = useState<string>("");

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams(window.location.search);
    const refParam = qs.get("ref") || "";
    const accessUrl = `/api/reports/access/${encodeURIComponent(token)}${refParam ? `?ref=${encodeURIComponent(refParam)}` : ""}`;
    fetch(accessUrl, { cache: "no-store" })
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

  const resendEmail = async () => {
    if (!data) return;
    setResending(true);
    setResendFeedback("");
    try {
      const refParam = new URLSearchParams(window.location.search).get("ref") || data.unlockedReference || undefined;
      const res = await fetch("/api/reports/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: data.token, ref: refParam }),
      });
      const body = (await res.json()) as {
        ok?: boolean;
        status?: EmailStatus;
        error?: string;
      };
      if (body.status) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                emailDeliveryStatus: body.status ?? prev.emailDeliveryStatus,
                emailDeliveryError: body.error ?? null,
              }
            : prev,
        );
      }
      if (!res.ok) {
        setResendFeedback(body.error || "Could not resend the email right now.");
      } else if (body.status === "accepted" || body.status === "delivered") {
        setResendFeedback(`A fresh copy has been sent to ${data.email}.`);
      } else if (body.status === "simulated") {
        setResendFeedback("Email delivery was simulated in this test environment.");
      } else {
        setResendFeedback(body.error || "Email delivery is not active right now. Copy your link above instead.");
      }
    } catch {
      setResendFeedback("Network error while resending. Please try again.");
    } finally {
      setResending(false);
    }
  };

  if (loading) {
    return <div className="mx-auto h-96 max-w-4xl animate-pulse rounded-2xl bg-surface" aria-busy="true" />;
  }

  if (error || !data) {
    return (
      <Card className="mx-auto max-w-xl text-center">
        <CardHeader>
          <CardTitle className="font-display text-2xl">Report link not found</CardTitle>
          <CardDescription>{error || "We could not find a saved report for this link."}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild variant="brand">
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
  const topCountrySlug = r.countriesWorthExploring[0]?.country ?? "canada";
  const topMedia = COUNTRY_MEDIA[topCountrySlug];
  const emailInfo = emailStatusCopy(data.emailDeliveryStatus ?? null, data.email, data.emailDeliveryError);

  // Full Migration Report (server-verified Bachs purchase)
  if (data.unlocked && data.fullReport) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="relative overflow-hidden rounded-2xl bg-navy-950 p-6 text-white shadow-[var(--shadow-elevated)] sm:p-8">
          <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <SectionEyebrow tone="light" accent="eligibility">Full Migration Report · Unlocked</SectionEyebrow>
              <h2 className="font-display mt-2 text-2xl font-semibold text-white sm:text-3xl">
                Hi {data.firstName}, your complete plan is ready.
              </h2>
              <p className="mt-2 text-xs text-white/75">
                Prepared {formatDate(data.fullReport.generatedAt)} · Payment verified ({data.unlockedReference})
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="accent" onClick={() => downloadReportPdf(data.fullReport!)}>
                <Download /> Download PDF
              </Button>
              <Button
                variant="outline"
                onClick={copyLink}
                className="border-white/25 bg-white/10 text-white hover:bg-white/20"
              >
                <Copy /> {copied ? "Link copied" : "Copy saved link"}
              </Button>
            </div>
          </div>
        </div>
        <ReportContent report={data.fullReport} />
      </div>
    );
  }

  const lockedItems = [
    {
      icon: Globe2,
      title: "Detailed 5-country comparison",
      detail: `See how all ${r.lockedPreview.countriesCompared} destinations compare side by side for your exact profile.`,
    },
    {
      icon: SlidersHorizontal,
      title: "Personalised eligibility breakdown",
      detail: `Requirement-by-requirement checks across ${r.lockedPreview.pathwaysAnalysed} pathways showing what you already meet and what is missing.`,
    },
    {
      icon: Wallet,
      title: "Detailed relocation budget",
      detail: "Itemised government fees, tests, flights, living funds held and a monthly naira savings target.",
    },
    {
      icon: FileCheck2,
      title: "Document preparation checklist",
      detail: `${r.lockedPreview.documentItemsCount} tailored documents to gather early for your top route so you avoid delays.`,
    },
    {
      icon: CalendarClock,
      title: "Your migration roadmap & PDF",
      detail: `${r.lockedPreview.roadmapStagesCount}-stage dated action plan with priority tasks, official links and a downloadable PDF.`,
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Editorial Report Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-navy-950 text-white shadow-[var(--shadow-elevated)]">
        <div className="absolute inset-0">
          <Image
            src={topMedia.image}
            alt={topMedia.alt}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 896px"
            className="object-cover opacity-30"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-navy-950 via-navy-950/90 to-navy-950/55" />
        </div>
        <div className="relative flex flex-col gap-5 p-6 sm:flex-row sm:items-end sm:justify-between sm:p-8">
          <div className="max-w-xl">
            <SectionEyebrow tone="light" accent="document">Free Migration Report · Starting point</SectionEyebrow>
            <h2 className="font-display mt-2.5 text-2xl font-semibold text-white sm:text-3xl">
              Hi {r.firstName}, here is your starting point.
            </h2>
            <p className="mt-2 text-sm text-white/80">
              Prepared on {formatDate(r.generatedAt)}. This free summary highlights where to focus first before you dive into a full plan.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={copyLink}
              className="border-white/25 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20"
            >
              <Copy /> {copied ? "Link copied" : "Copy report link"}
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="border-white/25 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20"
            >
              <Link href="/eligibility">Update answers</Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Honest Email Delivery Status Bar + Resend Action */}
      <div
        className={cn(
          "flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between",
          emailInfo.tone === "success"
            ? "border-brand-200 bg-brand-50/60"
            : emailInfo.tone === "warn"
              ? "border-warn-200 bg-warn-50"
              : "bg-surface",
        )}
      >
        <div className="flex items-start gap-3">
          {emailInfo.tone === "success" ? (
            <CheckCircle2 className="mt-0.5 size-4.5 shrink-0 text-brand-700" />
          ) : emailInfo.tone === "warn" ? (
            <AlertCircle className="mt-0.5 size-4.5 shrink-0 text-warn-700" />
          ) : (
            <Mail className="mt-0.5 size-4.5 shrink-0 text-navy-700" />
          )}
          <div className="text-sm">
            <p className="font-medium text-navy-950">{emailInfo.title}</p>
            <p className="mt-0.5 text-xs text-muted">{emailInfo.detail}</p>
            {resendFeedback && <p className="mt-1 text-xs font-medium text-navy-900">{resendFeedback}</p>}
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={resendEmail} disabled={resending} className="shrink-0 bg-white">
          {resending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          {resending ? "Sending..." : "Resend to my email"}
        </Button>
      </div>

      {/* Free Sections Summary Pill Strip */}
      <div className="grid gap-3 rounded-2xl border bg-surface/70 p-4 sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">Included in your Free Report</p>
          <ul className="mt-2 space-y-1 text-xs text-navy-800">
            <li className="flex items-center gap-1.5"><Check className="size-3.5 text-brand-600" /> Your migration profile</li>
            <li className="flex items-center gap-1.5"><Check className="size-3.5 text-brand-600" /> Countries worth exploring</li>
            <li className="flex items-center gap-1.5"><Check className="size-3.5 text-brand-600" /> Initial pathway suggestions &amp; broad cost range</li>
          </ul>
        </div>
        <div className="border-t pt-3 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent-600">Reserved for Full Report (₦3,000)</p>
          <ul className="mt-2 space-y-1 text-xs text-muted">
            <li className="flex items-center gap-1.5"><Lock className="size-3 text-accent-600" /> Detailed pathway &amp; eligibility breakdown</li>
            <li className="flex items-center gap-1.5"><Lock className="size-3 text-accent-600" /> Itemised naira budget &amp; document checklist</li>
            <li className="flex items-center gap-1.5"><Lock className="size-3 text-accent-600" /> Step-by-step migration roadmap &amp; PDF</li>
          </ul>
        </div>
      </div>

      {/* 1. Your migration profile */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">1. Your migration profile</CardTitle>
          <CardDescription>Summary of the details you shared during your assessment.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {r.qualificationSummary?.needsClarification && r.qualificationSummary.clarificationMessage && (
            <Alert variant="warn" role="alert">
              <p>
                {r.qualificationSummary.clarificationMessage}{" "}
                <Link href="/eligibility" className="font-medium underline">
                  Update qualification
                </Link>
              </p>
            </Alert>
          )}
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            {r.profileSummary.map((row) => (
              <div key={row.label} className="flex justify-between gap-4 border-b pb-2">
                <dt className="text-muted">{row.label}</dt>
                <dd className="text-right font-medium text-navy-950">{row.value}</dd>
              </div>
            ))}
          </dl>
          {r.qualificationSummary && (
            <div className="rounded-xl border bg-surface/60 p-4 text-sm">
              <p className="font-medium text-navy-950">Qualification and recognition overview</p>
              <p className="mt-1 text-navy-800">{r.qualificationSummary.relevanceSummary}</p>
              <p className="mt-2 text-xs text-muted">{r.qualificationSummary.recognitionNote}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Preliminary eligibility signal */}
      {r.broadEligibility && (
        <div className="rounded-2xl border bg-white p-5 shadow-[var(--shadow-card)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Preliminary eligibility indication</p>
            <Badge
              variant={
                r.broadEligibility.label === "Potentially suitable"
                  ? "brand"
                  : r.broadEligibility.label === "Further assessment required"
                    ? "warn"
                    : "outline"
              }
            >
              {r.broadEligibility.label}
            </Badge>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-navy-800">{r.broadEligibility.explanation}</p>
        </div>
      )}

      {/* 2. Countries worth exploring */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">2. Countries worth exploring</CardTitle>
          <CardDescription>One or two destinations that stand out as a realistic starting point for your profile.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {r.countriesWorthExploring.map((c) => {
            const media = COUNTRY_MEDIA[c.country];
            return (
              <Link
                key={c.country}
                href={`/countries/${c.country}`}
                className="group card-interactive flex flex-col overflow-hidden rounded-xl border bg-white"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-navy-900">
                  <Image
                    src={media.image}
                    alt={media.alt}
                    fill
                    sizes="(max-width: 640px) 100vw, 420px"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-navy-950/75 via-navy-950/15 to-transparent" />
                  <div className="absolute left-3 top-3">
                    <DestinationStamp code={media.slug.slice(0, 2).toUpperCase()} />
                  </div>
                  <p className="font-display absolute bottom-2.5 left-3 text-lg font-semibold text-white">
                    {c.countryName}
                  </p>
                </div>
                <div className="flex flex-1 flex-col p-3.5">
                  <Badge variant={c.matchLabel === "Potentially suitable" ? "brand" : "outline"} className="w-fit">
                    {c.matchLabel}
                  </Badge>
                  <p className="mt-2 text-xs leading-relaxed text-muted">{c.summary}</p>
                </div>
              </Link>
            );
          })}
        </CardContent>
      </Card>

      {/* 3. Initial pathway suggestions (1-2 pathways only) */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">3. Initial pathway suggestions</CardTitle>
          <CardDescription>
            One or two visa routes to look at first. Unlock the full report for detailed requirement checks across all five countries.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {r.possibleOptions.map((opt) => (
            <div key={opt.pathwaySlug} className="rounded-xl border bg-surface/40 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent-600">
                    {opt.countryName}
                  </p>
                  <Link
                    href={`/countries/${opt.country}/${opt.pathwaySlug}`}
                    className="font-display text-lg font-semibold text-navy-950 hover:text-brand-700"
                  >
                    {opt.pathwayName}
                  </Link>
                </div>
                <Badge variant={opt.matchLabel === "Potentially suitable" ? "brand" : "outline"}>
                  {opt.matchLabel}
                </Badge>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-navy-800">{opt.overview}</p>
              <p className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-muted">
                <Compass className="size-3.5 text-brand-700" /> {opt.jobOfferNeeded}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* 4. Broad cost estimate (range only, no itemised table) */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">4. Broad relocation cost range</CardTitle>
          <CardDescription>{r.costRange.note}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-xl border bg-surface p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-muted">
              Preliminary planning range in naira
            </p>
            <p className="font-display mt-1.5 text-3xl font-semibold tabular-nums text-navy-950">
              {r.costRange.highNgn > 0
                ? `${formatNaira(r.costRange.lowNgn)} to ${formatNaira(r.costRange.highNgn)}`
                : "Confirm current official fees by pathway"}
            </p>
            <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
              <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-brand-600 to-accent-500" />
            </div>
            <p className="mt-3 text-xs text-muted">
              Exact fees, proof-of-funds separation, contingency reserve and a monthly savings target are broken down line by line in your Full Migration Report.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* 5. Basic next steps */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">5. Basic next steps</CardTitle>
          <CardDescription>Simple things you can do right away while deciding your next move.</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="space-y-3 text-sm text-navy-800">
            {r.nextSteps.map((s, idx) => (
              <li key={s} className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 font-mono text-xs font-semibold text-brand-700">
                  {idx + 1}
                </span>
                <span className="pt-0.5 leading-relaxed">{s}</span>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      {/* Locked Premium Sections Preview */}
      <section className="space-y-4 pt-2" aria-label="Locked full report sections">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <SectionEyebrow accent="dot">Inside your Full Migration Report</SectionEyebrow>
            <h3 className="font-display mt-1.5 text-2xl font-semibold text-navy-950">
              Locked sections ready to unlock
            </h3>
          </div>
          <Badge variant="outline" className="gap-1">
            <Lock className="size-3 text-accent-600" /> 5 detailed sections
          </Badge>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {lockedItems.map((item) => (
            <div
              key={item.title}
              className="relative flex items-start gap-3.5 rounded-2xl border border-dashed border-navy-500/30 bg-surface/65 p-4"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-navy-700 shadow-[var(--shadow-soft)]">
                <item.icon className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-navy-950">{item.title}</p>
                  <Lock className="size-3.5 shrink-0 text-accent-600" />
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Editorial Upgrade CTA Card (Exact Section 12 copy) */}
      <div className="overflow-hidden rounded-2xl bg-navy-950 text-white shadow-[var(--shadow-elevated)]">
        <div className="grid md:grid-cols-[1.35fr_1fr]">
          <div className="p-6 sm:p-8">
            <SectionEyebrow tone="light" accent="roadmap">Full Migration Report</SectionEyebrow>
            <h2 className="font-display mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              You have a starting point. Now get a plan.
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-white/80">
              Your free report shows where you could go. Your full report breaks down the requirements, costs, documents and steps involved.
            </p>
            <ul className="mt-5 space-y-2.5 text-sm text-white/90">
              {products.bundle.includes.slice(0, 5).map((item) => (
                <li key={item} className="flex gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-accent-200" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col justify-center gap-3 border-t border-white/10 bg-navy-900/70 p-6 sm:p-8 md:border-l md:border-t-0">
            <p className="font-mono text-xs uppercase tracking-wider text-accent-200">One-time purchase</p>
            <p className="font-display text-4xl font-semibold text-white">{formatNaira(products.bundle.priceNgn)}</p>
            <p className="text-xs leading-relaxed text-white/70">
              No subscription. Uses your saved answers automatically and unlocks this exact link as soon as Bachs confirms your payment.
            </p>
            <Button asChild size="lg" variant="accent" className="mt-2 w-full">
              <Link href={checkoutHref}>
                <Lock /> Unlock my full report for ₦3,000 <ArrowRight />
              </Link>
            </Button>
            <p className="flex items-center justify-center gap-1.5 text-xs text-white/65">
              <ShieldCheck className="size-3.5 text-brand-100" /> Secure naira checkout via Bachs
            </p>
          </div>
        </div>
      </div>

      <Alert variant="info">
        <p className="text-xs leading-relaxed">{r.disclaimer}</p>
      </Alert>
      <Disclaimer />
    </div>
  );
}
