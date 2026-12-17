import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/site/page-header";
import { ReportTokenView } from "./report-token-view";

export const metadata: Metadata = { title: "Your migration report" };

export default async function SavedReportPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <>
      <PageHeader
        eyebrow="Saved migration report"
        eyebrowAccent="document"
        title="Your JapaPlan migration report"
        description="Bookmark this page or use the link emailed to you so you can return to your report on any device."
      />
      <Section>
        <ReportTokenView token={token} />
      </Section>
    </>
  );
}
