import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/site/page-header";
import { RoadmapView } from "./roadmap-view";

export const metadata: Metadata = { title: "Roadmap" };

export default function RoadmapPage() {
  return (
    <>
      <PageHeader eyebrow="Roadmap" title="Your migration roadmap" description="Seven stages from research to settling in. Tick tasks off as you go — your progress is saved on this device." />
      <Section>
        <RoadmapView />
      </Section>
    </>
  );
}
