"use client";

import { useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Briefcase,
  Calculator,
  Check,
  Compass,
  GraduationCap,
  HeartPulse,
  Home,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { countries, countryName } from "@/data/countries";
import { pathways } from "@/data/pathways";
import { COUNTRY_MEDIA } from "@/data/country-media";
import { MIGRATION_INTERESTS } from "@/data/guides";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { minimumOfficialNgn } from "@/lib/costs";
import { cn, formatMoney, formatNaira } from "@/lib/utils";
import type { CountrySlug, Pathway } from "@/lib/types";

const GOAL_META = {
  all: { label: "All pathways", icon: Compass },
  work: { label: "Work visas", icon: Briefcase },
  "permanent-residence": { label: "Permanent residence", icon: Home },
  study: { label: "Study routes", icon: GraduationCap },
  healthcare: { label: "Healthcare", icon: HeartPulse },
  "no-job-offer": { label: "No job offer first", icon: Sparkles },
  family: { label: "Move with family", icon: Users },
} as const;

type GoalFilter = keyof typeof GOAL_META;

function matchesGoal(p: Pathway, goal: GoalFilter): boolean {
  if (goal === "all") return true;
  if (goal === "work") return p.category === "work" || p.objectives.includes("work");
  if (goal === "permanent-residence") return p.category === "skilled-pr" || p.objectives.includes("permanent-residence");
  if (goal === "study") return p.category === "study";
  if (goal === "healthcare") return p.category === "healthcare" || p.objectives.includes("healthcare-career");
  if (goal === "no-job-offer") return !p.rules.requiresJobOffer && !p.rules.requiresAdmission;
  if (goal === "family") return p.objectives.includes("family");
  return true;
}

export function PathwaysExplorer() {
  const params = useSearchParams();
  const router = useRouter();
  const rawGoal = (params.get("goal") || "all") as GoalFilter;
  const activeGoal: GoalFilter = rawGoal in GOAL_META ? rawGoal : "all";
  const rawCountry = params.get("country") || "";
  const activeCountry: CountrySlug | "" = countries.some((c) => c.slug === rawCountry) ? (rawCountry as CountrySlug) : "";

  const updateFilter = (nextGoal: GoalFilter, nextCountry: CountrySlug | "") => {
    const qs = new URLSearchParams();
    if (nextGoal !== "all") qs.set("goal", nextGoal);
    if (nextCountry) qs.set("country", nextCountry);
    const query = qs.toString();
    router.replace(query ? `/pathways?${query}` : "/pathways", { scroll: false });
  };

  const filtered = useMemo(() => {
    return pathways.filter((p) => {
      if (activeCountry && p.country !== activeCountry) return false;
      return matchesGoal(p, activeGoal);
    });
  }, [activeGoal, activeCountry]);

  const activeInterest = MIGRATION_INTERESTS.find((i) => i.filterKey === activeGoal);

  return (
    <div className="space-y-8">
      {/* Interest / Goal Filter Bar */}
      <div className="space-y-4 rounded-2xl border bg-white p-5 shadow-[var(--shadow-card)]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Explore by goal</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {(Object.keys(GOAL_META) as GoalFilter[]).map((key) => {
              const Icon = GOAL_META[key].icon;
              const selected = activeGoal === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => updateFilter(key, activeCountry)}
                  aria-pressed={selected}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-all sm:text-sm",
                    selected
                      ? "border-navy-950 bg-navy-950 text-white shadow-[var(--shadow-soft)]"
                      : "bg-surface/60 text-navy-800 hover:border-navy-500/35 hover:bg-surface",
                  )}
                >
                  <Icon className={cn("size-3.5", selected ? "text-accent-200" : "text-brand-700")} />
                  {GOAL_META[key].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Filter by destination</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => updateFilter(activeGoal, "")}
              aria-pressed={activeCountry === ""}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                activeCountry === "" ? "bg-brand-700 text-white" : "bg-surface text-navy-800 hover:bg-surface-2",
              )}
            >
              All 5 countries
            </button>
            {countries.map((c) => {
              const selected = activeCountry === c.slug;
              return (
                <button
                  key={c.slug}
                  type="button"
                  onClick={() => updateFilter(activeGoal, c.slug)}
                  aria-pressed={selected}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                    selected ? "bg-brand-700 text-white" : "bg-surface text-navy-800 hover:bg-surface-2",
                  )}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Contextual summary */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-display text-2xl font-semibold text-navy-950">
            {activeInterest ? activeInterest.title : "All migration pathways"}{" "}
            {activeCountry ? `in ${countryName(activeCountry)}` : ""}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {activeInterest
              ? activeInterest.description
              : "Browse every official study, work and permanent residence route covered in JapaPlan."}
          </p>
        </div>
        <Badge variant="outline" className="w-fit font-mono">
          {filtered.length} pathway{filtered.length === 1 ? "" : "s"}
        </Badge>
      </div>

      {/* Results Grid */}
      {filtered.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="font-display text-xl font-semibold text-navy-950">No pathways match that exact combination</p>
          <p className="mt-2 text-sm text-muted">
            Try clearing the country filter to see which destinations offer this type of route.
          </p>
          <Button variant="outline" className="mt-4" onClick={() => updateFilter(activeGoal, "")}>
            Show all 5 countries
          </Button>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filtered.map((p) => {
            const media = COUNTRY_MEDIA[p.country];
            const mainFee = p.fees[0];
            return (
              <Card key={p.slug} className="card-interactive flex flex-col overflow-hidden">
                <div className="relative h-32 w-full overflow-hidden bg-navy-900">
                  <Image
                    src={media.image}
                    alt={media.alt}
                    fill
                    sizes="(max-width: 768px) 100vw, 50vw"
                    className="object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-navy-950/85 via-navy-950/35 to-transparent" />
                  <div className="absolute inset-x-4 bottom-3 flex items-end justify-between gap-2 text-white">
                    <div>
                      <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent-200">
                        {countryName(p.country)}
                      </p>
                      <h3 className="font-display text-lg font-semibold leading-snug text-white">{p.name}</h3>
                    </div>
                    <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                      {p.rules.requiresJobOffer
                        ? "Job offer required"
                        : p.rules.requiresAdmission
                          ? "School offer required"
                          : "No job offer needed"}
                    </span>
                  </div>
                </div>

                    <CardHeader className="pb-3">
                  {p.programStatus && p.programStatus !== "open" && (
                    <Badge variant="warn" className="mb-1.5 w-fit">
                      {p.programStatus === "restricted" ? "Restricted / conditional" : p.programStatus}
                    </Badge>
                  )}
                  <CardDescription className="text-sm leading-relaxed text-navy-800">{p.summary}</CardDescription>
                </CardHeader>

                <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-0">
                  <div className="space-y-2.5">
                    <ul className="space-y-1.5">
                      {p.eligibility.slice(0, 3).map((item) => (
                        <li key={item} className="flex gap-2 text-xs leading-relaxed text-muted">
                          <Check className="mt-0.5 size-3.5 shrink-0 text-brand-600" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface p-3 text-xs">
                      <div>
                        <p className="text-muted">Main official fee</p>
                        <p className="mt-0.5 font-semibold text-navy-950">
                          {mainFee && !mainFee.amountUnverified ? formatMoney(mainFee.amount, mainFee.currency) : "Confirm on official site"}
                        </p>
                      </div>
                      <div>
                        <p className="inline-flex items-center gap-1 text-muted">
                          <Wallet className="size-3" /> Fees + living funds
                        </p>
                        <p className="mt-0.5 font-semibold tabular-nums text-navy-950">
                          {minimumOfficialNgn(p) > 0 ? formatNaira(minimumOfficialNgn(p)) : "Confirm on official site"}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3.5">
                    <Button asChild size="sm" variant="brand">
                      <Link href={`/countries/${p.country}/${p.slug}`}>
                        Read pathway guide <ArrowRight />
                      </Link>
                    </Button>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/calculator?pathway=${p.slug}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-navy-700 hover:text-brand-700"
                      >
                        <Calculator className="size-3.5" /> Costs
                      </Link>
                      <span className="text-navy-500/30">·</span>
                      <Link
                        href={`/eligibility?country=${p.country}&pathway=${p.slug}`}
                        className="text-xs font-medium text-brand-700 hover:underline"
                      >
                        Check fit
                      </Link>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
