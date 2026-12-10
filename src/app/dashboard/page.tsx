import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/site/page-header";
import { DashboardView } from "./dashboard-view";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <>
      <PageHeader eyebrow="Dashboard" title="Your relocation plan at a glance" />
      <Section>
        <DashboardView />
      </Section>
    </>
  );
}
