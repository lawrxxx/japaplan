import Link from "next/link";
import { ArrowRight, Calculator, Check, ClipboardCheck, Compass, FileText, Lock, Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { countries } from "@/data/countries";
import { pathways, pathwaysFor } from "@/data/pathways";
import { productList } from "@/data/products";
import { formatNaira } from "@/lib/utils";
import { CountryMark } from "@/components/site/country-mark";
import { RCIP_PATHWAY_SLUG } from "@/data/rcip";

const steps = [
  { icon: Compass, title: "Explore your options", body: "Compare Canada, the UK and Australia and the main routes people use to move." },
  { icon: ClipboardCheck, title: "Check your eligibility", body: "Answer a few questions and see which pathways fit your age, education, experience and budget." },
  { icon: Calculator, title: "Estimate your costs", body: "See official fees and your own estimates in naira, with proof of funds kept separate." },
  { icon: Route, title: "Follow your roadmap", body: "Work through clear stages for your pathway, tick off tasks and track your documents." },
];

const free = [
  "Browse supported countries and pathways",
  "Basic eligibility checker",
  "Basic cost calculator in naira",
  "General document checklists",
  "Compare two destinations",
  "Save your progress on this device",
];

const faqs = [
  {
    q: "Is JapaPlan an immigration consultancy?",
    a: "No. JapaPlan is a planning tool. It helps you understand official requirements and organise your preparation. It does not submit applications, issue visas, guarantee approval or provide regulated immigration advice.",
  },
  {
    q: "Can JapaPlan guarantee I'll get a visa?",
    a: "No. Only the immigration authority decides. Our eligibility results are a preliminary check based on what you tell us and simplified rules from official guidance — use them to plan, then confirm on the official website.",
  },
  {
    q: "Where does the immigration information come from?",
    a: "From the official government websites for each country: IRCC (Canada), UK Visas and Immigration (UK) and the Department of Home Affairs (Australia). Each requirement links to its source and shows whether it has been verified. Always confirm on the official site before paying any fee.",
  },
  {
    q: "Do I need to create an account?",
    a: "No. Your profile, progress and reports are saved in your browser on this device. You can export a backup file at any time. Clearing your browser data will remove them.",
  },
  {
    q: "How do payments work?",
    a: "Premium reports are one-time payments in naira, by bank transfer or card, processed by Bachs. You pay a small processing fee, shown before you pay. There are no subscriptions. Every payment is verified on our server with Bachs before anything is unlocked, and you're never charged twice for something you already own.",
  },
  {
    q: "What if I change device or clear my browser?",
    a: "Go to Data & purchases and enter the payment ID shown on your confirmation page (it starts with chk_). Your purchase is unlocked again, and if the new device has no saved answers we bring back the answers you gave when you paid. Rebuilding a report you own is free.",
  },
  {
    q: "Are the costs exact?",
    a: "Official fees come from government fee tables and are converted to naira at exchange rates you can change. Other costs — tests, medicals, flights, accommodation — are your own estimates. Treat totals as a planning guide, not a quote.",
  },
];

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="border-b bg-gradient-to-b from-surface to-white">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.15fr_1fr] lg:items-center">
          <div>
            <Badge variant="brand" className="mb-5">
              For people planning their move from Nigeria
            </Badge>
            <h1 className="text-[34px] font-semibold leading-[1.1] tracking-tight text-navy-950 sm:text-5xl">
              Your japa journey deserves a proper plan.
            </h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-muted">
              JapaPlan helps people in Nigeria understand the main ways to move to Canada, the UK or Australia, see roughly what it costs in naira, and know what to do next — step by step, in plain English.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg">
                <Link href="/eligibility">
                  Start planning <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/countries">Explore countries</Link>
              </Button>
            </div>
            <p className="mt-4 text-sm text-muted">Free to start · No account needed · Your data stays on your device</p>
          </div>

          <Card className="shadow-[var(--shadow-raised)]">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-medium text-muted">Example plan preview</CardTitle>
                <Badge variant="outline">Sample</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl bg-surface p-4">
                <p className="text-xs text-muted">Closest match</p>
                <p className="mt-1 font-semibold">UK Health and Care Worker visa</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge variant="brand">
                    <Check /> Occupation
                  </Badge>
                  <Badge variant="brand">
                    <Check /> Education
                  </Badge>
                  <Badge variant="warn">Language test needed</Badge>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border p-3">
                  <p className="text-xs text-muted">Stages</p>
                  <p className="mt-1 text-lg font-semibold">7</p>
                </div>
                <div className="rounded-xl border p-3">
                  <p className="text-xs text-muted">Costs shown in</p>
                  <p className="mt-1 text-lg font-semibold">Naira</p>
                </div>
              </div>
              <div className="space-y-2">
                {["Research and eligibility", "Examinations and assessments", "Document preparation"].map((s, i) => (
                  <div key={s} className="flex items-center gap-3 text-sm">
                    <span className={`grid size-6 place-items-center rounded-full text-xs ${i === 0 ? "bg-brand-600 text-white" : "bg-surface-2 text-navy-700"}`}>
                      {i === 0 ? <Check className="size-3.5" /> : i + 1}
                    </span>
                    <span className={i === 0 ? "text-muted line-through" : ""}>{s}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Quick answers */}
      <section aria-labelledby="quick" className="mx-auto max-w-6xl px-4 pt-14 sm:px-6">
        <h2 id="quick" className="text-2xl font-semibold tracking-tight sm:text-3xl">JapaPlan in 30 seconds</h2>
        <dl className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["What is it?", "A free planning tool that explains visa routes, estimates costs and gives you a step-by-step roadmap. It is not a visa agent and can't guarantee a visa."],
            ["Who is it for?", "Nigerians thinking about studying, working or settling in Canada, the UK or Australia — especially if you don't know where to start."],
            ["What's free?", "The eligibility check, pathway guides, cost calculator, roadmap, document checklist and comparisons. No account needed."],
            ["What's paid?", `Optional one-time reports from ${formatNaira(500)} to ${formatNaira(3000)}, paid in naira by bank transfer or card, plus a small processing fee. No subscriptions.`],
            ["How do I start?", "Answer 4 short sets of questions (about 3 minutes). You'll see which routes may fit you and what to do next."],
          ].map(([q, a]) => (
            <div key={q} className="rounded-2xl border bg-white p-4">
              <dt className="font-medium text-navy-950">{q}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-muted">{a}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-5">
          <Button asChild>
            <Link href="/eligibility">
              Check my options (free) <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>

      {/* New pathway */}
      <section aria-labelledby="rcip-new" className="mx-auto max-w-6xl px-4 pt-14 sm:px-6">
        <Card className="border-brand-600 bg-brand-50/40">
          <CardHeader>
            <Badge variant="brand" className="w-fit">New · Canada</Badge>
            <CardTitle id="rcip-new" className="mt-2 text-xl">Build your future in rural Canada</CardTitle>
            <CardDescription className="max-w-2xl leading-relaxed">
              Explore Canada&apos;s Rural Community Immigration Program: a route to permanent residence for skilled workers who take a job with an approved employer in a participating smaller community. See the communities, requirements, costs in naira and an 11-stage roadmap.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 sm:flex-row">
            <Button asChild>
              <Link href={`/eligibility?country=canada&pathway=${RCIP_PATHWAY_SLUG}`}>
                Check my eligibility <ArrowRight />
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/countries/canada/${RCIP_PATHWAY_SLUG}`}>Explore the program</Link>
            </Button>
          </CardContent>
        </Card>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">How JapaPlan works</h2>
        <p className="mt-2 max-w-2xl text-muted">A calm, step-by-step way to go from &ldquo;I want to japa&rdquo; to a plan you can actually follow.</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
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
      </section>

      {/* Destinations */}
      <section className="border-y bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Destinations</h2>
              <p className="mt-2 text-muted">Start with three of the most popular destinations for Nigerians.</p>
            </div>
            <Button asChild variant="outline">
              <Link href="/compare">Compare destinations</Link>
            </Button>
          </div>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {countries.map((c) => (
              <Link key={c.slug} href={`/countries/${c.slug}`} className="group">
                <Card className="h-full transition-shadow group-hover:shadow-[var(--shadow-raised)]">
                  <CardHeader>
                    <CountryMark code={c.code} />
                    <CardTitle className="mt-3 text-lg">{c.name}</CardTitle>
                    <CardDescription className="line-clamp-3 leading-relaxed">{c.overview}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted">Pathways</p>
                    <ul className="mt-2 space-y-1">
                      {pathwaysFor(c.slug).map((p) => (
                        <li key={p.slug} className="text-sm text-navy-800">
                          {p.shortName}
                        </li>
                      ))}
                    </ul>
                    <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-brand-700">
                      View {c.name} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Featured pathways */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Featured pathways</h2>
        <p className="mt-2 text-muted">Routes for students, skilled workers and healthcare professionals.</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {["uk-health-care-worker", "canada-express-entry-fsw", "uk-student", "australia-skilled-independent-189"].map((slug) => {
            const p = pathways.find((x) => x.slug === slug)!;
            const c = countries.find((x) => x.slug === p.country)!;
            return (
              <Link key={slug} href={`/countries/${p.country}/${p.slug}`} className="group">
                <Card className="h-full transition-shadow group-hover:shadow-[var(--shadow-raised)]">
                  <CardHeader>
                    <Badge variant="outline" className="w-fit">
                      {c.name}
                    </Badge>
                    <CardTitle className="mt-2">{p.shortName}</CardTitle>
                    <CardDescription className="leading-relaxed">{p.summary}</CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Free vs premium */}
      <section className="border-y bg-surface">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-16 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Useful for free. Better with a full plan.</h2>
            <p className="mt-3 max-w-lg text-muted">
              Use every planning tool for free. When you want a deeper, personalised picture, unlock a report with one small payment — no subscriptions.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Free</CardTitle>
                <p className="text-2xl font-semibold">₦0</p>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {free.map((f) => (
                    <li key={f} className="flex gap-2 text-sm text-navy-800">
                      <Check className="mt-0.5 size-4 shrink-0 text-brand-600" />
                      {f}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
            <Card className="border-navy-950">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Complete bundle</CardTitle>
                  <Lock className="size-4 text-muted" />
                </div>
                <p className="text-2xl font-semibold">{formatNaira(3000)}</p>
                <p className="text-xs text-muted">One payment. No subscriptions.</p>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {productList[0].includes.slice(0, 6).map((f) => (
                    <li key={f} className="flex gap-2 text-sm text-navy-800">
                      <Check className="mt-0.5 size-4 shrink-0 text-brand-600" />
                      {f}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Pricing preview */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Simple, affordable pricing</h2>
            <p className="mt-2 text-muted">Pay once for what you need. Already bought a report? It counts towards the bundle.</p>
          </div>
          <Button asChild variant="outline">
            <Link href="/pricing">See full pricing</Link>
          </Button>
        </div>
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {productList.map((p) => (
            <div key={p.id} className={`rounded-2xl border bg-white p-5 ${p.featured ? "border-navy-950" : ""}`}>
              <div className="flex items-center gap-2">
                <FileText className="size-4 text-muted" />
                <p className="text-sm font-medium">{p.name}</p>
              </div>
              <p className="mt-3 text-2xl font-semibold">{formatNaira(p.priceNgn)}</p>
              <p className="mt-1 text-sm text-muted">{p.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="border-t bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Frequently asked questions</h2>
            <p className="mt-2 text-muted">
              Still unsure? Read our <Link href="/disclaimer" className="text-brand-700 hover:underline">disclaimer</Link> or{" "}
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

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-navy-950 p-8 text-white sm:flex-row sm:items-center sm:p-10">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Ready to plan your move?</h2>
            <p className="mt-2 text-white/70">It takes about 3 minutes to see your first eligibility preview.</p>
          </div>
          <Button asChild size="lg" variant="brand">
            <Link href="/eligibility">
              Start planning <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
