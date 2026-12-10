import Link from "next/link";
import { ArrowRight, Check, ClipboardList, FileCheck, FileText, Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { countries } from "@/data/countries";
import { pathways, pathwaysFor } from "@/data/pathways";
import { products } from "@/data/products";
import { formatNaira } from "@/lib/utils";
import { CountryMark } from "@/components/site/country-mark";

const threeSteps = [
  {
    icon: ClipboardList,
    title: "Tell us about yourself",
    body: "Choose the countries you are interested in and answer a few simple questions about your education, work, language score and budget.",
  },
  {
    icon: FileCheck,
    title: "Get your free report",
    body: "Receive a useful free migration report straight away, plus a saved link emailed to you so you can return to it on any device.",
  },
  {
    icon: FileText,
    title: "Unlock your full plan if you want more details",
    body: "If you want a country-by-country breakdown, itemised naira budget, document checklist and PDF, unlock the Full Migration Report for ₦3,000 once.",
  },
];

const freeIncludes = [
  "Basic summary of your migration profile",
  "Countries worth exploring across all 5 destinations",
  "General overview of possible visa options",
  "Basic eligibility insights",
  "Broad relocation cost estimate in naira",
  "General document checklist and next steps",
  "Secure link emailed to you so you do not lose your report",
];

const faqs = [
  {
    q: "What does JapaPlan actually do?",
    a: "JapaPlan helps you figure out where to start if you are thinking about moving abroad. You answer a few simple questions and get a clear report showing which countries and visa options may suit you, rough costs in naira, documents to prepare and what to do next.",
  },
  {
    q: "Is JapaPlan a travel agent or immigration consultant?",
    a: "No. JapaPlan is a planning tool. We do not submit visa applications, offer jobs, act as agents or guarantee visa approval. Only the official immigration authority of each country can decide a visa application.",
  },
  {
    q: "Which countries does JapaPlan cover?",
    a: "JapaPlan currently covers five destination countries: Canada, the United Kingdom, Australia, New Zealand and Germany.",
  },
  {
    q: "Do I have to pay before seeing my report?",
    a: "No. You get your Free Migration Report (₦0) straight after completing the short assessment. You only pay ₦3,000 once if you decide you want the Full Migration Report with deeper detail and a downloadable PDF.",
  },
  {
    q: "Why do you ask for my email address?",
    a: "We use your email address to send you a secure link to your free report so you can open it again later on any phone or computer. You do not have to sign up for marketing emails or WhatsApp updates to receive your report.",
  },
  {
    q: "Where does the immigration information come from?",
    a: "All visa routes and government fees come from official government immigration websites for Canada (IRCC), the UK (GOV.UK), Australia (Home Affairs), New Zealand (Immigration New Zealand) and Germany (Make it in Germany). Always confirm current rules on those official links before applying.",
  },
  {
    q: "How do payments work?",
    a: "The Full Migration Report costs a one-time payment of ₦3,000 processed securely in naira by Bachs (bank transfer or card). There are no subscriptions. The processing fee and final total are shown clearly before you pay, and every payment is checked with Bachs on our server before unlocking your report.",
  },
  {
    q: "What if I bought a report earlier and change phones?",
    a: "Open your saved report link from your email, or visit Data & purchases and enter the payment ID from your confirmation page or receipt (it starts with chk_). Your purchase is restored free of charge.",
  },
];

export default function HomePage() {
  const fullReport = products.bundle;

  return (
    <>
      {/* Hero */}
      <section className="border-b bg-gradient-to-b from-surface to-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.15fr_1fr] lg:items-center">
          <div>
            <Badge variant="brand" className="mb-5">
              Canada · UK · Australia · New Zealand · Germany
            </Badge>
            <h1 className="text-[34px] font-semibold leading-[1.1] tracking-tight text-navy-950 sm:text-5xl">
              Thinking about moving abroad?
            </h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-muted">
              Find out which countries may suit you, how much you might need and what to do next.
            </p>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
              Moving abroad can be confusing. JapaPlan explains your options in plain English so you know where to start before spending money on tests or applications.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg">
                <Link href="/eligibility">
                  Get my free migration report <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/countries">Explore all 5 countries</Link>
              </Button>
            </div>
            <p className="mt-4 text-sm text-muted">
              Free report takes 3 minutes · No account needed · Full report is {formatNaira(fullReport.priceNgn)} once (optional)
            </p>
          </div>

          <Card className="shadow-[var(--shadow-raised)]">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-medium text-muted">What your free report shows</CardTitle>
                <Badge variant="outline">Example</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl bg-surface p-4">
                <p className="text-xs text-muted">Countries worth exploring</p>
                <p className="mt-1 font-semibold">Canada, Germany and New Zealand</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge variant="brand">
                    <Check /> Education matched
                  </Badge>
                  <Badge variant="brand">
                    <Check /> Work experience
                  </Badge>
                  <Badge variant="warn">English test next</Badge>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border p-3">
                  <p className="text-xs text-muted">Countries checked</p>
                  <p className="mt-1 text-lg font-semibold">5 destinations</p>
                </div>
                <div className="rounded-xl border p-3">
                  <p className="text-xs text-muted">Cost guide in</p>
                  <p className="mt-1 text-lg font-semibold">Naira (₦)</p>
                </div>
              </div>
              <div className="space-y-2">
                {["Your profile & matching countries", "Possible visa options & documents", "Broad cost estimate & next steps"].map((s, i) => (
                  <div key={s} className="flex items-center gap-3 text-sm">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-medium text-brand-700">
                      {i + 1}
                    </span>
                    <span className="text-navy-800">{s}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Three simple steps */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">How JapaPlan works in 3 simple steps</h2>
        <p className="mt-2 max-w-2xl text-muted">
          No confusing jargon. Just clear steps to help you understand your options and plan properly.
        </p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {threeSteps.map((s, i) => (
            <Card key={s.title}>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-700">
                    <s.icon className="size-4.5" />
                  </span>
                  <span className="text-xs font-medium text-muted">Step {i + 1}</span>
                </div>
                <CardTitle className="mt-3">{s.title}</CardTitle>
                <CardDescription className="leading-relaxed">{s.body}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
        <div className="mt-6">
          <Button asChild size="lg">
            <Link href="/eligibility">
              Get my free migration report <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>

      {/* Five supported countries */}
      <section className="border-y bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Five supported countries</h2>
              <p className="mt-2 text-muted">
                Compare study, work and residence options across Canada, the United Kingdom, Australia, New Zealand and Germany.
              </p>
            </div>
            <Button asChild variant="outline">
              <Link href="/compare">Compare two countries</Link>
            </Button>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {countries.map((c) => (
              <Link key={c.slug} href={`/countries/${c.slug}`} className="group">
                <Card className="flex h-full flex-col transition-shadow group-hover:shadow-[var(--shadow-raised)]">
                  <CardHeader>
                    <CountryMark code={c.code} />
                    <CardTitle className="mt-3 text-lg">{c.name}</CardTitle>
                    <CardDescription className="line-clamp-3 leading-relaxed">{c.overview}</CardDescription>
                  </CardHeader>
                  <CardContent className="mt-auto">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted">Main options</p>
                    <ul className="mt-2 space-y-1">
                      {pathwaysFor(c.slug).slice(0, 3).map((p) => (
                        <li key={p.slug} className="text-sm text-navy-800">
                          {p.shortName}
                        </li>
                      ))}
                    </ul>
                    <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-brand-700">
                      Explore {c.name} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Popular visa options across all 5 countries */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Popular visa options</h2>
        <p className="mt-2 text-muted">A few of the skilled, study and work options explained in plain English.</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            "canada-express-entry-fsw",
            "uk-health-care-worker",
            "australia-skilled-independent-189",
            "nz-green-list",
            "de-opportunity-card",
          ].map((slug) => {
            const p = pathways.find((x) => x.slug === slug);
            if (!p) return null;
            const c = countries.find((x) => x.slug === p.country)!;
            return (
              <Link key={slug} href={`/countries/${p.country}/${p.slug}`} className="group">
                <Card className="h-full transition-shadow group-hover:shadow-[var(--shadow-raised)]">
                  <CardHeader>
                    <Badge variant="outline" className="w-fit">
                      {c.name}
                    </Badge>
                    <CardTitle className="mt-2 text-base">{p.shortName}</CardTitle>
                    <CardDescription className="leading-relaxed">{p.summary}</CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Simple two-option pricing */}
      <section className="border-y bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Want a more detailed plan?</h2>
            <p className="mt-2 text-muted">
              Get a full breakdown of your options, estimated costs, documents and next steps. Start free and upgrade only if you want more detail.
            </p>
          </div>
          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <Badge variant="outline" className="w-fit">Option 1</Badge>
                <CardTitle className="mt-2 text-xl">Free Migration Report</CardTitle>
                <p className="text-3xl font-semibold">₦0</p>
                <CardDescription>Complete the short assessment and get a useful report straight away.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <ul className="space-y-2.5">
                  {freeIncludes.map((f) => (
                    <li key={f} className="flex gap-2 text-sm text-navy-800">
                      <Check className="mt-0.5 size-4 shrink-0 text-brand-600" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button asChild variant="outline" size="lg" className="w-full">
                  <Link href="/eligibility">Get my free migration report</Link>
                </Button>
              </CardContent>
            </Card>

            <Card className="border-2 border-navy-950 shadow-[var(--shadow-raised)]">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <Badge variant="brand">Option 2 · Complete plan</Badge>
                  <Lock className="size-4 text-muted" />
                </div>
                <CardTitle className="mt-2 text-xl">{fullReport.name}</CardTitle>
                <p className="text-3xl font-semibold">{formatNaira(fullReport.priceNgn)}</p>
                <CardDescription>One-time payment. No subscriptions. Covers all 5 countries relevant to your profile.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <ul className="space-y-2.5">
                  {fullReport.includes.map((f) => (
                    <li key={f} className="flex gap-2 text-sm text-navy-800">
                      <Check className="mt-0.5 size-4 shrink-0 text-brand-600" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button asChild variant="brand" size="lg" className="w-full">
                  <Link href="/checkout?product=bundle">Get my full report for ₦3,000</Link>
                </Button>
                <p className="flex items-center justify-center gap-1.5 text-xs text-muted">
                  <ShieldCheck className="size-3.5" /> Secure one-time naira payment via Bachs. Processing fee shown before you pay.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Frequently asked questions</h2>
            <p className="mt-2 text-muted">
              Still have a question? Read our <Link href="/disclaimer" className="text-brand-700 hover:underline">disclaimer</Link> or{" "}
              <Link href="/contact" className="text-brand-700 hover:underline">contact us</Link>.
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

      {/* Final CTA */}
      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-navy-950 p-8 text-white sm:flex-row sm:items-center sm:p-10">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Get a plan based on your situation</h2>
            <p className="mt-2 text-white/75">Answer a few simple questions and see your free migration report in about 3 minutes.</p>
          </div>
          <Button asChild size="lg" variant="brand">
            <Link href="/eligibility">
              Get my free migration report <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
