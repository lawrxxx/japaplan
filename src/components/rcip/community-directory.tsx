"use client";

import { useMemo, useState } from "react";
import { ExternalLink, MapPin, Search } from "lucide-react";
import { Input, NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { COMMUNITY_STATUS_LABEL, RCIP_COMMUNITIES, RCIP_LINKS, RCIP_PROVINCES, type RcipCommunity } from "@/data/rcip";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";
import { emptyRcipAnswers } from "@/lib/rcip-assessment";
import { formatDate } from "@/lib/utils";

function Field({ label, values, empty }: { label: string; values: string[]; empty: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-sm text-navy-800">{values.length ? values.join(", ") : <span className="text-muted">{empty}</span>}</dd>
    </div>
  );
}

function CommunityCard({ c, preferred, onPrefer }: { c: RcipCommunity; preferred: boolean; onPrefer: () => void }) {
  return (
    <Card className={preferred ? "border-brand-600" : undefined}>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={c.status === "confirmed" ? "brand" : "warn"}>{COMMUNITY_STATUS_LABEL[c.status]}</Badge>
          {preferred && <Badge variant="brand">Your preferred community</Badge>}
        </div>
        <CardTitle className="mt-2 flex items-center gap-1.5 text-base">
          <MapPin className="size-4 text-muted" /> {c.name}
        </CardTitle>
        <p className="text-sm text-muted">{c.province}</p>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs leading-relaxed text-muted">{c.statusNote}</p>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted">Official community website</dt>
            <dd className="text-sm">
              {c.website ? (
                <a href={c.website.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-700 hover:underline">
                  {c.website.label} <ExternalLink className="size-3" />
                </a>
              ) : (
                <span className="text-muted">Not yet confirmed — find it through IRCC&apos;s RCIP page</span>
              )}
            </dd>
          </div>
          <Field label="Priority sectors" values={c.prioritySectors} empty="Not published in JapaPlan yet" />
          <Field label="Eligible occupations" values={c.eligibleOccupations} empty="Not published in JapaPlan yet" />
          <div>
            <dt className="text-xs text-muted">Designated employers and vacancies</dt>
            <dd className="text-sm text-navy-800">
              {c.designatedEmployers.length ? `${c.designatedEmployers.length} verified employer(s) listed below` : <span className="text-muted">None verified yet — check the community&apos;s official website</span>}
            </dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <a
            href={(c.applicationInstructions ?? RCIP_LINKS.overview).url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
          >
            Official application instructions <ExternalLink className="size-3" />
          </a>
          <span className="text-xs text-muted">{c.verifiedOn ? `Verified ${formatDate(c.verifiedOn)}` : "Not yet verified"}</span>
        </div>
        <button type="button" onClick={onPrefer} className="text-xs font-medium text-brand-700 hover:underline">
          {preferred ? "Remove as my preferred community" : "Set as my preferred community"}
        </button>
      </CardContent>
    </Card>
  );
}

export function CommunityDirectory() {
  const hydrated = useHydrated();
  const preferred = useAppState((s) => s.profile.rcip?.community ?? "");
  const [q, setQ] = useState("");
  const [province, setProvince] = useState("");
  const [sector, setSector] = useState("");
  const [occupation, setOccupation] = useState("");

  const sectors = useMemo(() => [...new Set(RCIP_COMMUNITIES.flatMap((c) => c.prioritySectors))].sort(), []);
  const occupations = useMemo(() => [...new Set(RCIP_COMMUNITIES.flatMap((c) => c.eligibleOccupations))].sort(), []);

  const list = RCIP_COMMUNITIES.filter((c) => {
    const text = `${c.name} ${c.province} ${c.provinceCode} ${c.prioritySectors.join(" ")} ${c.eligibleOccupations.join(" ")}`.toLowerCase();
    return (
      (!q.trim() || text.includes(q.trim().toLowerCase())) &&
      (!province || c.province === province) &&
      (!sector || c.prioritySectors.includes(sector)) &&
      (!occupation || c.eligibleOccupations.includes(occupation))
    );
  });

  const prefer = (id: string) =>
    update((s) => ({
      ...s,
      profile: { ...s.profile, rcip: { ...emptyRcipAnswers(), ...(s.profile.rcip ?? {}), community: s.profile.rcip?.community === id ? "" : id } },
    }));

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
          <Label htmlFor="com-q">Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input id="com-q" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Community or province" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="com-prov">Province</Label>
          <NativeSelect id="com-prov" value={province} onChange={(e) => setProvince(e.target.value)}>
            <option value="">All provinces</option>
            {RCIP_PROVINCES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="com-sector">Sector</Label>
          <NativeSelect id="com-sector" value={sector} onChange={(e) => setSector(e.target.value)} disabled={!sectors.length}>
            <option value="">{sectors.length ? "All sectors" : "No verified data yet"}</option>
            {sectors.map((x) => (
              <option key={x} value={x}>{x}</option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="com-occ">Occupation</Label>
          <NativeSelect id="com-occ" value={occupation} onChange={(e) => setOccupation(e.target.value)} disabled={!occupations.length}>
            <option value="">{occupations.length ? "All occupations" : "No verified data yet"}</option>
            {occupations.map((x) => (
              <option key={x} value={x}>{x}</option>
            ))}
          </NativeSelect>
        </div>
      </div>
      {(!sectors.length || !occupations.length) && (
        <p className="text-xs text-muted">
          Sector and occupation filters switch on once each community&apos;s official lists are verified. Until then, check each community&apos;s own website.
        </p>
      )}
      <p className="text-sm text-muted" role="status">
        Showing {list.length} of {RCIP_COMMUNITIES.length} communities
      </p>
      {list.length === 0 ? (
        <Card>
          <CardContent className="pt-5 text-sm text-muted sm:pt-6">No communities match. Try a different search or clear the filters.</CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((c) => (
            <CommunityCard key={c.id} c={c} preferred={hydrated && preferred === c.id} onPrefer={() => prefer(c.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
