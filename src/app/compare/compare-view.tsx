"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { DestinationStamp } from "@/components/site/brand-visuals";
import { LockedFeatureCard } from "@/components/premium/locked-feature-card";
import { countries, getCountry } from "@/data/countries";
import { COUNTRY_MEDIA } from "@/data/country-media";
import { pathwaysFor, pathwayStatusOf } from "@/data/pathways";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";
import { useEntitlements } from "@/lib/payments-client";
import { pathwayCostSummary } from "@/lib/costs";
import { formatMoney, formatNaira } from "@/lib/utils";
import type { CountrySlug } from "@/lib/types";
import { citizenshipByCountry } from "@/data/citizenship";
import { RouteCompare } from "./route-compare";

const INDEPENDENT_NO_OFFER_EXCLUDE = new Set([
  "family",
  "business",
  "graduate",
]);

function independentNoOfferRoutes(c: CountrySlug) {
  return pathwaysFor(c).filter(
    (p) =>
      pathwayStatusOf(p) === "open" &&
      !p.rules.requiresJobOffer &&
      !p.rules.requiresAdmission &&
      !INDEPENDENT_NO_OFFER_EXCLUDE.has(p.category) &&
      p.slug !== "canada-express-entry-cec" &&
      p.slug !== "nz-rse-seasonal",
  );
}

function countryCostRangeLabel(c: CountrySlug): string {
  const vals = pathwaysFor(c)
    .filter((p) => pathwayStatusOf(p) === "open" && p.slug !== "nz-rse-seasonal")
    .map((p) => pathwayCostSummary(p).grandTotalNgn)
    .filter((n) => n > 0);
  if (!vals.length) return "Confirm on official site";
  return `${formatNaira(Math.min(...vals))} to ${formatNaira(Math.max(...vals))}`;
}

function countryOfficialFeeRange(c: CountrySlug): string {
  const vals = pathwaysFor(c)
    .filter((p) => pathwayStatusOf(p) === "open" && p.slug !== "nz-rse-seasonal")
    .map((p) => pathwayCostSummary(p).officialFeesNgn)
    .filter((n) => n > 0);
  if (!vals.length) return "Varies by stream (confirm on official site)";
  return `${formatNaira(Math.min(...vals))} to ${formatNaira(Math.max(...vals))}`;
}

const FREE_ROWS: { label: string; get: (c: CountrySlug) => React.ReactNode }[] = [
  {
    label: "Official immigration site",
    get: (c) => (
      <a className="text-brand-700 hover:underline" href={getCountry(c)!.officialSite.url} target="_blank" rel="noopener noreferrer">
        {getCountry(c)!.officialSite.label}
      </a>
    ),
  },
  { label: "Currency", get: (c) => getCountry(c)!.currency },
  {
    label: "Skilled & open options",
    get: (c) => {
      const openList = pathwaysFor(c).filter((p) => pathwayStatusOf(p) === "open" && p.slug !== "nz-rse-seasonal");
      return (
        <ul className="space-y-1">
          {openList.slice(0, 6).map((p) => (
            <li key={p.slug}>
              <Link className="hover:text-brand-700 hover:underline" href={`/countries/${c}/${p.slug}`}>
                {p.shortName}
              </Link>
            </li>
          ))}
          {openList.length > 6 && (
            <li className="text-xs text-muted">
              <Link className="font-medium text-brand-700 hover:underline" href={`/countries/${c}`}>
                + {openList.length - 6} more routes in {getCountry(c)?.name}
              </Link>
            </li>
          )}
        </ul>
      );
    },
  },
  {
    label: "Skilled routes without a job offer",
    get: (c) => {
      const noOffer = independentNoOfferRoutes(c);
      return noOffer.length
        ? noOffer.map((p) => p.shortName).join(", ")
        : "Work and residence options here generally require a qualifying employer job offer";
    },
  },
  {
    label: "Uses a points test",
    get: (c) =>
      pathwaysFor(c).some((p) => p.rules.pointsTest)
        ? "Yes, on skilled points-based routes"
        : c === "germany"
          ? "Points grid on Opportunity Card; job offer & degree for EU Blue Card / Skilled Worker"
          : c === "new-zealand"
            ? "6-point system on Skilled Migrant Category; accredited job offer for AEWV & Green List"
            : "Mainly based on licensed employer sponsorship and salary thresholds",
  },
  {
    label: "Typical official visa fees (1 adult)",
    get: (c) => countryOfficialFeeRange(c),
  },
  {
    label: "Total financial preparation target range (1 adult)",
    get: (c) => (
      <div>
        <p className="font-medium tabular-nums">{countryCostRangeLabel(c)}</p>
        <p className="mt-0.5 text-xs text-muted">Expenses plus required proof of funds, with arrival costs counted once. Items still to confirm are not included.</p>
      </div>
    ),
  },
  {
    label: "Path to citizenship",
    get: (c) => {
      const info = citizenshipByCountry[c];
      return (
        <div>
          <p>{info.checkedOn ? info.summary : "Not yet confirmed by JapaPlan."}</p>
          <a className="text-xs text-brand-700 hover:underline" href={info.source.url} target="_blank" rel="noopener noreferrer">
            {info.source.label} ↗
          </a>
        </div>
      );
    },
  },
  {
    label: "Regulated professions & licensing",
    get: (c) => (
      <Link className="text-brand-700 hover:underline" href={`/licensing?country=${c}`}>
        Check {getCountry(c)?.name} licensing regulators →
      </Link>
    ),
  },
];

