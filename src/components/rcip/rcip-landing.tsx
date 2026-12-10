import Link from "next/link";
import { AlertTriangle, ArrowRight, Building2, ChevronLeft, ExternalLink, History, Lock, Scale } from "lucide-react";
import { PageHeader, Section } from "@/components/site/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { InfoStatusBadge, SourceList } from "@/components/site/info-status";
import { SelectPathwayButton } from "@/components/site/select-pathway-button";
import { Disclaimer } from "@/components/site/disclaimer";
import { Term } from "@/components/site/term";
import { CommunityDirectory } from "./community-directory";
import { allDesignatedEmployers, RCIP_COPY, RCIP_LINKS, RCIP_PATHWAY_SLUG, RCIP_REQUIREMENTS, RCIP_STAGES, RCIP_TRANSITION, RCIP_VERIFICATION } from "@/data/rcip";
import { products } from "@/data/products";
import type { Pathway } from "@/lib/types";
import { formatDate, formatNaira } from "@/lib/utils";
import { DEFAULT_RATES } from "@/lib/rates";
import { DATASET_COMPILED_ON } from "@/data/meta";

const ELIGIBILITY_HREF = `/eligibility?country=canada&pathway=${RCIP_PATHWAY_SLUG}`;

const SECTIONS = [
  ["overview", "Overview"],
  ["transition", "Pilot to program"],
  ["requirements", "Requirements"],
  ["communities", "Communities"],
  ["employers", "Designated employers"],
  ["costs", "Costs"],
  ["roadmap", "Roadmap"],
  ["premium", "Free and premium"],
  ["sources", "Official sources"],
] as const;

function H2({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="scroll-mt-24 text-xl font-semibold tracking-tight text-navy-950">
      {children}
    </h2>
  );
}

