import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Check,
  ClipboardList,
  Clock,
  Compass,
  FileCheck,
  FileText,
  GraduationCap,
  HeartPulse,
  Home,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { countries, countryName } from "@/data/countries";
import { pathways, pathwaysFor } from "@/data/pathways";
import { products } from "@/data/products";
import { COUNTRY_MEDIA, HERO_MEDIA } from "@/data/country-media";
import { GUIDE_CATEGORY_LABEL, MIGRATION_GUIDES, MIGRATION_INTERESTS } from "@/data/guides";
import { formatNaira } from "@/lib/utils";
import { DestinationCard } from "@/components/site/destination-card";
import { RouteArcGraphic, SectionEyebrow } from "@/components/site/brand-visuals";

const INTEREST_ICON = {
  work: Briefcase,
  "permanent-residence": Home,
  study: GraduationCap,
  healthcare: HeartPulse,
  "no-job-offer": Sparkles,
  family: Users,
} as const;

const threeSteps = [
  {
    step: "01",
    icon: ClipboardList,
    title: "Tell us about yourself",
    body: "Choose the countries you are interested in and answer a few simple questions about your age, education, work field, language score and budget.",
  },
  {
    step: "02",
    icon: FileCheck,
    title: "Get your free report",
    body: "See your starting point straight away, with matching countries, initial visa suggestions and a general cost range, plus a saved link emailed to you.",
  },
  {
    step: "03",
    icon: FileText,
    title: "Unlock your full plan if you want more details",
    body: "Upgrade once for ₦3,000 to open the complete 5-country breakdown, requirement checks, itemised naira budget, document checklist, roadmap and PDF.",
  },
];

const freeIncludes = [
  "Basic summary of your migration profile",
  "Countries worth exploring from our 5 supported destinations",
  "One or two initial visa pathway suggestions",
  "Broad eligibility indication based on your answers",
  "General relocation cost range in naira",
  "Basic recommended next steps and saved link by email",
];

const featuredPathwaySlugs = [
  { slug: "canada-express-entry-fsw", icon: Compass, label: "Points residence" },
  { slug: "uk-health-care-worker", icon: HeartPulse, label: "Healthcare work" },
  { slug: "australia-skilled-independent-189", icon: Briefcase, label: "Skilled points" },
  { slug: "nz-green-list", icon: ShieldCheck, label: "In-demand roles" },
  { slug: "de-opportunity-card", icon: GraduationCap, label: "Job-seeker entry" },
] as const;

const faqs = [
  {
    q: "What does JapaPlan actually do?",
    a: "JapaPlan helps you explore destination countries, understand official visa pathways and estimate realistic relocation costs in naira. You can browse guides freely or answer a few simple questions to get a personalised migration report.",
  },
  {
    q: "What is the difference between the Free Report and the Full Migration Report?",
    a: "The Free Migration Report (₦0) gives you an honest starting point: your profile summary, countries worth exploring, one or two possible options, a broad cost range and basic next steps. The Full Migration Report (₦3,000 once) goes much deeper with all 5 countries compared, requirement-by-requirement eligibility checks, an itemised naira budget with a monthly savings target, a personalised document checklist, a dated step-by-step roadmap and a downloadable PDF.",
  },
  {
    q: "Is JapaPlan a travel agent or immigration consultant?",
    a: "No. JapaPlan is a planning tool. We do not submit visa applications, offer jobs, act as agents or guarantee visa approval. Only the official immigration authority of each country can decide a visa application.",
  },
  {
    q: "Which countries does JapaPlan cover?",
    a: "JapaPlan covers five destination countries: Canada, the United Kingdom, Australia, New Zealand and Germany.",
  },
  {
    q: "Why do you ask for my email address?",
    a: "We use your email address to send you a secure link to your report so you can return to it later on any phone or computer. You do not have to sign up for marketing emails or WhatsApp updates to receive your report.",
  },
  {
    q: "Where does the immigration information come from?",
    a: "All visa routes and government fees come from official government immigration websites for Canada (IRCC), the UK (GOV.UK), Australia (Home Affairs), New Zealand (Immigration New Zealand) and Germany (Make it in Germany). Always confirm current rules on those official links before applying.",
  },
  {
    q: "How do payments work?",
    a: "The Full Migration Report costs a one-time payment of ₦3,000 processed securely in naira by Bachs (bank transfer or card). There are no subscriptions. The processing fee and final total are shown clearly before you pay, and every payment is verified with Bachs on our server before unlocking your report.",
  },
  {
    q: "What if I bought a report earlier and change phones?",
    a: "Open your saved report link from your email, or visit Data & purchases and enter the payment ID from your confirmation page or receipt (it starts with chk_). Your purchase is restored free of charge.",
  },
];

