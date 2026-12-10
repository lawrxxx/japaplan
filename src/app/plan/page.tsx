import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/site/page-header";
import { PlanView } from "./plan-view";

export const metadata: Metadata = { title: "Your plan" };

export default function PlanPage() {
  return (
    <>
      <PageHeader eyebrow="Your plan" eyebrowAccent="roadmap" eyebrowTone="brand" title="Personalised plan preview" description="See where you stand for your chosen pathway, then unlock the full report when you're ready." />
      <Section>
        <PlanView />
      </Section>
    </>
  );
}
