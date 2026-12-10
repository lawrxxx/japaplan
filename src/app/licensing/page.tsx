import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { PageHeader, Section } from "@/components/site/page-header";
import { Button } from "@/components/ui/button";
import { Disclaimer } from "@/components/site/disclaimer";
import { LicensingExplorer } from "./licensing-explorer";

export const metadata: Metadata = {
  title: "Professional Recognition and Licensing Abroad",
  description:
    "Search and filter official regulators, exams and registration rules for medicine, dentistry, nursing, physiotherapy, pharmacy, lab science, radiography, engineering, teaching, accounting and law across Canada, the UK, Australia, New Zealand and Germany.",
};

const FOUR_PILLARS = [
  {
    title: "1. Immigration eligibility",
    body: "Whether your academic degree, work experience, language score and age meet the rules of a visa route. Assessed by the destination country's immigration department.",
  },
  {
    title: "2. Professional recognition",
    body: "Whether the destination country's regulator or assessment authority recognises your foreign degree, curriculum and training as meeting local standards.",
  },
  {
    title: "3. Professional registration",
    body: "Completing licensing exams, English or German clinical language tests, identity and Good Standing checks, and supervised practice where required.",
  },
  {
    title: "4. Permission to practise",
    body: "Holding an active local practising licence or registration. Receiving a visa does NOT automatically permit you to practise a regulated profession abroad.",
  },
];

export default function LicensingPage() {
  return (
    <>
      <PageHeader
        eyebrow="Professional recognition"
        eyebrowAccent="eligibility"
        eyebrowTone="brand"
        title="Professional licensing and qualification recognition abroad"
        description="A foreign degree or an active Nigerian licence does not automatically give you permission to practise in Canada, the UK, Australia, New Zealand or Germany. Filter by profession, destination or exam name."
      >
        <div className="flex flex-wrap gap-3">
          <Button asChild variant="brand">
            <Link href="/eligibility">
              Check your profile in the assessment <ArrowRight />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/guides/nigeria-document-and-visa-preparation">Nigeria preparation checklist</Link>
          </Button>
        </div>
      </PageHeader>

      <Section>
        <div className="mb-8 rounded-2xl border bg-white p-6 shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-700">
            <ShieldCheck className="size-4" /> Keep these four stages separate
          </div>
          <h2 className="font-display mt-2 text-2xl font-semibold text-navy-950">
            Why immigration approval and permission to practise are separate
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
            Many regulated professionals discover too late that getting a work or residence visa does not authorise them to work under a protected title such as Doctor, Dentist, Registered Nurse, Pharmacist, Physiotherapist, Teacher or Professional Engineer. Plan both tracks together.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FOUR_PILLARS.map((pillar) => (
              <div key={pillar.title} className="rounded-xl border bg-surface/50 p-4">
                <p className="text-sm font-semibold text-navy-950">{pillar.title}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-navy-800">{pillar.body}</p>
              </div>
            ))}
          </div>
        </div>

        <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-surface" aria-busy="true" />}>
          <LicensingExplorer />
        </Suspense>

        <div className="mt-8">
          <Disclaimer />
        </div>
      </Section>
    </>
  );
}
