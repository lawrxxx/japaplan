"use client";

import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { CitizenshipSummary, pathwayLeadsTo } from "@/components/site/journey-timeline";
import { countries, countryName } from "@/data/countries";
import { getPathway, pathwaysFor, pathwayStatusOf } from "@/data/pathways";
import { assessPathway, broadEligibilityLabel, profileCompleteness } from "@/lib/eligibility";
import { pathwayCostSummary } from "@/lib/costs";
import { update, useAppState } from "@/lib/storage/local-store";
import { formatNaira } from "@/lib/utils";
import type { Pathway } from "@/lib/types";

export const MAX_ROUTES = 3;

type Row = { label: string; get: (p: Pathway) => React.ReactNode };

/** Saved route slugs that still exist, without duplicates, capped at MAX_ROUTES. */
export function cleanRouteSlugs(slugs: unknown): string[] {
  if (!Array.isArray(slugs)) return [];
  const out: string[] = [];
  for (const s of slugs) if (typeof s === "string" && getPathway(s) && !out.includes(s)) out.push(s);
  return out.slice(0, MAX_ROUTES);
}

export function RouteCompare() {
  const saved = useAppState((s) => s.preferences.compareRoutes);
  const profile = useAppState((s) => s.profile);
  const slugs = cleanRouteSlugs(saved);
  const routes = slugs.map((s) => getPathway(s)!);
  const hasProfile = profileCompleteness(profile) >= 50;

  const setSlugs = (next: string[]) =>
    update((s) => ({ ...s, preferences: { ...s.preferences, compareRoutes: cleanRouteSlugs(next) } }));
  const add = (slug: string) => slug && setSlugs([...slugs, slug]);
  const remove = (slug: string) => setSlugs(slugs.filter((s) => s !== slug));

  const rows: Row[] = [
    {
      label: "Your preliminary result",
      get: (p) =>
        hasProfile ? (
          <span className="font-medium">{broadEligibilityLabel(assessPathway(profile, p))}</span>
        ) : (
          <Link className="text-brand-700 hover:underline" href="/eligibility">
            Answer the questions to see this
          </Link>
        ),
    },
    {
      label: "Official fees (1 adult)",
      get: (p) => {
        const s = pathwayCostSummary(p);
        return s.officialFeesNgn > 0 ? <span className="tabular-nums">about {formatNaira(s.officialFeesNgn)}</span> : "Confirm on official site";
      },
    },
    {
      label: "Total preparation target (1 adult)",
      get: (p) => {
        const s = pathwayCostSummary(p);
        return s.grandTotalNgn > 0 ? <span className="tabular-nums">about {formatNaira(s.grandTotalNgn)}</span> : "Confirm on official site";
      },
    },
    {
      label: "Planning time (JapaPlan estimate)",
      get: (p) => `${p.planningMonths[0]} to ${p.planningMonths[1]} months, not an official processing time`,
    },
    { label: "Permanent residence", get: (p) => pathwayLeadsTo(p) },
    { label: "Citizenship", get: (p) => <CitizenshipSummary p={p} /> },
    {
      label: "Details",
      get: (p) => (
        <Link className="text-brand-700 hover:underline" href={`/countries/${p.country}/${p.slug}`}>
          Open the full guide →
        </Link>
      ),
    },
  ];

  return (
    <Card>
      <CardHeader className="border-b bg-surface/50">
        <CardTitle className="font-display text-2xl">Compare specific routes</CardTitle>
        <p className="text-sm text-navy-800">Pick up to {MAX_ROUTES} routes from any country. Your picks are saved on this device.</p>
        {slugs.length < MAX_ROUTES && (
          <div className="mt-3 max-w-md space-y-1">
            <Label htmlFor="add-route" className="text-xs text-muted">
              Add a route
            </Label>
            <NativeSelect id="add-route" value="" onChange={(e) => add(e.target.value)}>
              <option value="">Choose a route…</option>
              {countries.map((c) => (
                <optgroup key={c.slug} label={c.name}>
                  {pathwaysFor(c.slug)
                    .filter((p) => pathwayStatusOf(p) !== "closed" && !slugs.includes(p.slug))
                    .map((p) => (
                      <option key={p.slug} value={p.slug}>
                        {p.shortName}
                      </option>
                    ))}
                </optgroup>
              ))}
            </NativeSelect>
          </div>
        )}
      </CardHeader>
      <CardContent className="p-0 sm:p-0">
        {routes.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted sm:px-6">No routes picked yet. Add two or three to see them side by side.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b">
                  <th scope="col" className="w-44 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-muted sm:px-6">
                    Route
                  </th>
                  {routes.map((p) => (
                    <th key={p.slug} scope="col" className="px-4 py-3 align-top">
                      <p className="font-medium text-navy-950">{p.shortName}</p>
                      <p className="text-xs font-normal text-muted">{countryName(p.country)}</p>
                      <Button type="button" variant="ghost" size="sm" className="mt-1 h-auto px-0 text-xs text-brand-700" onClick={() => remove(p.slug)}>
                        Remove
                      </Button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => (
                  <tr key={r.label}>
                    <th scope="row" className="px-5 py-3 align-top text-xs font-semibold uppercase tracking-wider text-muted sm:px-6">
                      {r.label}
                    </th>
                    {routes.map((p) => (
                      <td key={p.slug} className="px-4 py-3 align-top text-navy-900">
                        {r.get(p)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="border-t bg-surface/40 px-5 py-3.5 text-xs text-muted sm:px-6">
          Naira figures use JapaPlan planning exchange rates. The preliminary result is not an eligibility decision, and no route guarantees a visa.
        </p>
      </CardContent>
    </Card>
  );
}
