"use client";

import { useMemo, useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Building2,
  Calculator,
  Check,
  Clock,
  Compass,
  GraduationCap,
  HeartPulse,
  Home,
  MapPin,
  Search,
  Sparkles,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { countries, countryName } from "@/data/countries";
import { pathways, pathwayStatusOf, PROGRAM_STATUS_LABEL } from "@/data/pathways";
import { COUNTRY_MEDIA } from "@/data/country-media";
import { MIGRATION_INTERESTS } from "@/data/guides";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { pathwayCostSummary } from "@/lib/costs";
import { cn, formatMoney, formatNaira } from "@/lib/utils";
import type { CountrySlug, Pathway, PathwayCategory } from "@/lib/types";

const CATEGORY_LABELS: Record<PathwayCategory, string> = {
  study: "Study",
  work: "Work visa",
  "skilled-pr": "Skilled PR",
  healthcare: "Healthcare",
  family: "Family & partner",
  business: "Business & founder",
  graduate: "Graduate & post-study",
  regional: "Regional & provincial",
  "job-seeker": "Job seeker",
  research: "Research",
  temporary: "Temporary",
};

const GOAL_META = {
  all: { label: "All pathways", icon: Compass },
  work: { label: "Work visas", icon: Briefcase },
  "permanent-residence": { label: "Permanent residence", icon: Home },
  study: { label: "Study routes", icon: GraduationCap },
  graduate: { label: "Graduate & post-study", icon: GraduationCap },
  regional: { label: "Regional & provincial", icon: MapPin },
  healthcare: { label: "Healthcare", icon: HeartPulse },
  "no-job-offer": { label: "No job offer first", icon: Sparkles },
  family: { label: "Family & partner", icon: Users },
  business: { label: "Business & innovation", icon: Building2 },
  research: { label: "Research", icon: BookOpen },
  temporary: { label: "Temporary", icon: Clock },
} as const;

type GoalFilter = keyof typeof GOAL_META;
type StatusFilter = "all" | "open" | "restricted";
type SortOption = "relevance" | "country" | "cost-asc" | "cost-desc" | "no-offer-first" | "category";

const STATUS_META: Record<StatusFilter, string> = {
  all: "All statuses",
  open: "Open routes only",
  restricted: "Restricted / conditional",
};

const NON_INDEPENDENT_NO_OFFER_CATEGORIES = new Set<PathwayCategory>(["family", "business", "graduate"]);
const LOCAL_WORK_ONLY_SLUGS = new Set(["canada-express-entry-cec"]);

/** Occupation and keyword aliases so searches like "software", "developer", "nurse" or "doctor" surface every relevant skilled route. */
const OCCUPATION_SEARCH_TERMS: Record<string, string> = {
  technology: "software developer programmer engineer tech it computer data cloud cybersecurity web backend frontend",
  engineering: "engineer civil mechanical electrical structural chemical industrial",
  "nursing-midwifery": "nurse nursing midwife rn healthcare clinical",
  "medical-doctor": "doctor physician medical mbbs mbchb surgeon clinician healthcare",
  "allied-health": "pharmacist pharmacy physiotherapist physiotherapy radiographer lab scientist healthcare",
  "finance-business": "accountant accounting finance business analyst auditor banking",
  education: "teacher teaching lecturer education school",
  "skilled-trades": "trades electrician plumber carpenter mechanic welder technician",
};

function requirementBadgeLabel(p: Pathway): string {
  if (p.category === "family") return "Family sponsor required";
  if (p.category === "business") return "Business / investment";
  if (p.category === "graduate" || LOCAL_WORK_ONLY_SLUGS.has(p.slug)) return "Local study/work required";
  if (p.rules.requiresJobOffer) return "Job offer required";
  if (p.rules.requiresAdmission) return "School offer required";
  return "No job offer needed";
}

function matchesGoal(p: Pathway, goal: GoalFilter): boolean {
  if (goal === "all") return true;
  if (goal === "work") return p.category === "work" || p.objectives.includes("work");
  if (goal === "permanent-residence") return p.category === "skilled-pr" || p.objectives.includes("permanent-residence");
  if (goal === "study") return p.category === "study";
  if (goal === "graduate") return p.category === "graduate";
  if (goal === "regional") return p.category === "regional";
  if (goal === "healthcare") return p.category === "healthcare" || p.objectives.includes("healthcare-career");
  if (goal === "no-job-offer") {
    return (
      !p.rules.requiresJobOffer &&
      !p.rules.requiresAdmission &&
      !NON_INDEPENDENT_NO_OFFER_CATEGORIES.has(p.category) &&
      !LOCAL_WORK_ONLY_SLUGS.has(p.slug) &&
      p.slug !== "nz-rse-seasonal"
    );
  }
  if (goal === "family") return p.category === "family" || p.objectives.includes("family");
  if (goal === "business") return p.category === "business";
  if (goal === "research") return p.category === "research";
  if (goal === "temporary") return p.category === "temporary";
  return true;
}

function matchesStatus(p: Pathway, status: StatusFilter): boolean {
  const st = pathwayStatusOf(p);
  if (status === "all") return true;
  if (status === "open") return st === "open";
  return st !== "open";
}

function searchHaystack(p: Pathway): string {
  const occAliases: string[] = [];
  if (p.rules.occupations?.length) {
    for (const occ of p.rules.occupations) {
      if (OCCUPATION_SEARCH_TERMS[occ]) occAliases.push(OCCUPATION_SEARCH_TERMS[occ]);
    }
  } else if (p.category === "skilled-pr" || p.category === "work" || p.category === "regional" || p.category === "job-seeker") {
    // Broad skilled worker and PR pathways accept tech, software, engineering, finance and other skilled roles.
    occAliases.push(
      OCCUPATION_SEARCH_TERMS.technology,
      OCCUPATION_SEARCH_TERMS.engineering,
      OCCUPATION_SEARCH_TERMS["finance-business"],
      OCCUPATION_SEARCH_TERMS.education,
      "skilled worker professional",
    );
  }
  if (p.category === "healthcare") {
    occAliases.push(
      OCCUPATION_SEARCH_TERMS["nursing-midwifery"],
      OCCUPATION_SEARCH_TERMS["medical-doctor"],
      OCCUPATION_SEARCH_TERMS["allied-health"],
    );
  }
  return [
    p.name,
    p.shortName,
    p.slug,
    countryName(p.country),
    p.category,
    CATEGORY_LABELS[p.category],
    p.summary,
    p.description,
    p.permanentResidencePath ?? "",
    p.programStatusNote ?? "",
    p.rules.languageNote,
    ...p.eligibility,
    ...occAliases,
  ]
    .join(" ")
    .toLowerCase();
}

function matchesQuery(p: Pathway, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const terms = q.split(/\s+/).filter(Boolean);
  const haystack = searchHaystack(p);
  return terms.every((t) => haystack.includes(t));
}

export function PathwaysExplorer() {
  const params = useSearchParams();
  const router = useRouter();

  const rawGoal = (params.get("goal") || "all") as GoalFilter;
  const activeGoal: GoalFilter = rawGoal in GOAL_META ? rawGoal : "all";
  const rawCountry = params.get("country") || "";
  const activeCountry: CountrySlug | "" = countries.some((c) => c.slug === rawCountry) ? (rawCountry as CountrySlug) : "";
  const rawStatus = (params.get("status") || "all") as StatusFilter;
  const activeStatus: StatusFilter = rawStatus in STATUS_META ? rawStatus : "all";
  const urlQuery = params.get("q") || "";

  const [queryInput, setQueryInput] = useState(urlQuery);
  const [sortBy, setSortBy] = useState<SortOption>("relevance");

  useEffect(() => {
    setQueryInput(urlQuery);
  }, [urlQuery]);

  const updateFilter = (next: {
    goal?: GoalFilter;
    country?: CountrySlug | "";
    status?: StatusFilter;
    q?: string;
  }) => {
    const g = next.goal ?? activeGoal;
    const c = next.country !== undefined ? next.country : activeCountry;
    const s = next.status ?? activeStatus;
    const q = next.q !== undefined ? next.q : queryInput;

    const qs = new URLSearchParams();
    if (g !== "all") qs.set("goal", g);
    if (c) qs.set("country", c);
    if (s !== "all") qs.set("status", s);
    if (q.trim()) qs.set("q", q.trim());
    const queryStr = qs.toString();
    router.replace(queryStr ? `/pathways?${queryStr}` : "/pathways", { scroll: false });
  };

  const handleQueryChange = (val: string) => {
    setQueryInput(val);
    updateFilter({ q: val });
  };

  const resetAll = () => {
    setQueryInput("");
    setSortBy("relevance");
    router.replace("/pathways", { scroll: false });
  };

  const hasActiveFilters =
    activeGoal !== "all" || activeCountry !== "" || activeStatus !== "all" || queryInput.trim() !== "" || sortBy !== "relevance";

  const filtered = useMemo(() => {
    const q = queryInput.trim().toLowerCase();
    const list = pathways.filter((p) => {
      if (activeCountry && p.country !== activeCountry) return false;
      if (!matchesGoal(p, activeGoal)) return false;
      if (!matchesStatus(p, activeStatus)) return false;
      return matchesQuery(p, queryInput);
    });
    const withMeta = list.map((p) => ({
      p,
      cost: pathwayCostSummary(p),
      nameMatch: q ? (p.name.toLowerCase().includes(q) || p.summary.toLowerCase().includes(q) ? 1 : 0) : 0,
      openRank: pathwayStatusOf(p) === "open" ? 0 : 1,
    }));
    withMeta.sort((a, b) => {
      if (sortBy === "country") {
        return countryName(a.p.country).localeCompare(countryName(b.p.country)) || a.p.name.localeCompare(b.p.name);
      }
      if (sortBy === "cost-asc") {
        return (a.cost.grandTotalNgn || Number.MAX_SAFE_INTEGER) - (b.cost.grandTotalNgn || Number.MAX_SAFE_INTEGER);
      }
      if (sortBy === "cost-desc") {
        return b.cost.grandTotalNgn - a.cost.grandTotalNgn;
      }
      if (sortBy === "no-offer-first") {
        const aNo = !a.p.rules.requiresJobOffer && !a.p.rules.requiresAdmission && !NON_INDEPENDENT_NO_OFFER_CATEGORIES.has(a.p.category) ? 0 : 1;
        const bNo = !b.p.rules.requiresJobOffer && !b.p.rules.requiresAdmission && !NON_INDEPENDENT_NO_OFFER_CATEGORIES.has(b.p.category) ? 0 : 1;
        return aNo - bNo || a.openRank - b.openRank;
      }
      if (sortBy === "category") {
        return CATEGORY_LABELS[a.p.category].localeCompare(CATEGORY_LABELS[b.p.category]) || a.p.name.localeCompare(b.p.name);
      }
      // Default relevance: open routes first, direct name/summary matches first
      return a.openRank - b.openRank || b.nameMatch - a.nameMatch;
    });
    return withMeta;
  }, [activeGoal, activeCountry, activeStatus, queryInput, sortBy]);

  const statusCounts = useMemo(() => {
    const base = pathways.filter((p) => {
      if (activeCountry && p.country !== activeCountry) return false;
      if (!matchesGoal(p, activeGoal)) return false;
      return matchesQuery(p, queryInput);
    });
    const open = base.filter((p) => pathwayStatusOf(p) === "open").length;
    return { all: base.length, open, restricted: base.length - open };
  }, [activeGoal, activeCountry, queryInput]);

  const activeInterest = MIGRATION_INTERESTS.find((i) => i.filterKey === activeGoal);

  return (
    <div className="space-y-8">
      {/* Search + Multi-Facet Filter Bar */}
      <div className="space-y-4 rounded-2xl border bg-white p-5 shadow-[var(--shadow-card)]">
        {/* Keyword Search + Sort */}
        <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
          <div>
            <label htmlFor="pathway-search" className="text-xs font-semibold uppercase tracking-wider text-muted">
              Search visa pathways
            </label>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input
                id="pathway-search"
                type="search"
                value={queryInput}
                onChange={(e) => handleQueryChange(e.target.value)}
                placeholder="Search by job, visa or keyword (e.g. software, Blue Card, 190, nursing, partner)..."
                className="pl-10 pr-10"
              />
              {queryInput && (
                <button
                  type="button"
                  aria-label="Clear pathway search"
                  onClick={() => handleQueryChange("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted hover:bg-surface hover:text-navy-950"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>
          <div>
            <label htmlFor="pathway-sort" className="text-xs font-semibold uppercase tracking-wider text-muted">
              Sort results
            </label>
            <NativeSelect
              id="pathway-sort"
              className="mt-2"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
            >
              <option value="relevance">Relevance (open first)</option>
              <option value="no-offer-first">No job offer first</option>
              <option value="cost-asc">Estimated cost: low to high</option>
              <option value="cost-desc">Estimated cost: high to low</option>
              <option value="country">Country (A to Z)</option>
              <option value="category">Pathway type</option>
            </NativeSelect>
          </div>
        </div>

        {/* Explore by goal / category */}
        <div className="border-t pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Explore by goal or category</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {(Object.keys(GOAL_META) as GoalFilter[]).map((key) => {
              const Icon = GOAL_META[key].icon;
              const selected = activeGoal === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => updateFilter({ goal: key })}
                  aria-pressed={selected}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all sm:px-3.5 sm:py-2 sm:text-sm",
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

        {/* Country + Programme Status */}
        <div className="grid gap-4 border-t pt-4 md:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Filter by destination</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => updateFilter({ country: "" })}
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
                    onClick={() => updateFilter({ country: c.slug })}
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

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Availability status</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {(Object.keys(STATUS_META) as StatusFilter[]).map((st) => {
                const selected = activeStatus === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => updateFilter({ status: st })}
                    aria-pressed={selected}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                      selected ? "bg-navy-950 text-white" : "bg-surface text-navy-800 hover:bg-surface-2",
                    )}
                  >
                    {STATUS_META[st]} ({statusCounts[st]})
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between border-t pt-3 text-xs">
            <span className="text-muted">
              Showing <strong className="text-navy-950">{filtered.length}</strong> of {pathways.length} pathways
            </span>
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline"
            >
              <X className="size-3.5" /> Reset all filters
            </button>
          </div>
        )}
      </div>

      {/* Contextual summary */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-display text-2xl font-semibold text-navy-950">
            {activeInterest
              ? activeInterest.title
              : activeGoal !== "all"
                ? GOAL_META[activeGoal].label
                : "All migration pathways"}{" "}
            {activeCountry ? `in ${countryName(activeCountry)}` : ""}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {activeInterest
              ? activeInterest.description
              : "Browse verified study, work, graduate, regional, family, business and permanent residence routes across all five destinations."}
          </p>
        </div>
        <Badge variant="outline" className="w-fit font-mono">
          {filtered.length} pathway{filtered.length === 1 ? "" : "s"}
        </Badge>
      </div>

      {/* Results Grid */}
      {filtered.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="font-display text-xl font-semibold text-navy-950">No pathways match that exact filter</p>
          <p className="mt-2 text-sm text-muted">
            Try clearing your search keyword or switching to all destinations and statuses.
          </p>
          <Button variant="outline" className="mt-4" onClick={resetAll}>
            Reset all filters
          </Button>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filtered.map(({ p, cost }) => {
            const media = COUNTRY_MEDIA[p.country];
            const mainFee = p.fees[0];
            const pStatus = pathwayStatusOf(p);
            return (
              <Card key={p.slug} className="card-interactive flex flex-col overflow-hidden">
                <div className="relative h-32 w-full overflow-hidden bg-surface-2">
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
                      {requirementBadgeLabel(p)}
                    </span>
                  </div>
                </div>

                <CardHeader className="pb-3">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    {pStatus !== "open" ? (
                      <Badge variant="warn">{PROGRAM_STATUS_LABEL[pStatus]}</Badge>
                    ) : (
                      <Badge variant="brand">Open</Badge>
                    )}
                    <Badge variant="outline">{CATEGORY_LABELS[p.category]}</Badge>
                  </div>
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
                          <Wallet className="size-3" /> Preparation target
                        </p>
                        <p className="mt-0.5 font-semibold tabular-nums text-navy-950">
                          {cost.grandTotalNgn > 0 ? formatNaira(cost.grandTotalNgn) : "Confirm on official site"}
                        </p>
                        <p className="text-[10px] text-muted">
                          {cost.hasProofOfFunds ? "Expenses + proof of funds" : "Estimated expenses"}
                          {cost.unconfirmedCount > 0 ? " · some items to confirm" : ""}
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
