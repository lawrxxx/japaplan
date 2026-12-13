"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Award, ExternalLink, Search, Stethoscope, X } from "lucide-react";
import { countries, countryName } from "@/data/countries";
import { getRegulatedProfessionsDirectory } from "@/lib/qualifications";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { CountrySlug, ProfessionalField } from "@/lib/types";

const DIRECTORY = getRegulatedProfessionsDirectory();

export function LicensingExplorer() {
  const params = useSearchParams();
  const router = useRouter();

  const rawProfession = params.get("profession") || "";
  const activeProfession = DIRECTORY.some((d) => d.field === rawProfession)
    ? (rawProfession as Exclude<ProfessionalField, "none" | "other">)
    : "";
  const rawCountry = params.get("country") || "";
  const activeCountry: CountrySlug | "" = countries.some((c) => c.slug === rawCountry) ? (rawCountry as CountrySlug) : "";
  const urlQuery = params.get("q") || "";

  const [queryInput, setQueryInput] = useState(urlQuery);

  useEffect(() => {
    setQueryInput(urlQuery);
  }, [urlQuery]);

  const updateFilter = (next: {
    profession?: Exclude<ProfessionalField, "none" | "other"> | "";
    country?: CountrySlug | "";
    q?: string;
  }) => {
    const p = next.profession !== undefined ? next.profession : activeProfession;
    const c = next.country !== undefined ? next.country : activeCountry;
    const q = next.q !== undefined ? next.q : queryInput;

    const qs = new URLSearchParams();
    if (p) qs.set("profession", p);
    if (c) qs.set("country", c);
    if (q.trim()) qs.set("q", q.trim());
    const str = qs.toString();
    router.replace(str ? `/licensing?${str}` : "/licensing", { scroll: false });
  };

  const handleQueryChange = (val: string) => {
    setQueryInput(val);
    updateFilter({ q: val });
  };

  const resetAll = () => {
    setQueryInput("");
    router.replace("/licensing", { scroll: false });
  };

  const hasFilters = Boolean(activeProfession || activeCountry || queryInput.trim());

  const filtered = useMemo(() => {
    const terms = queryInput
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return DIRECTORY.filter((entry) => !activeProfession || entry.field === activeProfession)
      .map((entry) => {
        const regulators = entry.regulators.filter((reg) => {
          if (activeCountry && reg.country !== activeCountry) return false;
          if (!terms.length) return true;
          const hay = [entry.label, entry.field, reg.countryName, reg.body, reg.note, reg.source.label].join(" ").toLowerCase();
          return terms.every((t) => hay.includes(t));
        });
        return { ...entry, regulators };
      })
      .filter((entry) => entry.regulators.length > 0);
  }, [activeProfession, activeCountry, queryInput]);

  const totalRegulatorCards = filtered.reduce((sum, e) => sum + e.regulators.length, 0);

  const assessmentHref = (() => {
    const qs = new URLSearchParams();
    if (activeCountry) qs.set("country", activeCountry);
    if (activeProfession) qs.set("profession", activeProfession);
    const str = qs.toString();
    return str ? `/eligibility?${str}` : "/eligibility";
  })();

  return (
    <div className="space-y-6">
      {/* Interactive Search & Filter Panel */}
      <div className="space-y-4 rounded-2xl border bg-white p-5 shadow-[var(--shadow-card)]">
        <div>
          <label htmlFor="licensing-search" className="text-xs font-semibold uppercase tracking-wider text-muted">
            Search regulators, professions or licensing exams
          </label>
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input
              id="licensing-search"
              type="search"
              value={queryInput}
              onChange={(e) => handleQueryChange(e.target.value)}
              placeholder="Search by profession, regulator or exam (e.g. PLAB, NMC, HCPC, AMC, Approbation, law)..."
              className="pl-10 pr-10"
            />
            {queryInput && (
              <button
                type="button"
                aria-label="Clear licensing search"
                onClick={() => handleQueryChange("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted hover:bg-surface hover:text-navy-950"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="border-t pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Filter by regulated profession</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => updateFilter({ profession: "" })}
              aria-pressed={activeProfession === ""}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                activeProfession === "" ? "bg-navy-950 text-white" : "bg-surface text-navy-800 hover:bg-surface-2",
              )}
            >
              All 11 professions
            </button>
            {DIRECTORY.map((entry) => {
              const selected = activeProfession === entry.field;
              return (
                <button
                  key={entry.field}
                  type="button"
                  onClick={() => updateFilter({ profession: entry.field })}
                  aria-pressed={selected}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                    selected ? "bg-navy-950 text-white" : "bg-surface text-navy-800 hover:bg-surface-2",
                  )}
                >
                  {entry.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Filter by destination country</p>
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

        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-xs">
          <span className="text-muted">
            Showing <strong className="text-navy-950">{filtered.length}</strong> profession
            {filtered.length === 1 ? "" : "s"} ({totalRegulatorCards} regulatory authority guide
            {totalRegulatorCards === 1 ? "" : "s"})
          </span>
          <div className="flex flex-wrap items-center gap-3">
            {hasFilters && (
              <button
                type="button"
                onClick={resetAll}
                className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline"
              >
                <X className="size-3.5" /> Reset filters
              </button>
            )}
            <Button asChild size="sm" variant="brand" className="h-auto min-h-9 whitespace-normal py-2 text-left">
              <Link href={assessmentHref}>
                Assess my {activeProfession ? DIRECTORY.find((d) => d.field === activeProfession)?.label.toLowerCase() : "profile"}
                {activeCountry ? ` for ${countryName(activeCountry)}` : ""} <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="font-display text-xl font-semibold text-navy-950">No regulatory entries match that search</p>
          <p className="mt-2 text-sm text-muted">
            Try clearing your keyword or selecting all professions and destination countries.
          </p>
          <Button variant="outline" className="mt-4" onClick={resetAll}>
            Show all 11 professions
          </Button>
        </Card>
      ) : (
        <div className="space-y-6">
          {filtered.map((entry) => (
            <Card key={entry.field} id={`prof-${entry.field}`} className="scroll-mt-24">
              <CardHeader className="border-b bg-surface/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="font-display flex items-center gap-2 text-xl">
                    {entry.field === "medicine" || entry.field === "nursing" || entry.field === "dentistry" ? (
                      <Stethoscope className="size-5 text-brand-700" />
                    ) : (
                      <Award className="size-5 text-brand-700" />
                    )}
                    {entry.label}
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">
                      {entry.regulators.length} countr{entry.regulators.length === 1 ? "y" : "ies"}
                    </Badge>
                    <Link
                      href={`/eligibility?profession=${entry.field}${activeCountry ? `&country=${activeCountry}` : ""}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
                    >
                      Check eligibility <ArrowRight className="size-3" />
                    </Link>
                  </div>
                </div>
                <CardDescription>
                  Official regulatory authorities, exams, language standards and registration notes.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-5">
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {entry.regulators.map((reg) => (
                    <div key={reg.country} className="flex flex-col justify-between rounded-xl border bg-surface/35 p-4 text-sm">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">{reg.countryName}</p>
                        <p className="mt-1 font-semibold text-navy-950">{reg.body}</p>
                        <p className="mt-2 text-xs leading-relaxed text-navy-800">{reg.note}</p>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
                        <a
                          href={reg.source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
                        >
                          <ExternalLink className="size-3" /> {reg.source.label}
                        </a>
                        <Link
                          href={`/eligibility?profession=${entry.field}&country=${reg.country}`}
                          className="text-xs font-medium text-navy-700 hover:text-brand-700"
                        >
                          Assess fit
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
