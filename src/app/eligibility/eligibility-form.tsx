"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, CircleDashed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Disclaimer } from "@/components/site/disclaimer";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";
import { assessAll, EDUCATION_LABEL, LEVEL_LABEL } from "@/lib/eligibility";
import { SCORE_HINT, SCORE_OPTIONS, TEST_NAME } from "@/lib/language";
import { countries, countryName } from "@/data/countries";
import { getPathway } from "@/data/pathways";
import type { CountrySlug, MigrationProfile } from "@/lib/types";
import { cn, formatNaira } from "@/lib/utils";
import { LEVEL_STYLE, OutcomeIcon } from "@/components/site/assessment-ui";

const STEPS = ["About you", "Education & work", "Language", "Goals & budget", "Your result"];

const OCCUPATIONS: { value: MigrationProfile["occupation"]; label: string }[] = [
  { value: "nursing-midwifery", label: "Nursing / midwifery" },
  { value: "medical-doctor", label: "Medical doctor" },
  { value: "allied-health", label: "Allied health (pharmacy, lab, physio, radiography…)" },
  { value: "technology", label: "Technology / IT" },
  { value: "engineering", label: "Engineering" },
  { value: "finance-business", label: "Finance, accounting or business" },
  { value: "education", label: "Teaching / education" },
  { value: "skilled-trades", label: "Skilled trades" },
  { value: "student", label: "Student / recent graduate" },
  { value: "other", label: "Other" },
];

const OBJECTIVES: { value: MigrationProfile["objective"]; label: string }[] = [
  { value: "study", label: "Study abroad" },
  { value: "work", label: "Work abroad" },
  { value: "permanent-residence", label: "Permanent residence" },
  { value: "healthcare-career", label: "Healthcare career" },
  { value: "family", label: "Relocate with my family" },
];

function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: React.ReactNode; htmlFor: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

function Choice({ options, value, onChange, name }: { options: { value: string; label: string }[]; value: string; onChange: (v: string) => void; name: string }) {
  return (
    <div role="radiogroup" aria-label={name} className="grid gap-2 sm:grid-cols-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors",
            value === o.value ? "border-brand-600 bg-brand-50 text-navy-950" : "bg-white hover:bg-surface",
          )}
        >
          {o.label}
          {value === o.value ? <Check className="size-4 shrink-0 text-brand-600" /> : <CircleDashed className="size-4 shrink-0 text-navy-500/40" />}
        </button>
      ))}
    </div>
  );
}

