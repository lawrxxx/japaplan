import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/site/page-header";
import { SettingsView } from "./settings-view";

export const metadata: Metadata = { title: "Data & purchases" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader eyebrow="Settings" eyebrowAccent="none" title="Data & purchases" description="Restore purchases, back up your plan, or reset everything stored on this device." />
      <Section className="max-w-4xl">
        <SettingsView />
      </Section>
    </>
  );
}
