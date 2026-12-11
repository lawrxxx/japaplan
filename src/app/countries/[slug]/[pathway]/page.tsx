import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowRight, BookOpen, Calculator, CheckCircle2, ChevronLeft, FileCheck2, MapPin, Scale } from "lucide-react";
import { countryName, getCountry } from "@/data/countries";
import { getPathway, pathways, pathwaysFor } from "@/data/pathways";
import { COUNTRY_MEDIA } from "@/data/country-media";
import { GUIDE_CATEGORY_LABEL, guidesForPathway } from "@/data/guides";
import { PageHeader, Section } from "@/components/site/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OfficialSourceNote, SourceList } from "@/components/site/info-status";
import { SelectPathwayButton } from "@/components/site/select-pathway-button";
import { DestinationStamp, SectionEyebrow } from "@/components/site/brand-visuals";
import { Disclaimer } from "@/components/site/disclaimer";
import { formatDate, formatMoney, formatNaira } from "@/lib/utils";
import { pathwayGuides } from "@/data/pathway-guides";
import { Term } from "@/components/site/term";
import { DEFAULT_RATES, toNaira } from "@/lib/rates";
import { officialFeeAmount, pathwayCostSummary } from "@/lib/costs";
import { stagesFor } from "@/lib/roadmap";
import { RcipLanding } from "@/components/rcip/rcip-landing";

