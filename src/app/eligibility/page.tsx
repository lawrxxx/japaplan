import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/site/page-header";
import { EligibilityForm } from "./eligibility-form";

export const metadata: Metadata = { title: "Get your free migration report" };

export default function EligibilityPage() {
  return (
    <>
      <PageHeader
        eyebrow="Free migration report"
        eyebrowAccent="eligibility"
        eyebrowTone="brand"
        title="See which countries and visa options may suit you"
        description="Answer a few short questions in plain English. We will build your free migration report and email you a saved link so you can return to it any time."
      />
      <Section>
        <Suspense fallback={<div className="mx-auto h-96 max-w-2xl animate-pulse rounded-2xl bg-surface" />}>
          <EligibilityForm />
        </Suspense>
      </Section>
    </>
  );
}
