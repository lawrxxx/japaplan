import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowRight, Check } from "lucide-react";
import { countries, getCountry } from "@/data/countries";
import { pathwaysFor } from "@/data/pathways";
import { PageHeader, Section } from "@/components/site/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InfoStatusBadge, SourceList, VerificationNote } from "@/components/site/info-status";
import { formatMoney } from "@/lib/utils";
import { RCIP_PATHWAY_SLUG } from "@/data/rcip";

export function generateStaticParams() {
  return countries.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return { title: getCountry(slug)?.name ?? "Country" };
}

const CATEGORY_LABEL = { study: "Study", work: "Work", "skilled-pr": "Permanent residence", healthcare: "Healthcare" } as const;

export default async function CountryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const country = getCountry(slug);
  if (!country) notFound();
  const list = pathwaysFor(country.slug);

  return (
    <>
      <PageHeader eyebrow="Destination" title={country.name} description={country.overview}>
        <div className="flex flex-wrap items-center gap-3">
          <InfoStatusBadge status={country.status} verifiedOn={country.verifiedOn} />
          <VerificationNote status={country.status} verifiedOn={country.verifiedOn} />
        </div>
      </PageHeader>
      <Section className="grid gap-8 lg:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          {country.slug === "canada" && (
            <Card className="border-brand-600 bg-brand-50/40">
              <CardHeader>
                <Badge variant="brand" className="w-fit">New pathway</Badge>
                <CardTitle className="mt-2 text-lg">Build your future in rural Canada</CardTitle>
                <CardDescription>The Rural Community Immigration Program offers permanent residence to skilled workers who take a job with an approved employer in a participating smaller community.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 sm:flex-row">
                <Button asChild>
                  <Link href={`/countries/canada/${RCIP_PATHWAY_SLUG}`}>Explore the program <ArrowRight /></Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href={`/eligibility?country=canada&pathway=${RCIP_PATHWAY_SLUG}`}>Check my eligibility</Link>
                </Button>
              </CardContent>
            </Card>
          )}
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Key things to know</h2>
            <ul className="mt-4 space-y-2.5">
              {country.highlights.map((h) => (
                <li key={h} className="flex gap-2.5 text-[15px] text-navy-800">
                  <Check className="mt-0.5 size-4 shrink-0 text-brand-600" /> {h}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Pathways</h2>
            <div className="mt-4 grid gap-4">
              {list.map((p) => (
                <Card key={p.slug}>
                  <CardHeader>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">{CATEGORY_LABEL[p.category]}</Badge>
                      <InfoStatusBadge status={p.status} verifiedOn={p.verifiedOn} />
                    </div>
                    <CardTitle className="mt-2 text-lg">{p.name}</CardTitle>
                    {p.rules.assessment === "rcip" && (
                      <p className="text-sm font-medium text-brand-700">New: permanent program announced November 2026 — includes a community directory and its own roadmap.</p>
                    )}
                    <CardDescription className="leading-relaxed">{p.summary}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-muted">Basic eligibility</p>
                      <ul className="mt-2 space-y-1.5">
                        {p.eligibility.slice(0, p.rules.assessment === "rcip" ? 6 : 4).map((e) => (
                          <li key={e} className="flex gap-2 text-sm text-navy-800">
                            <span className="mt-2 size-1 shrink-0 rounded-full bg-navy-500" /> {e}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-muted">Official application fees</p>
                      <ul className="mt-2 space-y-1">
                        {p.fees.map((f) => (
                          <li key={f.id} className="flex justify-between gap-4 text-sm">
                            <span className="text-navy-800">{f.label}</span>
                            <span className="whitespace-nowrap font-medium">
                              {f.amountUnverified ? <span className="font-normal text-warn-700">Amount not yet verified</span> : formatMoney(f.amount, f.currency)}
                              {f.per ? <span className="font-normal text-muted"> {f.per}</span> : null}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <Button asChild variant="outline" className="w-full sm:w-auto">
                      <Link href={`/countries/${country.slug}/${p.slug}`}>
                        {p.rules.assessment === "rcip" ? "Explore the program and communities" : "View full pathway"} <ArrowRight />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Official sources</CardTitle>
            </CardHeader>
            <CardContent>
              <SourceList sources={country.sources} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Is {country.name} right for you?</CardTitle>
              <CardDescription>Answer a few questions to see which pathways fit your profile.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild className="w-full">
                <Link href={`/eligibility?country=${country.slug}`}>Check my eligibility</Link>
              </Button>
            </CardContent>
          </Card>
        </aside>
      </Section>
    </>
  );
}
