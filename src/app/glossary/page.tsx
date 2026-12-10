import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/site/page-header";
import { GlossaryList } from "./glossary-list";

export const metadata: Metadata = {
  title: "Immigration terms explained",
  description: "Plain-language explanations of Express Entry, proof of funds, credential assessments, sponsorship and other terms used in Canada, UK and Australia visa guidance.",
};

export default function GlossaryPage() {
  return (
    <>
      <PageHeader
        eyebrow="Glossary"
        eyebrowAccent="dot"
        eyebrowTone="brand"
        title="Immigration terms, in plain English"
        description="Official guidance uses a lot of jargon. Here is what the common terms mean. These are general explanations, not legal definitions."
      />
      <Section className="max-w-3xl">
        <GlossaryList />
      </Section>
    </>
  );
}
