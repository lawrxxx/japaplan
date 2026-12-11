import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ExternalLink, Globe2, Languages, Wallet } from "lucide-react";
import { countries } from "@/data/countries";
import { pathwaysFor } from "@/data/pathways";
import { COUNTRY_MEDIA } from "@/data/country-media";
import { PageHeader, Section } from "@/components/site/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DestinationCard } from "@/components/site/destination-card";
import { SectionEyebrow } from "@/components/site/brand-visuals";
import { OfficialSourceNote } from "@/components/site/info-status";
import { formatMoney, formatNaira } from "@/lib/utils";
import { pathwayCostSummary } from "@/lib/costs";
import { EDUCATION_LABEL } from "@/lib/eligibility";

export const metadata: Metadata = { title: "Countries" };

export default function CountriesPage() {
  const canada = countries.find((c) => c.slug === "canada")!;
  const uk = countries.find((c) => c.slug === "united-kingdom")!;
  const australia = countries.find((c) => c.slug === "australia")!;
  const nz = countries.find((c) => c.slug === "new-zealand")!;
  const germany = countries.find((c) => c.slug === "germany")!;

  return (
    <>
      <PageHeader
        eyebrow="5 destination guides"
        eyebrowAccent="destinations"
        title="Where would you like to move?"
        description="Explore Canada, the United Kingdom, Australia, New Zealand and Germany. Compare real visa options, language expectations, government fees and living funds in naira."
      >
        <div className="flex flex-wrap gap-2.5">
          <Button asChild variant="brand">
            <Link href="/eligibility">
              Get my free report <ArrowRight />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/compare">Compare two countries</Link>
          </Button>
        </div>
      </PageHeader>

      {/* Editorial Destination Grid */}
      <Section className="space-y-12">
        <div className="grid gap-5 md:grid-cols-3">
          <DestinationCard country={canada} pathways={pathwaysFor(canada.slug)} featured />
          <DestinationCard country={uk} pathways={pathwaysFor(uk.slug)} />
          <DestinationCard country={australia} pathways={pathwaysFor(australia.slug)} />
          <DestinationCard country={nz} pathways={pathwaysFor(nz.slug)} />
          <DestinationCard country={germany} pathways={pathwaysFor(germany.slug)} />
        </div>

        {/* Pathway Directory Table by Country */}
        <div className="space-y-6 pt-4">
          <div className="max-w-2xl">
            <SectionEyebrow tone="brand" accent="pathway">At-a-glance comparison</SectionEyebrow>
            <h2 className="font-display mt-2 text-2xl font-semibold tracking-tight text-navy-950 sm:text-3xl">
              Visa routes and official fees across all five countries
            </h2>
            <p className="mt-2 text-sm text-muted">
              Naira estimates use planning exchange rates and include required living funds where applicable.
            </p>
          </div>

          {countries.map((c) => {
            const list = pathwaysFor(c.slug);
            const media = COUNTRY_MEDIA[c.slug];
            return (
              <Card key={c.slug} className="overflow-hidden">
                <CardHeader className="gap-4 border-b bg-surface/60 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="font-mono font-semibold text-accent-600">{c.code}</span>
                      <span>· {media.region}</span>
                      <span>· {c.currency}</span>
                    </div>
                    <CardTitle className="font-display mt-1 text-2xl">{c.name}</CardTitle>
                    <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Languages className="size-3.5 text-brand-700" /> {media.languageSummary}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Globe2 className="size-3.5 text-brand-700" /> {list.length} visa options covered
                      </span>
                    </p>
                  </div>
                  <Button asChild variant="outline" size="sm" className="shrink-0">
                    <Link href={`/countries/${c.slug}`}>
                      Open {c.name} guide <ArrowRight />
                    </Link>
                  </Button>
                </CardHeader>
                <CardContent className="p-0 sm:p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-sm">
                      <thead className="bg-surface/40 text-left text-xs uppercase tracking-wide text-muted">
                        <tr>
                          <th className="px-5 py-3 font-medium">Option</th>
                          <th className="px-5 py-3 font-medium">Basic requirements</th>
                          <th className="px-5 py-3 font-medium">Main government fee</th>
                          <th className="px-5 py-3 font-medium">
                            <span className="inline-flex items-center gap-1">
                              <Wallet className="size-3.5" /> Preparation target, 1 adult (approx.)
                            </span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {list.map((p) => {
                          const main = p.fees[0];
                          return (
                            <tr key={p.slug} className="align-top transition-colors hover:bg-surface/40">
                              <td className="px-5 py-3.5">
                                <Link href={`/countries/${c.slug}/${p.slug}`} className="font-medium text-navy-950 hover:text-brand-700">
                                  {p.shortName}
                                </Link>
                                <p className="mt-0.5 text-xs text-muted">{p.summary}</p>
                              </td>
                              <td className="px-5 py-3.5 text-navy-800">
                                <ul className="space-y-0.5 text-xs">
                                  {p.rules.requiresJobOffer && <li>Job offer from an approved employer</li>}
                                  {p.rules.requiresAdmission && <li>Admission offer from an approved school</li>}
                                  {p.rules.minEducation && <li>Min. education: {EDUCATION_LABEL[p.rules.minEducation]}</li>}
                                  {p.rules.maxAge && <li>Age {p.rules.maxAge} or under when applying</li>}
                                  <li>Language: {p.rules.languageNote}</li>
                                </ul>
                              </td>
                              <td className="px-5 py-3.5 whitespace-nowrap">
                                <span className="font-medium text-navy-950">
                                  {main && !main.amountUnverified ? formatMoney(main.amount, main.currency) : "Check official fee list"}
                                </span>
                                <span className="block text-xs text-muted">{main?.label}</span>
                              </td>
                              <td className="px-5 py-3.5 whitespace-nowrap font-medium tabular-nums text-navy-950">
                                {formatNaira(pathwayCostSummary(p).targetNgn)}
                                <span className="block text-xs font-normal text-muted">
                                  {pathwayCostSummary(p).fundsStatus === "known" ? "Expenses + proof of funds" : "Estimated expenses"}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
                <CardFooter className="flex-col items-start gap-3 border-t bg-surface/30 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5">
                    <a
                      href={c.officialSite.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 hover:underline"
                    >
                      <ExternalLink className="size-3.5" /> {c.officialSite.label}
                    </a>
                    <OfficialSourceNote />
                  </div>
                  <Link href={`/eligibility?country=${c.slug}`} className="text-xs font-medium text-navy-950 hover:text-brand-700">
                    Check {c.name} in my free report →
                  </Link>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      </Section>
    </>
  );
}
