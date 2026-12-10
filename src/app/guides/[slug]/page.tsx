import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, ArrowRight, Check, Clock, ShieldCheck } from "lucide-react";
import { getGuide, GUIDE_CATEGORY_LABEL, MIGRATION_GUIDES } from "@/data/guides";
import { COUNTRY_MEDIA } from "@/data/country-media";
import { countryName } from "@/data/countries";
import { getPathway } from "@/data/pathways";
import { Section } from "@/components/site/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionEyebrow } from "@/components/site/brand-visuals";
import { OfficialSourceNote, SourceList } from "@/components/site/info-status";
import { Disclaimer } from "@/components/site/disclaimer";
import { formatDate } from "@/lib/utils";

export function generateStaticParams() {
  return MIGRATION_GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const g = getGuide(slug);
  return { title: g?.title ?? "Migration guide", description: g?.summary };
}

export default async function GuideDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) notFound();

  const media = COUNTRY_MEDIA[guide.coverCountry];
  const pathwaysList = guide.relatedPathways
    .map((s) => getPathway(s))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const otherGuides = MIGRATION_GUIDES.filter((g) => g.slug !== guide.slug).slice(0, 3);

  return (
    <>
      {/* Editorial Article Banner */}
      <section className="relative overflow-hidden border-b bg-navy-950 text-white">
        <div className="absolute inset-0">
          <Image
            src={media.image}
            alt={media.alt}
            fill
            priority
            sizes="100vw"
            className="object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/80 to-navy-950/45" />
        </div>
        <div className="relative mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
          <Link
            href="/guides"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-white/75 transition-colors hover:text-white"
          >
            <ArrowLeft className="size-3.5" /> All planning guides
          </Link>
          <div className="mt-5 flex flex-wrap items-center gap-3 text-xs">
            <span className="rounded-full bg-brand-600/30 px-3 py-1 font-medium text-brand-100">
              {GUIDE_CATEGORY_LABEL[guide.category]}
            </span>
            <span className="inline-flex items-center gap-1 text-white/75">
              <Clock className="size-3.5" /> {guide.readingMinutes} min read
            </span>
            <span className="text-white/60">Updated {formatDate(guide.updatedOn)}</span>
          </div>
          <h1 className="font-display mt-4 text-3xl font-semibold leading-[1.12] tracking-tight text-white sm:text-4xl">
            {guide.title}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/85">{guide.summary}</p>
        </div>
      </section>

      <Section className="grid gap-10 lg:grid-cols-[1fr_320px]">
        <article className="space-y-8">
          {/* Key Takeaways */}
          <div className="rounded-2xl border border-brand-200 bg-brand-50/55 p-6">
            <SectionEyebrow tone="brand" accent="eligibility">Key takeaways</SectionEyebrow>
            <ul className="mt-3 space-y-2.5">
              {guide.keyTakeaways.map((item) => (
                <li key={item} className="flex gap-2.5 text-sm leading-relaxed text-navy-900">
                  <Check className="mt-0.5 size-4 shrink-0 text-brand-700" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Guide Sections */}
          {guide.sections.map((sec) => (
            <section key={sec.heading} className="space-y-3">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-navy-950">{sec.heading}</h2>
              {sec.paragraphs.map((p) => (
                <p key={p} className="text-[15px] leading-relaxed text-navy-800">
                  {p}
                </p>
              ))}
              {sec.bullets && (
                <ul className="space-y-2 rounded-xl border bg-surface/50 p-4">
                  {sec.bullets.map((b) => (
                    <li key={b} className="flex gap-2.5 text-sm leading-relaxed text-navy-800">
                      <Check className="mt-0.5 size-4 shrink-0 text-brand-600" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          {/* Related Pathways */}
          {pathwaysList.length > 0 && (
            <div className="space-y-4 border-t pt-8">
              <SectionEyebrow tone="brand" accent="pathway">Connected pathways</SectionEyebrow>
              <h2 className="font-display text-2xl font-semibold text-navy-950">
                Visa routes mentioned in this guide
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {pathwaysList.map((p) => (
                  <Link
                    key={p.slug}
                    href={`/countries/${p.country}/${p.slug}`}
                    className="group rounded-xl border bg-white p-4 transition-all hover:border-brand-600/40 hover:shadow-[var(--shadow-soft)]"
                  >
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent-600">
                      {countryName(p.country)}
                    </p>
                    <p className="font-display mt-1 text-base font-semibold text-navy-950 group-hover:text-brand-700">
                      {p.name}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{p.summary}</p>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand-700">
                      Read pathway details <ArrowRight className="size-3" />
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Official Sources */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Official government references</CardTitle>
              <CardDescription>Always confirm rules and fees directly on the official websites below.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <SourceList sources={guide.sources} />
              <OfficialSourceNote />
            </CardContent>
          </Card>

          <Disclaimer />
        </article>

        {/* Sidebar */}
        <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl bg-navy-950 p-6 text-white shadow-[var(--shadow-raised)]">
            <SectionEyebrow tone="light" accent="eligibility">See how this applies to you</SectionEyebrow>
            <h3 className="font-display mt-2 text-xl font-semibold">Get your personalised starting point</h3>
            <p className="mt-2 text-sm leading-relaxed text-white/75">
              Answer a few simple questions to see which countries and visa options fit your education, work experience and budget.
            </p>
            <Button asChild variant="accent" className="mt-5 w-full">
              <Link href="/eligibility">
                Get my free report <ArrowRight />
              </Link>
            </Button>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-white/65">
              <ShieldCheck className="size-3.5 text-brand-100" /> Free report (₦0) · Full plan ₦3,000 once
            </p>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Countries covered</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {guide.countries.map((slug) => (
                <Link key={slug} href={`/countries/${slug}`}>
                  <Badge variant="outline" className="hover:border-brand-600 hover:text-brand-700">
                    {countryName(slug)}
                  </Badge>
                </Link>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">More planning guides</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {otherGuides.map((g) => (
                <Link key={g.slug} href={`/guides/${g.slug}`} className="group block border-b pb-3 last:border-b-0 last:pb-0">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-accent-600">
                    {GUIDE_CATEGORY_LABEL[g.category]}
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-navy-950 group-hover:text-brand-700">{g.title}</p>
                </Link>
              ))}
            </CardContent>
          </Card>
        </aside>
      </Section>
    </>
  );
}