const PREMIUM_ROWS: { label: string; get: (c: CountrySlug) => React.ReactNode }[] = [
  { label: "Study route", get: (c) => pathwaysFor(c).find((p) => p.category === "study")?.shortName ?? "Check official site for study visas" },
  {
    label: "Main government fee (study)",
    get: (c) => {
      const f = pathwaysFor(c).find((p) => p.category === "study")?.fees[0];
      return f && !f.amountUnverified ? formatMoney(f.amount, f.currency) : "Confirm on official site";
    },
  },
  {
    label: "Study: total financial preparation target (before tuition)",
    get: (c) => {
      const p = pathwaysFor(c).find((x) => x.category === "study");
      if (!p) return "Not listed";
      const s = pathwayCostSummary(p);
      return s.grandTotalNgn > 0 ? formatNaira(s.grandTotalNgn) : "Confirm on official site";
    },
  },
  {
    label: "Rural or community PR route",
    get: (c) => {
      const p = pathwaysFor(c).find((x) => x.rules.assessment === "rcip");
      return p ? (
        <Link className="text-brand-700 hover:underline" href={`/countries/${c}/${p.slug}`}>
          {p.shortName} (job offer + community recommendation)
        </Link>
      ) : (
        "Not applicable"
      );
    },
  },
  {
    label: "Employer-sponsored work",
    get: (c) =>
      pathwaysFor(c)
        .filter((p) => p.rules.requiresJobOffer && pathwayStatusOf(p) === "open" && p.slug !== "nz-rse-seasonal")
        .map((p) => p.shortName)
        .join(", ") || "None listed",
  },
  { label: "Healthcare option", get: (c) => pathwaysFor(c).find((p) => p.category === "healthcare")?.shortName ?? "Use general skilled or work routes" },
];

