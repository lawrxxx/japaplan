"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LockedFeatureCard } from "@/components/premium/locked-feature-card";
import { AuSkilledFreeCard } from "./au-skilled-views";
import { AU_AUTHORITIES, AU_LIST_LABEL, AU_LINKS, AU_OCCUPATIONS, AU_SKILLED_PATHWAY_SLUG, auRegulationFor, getAuOccupation } from "@/data/au-skilled";
import { emptyAuSkilledAnswers } from "@/lib/au-skilled-assessment";
import { buildAuSkilledFree } from "@/lib/au-skilled-report";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";
import { useEntitlements } from "@/lib/payments-client";

/** Occupation lookup plus the user's own preliminary result, on the Australia skilled migration page. */
export function AuSkilledLiveCheck() {
  const hydrated = useHydrated();
  const profile = useAppState((s) => s.profile);
  const ent = useEntitlements();
  if (!hydrated) return <div className="h-64 animate-pulse rounded-2xl bg-surface" aria-busy="true" />;

  const anzsco = profile.auSkilled?.anzsco ?? "";
  const occ = getAuOccupation(anzsco);
  const reg = occ ? auRegulationFor(occ) : null;
  const setOcc = (code: string) =>
    update((s) => ({ ...s, profile: { ...s.profile, auSkilled: { ...emptyAuSkilledAnswers(), ...(s.profile.auSkilled ?? {}), anzsco: code } } }));
  const hasAnswers = Boolean(profile.updatedAt);
  const unlocked = ent.has("bundle") || ent.has("eligibility_report");

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Check your occupation</CardTitle>
          <CardDescription>From the Home Affairs skilled occupation list. Not every listed occupation is here: if yours isn&apos;t, check the official list.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="au-occ-lookup">Occupation</Label>
            <NativeSelect id="au-occ-lookup" value={anzsco} onChange={(e) => setOcc(e.target.value)}>
              <option value="">Choose your occupation…</option>
              {AU_OCCUPATIONS.map((o) => (
                <option key={o.anzsco} value={o.anzsco}>
                  {o.title} ({o.anzsco})
                </option>
              ))}
            </NativeSelect>
          </div>
          {occ ? (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-muted">Lists</dt>
                <dd className="mt-0.5">{occ.lists.map((l) => `${AU_LIST_LABEL[l]} (${l})`).join(", ")}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-muted">Listed for subclasses</dt>
                <dd className="mt-0.5">{occ.visas.join(", ")}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wider text-muted">Assessing authority</dt>
                <dd className="mt-0.5">{occ.authorities.map((a) => AU_AUTHORITIES[a] ?? a).join(" or ")}</dd>
              </div>
            </dl>
          ) : (
            <a href={AU_LINKS.occupationList.url} target="_blank" rel="noopener noreferrer" className="text-sm text-brand-700 hover:underline">
              Search the full official list ↗
            </a>
          )}
          {reg && (
            <div className="rounded-xl bg-info-50 p-3.5 text-sm text-info-700">
              <p className="font-medium">Regulated occupation: registration is a separate step</p>
              <ul className="mt-1.5 list-inside list-disc space-y-1">
                {reg.howItWorks.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      {hasAnswers ? (
        <AuSkilledFreeCard s={buildAuSkilledFree(profile)} />
      ) : (
        <Card>
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-navy-800">Answer a few questions to see your estimated points and which subclasses may suit you.</p>
            <Button asChild>
              <Link href={`/eligibility?country=australia&pathway=${AU_SKILLED_PATHWAY_SLUG}`}>
                Check my options <ArrowRight />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {hasAnswers && (
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/eligibility?country=australia&pathway=${AU_SKILLED_PATHWAY_SLUG}`}>Update my Australia answers</Link>
          </Button>
          {unlocked && (
            <Button asChild size="sm">
              <Link href="/plan">Open my full report</Link>
            </Button>
          )}
        </div>
      )}

      {!unlocked && (
        <LockedFeatureCard
          title="Your full Australia skilled migration breakdown"
          description="See exactly where you stand for each of the six skilled visas, and what to do next."
          highlights={[
            "Line-by-line points estimate",
            "Visa-by-visa blockers and to-dos",
            "Visa charges in naira for your household",
            "State nomination agencies and next steps",
          ]}
        />
      )}
    </div>
  );
}
