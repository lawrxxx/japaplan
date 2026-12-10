import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ExternalLink } from "lucide-react";
import { countries } from "@/data/countries";
import { pathwaysFor } from "@/data/pathways";
import { PageHeader, Section } from "@/components/site/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CountryMark } from "@/components/site/country-mark";
import { OfficialSourceNote } from "@/components/site/info-status";
import { formatMoney, formatNaira } from "@/lib/utils";
import { minimumOfficialNgn } from "@/lib/costs";
import { EDUCATION_LABEL } from "@/lib/eligibility";

export const metadata: Metadata = { title: "Countries" };

export default function CountriesPage() {
  return (
    <>
      <PageHeader
        eyebrow="5 supported countries"
        title="Where would you like to move?"
        description="Explore Canada, the United Kingdom, Australia, New Zealand and Germany. Compare visa options, basic requirements and rough costs with links to official government pages."
      >
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href="/eligibility">Get my free migration report</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/compare">Compare two countries</Link>
          </Button>
        </div>
      </PageHeader>
      <Section className="space-y-6">
        {countries.map((c) => {
          const list = pathwaysFor(c.slug);
          return (
            <Card key={c.slug}>
              <CardHeader className="gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex gap-4">
                  <CountryMark code={c.code} />
                  <div>
                    <CardTitle className="text-xl">{c.name}</CardTitle>
                    <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">{c.overview}</p>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto rounded-xl border">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead className="bg-surface text-left text-xs uppercase tracking-wide text-muted">
                      <tr>
                        <th className="px-4 py-3 font-medium">Option</th>
                        <th className="px-4 py-3 font-medium">Basic requirements</th>
                        <th className="px-4 py-3 font-medium">Main government fee</th>
                        <th className="px-4 py-3 font-medium">Fees + living funds (approx.)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {list.map((p) => {
                        const main = p.fees[0];
                        return (
                          <tr key={p.slug} className="align-top">
                            <td className="px-4 py-3">
                              <Link href={`/countries/${c.slug}/${p.slug}`} className="font-medium text-navy-950 hover:text-brand-700">
                                {p.shortName}
                              </Link>
                              <p className="mt-0.5 text-xs text-muted">{p.summary}</p>
                            </td>
                            <td className="px-4 py-3 text-navy-800">
                              <ul className="space-y-0.5 text-xs">
                                {p.rules.requiresJobOffer && <li>Job offer from an approved employer</li>}
                                {p.rules.requiresAdmission && <li>Admission offer from an approved school</li>}
                                {p.rules.minEducation && <li>Min. education: {EDUCATION_LABEL[p.rules.minEducation]}</li>}
                                {p.rules.maxAge && <li>Age {p.rules.maxAge} or under when applying</li>}
                                <li>Language: {p.rules.languageNote}</li>
                              </ul>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {main && !main.amountUnverified ? formatMoney(main.amount, main.currency) : "Check official fee list"}
                              <span className="block text-xs text-muted">{main?.label}</span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">{formatNaira(minimumOfficialNgn(p))}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-xs text-muted">
                  Naira figures use planning exchange rates and include required living funds where they apply. You can adjust exchange rates in the cost calculator.
                </p>
              </CardContent>
              <CardFooter className="flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <a href={c.officialSite.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm text-brand-700 hover:underline">
                    <ExternalLink className="size-3.5" /> {c.officialSite.label}
                  </a>
                  <OfficialSourceNote />
                </div>
                <Button asChild>
                  <Link href={`/countries/${c.slug}`}>
                    Explore {c.name} <ArrowRight />
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          );
        })}
      </Section>
    </>
  );
}
