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
        title="What will your move cost?"
        description="Official government fees, your own estimates and variable expenses — all in naira, and clearly separated. Adjust any assumption."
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
