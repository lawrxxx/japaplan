import type { Metadata } from "next";
import Link from "next/link";
import { Mail } from "lucide-react";
import { PageHeader, Section } from "@/components/site/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Contact" };

export default function ContactPage() {
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <>
      <PageHeader title="Contact" description="Questions about a payment, your data or something that looks wrong? We'd like to hear from you." />
      <Section className="grid max-w-4xl gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Email support</CardTitle>
            <CardDescription>Include your payment reference for payment questions. Never send passport scans or passwords.</CardDescription>
          </CardHeader>
          <CardContent>
            {email ? (
              <Button asChild>
                <a href={`mailto:${email}`}>
                  <Mail /> {email}
                </a>
              </Button>
            ) : (
              <p className="text-sm text-muted">A support email has not been configured for this deployment yet.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Payment issue?</CardTitle>
            <CardDescription>Most payment issues can be fixed instantly by verifying your reference.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link href="/settings">Restore purchases</Link>
            </Button>
          </CardContent>
        </Card>
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Spotted outdated information?</CardTitle>
            <CardDescription>
              Immigration rules change often. If a fee or requirement differs from the official website, the official website is always the right one. Please let us know so we can update it.
            </CardDescription>
          </CardHeader>
        </Card>
      </Section>
    </>
  );
}