export function CompareView() {
  const hydrated = useHydrated();
  const [rawA, rawB] = useAppState((s) => s.preferences.compare) as [CountrySlug, CountrySlug];
  const ent = useEntitlements();
  const unlocked = ent.has("bundle") || ent.has("eligibility_report");
  const [sameCountryNotice, setSameCountryNotice] = useState("");

  // Ensure initial state never silently compares a country against itself
  const a: CountrySlug = getCountry(rawA) ? rawA : "canada";
  const b: CountrySlug =
    getCountry(rawB) && rawB !== a
      ? rawB
      : (countries.find((c) => c.slug !== a)?.slug ?? "united-kingdom");

  const set = (i: 0 | 1, v: CountrySlug) => {
    const other = i === 0 ? b : a;
    if (v === other) {
      setSameCountryNotice("Choose two different countries to compare them side by side.");
      return;
    }
    setSameCountryNotice("");
    update((s) => {
      const next: [CountrySlug, CountrySlug] = [a, b];
      next[i] = v;
      return { ...s, preferences: { ...s.preferences, compare: next } };
    });
  };
  if (!hydrated) return <div className="h-96 animate-pulse rounded-2xl bg-surface" />;

  const visibleRows = unlocked ? [...FREE_ROWS, ...PREMIUM_ROWS] : FREE_ROWS;

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        <CardHeader className="border-b bg-surface/50">
          <CardTitle className="font-display text-2xl">Side-by-side comparison</CardTitle>
          {sameCountryNotice && (
            <Alert variant="warn" role="alert" className="mt-3">
              <p>{sameCountryNotice}</p>
            </Alert>
          )}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {[a, b].map((v, i) => {
              const other = i === 0 ? b : a;
              const media = COUNTRY_MEDIA[v];
              const country = getCountry(v)!;
              return (
                <div key={i} className="space-y-2.5">
                  <div className="space-y-1">
                    <Label htmlFor={`c${i}`} className="text-xs text-muted">
                      Country {i + 1}
                    </Label>
                    <NativeSelect id={`c${i}`} value={v} onChange={(e) => set(i as 0 | 1, e.target.value as CountrySlug)}>
                      {countries.map((c) => (
                        <option key={c.slug} value={c.slug} disabled={c.slug === other}>
                          {c.name}
                          {c.slug === other ? " (already selected)" : ""}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  <div className="relative aspect-[16/8] w-full overflow-hidden rounded-xl bg-surface-2">
                    <Image src={media.image} alt={media.alt} fill sizes="(max-width: 640px) 100vw, 480px" className="object-cover" />
                    <div className="absolute inset-0 scrim-bottom" />
                    <div className="absolute left-3 top-3">
                      <DestinationStamp code={country.code} coordinates={media.coordinates} />
                    </div>
                    <p className="font-display absolute bottom-2.5 left-3 text-lg font-semibold text-white">{country.name}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          <dl className="divide-y">
            {visibleRows.map((r) => (
              <div key={r.label} className="grid gap-2 px-5 py-3.5 sm:grid-cols-[200px_1fr_1fr] sm:px-6">
                <dt className="text-xs font-semibold uppercase tracking-wider text-muted sm:pt-0.5">{r.label}</dt>
                <dd className="text-sm text-navy-900">
                  <span className="mb-0.5 block text-xs text-muted sm:hidden">{getCountry(a)?.name}</span>
                  {r.get(a)}
                </dd>
                <dd className="text-sm text-navy-900">
                  <span className="mb-0.5 block text-xs text-muted sm:hidden">{getCountry(b)?.name}</span>
                  {r.get(b)}
                </dd>
              </div>
            ))}
          </dl>
          <p className="border-t bg-surface/40 px-5 py-3.5 text-xs text-muted sm:px-6">
            Naira amounts use our central planning exchange rates and reconcile with our calculator and pathway pages. Always check official government links above for current fees and rules.
          </p>
        </CardContent>
      </Card>

      <RouteCompare />

      {!unlocked && (
        <LockedFeatureCard
          title={`Compare ${getCountry(a)?.name} vs ${getCountry(b)?.name} (and all 5 countries) for your exact profile`}
          description="This free tool compares key routes, fees and relocation ranges. Unlock your Full Migration Report for personalised scoring across all 5 countries, Met vs Missing requirement checks, an itemised budget and a downloadable PDF."
          highlights={[
            "Personalised ranking across all 5 countries based on your answers",
            "Side-by-side naira cost, proof-of-funds and shortfall comparisons",
            "Requirement-by-requirement eligibility breakdown (Met vs Still needed)",
            "Document checklist, dated roadmap and downloadable PDF",
          ]}
        />
      )}
    </div>
  );
}
