import type { Metadata } from "next";
import Link from "next/link";
import { Clock, Mail, RotateCcw, ShieldCheck } from "lucide-react";
import { PageHeader, Section } from "@/components/site/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ContactForm } from "./contact-form";
import { SITE_BRAND, publicSupportEmail } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Contact & support",
  description: "Reach JapaPlan support for payment questions, report links, refunds, privacy requests or immigration data updates.",
};

export default function ContactPage() {
  const email = publicSupportEmail();
  return (
    <>
      <PageHeader
        eyebrow="Customer support"
        eyebrowAccent="dot"
        title="Contact JapaPlan support"
        description="Need help with a payment, a saved report link, a refund check or an outdated visa figure? Send us a message below."
      />
      <Section className="grid max-w-5xl gap-6 lg:grid-cols-[1.35fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Send a support message</CardTitle>
            <CardDescription>
              Include your payment reference (Paystack <span className="font-mono">jp-ps-...</span>, Bachs <span className="font-mono">chk_...</span> or Crypto <span className="font-mono">jp-cry-...</span>) for payment or refund questions. Never share passwords, card numbers or passport scans.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ContactForm />
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="size-4 text-brand-700" /> Response times
              </CardTitle>
              <CardDescription>{SITE_BRAND.supportResponseWindow}</CardDescription>
            </CardHeader>
            {email && (
              <CardContent className="pt-0">
                <Button asChild variant="outline" size="sm">
                  <a href={`mailto:${email}`}>
                    <Mail /> {email}
                  </a>
                </Button>
              </CardContent>
            )}
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <RotateCcw className="size-4 text-brand-700" /> Paid already? Restore access instantly
              </CardTitle>
              <CardDescription>
                Most payment unlock issues can be resolved right away by verifying your Paystack, Bachs or Crypto payment reference on our server.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2 pt-0">
              <Button asChild variant="outline" size="sm">
                <Link href="/settings">Restore purchases</Link>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link href="/refund-policy">Read refund policy</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-4 text-brand-700" /> Spotted outdated visa rules?
              </CardTitle>
              <CardDescription>
                Immigration rules and fees change regularly. If a fee or requirement differs from the official government website, the official website always takes priority. Tell us using the form so we can review and update it.
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </Section>
    </>
  );
}
