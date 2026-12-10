"use client";

import { NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { pathways } from "@/data/pathways";
import { countryName } from "@/data/countries";
import { update } from "@/lib/storage/local-store";

export function PathwayPicker({ value, id = "pathway" }: { value: string; id?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Pathway</Label>
      <NativeSelect
        id={id}
        value={value}
        onChange={(e) => {
          const p = pathways.find((x) => x.slug === e.target.value);
          if (p) update((s) => ({ ...s, selectedPathway: p.slug, profile: { ...s.profile, preferredCountry: p.country } }));
        }}
      >
        <option value="">Choose a visa option...</option>
        {pathways.map((p) => (
          <option key={p.slug} value={p.slug}>
            {countryName(p.country)}: {p.shortName}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}
