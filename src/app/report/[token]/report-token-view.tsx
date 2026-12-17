"use client";

import { CostFigures } from "@/components/site/cost-figures";
import { useEffect, useRef, useState } from "react";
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
  ExternalLink,
  FileCheck2,
  Globe2,
  GraduationCap,
  Home,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { ReportContent } from "@/components/premium/report-view";
import { Disclaimer } from "@/components/site/disclaimer";
import { DestinationStamp, SectionEyebrow } from "@/components/site/brand-visuals";
import { countryCode } from "@/data/countries";
import { COUNTRY_MEDIA } from "@/data/country-media";
import type { FreeReport, PremiumReport } from "@/lib/report-types";
import { products } from "@/data/products";
import { downloadFreeReportPdf, downloadTokenReportPdf, tokenReportPdfUrls } from "@/lib/pdf";
import { suggestEmailCorrection } from "@/lib/email-typo";
import { cn, formatDate, formatNaira } from "@/lib/utils";
import { update } from "@/lib/storage/local-store";
import type { MigrationProfile } from "@/lib/types";
import { AuSkilledFreeCard } from "@/components/au-skilled/au-skilled-views";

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
  emailEnabled?: boolean;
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
        detail: "Sent from reports@japaplan.xyz. If you do not see it in your main inbox, check your Spam or Promotions folder.",
      };
    case "accepted":
    case "queued":
      return {
        tone: "success" as const,
        title: `Report link sent to ${email}`,
        detail: "Sent from reports@japaplan.xyz. Check your Inbox, Spam, or Promotions folder in a moment, or resend below.",
      };
    case "simulated":
      return {
        tone: "info" as const,
        title: `Preview mode (no live email sent to ${email})`,
        detail: "Copy your report link above to keep it handy while running in local preview mode.",
      };
    case "unconfigured":
      return {
        tone: "warn" as const,
        title: `Email delivery is temporarily paused`,
        detail: "Your report is safely loaded here. Copy this page link so you do not lose it.",
      };
    case "bounced":
    case "failed":
      return {
        tone: "warn" as const,
        title: `We could not deliver your report email to ${email}`,
        detail: error || "Check your email address below to fix a typo, try resending, or copy this link directly.",
      };
    default:
      return {
        tone: "info" as const,
        title: `Your report is saved at this secure link`,
        detail: `Use Resend to send another copy to ${email}, update your email address, or copy this page link directly.`,
      };
  }
}

const ADDITIONAL_PAID_BENEFITS = [
  {
    icon: GraduationCap,
    text: "Detailed education and qualification assessment across destination credential bodies (ECA, Ecctis, NZQA and Anabin/ZAB).",
  },
  {
    icon: Stethoscope,
    text: "Professional registration and licensing guidance separating visa eligibility from permission to practise.",
  },
  {
    icon: Users,
    text: "Family and dependant considerations covering partners, children, work rights, custody consent and added costs.",
  },
  {
    icon: FileCheck2,
    text: "Application requirements, evidence needed to confirm each check and key pathway limitations.",
  },
  {
    icon: Compass,
    text: "Post-arrival obligations including tax IDs, health insurance, address registration and employer-change rules.",
  },
  {
    icon: Home,
    text: "Permanent residency and citizenship progression from temporary or provisional visas.",
  },
  {
    icon: Scale,
    text: "Refusal, misrepresentation and appeal considerations, plus official licensed immigration adviser registries.",
  },
  {
    icon: ShieldCheck,
    text: "Direct links to official government immigration portals, fee tables and professional regulators.",
  },
];

