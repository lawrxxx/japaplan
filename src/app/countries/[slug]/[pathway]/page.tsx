import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ChevronLeft, Scale } from "lucide-react";
import { getCountry } from "@/data/countries";
import { getPathway, pathways } from "@/data/pathways";
import { PageHeader, Section } from "@/components/site/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoStatusBadge, SourceList, VerificationNote } from "@/components/site/info-status";
import { SelectPathwayButton } from "@/components/site/select-pathway-button";
import { Disclaimer } from "@/components/site/disclaimer";
import { formatDate, formatMoney, formatNaira } from "@/lib/utils";
import { pathwayGuides } from "@/data/pathway-guides";
import { Term } from "@/components/site/term";
import { DEFAULT_RATES, toNaira } from "@/lib/rates";
import { officialFeeAmount } from "@/lib/costs";
import { stagesFor } from "@/lib/roadmap";
import { RcipLanding } from "@/components/rcip/rcip-landing";

export function generateStaticParams() {
  return pathways.map((p) => ({ slug: p.country, pathway: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ pathway: string }> }): Promise<Metadata> {
  const { pathway } = await params;
  const p = getPathway(pathway);
  if (p?.rules.assessment === "rcip") return { title: "Rural Community Immigration Program (Canada)", description: "Build your future in rural Canada: requirements, participating communities, costs in naira and a step-by-step roadmap." };
  return { title: p?.name ?? "Pathway" };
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

function Block({ n, id, title, children, verify = true, status, verifiedOn }: { n: number; id: string; title: string; children: React.ReactNode; verify?: boolean; status: Parameters<typeof VerificationNote>[0]["status"]; verifiedOn: string | null }) {
  return (
    <Card id={id} className="scroll-mt-24">
      <CardHeader>
        <CardTitle className="flex items-center gap-2.5">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold">{n}</span>
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {children}
        {verify && (
          <div className="flex flex-wrap items-center gap-2 border-t pt-3">
            <InfoStatusBadge status={status} verifiedOn={verifiedOn} />
            <VerificationNote status={status} verifiedOn={verifiedOn} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const SECTIONS = [
  ["meaning", "What this pathway means"],
  ["who", "Who it is for"],
  ["requirements", "Basic requirements"],
  ["money", "Financial requirements"],
  ["documents", "Required documents"],
  ["process", "Application process"],
  ["costs", "Estimated costs"],
  ["links", "Official government links"],
] as const;

export default async function PathwayPage({ params }: { params: Promise<{ slug: string; pathway: string }> }) {
  const { slug, pathway: pslug } = await params;
  const country = getCountry(slug);
  const p = getPathway(pslug);
  if (!country || !p || p.country !== country.slug) notFound();
  if (p.rules.assessment === "rcip") return <RcipLanding pathway={p} />;
  const g = pathwayGuides[p.slug];
  const v = { status: p.status, verifiedOn: p.verifiedOn };
  const minFees = p.fees.reduce((sum, f) => sum + toNaira(officialFeeAmount(f, 1, p.defaultVisaYears || 1), f.currency, DEFAULT_RATES), 0);
  const funds = p.proofOfFunds;

  return (
    <>
      <PageHeader eyebrow={country.name} title={p.name} description={p.summary}>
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

          <Card className="border-navy-950">
            <CardHeader><CardTitle>At a glance</CardTitle></CardHeader>
            <CardContent>
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted">Where it leads</dt>
                  <dd className="font-medium text-navy-900">{g?.leadsTo ?? "See official guidance."}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Government fees (one adult{p.fees.some((f) => f.perYear) ? `, ${p.defaultVisaYears || 1}-year visa` : ""})</dt>
                  <dd className="font-medium text-navy-900">
                    about {formatNaira(minFees)}
                    <span className="block text-xs font-normal text-muted">
                      {p.fees.map((f) => formatMoney(officialFeeAmount(f, 1, p.defaultVisaYears || 1), f.currency)).join(" + ")} at our assumed rates (dated {formatDate(DEFAULT_RATES.updatedAt)})
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Money you must show</dt>
                  <dd className="font-medium text-navy-900">
                    {funds ? <>{formatMoney(funds.amount, funds.currency)} <span className="font-normal text-muted">(≈ {formatNaira(toNaira(funds.amount, funds.currency, DEFAULT_RATES))})</span></> : "No fixed amount in our data — see financial requirements"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">English</dt>
                  <dd className="font-medium text-navy-900">{p.rules.languageNote}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Typical preparation time</dt>
                  <dd className="font-medium text-navy-900">
                    {p.planningMonths[0]}–{p.planningMonths[1]} months
                    <span className="block text-xs font-normal text-muted">Our planning estimate, not an official processing time</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">On this page</dt>
                  <dd className="flex flex-wrap gap-x-3 gap-y-1">
                    {SECTIONS.map(([id, t]) => (
                      <a key={id} href={`#${id}`} className="text-brand-700 hover:underline">{t}</a>
                    ))}
                  </dd>
                </div>
              </dl>
              <p className="mt-4 text-xs text-muted">Every figure here is an estimate to help you plan. Fees change, and approval is never guaranteed.</p>
            </CardContent>
          </Card>

          <Block n={1} id="meaning" title="What this pathway means" verify={false} {...v}>
            {g && <p className="text-[15px] leading-relaxed text-navy-900">{g.meaning}</p>}
            <details className="text-sm">
              <summary className="cursor-pointer font-medium text-brand-700">The official description, summarised</summary>
              <p className="mt-2 leading-relaxed text-navy-800">{p.description}</p>
            </details>
            {g && g.terms.length > 0 && (
              <p className="text-sm text-muted">
                Terms you&apos;ll see (tap to learn):{" "}
                {g.terms.map((id, i) => (
                  <span key={id}>
                    {i > 0 && " · "}
                    <Term id={id} />
                  </span>
                ))}
              </p>
            )}
          </Block>

          <Block n={2} id="who" title="Who it is for" verify={false} {...v}>
            {g && (
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-700">Usually suits</p>
                  <List items={g.whoItsFor} />
                </div>
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-warn-700">Probably not for</p>
                  <List items={g.notFor} />
                </div>
              </div>
            )}
            <div className="rounded-xl bg-surface p-3 text-sm">
              <p className="font-medium text-navy-900">Bringing family</p>
              <p className="mt-0.5 text-navy-800">{p.dependants}</p>
            </div>
          </Block>

          <Block n={3} id="requirements" title="Basic requirements" {...v}>
            <List items={p.eligibility} />
            <div className="rounded-xl bg-surface p-3 text-sm">
              <p className="font-medium text-navy-900">Language</p>
              <p className="mt-0.5 text-navy-800">{p.language}</p>
            </div>
            <p className="text-sm">
              <Link href={`/eligibility?country=${p.country}`} className="font-medium text-brand-700 hover:underline">Check how you match these (free) →</Link>
            </p>
          </Block>

          <Block n={4} id="money" title="Financial requirements" {...v}>
            <p className="text-[15px] leading-relaxed text-navy-800">{p.financial}</p>
            {funds && (
              <div className="rounded-xl bg-surface p-3">
                <p className="text-lg font-semibold">{formatMoney(funds.amount, funds.currency)}</p>
                <p className="text-xs text-muted">{funds.basis}</p>
                <p className="mt-1 text-xs text-muted">≈ {formatNaira(toNaira(funds.amount, funds.currency, DEFAULT_RATES))} at our assumed rate. This is money you show and usually keep — not a fee you spend.</p>
                <a href={funds.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-xs text-brand-700 hover:underline">Official source</a>
              </div>
            )}
            <p className="text-xs text-muted">What is <Term id="proof-of-funds">proof of funds</Term>?</p>
          </Block>

          <Block n={5} id="documents" title="Required documents" {...v}>
            <List items={p.documents} />
            <p className="text-sm">
              <Link href="/documents" className="font-medium text-brand-700 hover:underline">Track these in your document checklist →</Link>
            </p>
          </Block>

          <Block n={6} id="process" title="Application process" {...v}>
            <ol className="space-y-3">
              {p.steps.map((s, i) => (
                <li key={s.title} className="flex gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-medium">{i + 1}</span>
                  <div>
                    <p className="text-[15px] text-navy-900">{s.title}</p>
                    <p className="text-xs text-muted">{stagesFor(p).find((x) => x.id === s.stage)?.title}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="text-sm">
              <Link href="/roadmap" className="font-medium text-brand-700 hover:underline">See each step explained in your roadmap →</Link>
            </p>
          </Block>

          <Block n={7} id="costs" title="Estimated costs" {...v}>
            <div className="divide-y">
              {p.fees.map((f) => (
                <div key={f.id} className="py-2.5 first:pt-0">
                  <div className="flex justify-between gap-3">
                    <span className="text-sm text-navy-800">{f.label}</span>
                    <span className="text-right text-sm font-semibold">
                      {formatMoney(f.amount, f.currency)}
                      <span className="block text-xs font-normal text-muted">≈ {formatNaira(toNaira(f.amount, f.currency, DEFAULT_RATES))}</span>
                    </span>
                  </div>
                  {(f.per || f.note) && <p className="mt-1 text-xs text-muted">{[f.per, f.note].filter(Boolean).join(" · ")}</p>}
                  <a href={f.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-xs text-brand-700 hover:underline">Official source</a>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted">
              Naira amounts use our assumed rates (CAD ₦{DEFAULT_RATES.CAD.toLocaleString()}, GBP ₦{DEFAULT_RATES.GBP.toLocaleString()}, AUD ₦{DEFAULT_RATES.AUD.toLocaleString()}, set {formatDate(DEFAULT_RATES.updatedAt)}), not live rates. Tests, assessments, medicals, flights and living costs are extra.
            </p>
            <Link href={`/calculator?pathway=${p.slug}`} className="inline-block rounded-xl border px-4 py-2.5 text-center text-sm font-medium hover:bg-surface">
              Estimate my full cost (free)
            </Link>
          </Block>

          <Block n={8} id="links" title="Official government links" verify={false} {...v}>
            <p className="text-sm text-muted">Always confirm rules and fees here before you pay or apply. JapaPlan is not affiliated with any government.</p>
            <SourceList sources={p.sources} />
          </Block>

          <Disclaimer />
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <CardHeader><CardTitle>Next steps</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-2">
              <SelectPathwayButton slug={p.slug} country={p.country} className="w-full" />
              <Link href={`/calculator?pathway=${p.slug}`} className="rounded-xl border px-4 py-2.5 text-center text-sm font-medium hover:bg-surface">
                Estimate my costs
              </Link>
              <Link href="/compare" className="inline-flex items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5 text-center text-sm font-medium hover:bg-surface">
                <Scale className="size-4" /> Compare with another country
              </Link>
            </CardContent>
          </Card>
        </aside>
      </Section>
    </>
  );
}
