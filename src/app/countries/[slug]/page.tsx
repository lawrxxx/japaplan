import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Briefcase,
  Calculator,
  Check,
  Clock,
  Compass,
  FileText,
  GraduationCap,
  HeartPulse,
  Languages,
  MapPin,
  Scale,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { countries, countryInSentence, getCountry } from "@/data/countries";
import { pathwaysFor, pathwayStatusOf, PROGRAM_STATUS_LABEL } from "@/data/pathways";
import { COUNTRY_MEDIA } from "@/data/country-media";
import { GUIDE_CATEGORY_LABEL, guidesForCountry } from "@/data/guides";
import { Section } from "@/components/site/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DestinationStamp, SectionEyebrow } from "@/components/site/brand-visuals";
import { OfficialSourceNote, SourceList } from "@/components/site/info-status";
import { formatDate, formatMoney, formatNaira } from "@/lib/utils";
import { pathwayCostSummary } from "@/lib/costs";
import { RCIP_PATHWAY_SLUG } from "@/data/rcip";
import type { CountrySlug, PathwayCategory } from "@/lib/types";

export function generateStaticParams() {
  return countries.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return { title: getCountry(slug)?.name ?? "Country" };
}

const CATEGORY_META: Record<PathwayCategory, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  study: { label: "Study", icon: GraduationCap },
  work: { label: "Work", icon: Briefcase },
  "skilled-pr": { label: "Permanent residence", icon: Compass },
  healthcare: { label: "Healthcare", icon: HeartPulse },
  family: { label: "Family & partner", icon: ShieldCheck },
  business: { label: "Business & innovation", icon: Briefcase },
  graduate: { label: "Post-study graduate", icon: GraduationCap },
  regional: { label: "Regional & provincial", icon: MapPin },
  "job-seeker": { label: "Job seeker", icon: Compass },
  research: { label: "Research & academic", icon: BookOpen },
  temporary: { label: "Temporary work", icon: Clock },
};

const COUNTRY_SPOTLIGHT: Record<
  CountrySlug,
  {
    eyebrow: string;
    accent: "location" | "eligibility" | "pathway" | "document";
    title: string;
    body: string;
    primaryHref: string;
    primaryLabel: string;
    secondaryHref: string;
    secondaryLabel: string;
    toneClass: string;
  }
> = {
  canada: {
    eyebrow: "Community route",
    accent: "location",
    title: "Move to a smaller Canadian community (RCIP)",
    body: "The Rural Community Immigration Program offers permanent residence to skilled workers who secure a job offer from an approved employer in a participating smaller town or city.",
    primaryHref: `/countries/canada/${RCIP_PATHWAY_SLUG}`,
    primaryLabel: "Explore communities & rules",
    secondaryHref: `/eligibility?country=canada&pathway=${RCIP_PATHWAY_SLUG}`,
    secondaryLabel: "Get my free report",
    toneClass: "border-brand-200 bg-brand-50/70",
  },
  "united-kingdom": {
    eyebrow: "Healthcare & sponsorship",
    accent: "eligibility",
    title: "Check sponsor licences and Health & Care fee savings",
    body: "UK work visas require an employer on the Home Office Register of Licensed Sponsors. Eligible healthcare roles qualify for the Health and Care Worker route with lower fees and no Immigration Health Surcharge.",
    primaryHref: "/countries/united-kingdom/uk-health-care-worker",
    primaryLabel: "Explore Health & Care route",
    secondaryHref: "/guides/common-migration-planning-mistakes",
    secondaryLabel: "Avoid sponsorship pitfalls",
    toneClass: "border-accent-200 bg-accent-50/55",
  },
  australia: {
    eyebrow: "Skills assessment first",
    accent: "document",
    title: "Start with your occupation list and skills assessment",
    body: "Before you can be invited under Australia's points-based skilled migration routes, you need a positive skills assessment from the official assessing body for your occupation and an approved English test.",
    primaryHref: "/countries/australia/australia-skilled-independent-189",
    primaryLabel: "Explore Subclass 189",
    secondaryHref: "/guides/comparing-australia-and-new-zealand",
    secondaryLabel: "Compare Australia vs NZ",
    toneClass: "border-brand-200 bg-brand-50/55",
  },
  "new-zealand": {
    eyebrow: "Accredited employers & Green List",
    accent: "location",
    title: "Verify employer accreditation and Green List roles early",
    body: "New Zealand's work and residence pathways centre on full-time offers from Accredited Employers. Roles on Green List Tier 1 offer a direct path to residence once you hold an eligible offer.",
    primaryHref: "/countries/new-zealand/nz-green-list",
    primaryLabel: "Explore Green List route",
    secondaryHref: "/guides/comparing-australia-and-new-zealand",
    secondaryLabel: "Compare NZ vs Australia",
    toneClass: "border-brand-200 bg-brand-50/70",
  },
  germany: {
    eyebrow: "With or without a job offer",
    accent: "pathway",
    title: "Opportunity Card vs EU Blue Card in Germany",
    body: "Already have a German contract? Look at the EU Blue Card or Skilled Worker Visa. Still looking for a job? The Opportunity Card (Chancenkarte) lets qualified applicants enter Germany for up to 1 year to search.",
    primaryHref: "/guides/germany-opportunity-card-vs-eu-blue-card",
    primaryLabel: "Compare both German routes",
    secondaryHref: "/countries/germany/de-opportunity-card",
    secondaryLabel: "Read Opportunity Card guide",
    toneClass: "border-accent-200 bg-accent-50/55",
  },
};

