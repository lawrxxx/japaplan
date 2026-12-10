import type { Metadata } from "next";
import Link from "next/link";
import { Check, ShieldCheck } from "lucide-react";
import { PageHeader, Section } from "@/components/site/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PurchaseButton } from "@/components/premium/purchase-dialog";
import { products } from "@/data/products";
import { formatNaira } from "@/lib/utils";
import { emptyProfile } from "@/lib/storage/schema";
import { assessPathway, LEVEL_LABEL } from "@/lib/eligibility";
import { actionsFor } from "@/lib/next-actions";
import { getPathway } from "@/data/pathways";
import { buildCostLines, COST_GROUPS, defaultCalculatorState, totals } from "@/lib/costs";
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
  const lines = buildCostLines(p, defaultCalculatorState(p, 1));
  const t = totals(lines);
  const groups = COST_GROUPS.map((g) => ({
    ...g,
    total: lines.filter((l) => g.categories.includes(l.category) && !l.isHeldFunds).reduce((s, l) => s + l.amountNgn, 0),
  })).filter((g) => g.total > 0);
  const tasks = standardTasks(p).slice(0, 4);
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="rounded-2xl border bg-white p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Requirements breakdown</p>
        <p className="mt-2 font-medium">{p.name}</p>
        <p className="text-xs text-muted">{LEVEL_LABEL[a.level]} · preliminary check</p>
        <ul className="mt-3 space-y-1.5">
          {a.checks.slice(0, 5).map((c) => (
            <li key={c.factor} className="flex gap-2 text-sm"><OutcomeIcon outcome={c.outcome} /> <span>{c.factor}</span></li>
          ))}
        </ul>
        <p className="mt-3 text-xs font-medium text-navy-700">Next steps</p>
        <ol className="mt-1 list-inside list-decimal space-y-0.5 text-xs text-navy-800">
          {actions.map((x) => <li key={x}>{x}</li>)}
        </ol>
      </div>
      <div className="rounded-2xl border bg-white p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Estimated relocation costs</p>
        <ul className="mt-2 space-y-1.5 text-sm">
          {groups.map((g) => (
            <li key={g.id} className="flex justify-between gap-3"><span className="text-muted">{g.title}</span><span className="tabular-nums">{formatNaira(g.total)}</span></li>
          ))}
        </ul>
        <p className="mt-3 flex justify-between border-t pt-2 text-sm font-medium"><span>Estimated total</span><span className="tabular-nums">{formatNaira(t.grand)}</span></p>
        <p className="mt-1 text-xs text-muted">Plus a monthly savings target based on your move timeline.</p>
      </div>
      <div className="rounded-2xl border bg-white p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Personalised migration plan</p>
        <ol className="mt-2 space-y-2 text-sm">
          {tasks.map((x, i) => (
            <li key={x.id} className="flex gap-2"><span className="grid size-5 shrink-0 place-items-center rounded-full bg-surface-2 text-[11px]">{i + 1}</span> {x.title}</li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-muted">Includes target dates, document checklist and official links across all 5 countries.</p>
      </div>
    </div>
  );
}

export const metadata: Metadata = { title: "Pricing" };

const freeFeatures = [
  "Basic summary of your migration profile",
  "Potentially suitable countries across Canada, UK, Australia, New Zealand and Germany",
  "General overview of possible visa options",
  "Basic eligibility insights",
  "Broad relocation cost estimate in naira",
  "General document checklist and recommended next steps",
  "Saved report link emailed to you so you can return later",
];

export default function PricingPage() {
  const fullReport = products.bundle;
  return (
    <>
      <PageHeader
        eyebrow="Simple pricing"
        title="Start free. Unlock the full report for ₦3,000 once."
        description="JapaPlan has only two options. Get your Free Migration Report at ₦0, and only pay ₦3,000 once if you want the complete personalised report and PDF."
      />
      <Section className="space-y-10">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <Badge variant="outline" className="w-fit">Option 1</Badge>
              <CardTitle className="mt-2 text-xl">Free Migration Report</CardTitle>
              <p className="text-3xl font-semibold">₦0</p>
              <CardDescription>A genuinely useful overview based on your answers, with no payment needed.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <ul className="space-y-2.5">
                {freeFeatures.map((f) => (
                  <li key={f} className="flex gap-2 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-brand-600" /> {f}</li>
                ))}
              </ul>
              <Button asChild variant="outline" size="lg" className="w-full">
                <Link href="/eligibility">Get my free migration report</Link>
              </Button>
            </CardContent>
          </Card>
          <Card className="border-2 border-navy-950 shadow-[var(--shadow-raised)]">
            <CardHeader>
              <div className="flex items-center justify-between">
                <Badge variant="brand">Option 2 · Only paid product</Badge>
              </div>
              <CardTitle className="mt-2 text-xl">{fullReport.name}</CardTitle>
              <p className="text-3xl font-semibold">{formatNaira(fullReport.priceNgn)}</p>
              <CardDescription>
                One-time payment. No subscriptions. Everything you need to plan across Canada, the UK, Australia, New Zealand and Germany in one report and PDF.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <ul className="space-y-2.5">
                {fullReport.includes.map((f) => (
                  <li key={f} className="flex gap-2 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-brand-600" /> {f}</li>
                ))}
              </ul>
              <PurchaseButton productId="bundle" variant="brand" size="lg" className="w-full">
                Get my full report for ₦3,000
              </PurchaseButton>
              <p className="text-center text-xs text-muted">
                Bought an earlier individual report before this update? Your earlier purchase still works and counts as credit toward the ₦3,000 Full Migration Report.
              </p>
            </CardContent>
          </Card>
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight">Inside the Full Migration Report</h2>
            <Badge variant="outline">Sample profile</Badge>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Below is an example for a 29-year-old nurse with 4 years of experience, no English test yet and a ₦6m budget. Your report is built from your own answers.
          </p>
          <div className="mt-4">
            <SamplePreview />
          </div>
          <p className="mt-3 text-xs text-muted">
            JapaPlan reports provide planning information and preliminary checks only. They never guarantee visa approval.
          </p>
        </div>

        <div className="grid gap-4 rounded-2xl border bg-surface p-6 text-sm text-navy-800 md:grid-cols-3">
          <div>
            <p className="flex items-center gap-1.5 font-medium"><ShieldCheck className="size-4 text-brand-600" /> Secure Bachs checkout</p>
            <p className="mt-1 text-muted">Pay once in naira by bank transfer or card. The Bachs processing fee and exact total are shown clearly before you pay.</p>
          </div>
          <div>
            <p className="font-medium">Never charged twice</p>
            <p className="mt-1 text-muted">Every payment is checked with Bachs on our server before unlocking. Updating your answers and regenerating your report is always free.</p>
          </div>
          <div>
            <p className="font-medium">Access on any device</p>
            <p className="mt-1 text-muted">Use the report link from your email, or enter your payment ID (<span className="font-mono">chk_...</span>) on <Link href="/settings" className="text-brand-700 hover:underline">Data &amp; purchases</Link>.</p>
          </div>
        </div>
      </Section>
    </>
  );
}
