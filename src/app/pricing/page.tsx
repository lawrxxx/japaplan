import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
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

/** A made-up profile, used only to show what a report looks like. */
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
  const groups = COST_GROUPS.map((g) => ({ ...g, total: lines.filter((l) => g.categories.includes(l.category) && !l.isHeldFunds).reduce((s, l) => s + l.amountNgn, 0) })).filter((g) => g.total > 0);
  const tasks = standardTasks(p).slice(0, 4);
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="rounded-2xl border bg-white p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">From the eligibility report</p>
        <p className="mt-2 font-medium">{p.name}</p>
        <p className="text-xs text-muted">{LEVEL_LABEL[a.level]} · preliminary</p>
        <ul className="mt-3 space-y-1.5">
          {a.checks.slice(0, 5).map((c) => (
            <li key={c.factor} className="flex gap-2 text-sm"><OutcomeIcon outcome={c.outcome} /> <span>{c.factor}</span></li>
          ))}
        </ul>
        <p className="mt-3 text-xs font-medium text-navy-700">What to do next</p>
        <ol className="mt-1 list-inside list-decimal space-y-0.5 text-xs text-navy-800">
          {actions.map((x) => <li key={x}>{x}</li>)}
        </ol>
      </div>
      <div className="rounded-2xl border bg-white p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">From the budget report</p>
        <ul className="mt-2 space-y-1.5 text-sm">
          {groups.map((g) => (
            <li key={g.id} className="flex justify-between gap-3"><span className="text-muted">{g.title}</span><span className="tabular-nums">{formatNaira(g.total)}</span></li>
          ))}
        </ul>
        <p className="mt-3 flex justify-between border-t pt-2 text-sm font-medium"><span>Estimated total</span><span className="tabular-nums">{formatNaira(t.grand)}</span></p>
        <p className="mt-1 text-xs text-muted">Plus a monthly savings target to reach it by your move date.</p>
      </div>
      <div className="rounded-2xl border bg-white p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">From the personalised roadmap</p>
        <ol className="mt-2 space-y-2 text-sm">
          {tasks.map((x, i) => (
            <li key={x.id} className="flex gap-2"><span className="grid size-5 shrink-0 place-items-center rounded-full bg-surface-2 text-[11px]">{i + 1}</span> {x.title}</li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-muted">Each stage gets target dates, and extra tasks are added for your gaps.</p>
      </div>
    </div>
  );
}

export const metadata: Metadata = { title: "Pricing" };

const free = [
  "Browse supported countries",
  "Explore immigration pathways",
  "Basic eligibility checker",
  "Basic cost calculator",
  "General document checklists",
  "Compare two destinations",
  "Save basic migration progress on this device",
];

export default function PricingPage() {
  const individual = [products.eligibility_report, products.roadmap, products.budget_report];
  return (
    <>
      <PageHeader eyebrow="Pricing" title="Pay once. Only for what you need." description="Every planning tool is free. Premium reports are one-time payments in naira — no subscriptions, and you're never charged twice for the same report." />
      <Section className="space-y-10">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Free</CardTitle>
              <p className="text-3xl font-semibold">₦0</p>
              <CardDescription>Everything you need to explore and start planning.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <ul className="space-y-2.5">
                {free.map((f) => (
                  <li key={f} className="flex gap-2 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-brand-600" /> {f}</li>
                ))}
              </ul>
              <Button asChild variant="outline" className="w-full">
                <Link href="/eligibility">Start planning free</Link>
              </Button>
            </CardContent>
          </Card>
          <Card className="border-2 border-navy-950 shadow-[var(--shadow-raised)]">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">{products.bundle.name}</CardTitle>
                <Badge variant="brand">All three in one</Badge>
              </div>
              <p className="text-3xl font-semibold">{formatNaira(products.bundle.priceNgn)}</p>
              <CardDescription>
                The same total as buying the three reports separately ({formatNaira(products.eligibility_report.priceNgn)} + {formatNaira(products.budget_report.priceNgn)} + {formatNaira(products.roadmap.priceNgn)}), in one payment, with everything combined in one PDF.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <ul className="space-y-2.5">
                {products.bundle.includes.map((f) => (
                  <li key={f} className="flex gap-2 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-brand-600" /> {f}</li>
                ))}
              </ul>
              <PurchaseButton productId="bundle" variant="brand" size="lg" className="w-full" />
              <p className="text-center text-xs text-muted">Already bought an individual report? Its price is credited towards the bundle.</p>
            </CardContent>
          </Card>
        </div>

        <div>
          <h2 className="text-xl font-semibold tracking-tight">Individual tools</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {individual.map((p) => (
              <Card key={p.id} className="flex flex-col">
                <CardHeader>
                  <CardTitle>{p.name}</CardTitle>
                  <p className="text-2xl font-semibold">{formatNaira(p.priceNgn)}</p>
                  <CardDescription>{p.description}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col">
                  <ul className="space-y-2">
                    {p.includes.map((f) => (
                      <li key={f} className="flex gap-2 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-brand-600" /> {f}</li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-5">
                    <PurchaseButton productId={p.id} variant="outline" className="w-full" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight">What a report looks like</h2>
            <Badge variant="warn">Sample — made-up profile</Badge>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Below is real JapaPlan output for an imaginary 29-year-old nurse with 4 years&apos; experience, no English test yet and a ₦6m budget. Your report uses your own answers. Figures are estimates and immigration data still requires verification.
          </p>
          <div className="mt-4">
            <SamplePreview />
          </div>
          <p className="mt-3 text-xs text-muted">Reports never guarantee a visa. They help you plan and point you to the official sources.</p>
        </div>

        <div className="grid gap-4 rounded-2xl border bg-surface p-6 text-sm text-navy-800 md:grid-cols-3">
          <div>
            <p className="font-medium">Verified, secure payments</p>
            <p className="mt-1 text-muted">Bachs processes your payment, by bank transfer or card. You pay its processing fee, shown with the total before you pay. We confirm every payment with Bachs on our server before unlocking anything.</p>
          </div>
          <div>
            <p className="font-medium">Never charged twice</p>
            <p className="mt-1 text-muted">If you already own a report, we&apos;ll tell you instead of taking payment. Regenerating a report is always free.</p>
          </div>
          <div>
            <p className="font-medium">Restore on any device</p>
            <p className="mt-1 text-muted">Enter the payment ID from your confirmation page on the <Link href="/settings" className="text-brand-700 hover:underline">Data &amp; purchases</Link> page.</p>
          </div>
        </div>
      </Section>
    </>
  );
}