export default function HomePage() {
  const fullReport = products.bundle;
  const canada = countries.find((c) => c.slug === "canada")!;
  const uk = countries.find((c) => c.slug === "united-kingdom")!;
  const australia = countries.find((c) => c.slug === "australia")!;
  const nz = countries.find((c) => c.slug === "new-zealand")!;
  const germany = countries.find((c) => c.slug === "germany")!;

  const leadGuide = MIGRATION_GUIDES[0];
  const leadGuideMedia = COUNTRY_MEDIA[leadGuide.coverCountry];
  const secondaryGuides = MIGRATION_GUIDES.slice(1, 4);

  return (
    <>
      {/* Editorial Hero */}
      <section className="relative overflow-hidden border-b bg-background">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.08fr_1fr] lg:items-center lg:py-20">
          <div>
            <SectionEyebrow accent="destinations">Canada · UK · Australia · New Zealand · Germany</SectionEyebrow>
            <h1 className="font-display mt-5 text-[38px] font-semibold leading-[1.06] tracking-tight text-navy-950 sm:text-[54px]">
              Your move abroad starts with a plan.
            </h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-navy-800 sm:text-lg">
              Explore your options, understand the costs and find out what it takes to move to another country.
            </p>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted">
              Browse destination guides, compare real visa routes by goal, or answer a few plain-English questions to get a personalised starting report in naira.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" variant="brand">
                <Link href="/eligibility">
                  Get my free report <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/countries">Explore countries</Link>
              </Button>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 border-t pt-5 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-brand-600" /> Takes about 3 minutes
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-brand-600" /> Free starting report (₦0)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Wallet className="size-3.5 text-accent-600" /> Full plan {formatNaira(fullReport.priceNgn)} once
              </span>
            </div>
          </div>

          {/* Composed Editorial Visual */}
          <div className="relative">
            <div className="relative aspect-[16/11] w-full overflow-hidden rounded-2xl border bg-navy-900 shadow-[var(--shadow-elevated)]">
              <Image
                src={HERO_MEDIA.image}
                alt={HERO_MEDIA.alt}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 48vw"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-navy-950/75 via-navy-950/15 to-transparent" />
              <div className="absolute inset-x-5 bottom-5 flex flex-wrap items-end justify-between gap-3 text-white">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent-200">
                    Migration planning dossier
                  </p>
                  <p className="font-display mt-1 text-xl font-medium">5 destinations · Official government sources</p>
                </div>
                <span className="rounded-lg border border-white/25 bg-navy-950/70 px-3 py-1.5 font-mono text-xs text-white backdrop-blur-sm">
                  ₦ Naira estimates
                </span>
              </div>
            </div>

            {/* Anchored summary strip below photo */}
            <div className="mt-4 grid grid-cols-3 gap-3">
              {[
                { label: "Countries", value: "5", sub: "CA, UK, AU, NZ, DE" },
                { label: "Visa routes", value: `${pathways.length}`, sub: "Official sources" },
                { label: "Guides", value: `${MIGRATION_GUIDES.length}`, sub: "Plain English" },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border bg-white px-3.5 py-3 shadow-[var(--shadow-soft)]">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted">{item.label}</p>
                  <p className="font-display mt-0.5 text-xl font-semibold text-navy-950">{item.value}</p>
                  <p className="text-[11px] text-muted">{item.sub}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Interest-Based Discovery Hub (Inspired by japan-guide's "Find your interest") */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <SectionEyebrow tone="brand" accent="pathway">Explore by goal</SectionEyebrow>
            <h2 className="font-display mt-2.5 text-3xl font-semibold tracking-tight text-navy-950">
              Start with what you want to achieve.
            </h2>
            <p className="mt-2 text-sm text-muted">
              Not sure which country fits yet? Pick your goal to jump straight to relevant visa routes and guides.
            </p>
          </div>
          <Button asChild variant="outline">
            <Link href="/pathways">Browse all {pathways.length} pathways</Link>
          </Button>
        </div>

        <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MIGRATION_INTERESTS.map((interest) => {
            const Icon = INTEREST_ICON[interest.filterKey];
            return (
              <Link
                key={interest.id}
                href={interest.href}
                className="group flex items-start gap-3.5 rounded-2xl border bg-white p-4 transition-all hover:border-brand-600/40 hover:shadow-[var(--shadow-card)] sm:p-5"
              >
                <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl bg-surface text-brand-700 transition-colors group-hover:bg-brand-50">
                  <Icon className="size-4.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-navy-950 group-hover:text-brand-700 sm:text-[15px]">
                      {interest.title}
                    </h3>
                    <ArrowRight className="size-3.5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand-700" />
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{interest.description}</p>
                  <p className="mt-2 font-mono text-[11px] text-accent-600">
                    {interest.countries.slice(0, 3).map(countryName).join(" · ")}
                    {interest.countries.length > 3 ? ` +${interest.countries.length - 3}` : ""}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Five Destination Countries: Asymmetric Editorial Photo Grid */}
      <section className="border-y bg-surface py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <SectionEyebrow accent="location">Destinations</SectionEyebrow>
              <h2 className="font-display mt-3 text-3xl font-semibold tracking-tight text-navy-950 sm:text-4xl">
                Five country hubs, explained clearly.
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted sm:text-[15px]">
                Open any destination to explore its visa routes, language rules, official fees in naira, documents and practical planning guides.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href="/compare">Compare two countries</Link>
              </Button>
              <Button asChild variant="ghost">
                <Link href="/countries">
                  All guides <ArrowRight />
                </Link>
              </Button>
            </div>
          </div>

          <div className="mt-9 grid gap-5 md:grid-cols-3">
            <DestinationCard country={canada} pathways={pathwaysFor(canada.slug)} featured />
            <DestinationCard country={uk} pathways={pathwaysFor(uk.slug)} />
            <DestinationCard country={australia} pathways={pathwaysFor(australia.slug)} />
            <DestinationCard country={nz} pathways={pathwaysFor(nz.slug)} />
            <DestinationCard country={germany} pathways={pathwaysFor(germany.slug)} />
          </div>
        </div>
      </section>

      {/* Featured Editorial Migration Guides (Inspired by japan-guide Featured Stories) */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <SectionEyebrow tone="brand" accent="document">Planning guides</SectionEyebrow>
            <h2 className="font-display mt-3 text-3xl font-semibold tracking-tight text-navy-950 sm:text-4xl">
              Practical reading before you apply.
            </h2>
            <p className="mt-2 text-sm text-muted sm:text-[15px]">
              Clear explainers covering job-offer rules, naira budgets, common mistakes and country comparisons.
            </p>
          </div>
          <Button asChild variant="outline">
            <Link href="/guides">
              All {MIGRATION_GUIDES.length} guides <ArrowRight />
            </Link>
          </Button>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1.15fr_1fr]">
          {/* Lead Featured Story */}
          <Link
            href={`/guides/${leadGuide.slug}`}
            className="group card-interactive flex flex-col overflow-hidden rounded-2xl border bg-white shadow-[var(--shadow-card)]"
          >
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-navy-900">
              <Image
                src={leadGuideMedia.image}
                alt={leadGuideMedia.alt}
                fill
                sizes="(max-width: 1024px) 100vw, 55vw"
                className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-navy-950/75 via-navy-950/15 to-transparent" />
              <span className="absolute left-4 top-4 rounded-md bg-navy-950/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                {GUIDE_CATEGORY_LABEL[leadGuide.category]}
              </span>
            </div>
            <div className="flex flex-1 flex-col p-6">
              <div className="flex items-center gap-3 text-xs text-muted">
                <span>{leadGuide.countries.map(countryName).join(" · ")}</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3" /> {leadGuide.readingMinutes} min read
                </span>
              </div>
              <h3 className="font-display mt-2 text-2xl font-semibold leading-snug text-navy-950 group-hover:text-brand-700">
                {leadGuide.title}
              </h3>
              <p className="mt-2.5 flex-1 text-sm leading-relaxed text-muted">{leadGuide.summary}</p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700">
                Read guide <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </span>
            </div>
          </Link>

          {/* Compact Editorial Guide List */}
          <div className="flex flex-col divide-y overflow-hidden rounded-2xl border bg-white shadow-[var(--shadow-card)]">
            {secondaryGuides.map((g) => {
              const gMedia = COUNTRY_MEDIA[g.coverCountry];
              return (
                <Link
                  key={g.slug}
                  href={`/guides/${g.slug}`}
                  className="group flex flex-1 items-center gap-4 p-4 transition-colors hover:bg-surface/60 sm:p-5"
                >
                  <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-navy-900">
                    <Image
                      src={gMedia.image}
                      alt={gMedia.alt}
                      fill
                      sizes="80px"
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="font-semibold uppercase tracking-wider text-accent-600">
                        {GUIDE_CATEGORY_LABEL[g.category]}
                      </span>
                      <span className="text-muted">· {g.readingMinutes} min</span>
                    </div>
                    <h3 className="font-display mt-1 text-base font-semibold leading-snug text-navy-950 group-hover:text-brand-700">
                      {g.title}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">{g.summary}</p>
                  </div>
                </Link>
              );
            })}
            <div className="bg-surface/60 px-5 py-3.5">
              <Link href="/calculator" className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline">
                Or open the free naira cost calculator directly <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* How JapaPlan Works: Split Corridor Visual + Numbered Steps */}
      <section className="border-y bg-surface py-16 sm:py-20">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
          <div className="space-y-5">
            <SectionEyebrow tone="brand" accent="number" marker="01">How it works</SectionEyebrow>
            <h2 className="font-display text-3xl font-semibold tracking-tight text-navy-950 sm:text-4xl">
              Three clear steps from curiosity to a real plan.
            </h2>
            <p className="text-sm leading-relaxed text-muted sm:text-[15px]">
              You do not need immigration knowledge before you start. Answer plain-English questions, get your free overview first, and upgrade only if you want the complete action plan.
            </p>
            <RouteArcGraphic />
          </div>

          <ol className="divide-y rounded-2xl border bg-white shadow-[var(--shadow-card)]">
            {threeSteps.map((s) => (
              <li key={s.step} className="flex gap-4 p-5 sm:p-6">
                <div className="flex flex-col items-center gap-2">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface text-brand-700">
                    <s.icon className="size-5" />
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-accent-600">{s.step}</span>
                </div>
                <div>
                  <h3 className="font-display text-lg font-semibold text-navy-950">{s.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.body}</p>
                </div>
              </li>
            ))}
            <li className="bg-surface/60 p-5 sm:px-6">
              <Button asChild size="lg" className="w-full sm:w-auto">
                <Link href="/eligibility">
                  Start my free assessment <ArrowRight />
                </Link>
              </Button>
            </li>
          </ol>
        </div>
      </section>

      {/* Popular Visa Options: Clean Editorial Index Rows */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <SectionEyebrow tone="brand" accent="pathway">Popular pathways</SectionEyebrow>
            <h2 className="font-display mt-3 text-3xl font-semibold tracking-tight text-navy-950">
              One standout route in each country
            </h2>
            <p className="mt-2 text-sm text-muted">
              Every pathway includes official government fees, basic requirements and plain-English guidance.
            </p>
          </div>
          <Button asChild variant="outline">
            <Link href="/pathways">View all {pathways.length} pathways</Link>
          </Button>
        </div>

        <div className="mt-8 divide-y overflow-hidden rounded-2xl border bg-white shadow-[var(--shadow-card)]">
          {featuredPathwaySlugs.map(({ slug, icon: Icon, label }) => {
            const p = pathways.find((x) => x.slug === slug);
            if (!p) return null;
            const c = countries.find((x) => x.slug === p.country)!;
            return (
              <Link
                key={slug}
                href={`/countries/${p.country}/${p.slug}`}
                className="group flex flex-col gap-4 p-5 transition-colors hover:bg-surface/70 sm:flex-row sm:items-center sm:justify-between sm:px-6"
              >
                <div className="flex items-start gap-4">
                  <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl bg-surface text-brand-700 transition-colors group-hover:bg-brand-50">
                    <Icon className="size-4.5" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent-600">
                        {c.name}
                      </span>
                      <span className="text-xs text-muted">· {label}</span>
                    </div>
                    <h3 className="mt-0.5 text-base font-semibold text-navy-950 group-hover:text-brand-700">
                      {p.name}
                    </h3>
                    <p className="mt-1 max-w-2xl text-sm text-muted">{p.summary}</p>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-brand-700">
                  Read guide <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Two-Option Report Comparison: Starting Point vs Full Migration Plan */}
      <section className="border-y bg-surface py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <SectionEyebrow accent="cost">Two simple options</SectionEyebrow>
            <h2 className="font-display mt-3 text-3xl font-semibold tracking-tight text-navy-950 sm:text-4xl">
              Start free. Upgrade only if you want the full plan.
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-muted sm:text-[15px]">
              Your Free Migration Report shows where you could go. The Full Migration Report gives you the complete breakdown across all five countries for a single one-time fee.
            </p>
          </div>

          <div className="mt-9 grid gap-6 lg:grid-cols-2">
            {/* Free Report Card */}
            <div className="flex flex-col rounded-2xl border bg-white p-6 shadow-[var(--shadow-card)] sm:p-8">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="outline">Option 1 · Starting point</Badge>
                <span className="font-mono text-xs text-muted">No payment needed</span>
              </div>
              <h3 className="font-display mt-4 text-2xl font-semibold text-navy-950">Free Migration Report</h3>
              <p className="font-display mt-2 text-4xl font-semibold text-navy-950">₦0</p>
              <p className="mt-2 text-sm text-muted">
                Understand your starting point and most relevant options in about 3 minutes.
              </p>

              <ul className="mt-6 flex-1 space-y-3 border-t pt-6">
                {freeIncludes.map((f) => (
                  <li key={f} className="flex gap-2.5 text-sm text-navy-800">
                    <Check className="mt-0.5 size-4 shrink-0 text-brand-600" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <Button asChild variant="outline" size="lg" className="mt-7 w-full">
                <Link href="/eligibility">
                  Get my free report <ArrowRight />
                </Link>
              </Button>
            </div>

            {/* Full Migration Report Card: Deep Forest-Navy Editorial Contrast */}
            <div className="flex flex-col rounded-2xl bg-navy-950 p-6 text-white shadow-[var(--shadow-elevated)] sm:p-8">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-600/25 px-3 py-1 text-xs font-medium text-brand-100">
                  Option 2 · Complete plan
                </span>
                <Lock className="size-4 text-accent-200" />
              </div>
              <h3 className="font-display mt-4 text-2xl font-semibold text-white">{fullReport.name}</h3>
              <div className="mt-2 flex items-baseline gap-2">
                <p className="font-display text-4xl font-semibold text-white">{formatNaira(fullReport.priceNgn)}</p>
                <span className="text-xs text-white/65">one-time payment</span>
              </div>
              <p className="mt-2 text-sm text-white/75">
                Everything you need to plan seriously across Canada, the UK, Australia, New Zealand and Germany.
              </p>

              <ul className="mt-6 flex-1 space-y-3 border-t border-white/10 pt-6">
                {fullReport.includes.map((f) => (
                  <li key={f} className="flex gap-2.5 text-sm text-white/90">
                    <Check className="mt-0.5 size-4 shrink-0 text-accent-200" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <Button asChild variant="accent" size="lg" className="mt-7 w-full">
                <Link href="/checkout?product=bundle">
                  Unlock my full report for ₦3,000 <ArrowRight />
                </Link>
              </Button>
              <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-white/65">
                <ShieldCheck className="size-3.5 text-brand-100" /> Secure naira payment via Bachs. Processing fee shown before you pay.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.55fr]">
          <div>
            <SectionEyebrow tone="brand" accent="dot">Common questions</SectionEyebrow>
            <h2 className="font-display mt-3 text-3xl font-semibold tracking-tight text-navy-950">
              Straight answers before you start
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Still unsure about something? Read our{" "}
              <Link href="/disclaimer" className="font-medium text-brand-700 hover:underline">
                disclaimer
              </Link>{" "}
              or{" "}
              <Link href="/contact" className="font-medium text-brand-700 hover:underline">
                get in touch
              </Link>
              .
            </p>
          </div>
          <Card>
            <CardContent className="py-2">
              <Accordion type="single" collapsible>
                {faqs.map((f, i) => (
                  <AccordionItem key={f.q} value={`f${i}`}>
                    <AccordionTrigger>{f.q}</AccordionTrigger>
                    <AccordionContent>{f.a}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Final Editorial CTA */}
      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-20">
        <div className="relative overflow-hidden rounded-2xl bg-navy-950 p-8 text-white shadow-[var(--shadow-elevated)] sm:p-12">
          <div className="relative z-10 flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <SectionEyebrow tone="light" accent="none">Ready to see where you stand?</SectionEyebrow>
              <h2 className="font-display mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                Get a clear starting point in three minutes.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/75 sm:text-[15px]">
                Answer a few simple questions, compare all five countries and receive your free report straight away with a saved link emailed to you.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" variant="accent">
                <Link href="/eligibility">
                  Get my free report <ArrowRight />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-white/25 bg-transparent text-white hover:bg-white/10"
              >
                <Link href="/guides">Read planning guides</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
