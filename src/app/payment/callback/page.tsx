import { Suspense } from "react";
import type { Metadata } from "next";
import { Section } from "@/components/site/page-header";
import { CallbackView } from "./callback-view";

export const metadata: Metadata = { title: "Payment", robots: { index: false } };

export default function CallbackPage() {
  return (
    <Section className="py-16">
      <Suspense fallback={null}>
        <CallbackView />
      </Suspense>
    </Section>
  );
}
