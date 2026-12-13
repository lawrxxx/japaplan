import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, Lock, ShieldCheck } from "lucide-react";
import { PageHeader, Section } from "@/components/site/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PurchaseButton } from "@/components/premium/purchase-dialog";
import { SectionEyebrow } from "@/components/site/brand-visuals";
import { products } from "@/data/products";
import { formatNaira } from "@/lib/utils";
import { emptyProfile } from "@/lib/storage/schema";
import { assessPathway, LEVEL_LABEL } from "@/lib/eligibility";
import { actionsFor } from "@/lib/next-actions";
import { getPathway } from "@/data/pathways";
import { COST_GROUPS, evaluateBudgetGap, pathwayCostSummary } from "@/lib/costs";
import { standardTasks } from "@/lib/roadmap";
import { OutcomeIcon } from "@/components/site/assessment-ui";
import type { MigrationProfile } from "@/lib/types";

const SAMPLE: MigrationProfile = {
  ...emptyProfile(),
  age: 29,
  education: "bachelors",
  occupation: "nursing-midwifery",
  experienceYears: 4,
  maritalStatus: "single",
  languageTest: "none",
  languageBand: 0,
  budgetNgn: 6000000,
  preferredCountry: "united-kingdom",
  interestedCountries: ["united-kingdom", "canada", "new-zealand"],
  objective: "healthcare-career",
  hasJobOffer: "no",
  updatedAt: "2026-12-10",
};

