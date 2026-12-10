import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/site/page-header";
import { ReportsList } from "./reports-list";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsPage() {
  return (
    <>
      <PageHeader eyebrow="Reports" eyebrowAccent="document" title="Your reports" description="Reports you've generated are saved on this device. Download them as PDF to keep a copy anywhere." />
      <Section>
        <ReportsList />
      </Section>
    </>
  );
}
