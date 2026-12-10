import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/site/page-header";
import { AdminView } from "./admin-view";

export const metadata: Metadata = {
  title: "Admin dashboard",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <>
      <PageHeader
        eyebrow="Protected admin area"
        eyebrowAccent="none"
        title="Leads, follow-ups and conversion analytics"
        description="View leads, filter by country or purchase status, track conversion metrics and run due follow-ups. Sign in required."
      />
      <Section>
        <AdminView />
      </Section>
    </>
  );
}