export function ReportTokenView({ token }: { token: string }) {
  const [data, setData] = useState<AccessResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendFeedback, setResendFeedback] = useState<string>("");
  const [editingEmail, setEditingEmail] = useState(false);
  const [newEmailInput, setNewEmailInput] = useState("");
  const [updatingEmail, setUpdatingEmail] = useState(false);
  const [freePdfBusy, setFreePdfBusy] = useState(false);
  const [freePdfNotice, setFreePdfNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfNotice, setPdfNotice] = useState("");
  const [pdfError, setPdfError] = useState("");
  const [queryRef, setQueryRef] = useState("");
  const [finalCtaVisible, setFinalCtaVisible] = useState(false);
  const finalCtaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams(window.location.search);
    const refParam = qs.get("ref") || "";
    setQueryRef(refParam);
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
            // Never copy the report owner's email into this browser: report links get shared, and the
            // saved email pre-fills the checkout receipt box for whoever is using this device.
            preferences: {
              ...s.preferences,
              firstName: s.preferences.firstName || body.firstName,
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

  // Hide the mobile sticky bar once the final purchase card is clearly visible in the viewport.
  useEffect(() => {
    if (!data || data.unlocked) {
      setFinalCtaVisible(false);
      return;
    }
    const target = finalCtaRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setFinalCtaVisible(entry.isIntersecting && entry.intersectionRatio >= 0.2);
        }
      },
      { threshold: [0, 0.2, 0.4] },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [data]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard unavailable.
    }
  };

  const handleDownloadFreePdf = async () => {
    if (!data) return;
    setFreePdfBusy(true);
    setFreePdfNotice(null);
    const result = await downloadFreeReportPdf(data.token, data.freeReport.generatedAt);
    setFreePdfBusy(false);
    setFreePdfNotice(
      result.ok
        ? { ok: true, text: `Your PDF (${result.filename}) is downloading. Check your downloads folder.` }
        : { ok: false, text: result.message },
    );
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

  const updateEmailAndResend = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!data) return;
    const candidate = newEmailInput.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(candidate)) {
      setResendFeedback("Please enter a valid email address.");
      return;
    }
    setUpdatingEmail(true);
    setResendFeedback("");
    try {
      const refParam = new URLSearchParams(window.location.search).get("ref") || data.unlockedReference || undefined;
      const res = await fetch("/api/reports/update-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: data.token, email: candidate, ref: refParam }),
      });
      const body = (await res.json()) as {
        ok?: boolean;
        email?: string;
        token?: string;
        status?: EmailStatus;
        message?: string;
        error?: string;
      };
      if (body.email) {
        const nextTok = body.token || data.token;
        setData((prev) =>
          prev
            ? {
                ...prev,
                email: body.email!,
                token: nextTok,
                emailDeliveryStatus: body.status ?? prev.emailDeliveryStatus,
                emailDeliveryError: body.ok ? null : body.error ?? null,
              }
            : prev,
        );
        update((s) => ({
          ...s,
          latestReportToken: nextTok,
          preferences: { ...s.preferences, email: body.email! },
        }));
        if (nextTok !== data.token && typeof window !== "undefined") {
          window.history.replaceState(null, "", `/report/${encodeURIComponent(nextTok)}${window.location.search}`);
        }
      }
      if (!res.ok || !body.ok) {
        setResendFeedback(body.error || "Could not send to the updated email right now.");
      } else {
        setResendFeedback(body.message || `Email updated to ${candidate} and a fresh report link was sent.`);
        setEditingEmail(false);
      }
    } catch {
      setResendFeedback("Network error while updating your email. Please try again.");
    } finally {
      setUpdatingEmail(false);
    }
  };

  if (loading) {
    return (
      <Card className="mx-auto max-w-2xl text-center" aria-busy="true">
        <CardContent className="flex flex-col items-center gap-3 py-14">
          <Loader2 className="size-7 animate-spin text-brand-700" />
          <p className="font-display text-lg font-semibold text-navy-950">Preparing your migration report...</p>
          <p className="max-w-md text-sm text-muted">
            Loading your saved profile, matched countries, pathways and estimated relocation costs.
          </p>
        </CardContent>
      </Card>
    );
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
  const priceLabel = formatNaira(products.bundle.priceNgn);
  const checkoutHref = `/checkout?product=bundle&report=${encodeURIComponent(data.token)}`;
  const topCountrySlug = r.countriesWorthExploring[0]?.country ?? "canada";
  const topMedia = COUNTRY_MEDIA[topCountrySlug];
  const emailInfo = emailStatusCopy(data.emailDeliveryStatus ?? null, data.email, data.emailDeliveryError);

  // Full Migration Report (server-verified purchase; zero upgrade cards or sticky bars)
  if (data.unlocked && data.fullReport) {
    const activeRef = data.unlockedReference || queryRef || undefined;
    const { inlineUrl } = tokenReportPdfUrls(data.token, activeRef);

    const handleDownloadPdf = async () => {
      if (pdfBusy) return;
      setPdfBusy(true);
      setPdfError("");
      setPdfNotice("");
      const result = await downloadTokenReportPdf(data.token, activeRef, data.fullReport?.generatedAt);
      setPdfBusy(false);
      if (result.ok) {
        setPdfNotice(
          result.mode === "tab"
            ? "Your PDF opened in a new tab. Use your browser menu to save or share it."
            : `Your PDF is downloading (${result.filename}).`,
        );
      } else {
        setPdfError(result.message);
      }
    };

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
              <Button variant="accent" onClick={handleDownloadPdf} disabled={pdfBusy}>
                {pdfBusy ? <Loader2 className="animate-spin" /> : <Download />}
                {pdfBusy ? "Preparing PDF..." : "Download your full migration report"}
              </Button>
              <Button
                asChild
                variant="outline"
                className="border-white/25 bg-white/10 text-white hover:bg-white/20"
              >
                <a href={inlineUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink /> Open PDF
                </a>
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
        {pdfError && (
          <Alert variant="warn" role="alert">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p>{pdfError}</p>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={handleDownloadPdf} disabled={pdfBusy} className="bg-white">
                  <RefreshCw /> Try again
                </Button>
                <Button asChild size="sm" variant="ghost">
                  <a href={inlineUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink /> Open in new tab
                  </a>
                </Button>
              </div>
            </div>
          </Alert>
        )}
        {pdfNotice && !pdfError && (
          <Alert variant="success" role="status">
            <p>{pdfNotice}</p>
          </Alert>
        )}
        <ReportContent report={data.fullReport} />
      </div>
    );
  }

  const lockedItems = [
    {
      icon: Globe2,
      title: "Detailed five-country comparison",
      detail: "Compare Canada, the UK, Australia, New Zealand and Germany side by side against your profile.",
    },
    {
      icon: SlidersHorizontal,
      title: "Personalised eligibility breakdown",
      detail: `Understand the requirements across ${r.lockedPreview.pathwaysAnalysed} relevant immigration pathways, what you already meet and what is missing.`,
    },
    {
      icon: Wallet,
      title: "Detailed relocation budget",
      detail: "See government fees, tests, flights, proof of funds, estimated living expenses and a monthly naira savings target.",
    },
    {
      icon: FileCheck2,
      title: "Document preparation checklist",
      detail: `Get a tailored list of ${r.lockedPreview.documentItemsCount} documents to prepare for your relevant pathways, plus Nigeria-specific preparation steps.`,
    },
    {
      icon: CalendarClock,
      title: "Personalised migration roadmap",
      detail: `Get a ${r.lockedPreview.roadmapStagesCount}-stage step-by-step action plan with priorities, official links and a downloadable PDF.`,
    },
  ];

  const showMobileStickyBar = !finalCtaVisible;

  return (
    <>
      <div className="mx-auto max-w-5xl pb-24 lg:pb-0">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
          {/* Main Report Column */}
          <div className="min-w-0 space-y-6">
            {/* SECTION 1: Report Introduction */}
            <div className="relative overflow-hidden rounded-2xl bg-navy-950 text-white shadow-[var(--shadow-elevated)]">
              <div className="absolute inset-0">
                <Image
                  src={topMedia.image}
                  alt={topMedia.alt}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 720px"
                  className="object-cover opacity-30"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-navy-950 via-navy-950/90 to-navy-950/55" />
              </div>
              <div className="relative flex flex-col gap-5 p-6 sm:flex-row sm:items-end sm:justify-between sm:p-8">
                <div className="max-w-xl">
                  <SectionEyebrow tone="light" accent="document">Free Migration Report · Starting point</SectionEyebrow>
                  <h2 className="font-display mt-2.5 text-2xl font-semibold text-white sm:text-3xl">
                    Hi {r.firstName}, your migration report is ready.
                  </h2>
                  <p className="mt-2 text-sm text-white/80">
                    Prepared on {formatDate(r.generatedAt)}. Review your free overview below, or unlock the full plan whenever you are ready.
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

            {/* Immediate Prominent Full Report Upgrade Card (above the Free Report fold) */}
            <section
              aria-label="Unlock full migration report"
              data-testid="top-upgrade-card"
              className="rounded-2xl border-2 border-navy-950/15 bg-white p-5 shadow-[var(--shadow-raised)] sm:p-6"
            >
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="max-w-xl space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="brand">Full Migration Report</Badge>
                    <span className="font-mono text-xs text-muted">One-time payment · No subscription</span>
                  </div>
                  <h3 className="font-display text-xl font-semibold text-navy-950 sm:text-2xl">
                    Your migration report is ready.
                  </h3>
                  <p className="text-sm leading-relaxed text-navy-800">
                    Your free report gives you a starting point. Unlock your full migration report to see detailed eligibility requirements, relocation costs, document requirements and a personalised migration roadmap.
                  </p>
                  <p className="inline-flex items-center gap-1.5 text-xs text-muted">
                    <ShieldCheck className="size-3.5 text-brand-700" />
                    Secure payment via Paystack, Bachs or Crypto ($2.50 USDC/USDT) · Reuses your saved answers automatically
                  </p>
                </div>

                <div className="flex shrink-0 flex-col items-stretch gap-2 rounded-xl border bg-surface/65 p-4 sm:min-w-[235px]">
                  <div className="flex items-baseline justify-between gap-2 sm:flex-col sm:items-start sm:gap-0.5">
                    <span className="text-xs font-medium uppercase tracking-wider text-muted">Full report</span>
                    <span className="font-display text-3xl font-semibold tabular-nums text-navy-950">{priceLabel}</span>
                  </div>
                  <p className="text-xs text-muted">One-time payment (or $2.50 USDC/USDT). No subscription.</p>
                  <Button asChild variant="accent" size="lg" className="mt-1 w-full">
                    <Link href={checkoutHref}>
                      <Lock /> Unlock my full report · {priceLabel}
                    </Link>
                  </Button>
                </div>
              </div>
            </section>

            {/* PDF download of the free report (always available). */}
            <div className="space-y-3 rounded-2xl border bg-surface p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3 text-sm">
                  <Download className="mt-0.5 size-4.5 shrink-0 text-navy-700" />
                  <div>
                    <p className="font-medium text-navy-950">Save a copy of your free report</p>
                    <p className="mt-0.5 text-xs text-muted">Download it as a PDF, or bookmark this page to come back to it.</p>
                  </div>
                </div>
                <Button variant="brand" onClick={handleDownloadFreePdf} disabled={freePdfBusy} className="w-full shrink-0 sm:w-auto">
                  {freePdfBusy ? <Loader2 className="animate-spin" /> : <Download />}
                  {freePdfBusy ? "Preparing PDF..." : "Download your migration report"}
                </Button>
              </div>
              {freePdfNotice && (
                <Alert variant={freePdfNotice.ok ? "success" : "warn"} role={freePdfNotice.ok ? "status" : "alert"}>
                  <p>{freePdfNotice.text}</p>
                </Alert>
              )}
            </div>

            {/* Email delivery status, resend and email correction: hidden while email is switched off. */}
            {data.emailEnabled !== false && (
              <>
              {/* Honest Email Delivery Status Bar + Resend + Email Correction */}
              <div
                className={cn(
                  "space-y-3 rounded-2xl border p-4",
                  emailInfo.tone === "success"
                    ? "border-brand-200 bg-brand-50/60"
                    : emailInfo.tone === "warn"
                      ? "border-warn-200 bg-warn-50"
                      : "bg-surface",
                )}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={resendEmail} disabled={resending} className="bg-white">
                      {resending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                      {resending ? "Sending..." : "Resend email"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditingEmail((v) => !v);
                        setNewEmailInput(data.email);
                        setResendFeedback("");
                      }}
                    >
                      {editingEmail ? "Cancel" : "Change email"}
                    </Button>
                  </div>
                </div>

                {editingEmail && (
                  <form onSubmit={updateEmailAndResend} className="border-t pt-3">
                    <p className="text-xs font-medium text-navy-900">
                      Entered the wrong email? Update it below and we will send your saved report link there right away without redoing your assessment.
                    </p>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                      <Input
                        type="email"
                        value={newEmailInput}
                        onChange={(e) => setNewEmailInput(e.target.value)}
                        placeholder="your-correct-email@example.com"
                        aria-label="Updated email address"
                        className="bg-white"
                        required
                      />
                      <Button type="submit" size="sm" variant="brand" disabled={updatingEmail} className="shrink-0">
                        {updatingEmail ? <Loader2 className="animate-spin" /> : <Mail />}
                        {updatingEmail ? "Updating..." : "Update & resend"}
                      </Button>
                    </div>
                    {(() => {
                      const suggestion = suggestEmailCorrection(newEmailInput);
                      if (!suggestion) return null;
                      return (
                        <p className="mt-1.5 text-xs text-warn-700" role="status">
                          Did you mean{" "}
                          <button
                            type="button"
                            onClick={() => setNewEmailInput(suggestion)}
                            className="font-semibold text-brand-700 underline"
                          >
                            {suggestion}
                          </button>
                          ?
                        </p>
                      );
                    })()}
                  </form>
                )}
              </div>
              </>
            )}

            {/* SECTION 2: Free Migration Report (All 5 sections preserved cleanly) */}
            <div className="space-y-6" aria-label="Free migration report">
              {/* 1. Your migration profile */}
              <Card id="free-profile" className="scroll-mt-24">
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
              <Card id="free-countries" className="scroll-mt-24">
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
                        <div className="relative aspect-[16/10] w-full overflow-hidden bg-surface-2">
                          <Image
                            src={media.image}
                            alt={media.alt}
                            fill
                            sizes="(max-width: 640px) 100vw, 360px"
                            className="object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 scrim-bottom" />
                          <div className="absolute left-3 top-3">
                            <DestinationStamp code={countryCode(c.country)} />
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
              <Card id="free-pathways" className="scroll-mt-24">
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
                          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent-600">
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

              {r.australiaSkilled && <AuSkilledFreeCard s={r.australiaSkilled} />}

              {/* 4. Broad cost estimate (range only, no itemised table) */}
              <Card id="free-costs" className="scroll-mt-24">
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
                      <div className="h-full w-2/3 rounded-full bg-brand-600" />
                    </div>
                    <p className="mt-3 text-xs text-muted">
                      Exact government fees, proof-of-funds separation, contingency reserve and a monthly savings target are broken down line by line in your Full Migration Report.
                    </p>
                  </div>
                  {r.costRange.primary && (
                    <div className="rounded-xl border p-5">
                      <p className="mb-3 text-sm font-medium text-navy-950">Your three money figures for {r.costRange.primary.pathwayName}</p>
                      <CostFigures
                        totals={{
                          spend: r.costRange.primary.expensesNgn,
                          held: r.costRange.primary.proofOfFundsNgn,
                          overlap: r.costRange.primary.overlapNgn,
                          target: r.costRange.primary.targetNgn,
                          unconfirmedCount: r.costRange.primary.unconfirmedCount,
                        }}
                        fundsStatus={r.costRange.primary.fundsStatus}
                        householdLabel={r.costRange.primary.householdLabel}
                      />
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* 5. Basic next steps */}
              <Card id="free-next" className="scroll-mt-24">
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
            </div>

            {/* SECTION 3: Full Report Preview (5 Locked Feature Cards) */}
            <section id="full-preview" className="scroll-mt-24 space-y-4 pt-2" aria-label="Full migration report preview">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <SectionEyebrow accent="dot">Inside your Full Migration Report</SectionEyebrow>
                  <h3 className="font-display mt-1.5 text-2xl font-semibold text-navy-950">
                    Get the complete picture before making your move.
                  </h3>
                </div>
                <Badge variant="outline" className="gap-1">
                  <Lock className="size-3 text-accent-600" /> 5 core sections locked
                </Badge>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {lockedItems.map((item) => (
                  <div
                    key={item.title}
                    className="relative flex items-start gap-3.5 rounded-2xl border border-dashed border-navy-500/30 bg-surface/65 p-4"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-brand-700 shadow-[var(--shadow-soft)]">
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

            {/* SECTION 4: Additional Paid Report Benefits (Accurately matched to real Full Report generator) */}
            <Card aria-label="Additional paid report benefits">
              <CardHeader>
                <SectionEyebrow accent="eligibility" tone="brand">Everything your full report covers</SectionEyebrow>
                <CardTitle className="font-display mt-1 text-xl">
                  Built from your saved assessment answers
                </CardTitle>
                <CardDescription>
                  No extra forms required. Once payment is verified, this same link opens your full report with every section below.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {ADDITIONAL_PAID_BENEFITS.map((b) => (
                    <li key={b.text} className="flex items-start gap-2.5 rounded-xl border bg-surface/40 p-3 text-xs leading-relaxed text-navy-800">
                      <b.icon className="mt-0.5 size-4 shrink-0 text-brand-700" />
                      <span>{b.text}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            {/* SECTION 5: Final Purchase Card (Dark Navy; observed to hide mobile sticky bar when visible) */}
            <div
              ref={finalCtaRef}
              data-testid="final-purchase-card"
              className="overflow-hidden rounded-2xl bg-navy-950 text-white shadow-[var(--shadow-elevated)]"
            >
              <div className="grid md:grid-cols-[1.3fr_1fr]">
                <div className="p-6 sm:p-8">
                  <SectionEyebrow tone="light" accent="roadmap">Full Migration Report</SectionEyebrow>
                  <h2 className="font-display mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                    Your next move deserves a proper plan.
                  </h2>
                  <p className="mt-2.5 text-sm leading-relaxed text-white/80">
                    Your free report shows where you could go. Your full report explains the requirements, costs, documents and steps involved.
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
                  <p className="font-display text-4xl font-semibold tabular-nums text-white">{priceLabel}</p>
                  <p className="text-xs leading-relaxed text-white/75">
                    One-time purchase (or $2.50 USDC/USDT). No subscription. Unlocks this exact saved report link automatically once our server verifies payment.
                  </p>
                  <Button asChild size="lg" variant="accent" className="mt-2 w-full">
                    <Link href={checkoutHref}>
                      <Lock /> Unlock my full report for {priceLabel} <ArrowRight />
                    </Link>
                  </Button>
                  <p className="flex items-center justify-center gap-1.5 text-xs text-white/70">
                    <ShieldCheck className="size-3.5 text-brand-100" /> Secure payment via Paystack, Bachs or Crypto
                  </p>
                </div>
              </div>
            </div>

            <Alert variant="info">
              <p className="text-xs leading-relaxed">{r.disclaimer}</p>
            </Alert>
            <Disclaimer />
          </div>

          {/* Desktop Sticky Sidebar Alternative (hidden on mobile/tablet, never overlaps report content) */}
          <aside className="hidden lg:block lg:sticky lg:top-24" aria-label="Full migration report summary">
            <div className="space-y-4">
              <div className="rounded-2xl border bg-white p-5 shadow-[var(--shadow-raised)]">
                <p className="font-mono text-xs font-semibold uppercase tracking-wider text-brand-700">
                  Full Migration Report
                </p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-display text-3xl font-semibold tabular-nums text-navy-950">{priceLabel}</span>
                  <span className="text-xs text-muted">or $2.50 crypto · one-time</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  No subscription. Unlocks your complete 5-country analysis, budget, checklists, licensing and PDF roadmap.
                </p>
                <ul className="mt-4 space-y-2 border-t pt-3.5 text-xs text-navy-800">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-brand-600" />
                    <span>All 5 countries &amp; requirement checks</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-brand-600" />
                    <span>Itemised naira budget &amp; proof of funds</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-brand-600" />
                    <span>3-bucket documents &amp; Nigeria prep</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-brand-600" />
                    <span>Licensing, family, settlement &amp; PDF</span>
                  </li>
                </ul>
                <Button asChild variant="accent" size="lg" className="mt-5 w-full">
                  <Link href={checkoutHref}>
                    <Lock /> Unlock · {priceLabel}
                  </Link>
                </Button>
                <p className="mt-2.5 flex items-center justify-center gap-1.5 text-xs text-muted">
                  <ShieldCheck className="size-3.5 text-brand-700" /> Secure payment via Paystack, Bachs or Crypto
                </p>
              </div>

              <nav aria-label="Jump to free report sections" className="rounded-2xl border bg-surface/65 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">On this page</p>
                <ul className="mt-2 space-y-1.5 text-xs">
                  <li>
                    <a href="#free-profile" className="text-navy-800 hover:text-brand-700">1. Migration profile</a>
                  </li>
                  <li>
                    <a href="#free-countries" className="text-navy-800 hover:text-brand-700">2. Recommended destinations</a>
                  </li>
                  <li>
                    <a href="#free-pathways" className="text-navy-800 hover:text-brand-700">3. Initial pathways</a>
                  </li>
                  <li>
                    <a href="#free-costs" className="text-navy-800 hover:text-brand-700">4. Broad cost range</a>
                  </li>
                  <li>
                    <a href="#free-next" className="text-navy-800 hover:text-brand-700">5. Basic next steps</a>
                  </li>
                  <li className="border-t pt-1.5">
                    <a href="#full-preview" className="font-medium text-brand-700 hover:underline">Full report preview</a>
                  </li>
                </ul>
              </nav>
            </div>
          </aside>
        </div>
      </div>

      {/* Mobile & Tablet Sticky Bottom Purchase Bar (hidden on desktop, hidden when Final Purchase Card is visible, never rendered once unlocked) */}
      <div
        data-testid="mobile-sticky-purchase-bar"
        aria-hidden={!showMobileStickyBar}
        className={cn(
          "no-print fixed inset-x-0 bottom-0 z-40 border-t border-navy-950/15 bg-white/95 backdrop-blur-md shadow-[0_-6px_24px_rgb(11_31_42/0.1)] transition-transform duration-200 lg:hidden",
          showMobileStickyBar ? "translate-y-0" : "pointer-events-none translate-y-full",
        )}
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 pt-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-navy-950">Unlock full report</p>
            <p className="text-xs text-muted">One-time payment</p>
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            <span className="font-display text-lg font-semibold tabular-nums text-navy-950">{priceLabel}</span>
            <Button asChild variant="accent" size="sm" className="px-4" tabIndex={showMobileStickyBar ? 0 : -1}>
              <Link href={checkoutHref}>
                Unlock
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
