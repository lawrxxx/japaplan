"use client";

import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";
import type { CountrySlug } from "@/lib/types";

export function SelectPathwayButton({ slug, country, className }: { slug: string; country: CountrySlug; className?: string }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const selected = useAppState((s) => s.selectedPathway === slug);
  const profileStarted = useAppState((s) => !!s.profile.updatedAt);

  const choose = () => {
    update((s) => ({
      ...s,
      selectedPathway: slug,
      profile: { ...s.profile, preferredCountry: country },
    }));
    router.push(profileStarted ? "/plan" : "/eligibility");
  };

  if (hydrated && selected) {
    return (
      <Button variant="outline" className={className} onClick={() => router.push("/plan")}>
        <Check className="text-brand-600" /> Selected (view my plan)
      </Button>
    );
  }
  return (
    <Button className={className} onClick={choose}>
      Select this pathway
    </Button>
  );
}