export function generateStaticParams() {
  return pathways.map((p) => ({ slug: p.country, pathway: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ pathway: string }> }): Promise<Metadata> {
  const { pathway } = await params;
  const p = getPathway(pathway);
  if (p?.rules.assessment === "rcip") {
    return {
      title: "Rural Community Immigration Program (Canada)",
      description: "Move to a smaller Canadian community: requirements, participating communities, costs in naira and a step-by-step plan.",
    };
  }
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

function Block({ n, id, title, children }: { n: number; id: string; title: string; children: React.ReactNode }) {
  return (
    <Card id={id} className="scroll-mt-24">
      <CardHeader>
        <CardTitle className="font-display flex items-center gap-2.5 text-xl">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-2 font-mono text-xs font-semibold text-navy-900">
            {n}
          </span>
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
    </Card>
  );
}

const SECTIONS = [
  ["meaning", "What this option means"],
  ["who", "Who it may suit"],
  ["requirements", "Basic requirements"],
  ["money", "Money you need to show"],
  ["documents", "Documents to prepare"],
  ["process", "Step-by-step process"],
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
  const media = COUNTRY_MEDIA[country.slug];
  const cost = pathwayCostSummary(p);
  const minFees = cost.officialFeesNgn;
  const funds = p.proofOfFunds;

  // Connected exploration: other pathways in this country + similar category pathways elsewhere + related guides
  const sameCountryOther = pathwaysFor(country.slug).filter((x) => x.slug !== p.slug);
  const similarElsewhere = pathways.filter((x) => x.country !== country.slug && x.category === p.category).slice(0, 2);
  const relatedPathways = [...sameCountryOther, ...similarElsewhere].slice(0, 4);
  const relatedGuides = guidesForPathway(p.slug, country.slug);

  return (
    <>
      <PageHeader eyebrow={country.name} eyebrowAccent="pathway" eyebrowTone="brand" title={p.name} description={p.summary}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SelectPathwayButton slug={p.slug} country={p.country} />
          <OfficialSourceNote />
        </div>
      </PageHeader>

      {/* Connected Exploration Journey Bar */}
      <div className="border-b bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-1.5 px-4 py-3 text-xs text-muted sm:px-6">
          <Link href={`/countries/${country.slug}`} className="inline-flex items-center gap-1 font-medium text-navy-900 hover:text-brand-700">
            <MapPin className="size-3 text-accent-600" /> {country.name} hub
          </Link>
          <span>/</span>
          <span className="font-semibold text-navy-950">{p.shortName}</span>
          <span className="hidden sm:inline">·</span>
          <div className="flex flex-wrap items-center gap-3 sm:ml-auto">
            <Link href={`/eligibility?country=${p.country}&pathway=${p.slug}`} className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
              <CheckCircle2 className="size-3" /> Check eligibility
            </Link>
            <Link href={`/calculator?pathway=${p.slug}`} className="inline-flex items-center gap-1 font-medium text-navy-700 hover:text-brand-700">
              <Calculator className="size-3" /> Estimate costs
            </Link>
            <Link href="/documents" className="inline-flex items-center gap-1 font-medium text-navy-700 hover:text-brand-700">
              <FileCheck2 className="size-3" /> Track documents
            </Link>
          </div>
        </div>
      </div>

      <Section className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {/* Compact Destination Context Strip */}
          <div className="relative flex items-center justify-between gap-4 overflow-hidden rounded-2xl bg-navy-950 p-4 text-white">
            <Image src={media.image} alt={media.alt} fill sizes="(max-width: 1024px) 100vw, 740px" className="object-cover opacity-35" />
            <div className="absolute inset-0 bg-gradient-to-r from-navy-950/90 via-navy-950/70 to-navy-950/40" />
            <div className="relative flex flex-wrap items-center gap-3">
              <DestinationStamp code={country.code} coordinates={media.coordinates} />
              <span className="text-xs text-white/85">{media.city}</span>
            </div>
            <Link
              href={`/countries/${country.slug}`}
              className="relative inline-flex shrink-0 items-center gap-1 text-xs font-medium text-white/90 hover:text-white"
            >
              <ChevronLeft className="size-3.5" /> All {country.name} routes
            </Link>
          </div>

          <Card className="border-navy-950">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="font-display text-xl">At a glance</CardTitle>
                {p.verifiedOn && (
                  <span className="font-mono text-xs text-muted">Last reviewed {formatDate(p.verifiedOn)}</span>
                )}
              </div>
              {p.programStatus && p.programStatus !== "open" && (
                <div className="mt-2 rounded-xl border border-warn-200 bg-warn-50 p-3 text-xs text-warn-800">
                  <strong>Status ({p.programStatus}):</strong> {p.programStatusNote || "Check current availability on the official government page."}
                </div>
              )}
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted">Where it leads</dt>
                  <dd className="font-medium text-navy-900">
                    {g?.leadsTo ?? p.permanentResidencePath ?? "Check official guidance."}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">
                    Government fees (1 adult{p.fees.some((f) => f.perYear) ? `, ${p.defaultVisaYears || 1}-year visa` : ""})
                  </dt>
                  <dd className="font-medium text-navy-900">
                    {minFees > 0 ? (
                      <>
                        about {formatNaira(minFees)}
                        <span className="block text-xs font-normal text-muted">
                          {p.fees
                            .filter((f) => !f.amountUnverified)
                            .map((f) => formatMoney(officialFeeAmount(f, 1, p.defaultVisaYears || 1), f.currency))
                            .join(" + ")}{" "}
                          at planning rates (dated {formatDate(DEFAULT_RATES.updatedAt)})
                        </span>
                      </>
                    ) : (
                      "Confirm exact fee on official government site"
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Money you need to show (proof of funds)</dt>
                  <dd className="font-medium text-navy-900">
                    {funds && !funds.amountUnverified ? (
                      <>
                        {formatMoney(funds.amount, funds.currency)}{" "}
                        <span className="font-normal text-muted">(approx. {formatNaira(cost.proofOfFundsNgn)})</span>
                      </>
                    ) : (
                      "No fixed savings amount published. See money section below."
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Full relocation estimate (1 adult)</dt>
                  <dd className="font-medium text-navy-900">
                    {cost.grandTotalNgn > 0 ? (
                      <>
                        approx. {formatNaira(cost.grandTotalNgn)}
                        <span className="block text-xs font-normal text-muted">
                          Spend: {formatNaira(cost.spendTotalNgn)}
                          {cost.hasProofOfFunds ? ` + Held funds: ${formatNaira(cost.proofOfFundsNgn)}` : ""}
                        </span>
                      </>
                    ) : (
                      "Confirm variable fees in calculator"
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Language</dt>
                  <dd className="font-medium text-navy-900">{p.rules.languageNote}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Typical preparation time</dt>
                  <dd className="font-medium text-navy-900">
                    {p.planningMonths[0]} to {p.planningMonths[1]} months
                    <span className="block text-xs font-normal text-muted">Planning estimate, not an official government processing time</span>
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted">On this page</dt>
                  <dd className="flex flex-wrap gap-x-3 gap-y-1">
                    {SECTIONS.map(([id, t]) => (
                      <a key={id} href={`#${id}`} className="text-brand-700 hover:underline">
                        {t}
                      </a>
                    ))}
                  </dd>
                </div>
              </dl>
              <p className="mt-4 text-xs text-muted">Every figure here is an estimate to help you plan. Fees change, and visa approval is never guaranteed.</p>
            </CardContent>
          </Card>

          <Block n={1} id="meaning" title="What this option means">
            {g ? (
              <>
                <p className="text-[15px] leading-relaxed text-navy-900">{g.meaning}</p>
                <details className="text-sm">
                  <summary className="cursor-pointer font-medium text-brand-700">More detail from official guidance</summary>
                  <p className="mt-2 leading-relaxed text-navy-800">{p.description}</p>
                </details>
              </>
            ) : (
              <p className="text-[15px] leading-relaxed text-navy-900">{p.description}</p>
            )}
            {p.limitations && p.limitations.length > 0 && (
              <div className="rounded-xl border bg-surface/70 p-3.5 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-navy-800">Important limitations to know</p>
                <ul className="mt-2 list-inside list-disc space-y-1 text-navy-800">
                  {p.limitations.map((lim) => (
                    <li key={lim}>{lim}</li>
                  ))}
                </ul>
              </div>
            )}
            {g && g.terms.length > 0 && (
              <p className="text-sm text-muted">
                Words explained (tap any term):{" "}
                {g.terms.map((id, i) => (
                  <span key={id}>
                    {i > 0 && " · "}
                    <Term id={id} />
                  </span>
                ))}
              </p>
            )}
          </Block>

          <Block n={2} id="who" title="Who it may suit">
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
              <p className="font-medium text-navy-900">Moving with family</p>
              <p className="mt-0.5 text-navy-800">{p.dependants}</p>
            </div>
          </Block>

          <Block n={3} id="requirements" title="Basic requirements">
            <List items={p.eligibility} />
            <div className="rounded-xl bg-surface p-3 text-sm">
              <p className="font-medium text-navy-900">Language</p>
              <p className="mt-0.5 text-navy-800">{p.language}</p>
            </div>
            <p className="text-sm">
              <Link href={`/eligibility?country=${p.country}&pathway=${p.slug}`} className="font-medium text-brand-700 hover:underline">
                Check how your profile fits (free) →
              </Link>
            </p>
          </Block>

          <Block n={4} id="money" title="Money you need to show">
            <p className="text-[15px] leading-relaxed text-navy-800">{p.financial}</p>
            {funds && (
              <div className="rounded-xl bg-surface p-3">
                <p className="text-lg font-semibold">
                  {funds.amountUnverified ? "Confirm amount on official site" : formatMoney(funds.amount, funds.currency)}
                </p>
                <p className="text-xs text-muted">{funds.basis}</p>
                {!funds.amountUnverified && (
                  <p className="mt-1 text-xs text-muted">
                    Approx. {formatNaira(cost.proofOfFundsNgn)} at our planning rate. This is money you show in your bank account to support yourself when you arrive, not a government fee you lose.
                  </p>
                )}
                <a href={funds.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-xs text-brand-700 hover:underline">
                  Official source
                </a>
              </div>
            )}
            <p className="text-xs text-muted">
              Not sure what <Term id="proof-of-funds">proof of funds</Term> means? Tap to read.
            </p>
          </Block>

          <Block n={5} id="documents" title="Documents to prepare">
            <List items={p.documents} />
            <p className="text-sm">
              <Link href="/documents" className="font-medium text-brand-700 hover:underline">
                Track these in your document checklist →
              </Link>
            </p>
          </Block>

          <Block n={6} id="process" title="Step-by-step process">
            <ol className="space-y-3">
              {p.steps.map((s, i) => (
                <li key={s.title} className="flex gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-2 font-mono text-xs font-medium">{i + 1}</span>
                  <div>
                    <p className="text-[15px] text-navy-900">{s.title}</p>
                    <p className="text-xs text-muted">{stagesFor(p).find((x) => x.id === s.stage)?.title}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="text-sm">
              <Link href="/roadmap" className="font-medium text-brand-700 hover:underline">
                See each step explained in your roadmap →
              </Link>
            </p>
          </Block>

          <Block n={7} id="costs" title="Estimated costs">
            <div className="divide-y">
              {p.fees.map((f) => (
                <div key={f.id} className="py-2.5 first:pt-0">
                  <div className="flex justify-between gap-3">
                    <span className="text-sm text-navy-800">{f.label}</span>
                    <span className="text-right text-sm font-semibold">
                      {f.amountUnverified ? (
                        <span className="font-normal text-muted">Confirm on official site</span>
                      ) : (
                        <>
                          {formatMoney(f.amount, f.currency)}
                          <span className="block text-xs font-normal text-muted">approx. {formatNaira(toNaira(f.amount, f.currency, DEFAULT_RATES))}</span>
                        </>
                      )}
                    </span>
                  </div>
                  {(f.per || f.note) && <p className="mt-1 text-xs text-muted">{[f.per, f.note].filter(Boolean).join(" · ")}</p>}
                  <a href={f.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-xs text-brand-700 hover:underline">
                    Official source
                  </a>
                </div>
              ))}
            </div>
            <div className="space-y-1.5 rounded-xl bg-surface p-4 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">Reconciled planning summary (1 adult)</p>
              <div className="flex justify-between gap-3">
                <span className="text-muted">Official government fees</span>
                <span className="font-mono tabular-nums text-navy-950">
                  {cost.officialFeesNgn > 0 ? formatNaira(cost.officialFeesNgn) : "Confirm on official site"}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted">Estimated tests, flights &amp; relocation</span>
                <span className="font-mono tabular-nums text-navy-950">{formatNaira(cost.relocationEstimatesNgn)}</span>
              </div>
              {cost.hasProofOfFunds && (
                <div className="flex justify-between gap-3">
                  <span className="text-muted">Proof of funds (held in your account)</span>
                  <span className="font-mono tabular-nums text-navy-950">{formatNaira(cost.proofOfFundsNgn)}</span>
                </div>
              )}
              <div className="flex justify-between gap-3 border-t pt-2 font-semibold text-navy-950">
                <span>Total access needed</span>
                <span className="font-mono tabular-nums">{formatNaira(cost.grandTotalNgn)}</span>
              </div>
            </div>
            <p className="text-xs text-muted">
              Naira figures use planning exchange rates (CAD ₦{DEFAULT_RATES.CAD.toLocaleString()}, GBP ₦{DEFAULT_RATES.GBP.toLocaleString()}, AUD ₦{DEFAULT_RATES.AUD.toLocaleString()}, NZD ₦{DEFAULT_RATES.NZD.toLocaleString()}, EUR ₦{DEFAULT_RATES.EUR.toLocaleString()}, dated {formatDate(DEFAULT_RATES.updatedAt)}), not live bank rates.
            </p>
            <Link href={`/calculator?pathway=${p.slug}`} className="inline-block rounded-xl border px-4 py-2.5 text-center text-sm font-medium hover:bg-surface">
              Adjust these figures in the cost calculator (free)
            </Link>
          </Block>

          <Block n={8} id="links" title="Official government links">
            <p className="text-sm text-muted">Always confirm current rules and fees on these official pages before you pay or apply. JapaPlan is not part of any government.</p>
            <SourceList sources={p.sources} />
          </Block>

          {/* Related Pathways (No dead ends) */}
          {relatedPathways.length > 0 && (
            <div className="space-y-4 pt-2">
              <SectionEyebrow tone="brand" accent="pathway">Keep exploring</SectionEyebrow>
              <h2 className="font-display text-2xl font-semibold text-navy-950">Related migration pathways</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {relatedPathways.map((rel) => (
                  <Link
                    key={rel.slug}
                    href={`/countries/${rel.country}/${rel.slug}`}
                    className="group rounded-xl border bg-white p-4 transition-all hover:border-brand-600/40 hover:shadow-[var(--shadow-soft)]"
                  >
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent-600">
                      {countryName(rel.country)}
                    </p>
                    <p className="font-display mt-1 text-base font-semibold text-navy-950 group-hover:text-brand-700">
                      {rel.name}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{rel.summary}</p>
                    <span className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-brand-700">
                      Read pathway <ArrowRight className="size-3" />
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <Disclaimer />
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle className="font-display text-lg">What to do next</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <SelectPathwayButton slug={p.slug} country={p.country} className="w-full" />
              <Link
                href={`/eligibility?country=${p.country}&pathway=${p.slug}`}
                className="rounded-xl border px-4 py-2.5 text-center text-sm font-medium hover:bg-surface"
              >
                Get my free report
              </Link>
              <Link
                href={`/calculator?pathway=${p.slug}`}
                className="rounded-xl border px-4 py-2.5 text-center text-sm font-medium hover:bg-surface"
              >
                Estimate my costs
              </Link>
              <Link
                href="/compare"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5 text-center text-sm font-medium hover:bg-surface"
              >
                <Scale className="size-4" /> Compare with another country
              </Link>
            </CardContent>
          </Card>

          {relatedGuides.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <BookOpen className="size-4 text-brand-700" /> Helpful guides
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {relatedGuides.map((rg) => (
                  <Link
                    key={rg.slug}
                    href={`/guides/${rg.slug}`}
                    className="group block border-b pb-3 last:border-b-0 last:pb-0"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-accent-600">
                      {GUIDE_CATEGORY_LABEL[rg.category]}
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-navy-950 group-hover:text-brand-700">{rg.title}</p>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </aside>
      </Section>
    </>
  );
}
