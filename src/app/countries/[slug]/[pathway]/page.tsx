import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import { getCountry } from "@/data/countries";
import { getPathway, pathways } from "@/data/pathways";
import { PageHeader, Section } from "@/components/site/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoStatusBadge, SourceList, VerificationNote } from "@/components/site/info-status";
import { SelectPathwayButton } from "@/components/site/select-pathway-button";
import { Disclaimer } from "@/components/site/disclaimer";
import { formatMoney } from "@/lib/utils";
import { STAGES } from "@/lib/roadmap";

export function generateStaticParams() {
  return pathways.map((p) => ({ slug: p.country, pathway: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ pathway: string }> }): Promise<Metadata> {
  const { pathway } = await params;
  return { title: getPathway(pathway)?.name ?? "Pathway" };
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((i) => (
        <li key={i} className="flex gap-2.5 text-[15px] leading-relaxed text-navy-800">
          <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-brand-500" /> {i}
        </li>
      ))}
    </ul>
  );
}

export default async function PathwayPage({ params }: { params: Promise<{ slug: string; pathway: string }> }) {
  const { slug, pathway: pslug } = await params;
  const country = getCountry(slug);
  const p = getPathway(pslug);
  if (!country || !p || p.country !== country.slug) notFound();

  return (
    <>
      <PageHeader eyebrow={country.name} title={p.name} description={p.description}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <SelectPathwayButton slug={p.slug} country={p.country} />
          <div className="flex flex-col gap-1">
            <InfoStatusBadge status={p.status} verifiedOn={p.verifiedOn} />
            <VerificationNote status={p.status} verifiedOn={p.verifiedOn} />
          </div>
        </div>
      </PageHeader>
      <Section className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Link href={`/countries/${country.slug}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-navy-950">
            <ChevronLeft className="size-4" /> All {country.name} pathways
          </Link>
          <Card>
            <CardHeader><CardTitle>Eligibility criteria</CardTitle></CardHeader>
            <CardContent><List items={p.eligibility} /></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Required documents</CardTitle></CardHeader>
            <CardContent><List items={p.documents} /></CardContent>
          </Card>
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Language requirements</CardTitle></CardHeader>
              <CardContent className="text-[15px] leading-relaxed text-navy-800">{p.language}</CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Financial requirements</CardTitle></CardHeader>
              <CardContent className="space-y-3 text-[15px] leading-relaxed text-navy-800">
                <p>{p.financial}</p>
                {p.proofOfFunds && (
                  <div className="rounded-xl bg-surface p-3">
                    <p className="text-lg font-semibold">{formatMoney(p.proofOfFunds.amount, p.proofOfFunds.currency)}</p>
                    <p className="text-xs text-muted">{p.proofOfFunds.basis}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
          <Card>
            <CardHeader><CardTitle>Family and dependants</CardTitle></CardHeader>
            <CardContent className="text-[15px] leading-relaxed text-navy-800">{p.dependants}</CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Application steps</CardTitle></CardHeader>
            <CardContent>
              <ol className="space-y-3">
                {p.steps.map((s, i) => (
                  <li key={s.title} className="flex gap-3">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-medium">{i + 1}</span>
                    <div>
                      <p className="text-[15px] text-navy-900">{s.title}</p>
                      <p className="text-xs text-muted">{STAGES.find((x) => x.id === s.stage)?.title}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
          <Disclaimer />
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Government fees</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {p.fees.map((f) => (
                <div key={f.id} className="border-b pb-3 last:border-0 last:pb-0">
                  <div className="flex justify-between gap-3">
                    <span className="text-sm text-navy-800">{f.label}</span>
                    <span className="whitespace-nowrap text-sm font-semibold">{formatMoney(f.amount, f.currency)}</span>
                  </div>
                  {(f.per || f.note) && <p className="mt-1 text-xs text-muted">{[f.per, f.note].filter(Boolean).join(" · ")}</p>}
                  <a href={f.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-xs text-brand-700 hover:underline">
                    Official source
                  </a>
                </div>
              ))}
              <p className="text-xs text-muted">Planning estimate for the whole process: {p.planningMonths[0]}–{p.planningMonths[1]} months. This is not an official processing time.</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Official sources</CardTitle></CardHeader>
            <CardContent><SourceList sources={p.sources} /></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Next steps</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-2">
              <SelectPathwayButton slug={p.slug} country={p.country} className="w-full" />
              <Link href={`/calculator?pathway=${p.slug}`} className="rounded-xl border px-4 py-2.5 text-center text-sm font-medium hover:bg-surface">
                Estimate my costs
              </Link>
            </CardContent>
          </Card>
        </aside>
      </Section>
    </>
  );
}
