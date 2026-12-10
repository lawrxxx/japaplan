import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/site/page-header";
import { CompareView } from "./compare-view";

export const metadata: Metadata = { title: "Compare destinations" };

export default function ComparePage() {
  return (
    <>
      <PageHeader eyebrow="Compare" eyebrowAccent="destinations" title="Compare two destinations" description="A quick side-by-side of the routes and official fees in JapaPlan." />
      <Section className="max-w-5xl">
        <CompareView />
      </Section>
    </>
  );
}
