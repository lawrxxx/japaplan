import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/site/page-header";
import { RoadmapView } from "./roadmap-view";

export const metadata: Metadata = { title: "Roadmap" };

export default function RoadmapPage() {
  return (
    <>
      <PageHeader eyebrow="Roadmap" eyebrowAccent="roadmap" eyebrowTone="brand" title="Your migration roadmap" description="Follow clear stages from research to settling in. Tick tasks off as you go and your progress saves automatically on this device." />
      <Section>
        <RoadmapView />
      </Section>
    </>
  );
}
