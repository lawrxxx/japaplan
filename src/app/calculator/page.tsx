import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/site/page-header";
import { StorageNotice } from "@/components/site/storage-notice";
import { Calculator } from "./calculator";

export const metadata: Metadata = { title: "Cost calculator" };

export default function CalculatorPage() {
  return (
    <>
      <PageHeader
        eyebrow="Free cost calculator"
        eyebrowAccent="cost"
        title="How much might your move cost?"
        description="See official visa fees, tests, flights and living funds in naira across Canada, the UK, Australia, New Zealand and Germany. Adjust any number to match your own quotes."
      />
      <Section className="space-y-6">
        <StorageNotice />
        <Suspense fallback={<div className="h-[600px] animate-pulse rounded-2xl bg-surface" />}>
          <Calculator />
        </Suspense>
      </Section>
    </>
  );
}
