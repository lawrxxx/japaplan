import type { Metadata } from "next";
import { Section } from "@/components/site/page-header";
import { ReportPage } from "./report-page";

export const metadata: Metadata = { title: "Report", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Section className="max-w-4xl">
      <ReportPage id={id} />
    </Section>
  );
}