function numOrNull(v: string): number | null {
  if (v.trim() === "") return null;
  const n = Number(v.replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : null;
}

export function EligibilityForm() {
  const hydrated = useHydrated();
  const router = useRouter();
  const params = useSearchParams();
  const profile = useAppState((s) => s.profile);
  const selectedPathway = useAppState((s) => s.selectedPathway);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);

  // Prefill destination from ?country= when the profile doesn't have one yet
  useEffect(() => {
    const c = params.get("country");
    if (hydrated && c && countries.some((x) => x.slug === c) && !profile.preferredCountry) {
      update((s) => ({ ...s, profile: { ...s.profile, preferredCountry: c as CountrySlug } }));
    }
    if (hydrated && params.get("step") === "result" && profile.updatedAt) setStep(4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  const set = <K extends keyof MigrationProfile>(key: K, value: MigrationProfile[K]) =>
    update((s) => ({ ...s, profile: { ...s.profile, [key]: value, updatedAt: new Date().toISOString() } }));

  const validate = (i: number): string[] => {
    const e: string[] = [];
    if (i === 0) {
      if (profile.age == null || profile.age < 16 || profile.age > 80) e.push("Enter your age (16–80).");
      if (!profile.maritalStatus) e.push("Select your marital status.");
    }
    if (i === 1) {
      if (!profile.education) e.push("Select your highest education.");
      if (!profile.occupation) e.push("Select your occupation.");
      if (profile.experienceYears == null) e.push("Enter your years of work experience (0 if none).");
    }
    if (i === 2) {
      if (!profile.languageTest) e.push("Tell us whether you've taken a language test.");
      else if (profile.languageTest !== "none" && profile.languageBand === 0) e.push("Select your result.");
    }
    if (i === 3) {
      if (!profile.objective) e.push("Select your main objective.");
      if (profile.budgetNgn == null) e.push("Enter your available budget in naira (an estimate is fine).");
    }
    return e;
  };

  const next = () => {
    const e = validate(step);
    setErrors(e);
    if (e.length) return;
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const back = () => {
    setErrors([]);
    setStep((s) => Math.max(0, s - 1));
  };

  const results = useMemo(
    () => (step === 4 ? assessAll(profile, { country: profile.preferredCountry || undefined, objective: profile.objective || undefined }) : []),
    [profile, step],
  );

  if (!hydrated) {
    return <div className="h-96 animate-pulse rounded-2xl bg-surface" aria-busy="true" />;
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium text-navy-950">
            Step {step + 1} of {STEPS.length}: {STEPS[step]}
          </span>
          <span className="text-muted">{Math.round(((step + 1) / STEPS.length) * 100)}%</span>
        </div>
        <Progress value={((step + 1) / STEPS.length) * 100} />
        <ol className="mt-3 hidden gap-2 sm:flex">
          {STEPS.map((s, i) => (
            <li key={s}>
              <button
                type="button"
                disabled={i > step && validate(step).length > 0}
                onClick={() => i <= step && setStep(i)}
                className={cn("rounded-full px-2.5 py-1 text-xs", i === step ? "bg-navy-950 text-white" : i < step ? "bg-brand-50 text-brand-700" : "text-muted")}
              >
                {s}
              </button>
            </li>
          ))}
        </ol>
      </div>

      {step < 4 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{STEPS[step]}</CardTitle>
            <CardDescription>
              {
                [
                  "Basic details that affect age limits and family plans.",
                  "Your qualifications and experience shape which routes are open.",
                  "Most pathways need an approved English test.",
                  "Where you want to go, why, and what you can spend.",
                ][step]
              }
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {step === 0 && (
              <>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Age" htmlFor="age">
                    <Input id="age" inputMode="numeric" value={profile.age ?? ""} onChange={(e) => set("age", numOrNull(e.target.value))} placeholder="e.g. 29" />
                  </Field>
                  <Field label="Nationality" htmlFor="nat">
                    <Input id="nat" value={profile.nationality} onChange={(e) => set("nationality", e.target.value)} />
                  </Field>
                </div>
                <Field label="Current country of residence" htmlFor="res">
                  <Input id="res" value={profile.residence} onChange={(e) => set("residence", e.target.value)} />
                </Field>
                <Field label="Marital status" htmlFor="ms">
                  <NativeSelect id="ms" value={profile.maritalStatus} onChange={(e) => set("maritalStatus", e.target.value as MigrationProfile["maritalStatus"])}>
                    <option value="">Select…</option>
                    <option value="single">Single</option>
                    <option value="married">Married</option>
                    <option value="partner">In a long-term relationship (common-law/de facto)</option>
                    <option value="divorced">Divorced / separated</option>
                    <option value="widowed">Widowed</option>
                  </NativeSelect>
                </Field>
                <Field label="Family members moving with you" hint="Spouse/partner and children. Used to estimate per-person fees." htmlFor="dep">
                  <NativeSelect id="dep" value={profile.dependants} onChange={(e) => set("dependants", Number(e.target.value))}>
                    {[0, 1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n === 0 ? "Just me" : `${n} family member${n > 1 ? "s" : ""}`}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
              </>
            )}

            {step === 1 && (
              <>
                <Field label="Highest education" htmlFor="edu">
                  <NativeSelect id="edu" value={profile.education} onChange={(e) => set("education", e.target.value as MigrationProfile["education"])}>
                    <option value="">Select…</option>
                    {Object.entries(EDUCATION_LABEL).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <div className="space-y-1.5">
                  <Label>Occupation</Label>
                  <Choice name="Occupation" options={OCCUPATIONS as { value: string; label: string }[]} value={profile.occupation} onChange={(v) => set("occupation", v as MigrationProfile["occupation"])} />
                </div>
                <Field label="Job title (optional)" htmlFor="title">
                  <Input id="title" value={profile.occupationTitle ?? ""} onChange={(e) => set("occupationTitle", e.target.value)} placeholder="e.g. Registered nurse" />
                </Field>
                <Field label="Years of paid work experience in your field" htmlFor="exp" hint="Enter 0 if you haven't worked yet.">
                  <Input id="exp" inputMode="decimal" value={profile.experienceYears ?? ""} onChange={(e) => set("experienceYears", numOrNull(e.target.value))} placeholder="e.g. 4" />
                </Field>
              </>
            )}

            {step === 2 && (
              <>
                <Field label="Language test" htmlFor="lt">
                  <NativeSelect
                    id="lt"
                    value={profile.languageTest}
                    onChange={(e) => {
                      const v = e.target.value as MigrationProfile["languageTest"];
                      set("languageTest", v);
                      // Scores aren't comparable across tests, so ask again after a switch
                      set("languageBand", 0);
                    }}
                  >
                    <option value="">Select…</option>
                    <option value="none">I haven&apos;t taken a test yet</option>
                    <option value="ielts">IELTS</option>
                    <option value="pte">PTE</option>
                    <option value="toefl">TOEFL</option>
                    <option value="celpip">CELPIP</option>
                    <option value="oet">OET</option>
                    <option value="other">Other</option>
                  </NativeSelect>
                </Field>
                {profile.languageTest && profile.languageTest !== "none" && (
                  <div className="space-y-1.5">
                    <Label>Your {TEST_NAME[profile.languageTest]} result</Label>
                    <Choice
                      name="Language result"
                      options={SCORE_OPTIONS[profile.languageTest].map((o) => ({ value: String(o.band), label: o.label }))}
                      value={String(profile.languageBand)}
                      onChange={(v) => set("languageBand", Number(v) as MigrationProfile["languageBand"])}
                    />
                    <p className="text-xs text-muted">{SCORE_HINT[profile.languageTest]}</p>
                  </div>
                )}
              </>
            )}

            {step === 3 && (
              <>
                <div className="space-y-1.5">
                  <Label>Preferred destination</Label>
                  <Choice
                    name="Destination"
                    options={[...countries.map((c) => ({ value: c.slug, label: c.name })), { value: "", label: "Not sure yet" }]}
                    value={profile.preferredCountry}
                    onChange={(v) => set("preferredCountry", v as MigrationProfile["preferredCountry"])}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Main objective</Label>
                  <Choice name="Objective" options={OBJECTIVES as { value: string; label: string }[]} value={profile.objective} onChange={(v) => set("objective", v as MigrationProfile["objective"])} />
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Available migration budget (₦)" htmlFor="budget" hint={profile.budgetNgn ? formatNaira(profile.budgetNgn) : "Include savings you could show as proof of funds."}>
                    <Input id="budget" inputMode="numeric" value={profile.budgetNgn ?? ""} onChange={(e) => set("budgetNgn", numOrNull(e.target.value))} placeholder="e.g. 15000000" />
                  </Field>
                  <Field label="When do you hope to move?" htmlFor="target">
                    <NativeSelect id="target" value={profile.targetMonths} onChange={(e) => set("targetMonths", Number(e.target.value))}>
                      {[6, 9, 12, 18, 24, 36].map((m) => (
                        <option key={m} value={m}>
                          Within {m} months
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Do you have a job offer abroad?" htmlFor="job">
                    <NativeSelect id="job" value={profile.hasJobOffer} onChange={(e) => set("hasJobOffer", e.target.value as MigrationProfile["hasJobOffer"])}>
                      <option value="">Not sure</option>
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </NativeSelect>
                  </Field>
                  <Field label="Do you have a school admission offer?" htmlFor="adm">
                    <NativeSelect id="adm" value={profile.hasAdmission} onChange={(e) => set("hasAdmission", e.target.value as MigrationProfile["hasAdmission"])}>
                      <option value="">Not sure / not applicable</option>
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </NativeSelect>
                  </Field>
                </div>
              </>
            )}

            {errors.length > 0 && (
              <div role="alert" className="rounded-xl bg-danger-50 p-3 text-sm text-danger-600">
                <ul className="list-inside list-disc space-y-0.5">
                  {errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 border-t pt-5">
              <Button variant="ghost" onClick={back} disabled={step === 0}>
                <ArrowLeft /> Back
              </Button>
              <Button onClick={next}>
                {step === 3 ? "See my result" : "Continue"} <ArrowRight />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 4 && (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Your preliminary assessment</CardTitle>
              <CardDescription>
                {profile.preferredCountry ? `Pathways in ${countryName(profile.preferredCountry)}` : "Pathways across all destinations"}, based on what you told us.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {results.map((r) => {
                const p = getPathway(r.pathwaySlug)!;
                const isSelected = selectedPathway === p.slug;
                return (
                  <div key={r.pathwaySlug} className={cn("rounded-xl border p-4", isSelected && "border-brand-600")}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-navy-950">{p.name}</p>
                        <p className="text-xs text-muted">{countryName(p.country)}</p>
                      </div>
                      <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", LEVEL_STYLE[r.level])}>{LEVEL_LABEL[r.level]}</span>
                    </div>
                    <ul className="mt-3 space-y-2">
                      {r.checks.map((c) => (
                        <li key={c.factor} className="flex gap-2.5 text-sm">
                          <OutcomeIcon outcome={c.outcome} />
                          <span>
                            <span className="font-medium text-navy-900">{c.factor}:</span> <span className="text-muted">{c.detail}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant={isSelected ? "outline" : "default"}
                        onClick={() => {
                          update((s) => ({ ...s, selectedPathway: p.slug, profile: { ...s.profile, preferredCountry: p.country } }));
                          router.push("/plan");
                        }}
                      >
                        {isSelected ? "Selected — view plan" : "Choose this pathway"}
                      </Button>
                      <Button asChild size="sm" variant="ghost">
                        <Link href={`/countries/${p.country}/${p.slug}`}>Requirements</Link>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card className="border-navy-950">
            <CardHeader>
              <Badge variant="brand" className="w-fit">Premium</Badge>
              <CardTitle className="mt-2 text-lg">Get a clearer picture of your eligibility, costs and next steps.</CardTitle>
              <CardDescription>
                The detailed eligibility report checks you against all 8 pathways in 3 countries, estimates your Canada and Australia points, and tells you exactly what to improve.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 sm:flex-row">
              <Button asChild>
                <Link href="/plan">See my personalised plan preview</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href={`/calculator${selectedPathway ? `?pathway=${selectedPathway}` : ""}`}>Estimate my costs (free)</Link>
              </Button>
            </CardContent>
          </Card>

          <Disclaimer />

          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep(0)}>
              <ArrowLeft /> Edit my answers
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
