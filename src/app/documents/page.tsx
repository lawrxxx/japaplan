import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/site/page-header";
import { DocumentsView } from "./documents-view";

export const metadata: Metadata = { title: "Document tracker" };

export default function DocumentsPage() {
  return (
    <>
      <PageHeader eyebrow="Document tracker" eyebrowAccent="document" eyebrowTone="brand" title="Get your documents in order" description="A checklist for your chosen pathway. Mark each document as you prepare it." />
      <Section>
        <DocumentsView />
      </Section>
    </>
  );
}
