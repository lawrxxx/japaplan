import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/site/page-header";
import { EligibilityForm } from "./eligibility-form";

export const metadata: Metadata = { title: "Eligibility checker" };

export default function EligibilityPage() {
  return (
    <>
      <PageHeader
        eyebrow="Free eligibility checker"
        title="Which pathways fit you?"
        description="Answer four short steps. Your answers are saved on this device so you can come back and edit them any time."
      />
      <Section>
        <Suspense fallback={<div className="mx-auto h-96 max-w-2xl animate-pulse rounded-2xl bg-surface" />}>
          <EligibilityForm />
        </Suspense>
      </Section>
    </>
  );
}