export default async function CountryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const country = getCountry(slug);
  if (!country) notFound();
  const list = pathwaysFor(country.slug);
  const media = COUNTRY_MEDIA[country.slug];
  const spotlight = COUNTRY_SPOTLIGHT[country.slug];
  const relatedGuides = guidesForCountry(country.slug).slice(0, 3);
  const costTotals = list.map((p) => pathwayCostSummary(p).grandTotalNgn).filter((n) => n > 0);
  const minCost = costTotals.length ? Math.min(...costTotals) : 0;
  const maxCost = costTotals.length ? Math.max(...costTotals) : 0;
  const commonDocs = [...new Set(list.flatMap((p) => p.documents))].slice(0, 6);
  const otherCountries = countries.filter((c) => c.slug !== country.slug);
  const countryPhrase = countryInSentence(country.slug);

  return (
    <>
      {/* Full-width Editorial Destination Banner */}
      <section className="relative overflow-hidden border-b bg-navy-950 text-white">
        <div className="absolute inset-0">
          <Image
            src={media.image}
            alt={media.alt}
            fill
            priority
            sizes="100vw"
            className="object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/70 to-navy-950/35" />
        </div>

        <div className="relative mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:py-20">
          <Link
            href="/countries"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-white/75 transition-colors hover:text-white"
          >
            <ArrowLeft className="size-3.5" /> All 5 destination guides
          </Link>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <DestinationStamp code={country.code} coordinates={media.coordinates} />
            <span className="text-xs font-medium uppercase tracking-[0.12em] text-accent-200">
              {media.region} · {media.city}
            </span>
          </div>

          <h1 className="font-display mt-4 max-w-3xl text-4xl font-semibold tracking-tight text-white sm:text-5xl">
            Moving to {countryPhrase}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/85 sm:text-lg">
            {country.overview}
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild size="lg" variant="accent">
              <Link href={`/eligibility?country=${country.slug}`}>
                Check my {country.name} options <ArrowRight />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-white/25 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20"
            >
              <Link href="/compare">Compare with another country</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Quick Facts Ribbon */}
      <section className="border-b bg-surface">
        <div className="mx-auto grid max-w-6xl gap-4 px-4 py-6 sm:grid-cols-3 sm:px-6">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-brand-700 shadow-[var(--shadow-soft)]">
              <Compass className="size-4" />
            </span>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted">Available routes</p>
              <p className="mt-0.5 text-sm font-semibold text-navy-950">{list.length} official visa pathways</p>
              <p className="text-xs text-muted">{media.editorialTag}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-brand-700 shadow-[var(--shadow-soft)]">
              <Languages className="size-4" />
            </span>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted">Language expectation</p>
              <p className="mt-0.5 text-sm font-semibold text-navy-950">{media.languageSummary}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-accent-600 shadow-[var(--shadow-soft)]">
              <Wallet className="size-4" />
            </span>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted">Full relocation range (1 adult)</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-navy-950">
                {minCost > 0 && maxCost > 0
                  ? `${formatNaira(minCost)} to ${formatNaira(maxCost)}`
                  : "Varies by visa route"}
              </p>
              <p className="text-xs text-muted">Fees, estimated relocation &amp; held living funds</p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Guide Body + Sticky Sidebar */}
      <Section className="grid gap-10 lg:grid-cols-[1fr_320px]">
        <div className="space-y-10">
          {/* Destination-Specific Editorial Spotlight */}
          <div className={`rounded-2xl border p-6 ${spotlight.toneClass}`}>
            <SectionEyebrow tone="brand" accent={spotlight.accent}>{spotlight.eyebrow}</SectionEyebrow>
            <h2 className="font-display mt-2 text-2xl font-semibold text-navy-950">{spotlight.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-navy-800">{spotlight.body}</p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Button asChild variant="brand">
                <Link href={spotlight.primaryHref}>
                  {spotlight.primaryLabel} <ArrowRight />
                </Link>
              </Button>
              <Button asChild variant="outline" className="bg-white">
                <Link href={spotlight.secondaryHref}>{spotlight.secondaryLabel}</Link>
              </Button>
            </div>
          </div>

          {/* Key things to know */}
          <div>
            <SectionEyebrow accent="dot">Destination overview</SectionEyebrow>
            <h2 className="font-display mt-2 text-2xl font-semibold tracking-tight text-navy-950 sm:text-3xl">
              What to know before choosing {countryPhrase}
            </h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {country.highlights.map((h) => (
                <div key={h} className="flex gap-3 rounded-xl border bg-white p-4 shadow-[var(--shadow-soft)]">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700">
                    <Check className="size-3.5" />
                  </span>
                  <p className="text-sm leading-relaxed text-navy-800">{h}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Visa Pathways */}
          <div>
            <SectionEyebrow tone="brand" accent="pathway">Migration options</SectionEyebrow>
            <h2 className="font-display mt-2 text-2xl font-semibold tracking-tight text-navy-950 sm:text-3xl">
              Visa pathways in {countryPhrase}
            </h2>
            <p className="mt-2 text-sm text-muted">
              Review who each route suits, core eligibility rules and reconciled naira cost estimates.
            </p>
            <div className="mt-5 space-y-5">
              {list.map((p) => {
                const cat = CATEGORY_META[p.category];
                const CatIcon = cat.icon;
                const pStatus = pathwayStatusOf(p);
                const cost = pathwayCostSummary(p);
                return (
                  <Card key={p.slug} className="overflow-hidden">
                    <CardHeader className="border-b bg-surface/50">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className="gap-1.5">
                            <CatIcon className="size-3.5 text-brand-700" /> {cat.label}
                          </Badge>
                          {pStatus !== "open" && (
                            <Badge variant="warn">{PROGRAM_STATUS_LABEL[pStatus]}</Badge>
                          )}
                        </div>
                        <span className="text-xs font-medium text-muted">
                          {p.rules.requiresJobOffer
                            ? "Job offer required"
                            : p.rules.requiresAdmission
                              ? "School admission required"
                              : "No job offer required"}
                        </span>
                      </div>
                      <CardTitle className="font-display mt-2 text-xl">{p.name}</CardTitle>
                      {p.programStatusNote && (
                        <p className="text-xs font-medium text-warn-700">{p.programStatusNote}</p>
                      )}
                      {p.rules.assessment === "rcip" && (
                        <p className="text-sm font-medium text-brand-700">
                          Permanent program announced November 2026, with a full community directory.
                        </p>
                      )}
                      <CardDescription className="leading-relaxed">{p.summary}</CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-6 pt-5 md:grid-cols-2">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                          Basic requirements
                        </p>
                        <ul className="mt-2.5 space-y-2">
                          {p.eligibility.slice(0, p.rules.assessment === "rcip" ? 5 : 4).map((e) => (
                            <li key={e} className="flex gap-2 text-sm text-navy-800">
                              <Check className="mt-0.5 size-4 shrink-0 text-brand-600" />
                              <span>{e}</span>
                            </li>
                          ))}
                        </ul>
                        <p className="mt-3 text-xs text-muted">
                          <strong className="text-navy-900">Language:</strong> {p.rules.languageNote}
                        </p>
                      </div>

                      <div className="flex flex-col justify-between rounded-xl bg-surface p-4">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                            Official application fees
                          </p>
                          <ul className="mt-2.5 space-y-2">
                            {p.fees.map((f) => (
                              <li key={f.id} className="flex justify-between gap-3 text-sm">
                                <span className="text-navy-800">{f.label}</span>
                                <span className="whitespace-nowrap font-medium tabular-nums text-navy-950">
                                  {f.amountUnverified ? (
                                    <span className="font-normal text-muted">Confirm on official site</span>
                                  ) : (
                                    formatMoney(f.amount, f.currency)
                                  )}
                                  {f.per ? <span className="font-normal text-muted"> {f.per}</span> : null}
                                </span>
                              </li>
                            ))}
                          </ul>
                          <div className="mt-3 space-y-1 border-t pt-2.5 text-xs text-muted">
                            <p className="flex justify-between gap-2">
                              <span>Official fees (1 adult)</span>
                              <strong className="tabular-nums text-navy-950">
                                {cost.officialFeesNgn > 0 ? formatNaira(cost.officialFeesNgn) : "Confirm on official site"}
                              </strong>
                            </p>
                            {cost.hasProofOfFunds && (
                              <p className="flex justify-between gap-2">
                                <span>Proof of funds (held)</span>
                                <strong className="tabular-nums text-navy-950">{formatNaira(cost.proofOfFundsNgn)}</strong>
                              </p>
                            )}
                            <p className="flex justify-between gap-2">
                              <span>Full relocation estimate</span>
                              <strong className="tabular-nums text-navy-950">
                                {cost.grandTotalNgn > 0 ? formatNaira(cost.grandTotalNgn) : "Confirm on official site"}
                              </strong>
                            </p>
                            <p className="pt-0.5 text-[11px]">
                              Includes fees, tests, flights{cost.hasProofOfFunds ? " & held living funds" : ""} (rates dated {formatDate(cost.ratesDate)}).
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                          <Button asChild variant="outline" className="flex-1 bg-white">
                            <Link href={`/countries/${country.slug}/${p.slug}`}>
                              {p.rules.assessment === "rcip" ? "Program & communities" : "Full pathway guide"}{" "}
                              <ArrowRight />
                            </Link>
                          </Button>
                          <Button asChild variant="ghost" size="sm" className="shrink-0">
                            <Link href={`/calculator?pathway=${p.slug}`}>
                              <Calculator className="size-3.5" /> Costs
                            </Link>
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Connected Planning Guides for this country */}
          {relatedGuides.length > 0 && (
            <div>
              <SectionEyebrow tone="brand" accent="document">Planning guides</SectionEyebrow>
              <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
                <h2 className="font-display text-2xl font-semibold text-navy-950">
                  Helpful reading for {country.name}
                </h2>
                <Link href="/guides" className="text-xs font-semibold text-brand-700 hover:underline">
                  All planning guides →
                </Link>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {relatedGuides.map((g) => (
                  <Link
                    key={g.slug}
                    href={`/guides/${g.slug}`}
                    className="group flex flex-col rounded-xl border bg-white p-4 transition-all hover:border-brand-600/40 hover:shadow-[var(--shadow-soft)]"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold uppercase tracking-wider text-accent-600">
                        {GUIDE_CATEGORY_LABEL[g.category]}
                      </span>
                      <span className="inline-flex items-center gap-1 text-muted">
                        <Clock className="size-3" /> {g.readingMinutes}m
                      </span>
                    </div>
                    <p className="font-display mt-2 text-base font-semibold leading-snug text-navy-950 group-hover:text-brand-700">
                      {g.title}
                    </p>
                    <p className="mt-1.5 flex-1 text-xs leading-relaxed text-muted">{g.summary}</p>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand-700">
                      Read guide <ArrowRight className="size-3" />
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Documents commonly requested in this country */}
          <div className="rounded-2xl border bg-surface p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-xl bg-white text-brand-700 shadow-[var(--shadow-soft)]">
                  <FileText className="size-4" />
                </span>
                <div>
                  <h2 className="font-display text-xl font-semibold text-navy-950">
                    Documents commonly needed for {country.name}
                  </h2>
                  <p className="text-xs text-muted">Exact lists depend on the visa route you choose.</p>
                </div>
              </div>
              <Link href="/documents" className="text-xs font-semibold text-brand-700 hover:underline">
                Open document tracker →
              </Link>
            </div>
            <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {commonDocs.map((doc) => (
                <li key={doc} className="flex gap-2.5 rounded-xl bg-white px-3.5 py-2.5 text-sm text-navy-800">
                  <Check className="mt-0.5 size-4 shrink-0 text-brand-600" />
                  <span>{doc}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Sticky Sidebar */}
        <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl bg-navy-950 p-6 text-white shadow-[var(--shadow-raised)]">
            <SectionEyebrow tone="light" accent="eligibility">Personalised check</SectionEyebrow>
            <h3 className="font-display mt-2 text-xl font-semibold">Is {country.name} realistic for you?</h3>
            <p className="mt-2 text-sm leading-relaxed text-white/75">
              Answer a few simple questions to see how {country.name} compares with our other four countries for your profile and budget.
            </p>
            <Button asChild variant="accent" className="mt-5 w-full">
              <Link href={`/eligibility?country=${country.slug}`}>
                Get my free report <ArrowRight />
              </Link>
            </Button>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-white/65">
              <ShieldCheck className="size-3.5 text-brand-100" /> Free starting report · Full plan ₦3,000 once
            </p>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Planning tools</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5">
              <Link
                href={`/calculator?pathway=${list[0]?.slug ?? ""}`}
                className="flex items-center justify-between rounded-lg px-2.5 py-2 text-sm text-navy-800 hover:bg-surface hover:text-brand-700"
              >
                <span className="inline-flex items-center gap-2">
                  <Calculator className="size-3.5 text-brand-700" /> Estimate {country.name} costs
                </span>
                <ArrowRight className="size-3.5 text-muted" />
              </Link>
              <Link
                href="/compare"
                className="flex items-center justify-between rounded-lg px-2.5 py-2 text-sm text-navy-800 hover:bg-surface hover:text-brand-700"
              >
                <span className="inline-flex items-center gap-2">
                  <Scale className="size-3.5 text-brand-700" /> Compare with another country
                </span>
                <ArrowRight className="size-3.5 text-muted" />
              </Link>
              <Link
                href="/guides"
                className="flex items-center justify-between rounded-lg px-2.5 py-2 text-sm text-navy-800 hover:bg-surface hover:text-brand-700"
              >
                <span className="inline-flex items-center gap-2">
                  <BookOpen className="size-3.5 text-brand-700" /> Browse planning guides
                </span>
                <ArrowRight className="size-3.5 text-muted" />
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Official government sources</CardTitle>
              <CardDescription>Always check current fees and eligibility before applying.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <SourceList sources={country.sources} />
              <OfficialSourceNote />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Other destinations</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {otherCountries.map((other) => (
                <Link
                  key={other.slug}
                  href={`/countries/${other.slug}`}
                  className="flex items-center justify-between rounded-lg px-2.5 py-2 text-sm text-navy-800 transition-colors hover:bg-surface hover:text-brand-700"
                >
                  <span className="inline-flex items-center gap-2">
                    <MapPin className="size-3.5 text-accent-600" /> {other.name}
                  </span>
                  <ArrowRight className="size-3.5 text-muted" />
                </Link>
              ))}
            </CardContent>
          </Card>
        </aside>
      </Section>
    </>
  );
}
