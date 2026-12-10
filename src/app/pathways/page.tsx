import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader, Section } from "@/components/site/page-header";
import { Button } from "@/components/ui/button";
import { PathwaysExplorer } from "./pathways-explorer";

export const metadata: Metadata = {
  title: "Explore migration pathways",
  description:
    "Browse work visas, permanent residence routes, study permits, healthcare pathways and options without a job offer across Canada, the UK, Australia, New Zealand and Germany.",
};

export default function PathwaysPage() {
  return (
    <>
      <PageHeader
        eyebrow="Migration pathways"
        eyebrowAccent="pathway"
        eyebrowTone="brand"
        title="Find visa routes based on your goal"
        description="Explore official work, study, healthcare and permanent residence pathways across all five countries. Filter by what you want to achieve, then check requirements, costs and your personal fit."
      >
        <div className="flex flex-wrap gap-2.5">
          <Button asChild variant="brand">
            <Link href="/eligibility">
              Get my free report <ArrowRight />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/guides">Read migration guides</Link>
          </Button>
        </div>
      </PageHeader>
      <Section>
        <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-surface" />}>
          <PathwaysExplorer />
        </Suspense>
      </Section>
    </>
  );
}
