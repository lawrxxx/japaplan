import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, ShieldCheck } from "lucide-react";
import { PageHeader, Section } from "@/components/site/page-header";
import { Prose } from "@/components/site/prose";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SITE_BRAND, publicSupportEmail } from "@/lib/site-config";
import { pathways } from "@/data/pathways";
import { countries } from "@/data/countries";

export const metadata: Metadata = {
  title: "About JapaPlan",
  description: "Who operates JapaPlan, how our immigration planning guides are researched, and how to reach our support team.",
};

export default function AboutPage() {
  const email = publicSupportEmail();
  return (
    <>
      <PageHeader
        eyebrow="About JapaPlan"
        eyebrowAccent="dot"
        title="Plain-English migration planning built for clarity"
        description="JapaPlan helps people, especially applicants in Nigeria, understand international relocation options, real costs in naira and step-by-step preparation before spending money on visa applications."
      />
      <Section className="grid max-w-5xl gap-8 lg:grid-cols-[1fr_320px]">
        <Prose>
          <h2>What JapaPlan does</h2>
          <p>
            Researching how to move abroad often means jumping across dozens of government pages, outdated social media posts and unclear fee tables. JapaPlan brings together {pathways.length} migration pathways across {countries.length} destinations (Canada, the United Kingdom, Australia, New Zealand and Germany) with structured preliminary eligibility checks, naira cost planning and official source links.
          </p>

          <h2>Who operates JapaPlan</h2>
          <p>
            <strong>Operator:</strong> {SITE_BRAND.operatorName} ({SITE_BRAND.operatorLocation}).
            {SITE_BRAND.operatorRegistration ? ` Registration: ${SITE_BRAND.operatorRegistration}.` : ""}
          </p>
          <p>
            JapaPlan is an independent digital planning platform. We are <strong>not</strong> a government agency, embassy, visa processing centre, travel agency or licensed immigration law firm. We do not submit visa applications on your behalf, sell jobs or guarantee visa approvals.
          </p>

          <h2>How our information is sourced</h2>
          <p>
            Every country hub, pathway guide, fee note and licensing overview links directly to official government immigration websites and recognised professional regulators. Where a government fee varies by stream, province or family size, we label it clearly for confirmation on the official page instead of guessing or showing ₦0.
          </p>

          <h2>How JapaPlan is funded</h2>
          <p>
            Our country guides, pathway explorer, glossary, professional licensing directory, planning previews and Free Migration Report cost ₦0. Users who want a complete five-country personalised analysis, full itemised naira budget, tailored document checklist, dated preparation roadmap and downloadable PDF can buy the optional Full Migration Report for a one-time payment of ₦3,000 (or $2.50 in USDC/USDT). There are no subscriptions.
          </p>

          <h2>Policies and support</h2>
          <ul>
            <li>
              <Link href="/contact">Contact support</Link> for payment issues, report links, privacy requests or corrections ({SITE_BRAND.supportResponseWindow})
            </li>
            <li>
              <Link href="/refund-policy">Refund policy</Link> explaining duplicate payments, failed unlocks and review requests
            </li>
            <li>
              <Link href="/privacy">Privacy policy</Link> explaining what is stored on your device and on our server
            </li>
            <li>
              <Link href="/terms">Terms of service</Link> and <Link href="/disclaimer">Immigration disclaimer</Link>
            </li>
          </ul>
        </Prose>

        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-4 text-brand-700" /> Independent &amp; transparent
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted">
              <p>Always verify final visa rules, fees and processing times directly on the official government website before applying.</p>
              <p>{SITE_BRAND.supportResponseWindow}</p>
              {email && (
                <p>
                  Support email:{" "}
                  <a href={`mailto:${email}`} className="font-medium text-brand-700 underline">
                    {email}
                  </a>
                </p>
              )}
              <div className="flex flex-col gap-2 pt-1">
                <Button asChild variant="brand" size="sm">
                  <Link href="/contact">
                    Contact support <ArrowRight />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link href="/refund-policy">
                    <BookOpen /> Read refund policy
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </aside>
      </Section>
    </>
  );
}