function SamplePreview() {
  const p = getPathway("uk-health-care-worker")!;
  const a = assessPathway(SAMPLE, p);
  const actions = actionsFor(a, p, SAMPLE).slice(0, 3);
  const cost = pathwayCostSummary(p, { applicants: 1 });
  const t = cost.totals;
  const gap = evaluateBudgetGap(SAMPLE.budgetNgn, cost);
  const groups = COST_GROUPS.map((g) => ({
    ...g,
    total: cost.lines.filter((l) => g.categories.includes(l.category) && !l.isHeldFunds).reduce((s, l) => s + l.amountNgn, 0),
  })).filter((g) => g.total > 0);
  const tasks = standardTasks(p).slice(0, 4);
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card>
        <CardContent className="p-5">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent-600">Requirements breakdown</p>
          <p className="font-display mt-2 text-lg font-semibold text-navy-950">{p.name}</p>
          <p className="text-xs text-muted">{LEVEL_LABEL[a.level]} · preliminary check</p>
          <ul className="mt-3 space-y-1.5">
            {a.checks.slice(0, 5).map((c) => (
              <li key={c.factor} className="flex gap-2 text-sm">
                <OutcomeIcon outcome={c.outcome} /> <span>{c.factor}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs font-medium text-navy-700">Priority next steps</p>
          <ol className="mt-1 list-inside list-decimal space-y-0.5 text-xs text-navy-800">
            {actions.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ol>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-5">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent-600">Itemised relocation costs</p>
          <ul className="mt-3 space-y-2 text-sm">
            {groups.map((g) => (
              <li key={g.id} className="flex justify-between gap-3">
                <span className="text-muted">{g.title}</span>
                <span className="font-mono tabular-nums text-navy-950">{formatNaira(g.total)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 space-y-1.5 border-t pt-2.5 text-sm">
            <p className="flex justify-between gap-3 text-navy-900">
              <span>Money you spend (subtotal)</span>
              <span className="font-mono tabular-nums">{formatNaira(t.spend)}</span>
            </p>
            {t.held > 0 && (
              <p className="flex justify-between gap-3 text-muted">
                <span>Proof of funds (held in your account)</span>
                <span className="font-mono tabular-nums">{formatNaira(t.held)}</span>
              </p>
            )}
            <p className="flex justify-between gap-3 border-t pt-2 font-semibold text-navy-950">
              <span>Total access needed</span>
              <span className="font-mono tabular-nums">{formatNaira(t.grand)}</span>
            </p>
          </div>
          {gap.hasBudget && !gap.coversGrandTotal && (
            <p className="mt-2 rounded-lg bg-warn-50 px-2.5 py-1.5 text-xs text-warn-800">
              Estimated shortfall vs ₦6,000,000 budget: <strong className="font-mono">{formatNaira(gap.shortfallGrandNgn)}</strong>
            </p>
          )}
          <p className="mt-1.5 text-xs text-muted">Includes a monthly savings target based on your move timeline.</p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-5">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent-600">Personalised roadmap</p>
          <ol className="mt-3 space-y-2 text-sm">
            {tasks.map((x, i) => (
              <li key={x.id} className="flex gap-2">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-surface font-mono text-xs text-navy-900">
                  {i + 1}
                </span>{" "}
                {x.title}
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-muted">Includes target dates, document checklist and official links across all 5 countries.</p>
        </CardContent>
      </Card>
    </div>
  );
}

export const metadata: Metadata = { title: "Pricing" };

const freeFeatures = [
  "Basic summary of your migration profile",
  "Countries worth exploring from Canada, the UK, Australia, New Zealand and Germany",
  "Initial visa pathway suggestions matched to your background",
  "Broad eligibility indication",
  "General relocation cost range in naira",
  "Basic recommended next steps and saved link by email",
];

export default function PricingPage() {
  const fullReport = products.bundle;
  return (
    <>
      <PageHeader
        eyebrow="Simple pricing"
        eyebrowAccent="cost"
        title="Start free. Unlock the full report for ₦3,000 once."
        description="JapaPlan has only two options. Get your Free Migration Report at ₦0, and pay ₦3,000 once (or $2.50 in USDC/USDT) only if you want the complete 5-country analysis, checklist, roadmap and PDF."
      />
      <Section className="space-y-12">
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Free Report */}
          <div className="flex flex-col rounded-2xl border bg-white p-6 shadow-[var(--shadow-card)] sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="outline">Option 1 · Starting point</Badge>
              <span className="font-mono text-xs text-muted">No card needed</span>
            </div>
            <h2 className="font-display mt-4 text-2xl font-semibold text-navy-950">Free Migration Report</h2>
            <p className="font-display mt-2 text-4xl font-semibold text-navy-950">₦0</p>
            <p className="mt-2 text-sm text-muted">
              Understand your starting point based on your assessment answers, with no payment required.
            </p>
            <ul className="mt-6 flex-1 space-y-3 border-t pt-6">
              {freeFeatures.map((f) => (
                <li key={f} className="flex gap-2.5 text-sm text-navy-800">
                  <Check className="mt-0.5 size-4 shrink-0 text-brand-600" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <Button asChild variant="outline" size="lg" className="mt-7 w-full">
              <Link href="/eligibility">
                Get my free report <ArrowRight />
              </Link>
            </Button>
          </div>

          {/* Full Migration Report */}
          <div className="flex flex-col rounded-2xl bg-navy-950 p-6 text-white shadow-[var(--shadow-elevated)] sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-600/25 px-3 py-1 text-xs font-medium text-brand-100">
                Option 2 · Only paid product
              </span>
              <Lock className="size-4 text-accent-200" />
            </div>
            <h2 className="font-display mt-4 text-2xl font-semibold text-white">{fullReport.name}</h2>
            <div className="mt-2 flex flex-wrap items-baseline gap-2">
              <p className="font-display text-4xl font-semibold text-white">{formatNaira(fullReport.priceNgn)}</p>
              <span className="text-xs text-white/75">or $2.50 USDC/USDT · one-time payment</span>
            </div>
            <p className="mt-2 text-sm text-white/75">
              No subscriptions. Everything you need to prepare across Canada, the UK, Australia, New Zealand and Germany in one report and downloadable PDF.
            </p>
            <ul className="mt-6 flex-1 space-y-3 border-t border-white/10 pt-6">
              {fullReport.includes.map((f) => (
                <li key={f} className="flex gap-2.5 text-sm text-white/90">
                  <Check className="mt-0.5 size-4 shrink-0 text-accent-200" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <div className="mt-7">
              <PurchaseButton productId="bundle" variant="accent" size="lg" className="w-full">
                Unlock my full report for ₦3,000
              </PurchaseButton>
            </div>
            <p className="mt-3 text-center text-xs text-white/65">
              Bought an earlier individual report before this update? Your earlier verified purchase still works and counts as credit toward the ₦3,000 Full Migration Report.
            </p>
          </div>
        </div>

        <div>
          <SectionEyebrow tone="brand" accent="document">Sample preview</SectionEyebrow>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-navy-950">
              Inside the Full Migration Report
            </h2>
            <Badge variant="outline">Example profile</Badge>
          </div>
          <p className="mt-1.5 max-w-2xl text-sm text-muted">
            Example for a 29-year-old nurse with 4 years of experience, no English test yet and a ₦6,000,000 budget. Your report is built from your own answers.
          </p>
          <div className="mt-5">
            <SamplePreview />
          </div>
          <p className="mt-3 text-xs text-muted">
            JapaPlan reports provide planning information and preliminary checks only. They never guarantee visa approval.
          </p>
        </div>

        <div className="grid gap-4 rounded-2xl border bg-surface p-6 text-sm text-navy-800 md:grid-cols-3">
          <div>
            <p className="flex items-center gap-1.5 font-semibold text-navy-950">
              <ShieldCheck className="size-4 text-brand-700" /> Flexible, transparent checkout
            </p>
            <p className="mt-1 text-muted">
              Pay ₦3,000 with Paystack (no extra fee), pay with Bachs (₦3,000 plus Bachs&apos;s published 1.5% bank transfer or 2% card fee shown before payment), or pay $2.50 in USDC/USDT on Ethereum, Solana, Base or BNB Chain.
            </p>
          </div>
          <div>
            <p className="font-semibold text-navy-950">Verified on our server</p>
            <p className="mt-1 text-muted">
              Every payment is verified server-side before unlocking. Updating your answers and regenerating a report you own is always free.{" "}
              <Link href="/refund-policy" className="font-medium text-brand-700 hover:underline">
                Read refund policy
              </Link>
              .
            </p>
          </div>
          <div>
            <p className="font-semibold text-navy-950">Access on any device</p>
            <p className="mt-1 text-muted">
              Use the saved report link from your email, or enter your payment reference (<span className="font-mono">jp-ps-</span>, <span className="font-mono">chk_</span> or <span className="font-mono">jp-cry-</span>) on{" "}
              <Link href="/settings" className="font-medium text-brand-700 hover:underline">
                Data &amp; purchases
              </Link>
              .
            </p>
          </div>
        </div>
      </Section>
    </>
  );
}
