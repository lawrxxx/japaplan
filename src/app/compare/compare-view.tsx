"use client";

import Image from "next/image";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DestinationStamp } from "@/components/site/brand-visuals";
import { countries, getCountry } from "@/data/countries";
import { COUNTRY_MEDIA } from "@/data/country-media";
import { pathwaysFor } from "@/data/pathways";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";
import { minimumOfficialNgn } from "@/lib/costs";
import { formatMoney, formatNaira } from "@/lib/utils";
import type { CountrySlug } from "@/lib/types";

const ROWS: { label: string; get: (c: CountrySlug) => React.ReactNode }[] = [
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
    label: "Options in JapaPlan",
    get: (c) => (
      <ul className="space-y-0.5">
        {pathwaysFor(c).map((p) => (
          <li key={p.slug}>
            <Link className="hover:text-brand-700" href={`/countries/${c}/${p.slug}`}>
              {p.shortName}
            </Link>
          </li>
        ))}
      </ul>
    ),
  },
  { label: "Study route", get: (c) => pathwaysFor(c).find((p) => p.category === "study")?.shortName ?? "Check official site for study visas" },
  {
    label: "Main government fee (study)",
    get: (c) => {
      const f = pathwaysFor(c).find((p) => p.category === "study")?.fees[0];
      return f ? formatMoney(f.amount, f.currency) : "Not listed";
    },
  },
  {
    label: "Study: fees + living funds",
    get: (c) => {
      const p = pathwaysFor(c).find((x) => x.category === "study");
      return p ? formatNaira(minimumOfficialNgn(p)) : "Not listed";
    },
  },
  {
    label: "Option without a job offer",
    get: (c) => {
      const noOffer = pathwaysFor(c).filter((p) => !p.rules.requiresJobOffer && p.category !== "study");
      return noOffer.length ? noOffer.map((p) => p.shortName).join(", ") : "Work options here need a job offer";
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
    label: "Uses a points test",
    get: (c) => (pathwaysFor(c).some((p) => p.rules.pointsTest) ? "Yes, on points-based routes" : "Mainly based on job offer or qualifications"),
  },
  {
    label: "Employer-sponsored work",
    get: (c) =>
      pathwaysFor(c)
        .filter((p) => p.rules.requiresJobOffer)
        .map((p) => p.shortName)
        .join(", ") || "None listed",
  },
  { label: "Healthcare option", get: (c) => pathwaysFor(c).find((p) => p.category === "healthcare")?.shortName ?? "Use general skilled or work routes" },
];

export function CompareView() {
  const hydrated = useHydrated();
  const [a, b] = useAppState((s) => s.preferences.compare) as [CountrySlug, CountrySlug];
  const set = (i: 0 | 1, v: CountrySlug) =>
    update((s) => {
      const next = [...s.preferences.compare] as [string, string];
      next[i] = v;
      return { ...s, preferences: { ...s.preferences, compare: next } };
    });
  if (!hydrated) return <div className="h-96 animate-pulse rounded-2xl bg-surface" />;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b bg-surface/50">
        <CardTitle className="font-display text-2xl">Side-by-side comparison</CardTitle>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {[a, b].map((v, i) => {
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
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="relative aspect-[16/8] w-full overflow-hidden rounded-xl bg-navy-900">
                  <Image src={media.image} alt={media.alt} fill sizes="(max-width: 640px) 100vw, 480px" className="object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-navy-950/75 via-navy-950/20 to-transparent" />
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
          {ROWS.map((r) => (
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
          Naira amounts use planning exchange rates. Always check the official government links above for current fees and rules.
        </p>
      </CardContent>
    </Card>
  );
}
