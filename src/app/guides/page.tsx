import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, BookOpen, Calculator, Clock, FileCheck2, Map, Scale } from "lucide-react";
import { PageHeader, Section } from "@/components/site/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionEyebrow } from "@/components/site/brand-visuals";
import { GUIDE_CATEGORY_LABEL, MIGRATION_GUIDES } from "@/data/guides";
import { COUNTRY_MEDIA } from "@/data/country-media";
import { countryName } from "@/data/countries";

export const metadata: Metadata = {
  title: "Migration planning guides",
  description:
    "Plain-English guides explaining routes without a job offer, relocation costs in naira, common mistakes, document preparation and country comparisons.",
};

export default function GuidesIndexPage() {
  const [featured, ...rest] = MIGRATION_GUIDES;
  const featuredMedia = COUNTRY_MEDIA[featured.coverCountry];

  return (
    <>
      <PageHeader
        eyebrow="Planning guides"
        eyebrowAccent="document"
        eyebrowTone="brand"
        title="Practical guides for planning your move"
        description="Plain-English explainers based on official government rules. Understand your options, avoid costly mistakes and prepare your documents before applying."
      >
        <div className="flex flex-wrap gap-2.5">
          <Button asChild variant="brand">
            <Link href="/eligibility">
              Get my free report <ArrowRight />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/pathways">Explore pathways by goal</Link>
          </Button>
        </div>
      </PageHeader>

      <Section className="space-y-12">
        {/* Featured Editorial Story */}
        <Link
          href={`/guides/${featured.slug}`}
          className="group card-interactive grid overflow-hidden rounded-2xl border bg-white shadow-[var(--shadow-card)] lg:grid-cols-[1.1fr_1fr]"
        >
          <div className="relative aspect-[16/10] w-full overflow-hidden bg-navy-900 lg:aspect-auto lg:min-h-[340px]">
            <Image
              src={featuredMedia.image}
              alt={featuredMedia.alt}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 55vw"
              className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-navy-950/65 via-transparent to-transparent" />
            <div className="absolute left-4 top-4">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-950/80 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
                <BookOpen className="size-3 text-accent-200" /> Featured guide
              </span>
            </div>
          </div>

          <div className="flex flex-col justify-between p-6 sm:p-8">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <Badge variant="brand">{GUIDE_CATEGORY_LABEL[featured.category]}</Badge>
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3.5" /> {featured.readingMinutes} min read
                </span>
              </div>
              <h2 className="font-display mt-3 text-2xl font-semibold leading-snug text-navy-950 group-hover:text-brand-700 sm:text-3xl">
                {featured.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">{featured.summary}</p>
              <ul className="mt-4 space-y-1.5 border-t pt-4">
                {featured.keyTakeaways.slice(0, 2).map((t) => (
                  <li key={t} className="text-xs leading-relaxed text-navy-800">
                    • {t}
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700">
              Read full guide <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </div>
          </div>
        </Link>

        {/* All Guides Editorial Grid */}
        <div>
          <SectionEyebrow accent="dot">Essential reading</SectionEyebrow>
          <h2 className="font-display mt-2 text-2xl font-semibold text-navy-950 sm:text-3xl">
            Costs, comparisons and preparation
          </h2>
          <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {rest.map((g) => {
              const media = COUNTRY_MEDIA[g.coverCountry];
              return (
                <Link
                  key={g.slug}
                  href={`/guides/${g.slug}`}
                  className="group card-interactive flex flex-col overflow-hidden rounded-2xl border bg-white shadow-[var(--shadow-card)]"
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-navy-900">
                    <Image
                      src={media.image}
                      alt={media.alt}
                      fill
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-navy-950/65 via-transparent to-transparent" />
                    <span className="absolute bottom-3 left-3 rounded-md bg-navy-950/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                      {GUIDE_CATEGORY_LABEL[g.category]}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center justify-between gap-2 text-xs text-muted">
                      <span>{g.countries.slice(0, 3).map(countryName).join(" · ")}</span>
                      <span className="inline-flex shrink-0 items-center gap-1">
                        <Clock className="size-3" /> {g.readingMinutes} min
                      </span>
                    </div>
                    <h3 className="font-display mt-2 text-lg font-semibold leading-snug text-navy-950 group-hover:text-brand-700">
                      {g.title}
                    </h3>
                    <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{g.summary}</p>
                    <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-brand-700">
                      Read guide <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Connected Practical Planning Tools */}
        <div className="rounded-2xl border bg-surface p-6 sm:p-8">
          <SectionEyebrow tone="brand" accent="roadmap">Planning toolkit</SectionEyebrow>
          <h2 className="font-display mt-2 text-2xl font-semibold text-navy-950">
            Turn what you read into your own numbers
          </h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { href: "/calculator", icon: Calculator, title: "Cost calculator", desc: "Estimate visa fees and living funds in naira." },
              { href: "/compare", icon: Scale, title: "Compare countries", desc: "Put any two destinations side by side." },
              { href: "/documents", icon: FileCheck2, title: "Document tracker", desc: "Track transcripts, tests and clearances." },
              { href: "/roadmap", icon: Map, title: "Migration roadmap", desc: "Follow staged milestones toward moving." },
            ].map((tool) => (
              <Link
                key={tool.href}
                href={tool.href}
                className="group rounded-xl border bg-white p-4 transition-all hover:border-brand-600/40 hover:shadow-[var(--shadow-soft)]"
              >
                <tool.icon className="size-4.5 text-brand-700" />
                <p className="mt-2.5 text-sm font-semibold text-navy-950 group-hover:text-brand-700">{tool.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted">{tool.desc}</p>
              </Link>
            ))}
          </div>
        </div>
      </Section>
    </>
  );
}
