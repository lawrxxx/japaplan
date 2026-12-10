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
                <Badge variant="brand">Best value</Badge>
              </div>
              <p className="text-3xl font-semibold">{formatNaira(products.bundle.priceNgn)}</p>
              <CardDescription>One payment. No subscriptions.</CardDescription>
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

        <div className="grid gap-4 rounded-2xl border bg-surface p-6 text-sm text-navy-800 md:grid-cols-3">
          <div>
            <p className="font-medium">Verified, secure payments</p>
            <p className="mt-1 text-muted">Paystack processes your payment. We confirm every transaction with Paystack on our server before unlocking anything.</p>
          </div>
          <div>
            <p className="font-medium">Never charged twice</p>
            <p className="mt-1 text-muted">If you already own a report, we&apos;ll tell you instead of taking payment. Regenerating a report is always free.</p>
          </div>
          <div>
            <p className="font-medium">Restore on any device</p>
            <p className="mt-1 text-muted">Enter the payment reference from your Paystack receipt on the <Link href="/settings" className="text-brand-700 hover:underline">Data &amp; purchases</Link> page.</p>
          </div>
        </div>
      </Section>
    </>
  );
}