export function RcipLanding({ pathway }: { pathway: Pathway }) {
  const employers = allDesignatedEmployers();
  const v = RCIP_VERIFICATION;
  return (
    <>
      <PageHeader eyebrow="Canada · Rural Community Immigration Program" title={RCIP_COPY.heading} description={RCIP_COPY.subheading}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Button asChild size="lg">
            <Link href={ELIGIBILITY_HREF}>
              Check my eligibility <ArrowRight />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <a href="#communities">Explore communities</a>
          </Button>
        </div>
        <div className="mt-4 flex flex-col items-start gap-1">
          <InfoStatusBadge status={v.status} verifiedOn={v.verifiedOn} />
          <p className="text-xs text-muted">{v.note}</p>
        </div>
      </PageHeader>

      <Section className="grid gap-8 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0 space-y-10">
          <Link href="/countries/canada" className="inline-flex items-center gap-1 text-sm text-muted hover:text-navy-950">
            <ChevronLeft className="size-4" /> All Canada pathways
          </Link>

          {/* Overview */}
          <div className="space-y-4">
            <H2 id="overview">What is the Rural Community Immigration Program?</H2>
            <p className="text-[17px] leading-relaxed text-navy-900">{RCIP_COPY.simple}</p>
            <p className="text-[15px] leading-relaxed text-navy-800">{RCIP_COPY.needs}</p>
            <dl className="grid gap-4 rounded-2xl border bg-white p-5 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted">Destination</dt>
                <dd className="font-medium">Canada</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Category</dt>
                <dd className="font-medium">Skilled worker immigration</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Outcome</dt>
                <dd className="font-medium">
                  <Term id="permanent-residence">Permanent residence</Term>
                </dd>
              </div>
            </dl>
            <Alert variant="warn">
              <AlertTriangle />
              <div>
                <p className="font-medium">Not an automatic visa route</p>
                <p className="mt-1">{RCIP_COPY.notAutomatic}</p>
              </div>
            </Alert>
            <p className="text-sm text-muted">
              Terms: <Term id="rcip" /> · <Term id="designated-employer" /> · <Term id="community-recommendation" /> · <Term id="eca" />
            </p>
          </div>

          {/* Transition */}
          <Card id="transition" className="scroll-mt-24 border-info-50 bg-info-50/40">
            <CardHeader>
              <Badge variant="info" className="w-fit">
                <History /> Historical notice
              </Badge>
              <CardTitle className="mt-2">{RCIP_TRANSITION.title}</CardTitle>
              <CardDescription>
                Announced {formatDate(RCIP_TRANSITION.announcedOn)} · Pilot scheduled to close {formatDate(RCIP_TRANSITION.pilotClosesOn)}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {RCIP_TRANSITION.body.map((b) => (
                <p key={b} className="text-[15px] leading-relaxed text-navy-800">{b}</p>
              ))}
              <a href={RCIP_TRANSITION.source.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
                <ExternalLink className="size-3.5" /> {RCIP_TRANSITION.source.label}
              </a>
            </CardContent>
          </Card>

          {/* Requirements */}
          <div className="space-y-4">
            <H2 id="requirements">Eligibility requirements</H2>
            <p className="text-sm text-muted">
              The requirements below are written in plain language. JapaPlan has not yet verified the minimum scores, education level, fund amounts or exemptions, so we don&apos;t show any: follow each official link for the exact rule.
            </p>
            <ol className="space-y-3">
              {RCIP_REQUIREMENTS.map((r, i) => (
                <li key={r.id}>
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-start gap-2.5 text-base">
                        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold">{i + 1}</span>
                        {r.title}
                      </CardTitle>
                      <CardDescription className="pl-8">{r.rule}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 pl-[52px]">
                      <p className="text-[15px] leading-relaxed text-navy-800">{r.meaning}</p>
                      <details className="text-sm">
                        <summary className="cursor-pointer font-medium text-brand-700">How to prepare</summary>
                        <ul className="mt-2 list-inside list-disc space-y-1 text-navy-800">
                          {r.prepare.map((x) => <li key={x}>{x}</li>)}
                        </ul>
                      </details>
                      <div className="flex flex-wrap items-center gap-3 border-t pt-3">
                        <InfoStatusBadge status={r.status} verifiedOn={r.verifiedOn} />
                        <a href={r.source.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline">
                          <ExternalLink className="size-3" /> {r.source.label}
                        </a>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ol>
            <Button asChild variant="outline">
              <Link href={ELIGIBILITY_HREF}>See how my profile compares (free)</Link>
            </Button>
          </div>

          {/* Communities */}
          <div className="space-y-4">
            <H2 id="communities">Participating communities</H2>
            <p className="text-[15px] leading-relaxed text-navy-800">
              These 14 communities took part in the previous pilot and are expected to take part in the permanent program, according to IRCC&apos;s November 2026 announcement. They are labelled as expected participants until their participation is officially confirmed. Each community may have different requirements, employers and vacancies under the permanent program.
            </p>
            <CommunityDirectory />
          </div>

          {/* Designated employers */}
          <div className="space-y-4">
            <H2 id="employers">Designated employers and job opportunities</H2>
            <Alert variant="info">
              <Building2 />
              <div>
                <p className="font-medium">{RCIP_COPY.employers}</p>
                <p className="mt-1">Each community decides which employers it designates. Confirm the employer with the community before you accept an offer, and never pay anyone for a job offer or a recommendation.</p>
              </div>
            </Alert>
            {employers.length ? (
              <div className="overflow-x-auto rounded-2xl border bg-white">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-surface text-xs text-muted">
                    <tr>
                      {["Employer", "Community", "Occupation", "Job title", "Vacancy", "Source", "Last verified"].map((h) => (
                        <th key={h} className="px-4 py-2.5 font-medium">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {employers.map((e) => (
                      <tr key={`${e.communityId}-${e.name}-${e.jobTitle}`}>
                        <td className="px-4 py-2.5 font-medium">{e.name}</td>
                        <td className="px-4 py-2.5">{e.communityName}</td>
                        <td className="px-4 py-2.5">{e.occupation}</td>
                        <td className="px-4 py-2.5">{e.jobTitle}</td>
                        <td className="px-4 py-2.5">
                          {e.vacancyUrl ? <a className="text-brand-700 hover:underline" href={e.vacancyUrl} target="_blank" rel="noopener noreferrer">Official vacancy</a> : <span className="text-muted">Check the community website</span>}
                        </td>
                        <td className="px-4 py-2.5"><a className="text-brand-700 hover:underline" href={e.source.url} target="_blank" rel="noopener noreferrer">{e.source.label}</a></td>
                        <td className="px-4 py-2.5">{formatDate(e.verifiedOn)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Card className="border-dashed">
                <CardContent className="space-y-2 pt-5 text-sm sm:pt-6">
                  <p className="font-medium text-navy-900">No verified designated employers or vacancies yet.</p>
                  <p className="text-muted">
                    JapaPlan only lists employers and job openings it has checked on an official community list, with the date it checked them. None have been verified yet, so we list none. Find each community&apos;s official website and employer list through IRCC&apos;s program page.
                  </p>
                  <a href={RCIP_LINKS.overview.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
                    <ExternalLink className="size-3.5" /> {RCIP_LINKS.overview.label}
                  </a>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Costs */}
          <div className="space-y-4">
            <H2 id="costs">What it may cost</H2>
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Money you spend</CardTitle>
                  <CardDescription>Official government fees and your own estimates.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-sm text-navy-800">
                  <p>
                    <span className="font-medium">Official fees</span> (permanent residence processing, right of permanent residence, biometrics): amounts for this program are not yet verified. Enter them in the calculator from{" "}
                    <a className="text-brand-700 hover:underline" href={RCIP_LINKS.fees.url} target="_blank" rel="noopener noreferrer">IRCC&apos;s fee list</a>.
                  </p>
                  <p>
                    <span className="font-medium">Estimated personal costs</span>: language test, credential assessment, medical exam, police certificates, document preparation, travel, first accommodation and settling in. Start with our naira estimates and replace them with real quotes.
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Money you may need to show</CardTitle>
                  <CardDescription>Shown separately because you usually keep it.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-sm text-navy-800">
                  <p>
                    Settlement funds may be required, depending on your situation. The amount is not yet verified: check{" "}
                    <a className="text-brand-700 hover:underline" href={RCIP_LINKS.funds.url} target="_blank" rel="noopener noreferrer">IRCC&apos;s settlement-funds page</a> and enter it in the calculator.
                  </p>
                </CardContent>
              </Card>
            </div>
            <p className="text-xs text-muted">
              Naira estimates use JapaPlan&apos;s assumed rate of ₦{DEFAULT_RATES.CAD.toLocaleString()} per CAD, set {formatDate(DEFAULT_RATES.updatedAt)}. You can change it in the calculator.
            </p>
            <Button asChild variant="outline">
              <Link href={`/calculator?pathway=${pathway.slug}`}>Estimate my RCIP costs (free)</Link>
            </Button>
          </div>

          {/* Roadmap */}
          <div className="space-y-4">
            <H2 id="roadmap">Your RCIP roadmap</H2>
            <p className="text-sm text-muted">Eleven stages, each with tasks you can tick off and official links beside them.</p>
            <ol className="grid gap-2 sm:grid-cols-2">
              {RCIP_STAGES.map((s) => (
                <li key={s.id} className="flex gap-3 rounded-xl border bg-white p-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold">{s.index}</span>
                  <div>
                    <p className="text-sm font-medium text-navy-900">{s.title}</p>
                    <p className="text-xs text-muted">{s.description}</p>
                  </div>
                </li>
              ))}
            </ol>
            <SelectPathwayButton slug={pathway.slug} country={pathway.country} />
            <p className="text-xs text-muted">Selecting this pathway sets your roadmap, calculator and plan to the RCIP.</p>
          </div>

          {/* Premium */}
          <div className="space-y-4">
            <H2 id="premium">Free and premium</H2>
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Free</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="list-inside list-disc space-y-1 text-sm text-navy-800">
                    <li>Program overview and transition notice</li>
                    <li>Participating community directory</li>
                    <li>Basic eligibility check and general requirements</li>
                    <li>Interactive roadmap and cost calculator</li>
                    <li>Official links</li>
                  </ul>
                </CardContent>
              </Card>
              <Card className="border-navy-950">
                <CardHeader>
                  <Badge variant="brand" className="w-fit">
                    <Lock /> Premium · one-time payment
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  {[
                    [products.eligibility_report, "Personalised RCIP eligibility report, requirement gap analysis and community selection report"],
                    [products.budget_report, "RCIP migration cost breakdown with a monthly savings plan"],
                    [products.roadmap, "Dated step-by-step RCIP roadmap with personal tasks"],
                    [products.bundle, "All of the above in one downloadable report"],
                  ].map(([p, d]) => {
                    const prod = p as (typeof products)["bundle"];
                    return (
                      <div key={prod.id} className="flex justify-between gap-3 border-b pb-2 last:border-0">
                        <span className="text-navy-800">
                          <span className="font-medium text-navy-900">{prod.short}</span>
                          <span className="block text-xs text-muted">{d as string}</span>
                        </span>
                        <span className="whitespace-nowrap font-semibold">{formatNaira(prod.priceNgn)}</span>
                      </div>
                    );
                  })}
                  <p className="text-xs text-muted">No subscriptions. Pay once by bank transfer or card.</p>
                  <Button asChild className="w-full">
                    <Link href="/plan">See my personalised plan</Link>
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Sources */}
          <div className="space-y-3">
            <H2 id="sources">Official government sources</H2>
            <p className="text-sm text-muted">
              Always confirm rules and fees on these pages before you pay or apply. {v.linksChecked ? "" : "These links have not yet been confirmed to open; if one doesn't, start from IRCC's main site."} JapaPlan is not affiliated with any government.
            </p>
            <SourceList sources={pathway.sources} />
            <p className="text-xs text-muted">Information compiled {formatDate(DATASET_COMPILED_ON)}. Status: {v.verifiedOn ? `verified ${formatDate(v.verifiedOn)}` : "not yet verified"}.</p>
          </div>

          <Disclaimer />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle>On this page</CardTitle>
            </CardHeader>
            <CardContent>
              <nav className="flex flex-col gap-1.5 text-sm">
                {SECTIONS.map(([id, t]) => (
                  <a key={id} href={`#${id}`} className="text-brand-700 hover:underline">{t}</a>
                ))}
              </nav>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Next steps</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <Button asChild className="w-full">
                <Link href={ELIGIBILITY_HREF}>Check my eligibility</Link>
              </Button>
              <SelectPathwayButton slug={pathway.slug} country={pathway.country} className="w-full" />
              <Link href={`/calculator?pathway=${pathway.slug}`} className="rounded-xl border px-4 py-2.5 text-center text-sm font-medium hover:bg-surface">
                Estimate my costs
              </Link>
              <Link href="/compare" className="inline-flex items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5 text-center text-sm font-medium hover:bg-surface">
                <Scale className="size-4" /> Compare countries
              </Link>
            </CardContent>
          </Card>
        </aside>
      </Section>
    </>
  );
}
