"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, CircleDashed, FileText, HelpCircle, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Disclaimer } from "@/components/site/disclaimer";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";
import { assessAll, EDUCATION_LABEL, resultLabel } from "@/lib/eligibility";
import { emptyRcipAnswers } from "@/lib/rcip-assessment";
import { RCIP_COMMUNITIES, RCIP_PATHWAY_SLUG } from "@/data/rcip";
import { SCORE_HINT, SCORE_OPTIONS, TEST_NAME } from "@/lib/language";
import { countries, countryName } from "@/data/countries";
import { getPathway } from "@/data/pathways";
import type { CountrySlug, MigrationProfile, RcipAnswers } from "@/lib/types";
import { cn, formatDate, formatNaira } from "@/lib/utils";
import { LEVEL_STYLE, OutcomeIcon } from "@/components/site/assessment-ui";
import { Alert } from "@/components/ui/alert";
import { Term } from "@/components/site/term";
import { actionsFor } from "@/lib/next-actions";
import { DATASET_COMPILED_ON } from "@/data/meta";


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

function WhyWeAsk({ children }: { children: React.ReactNode }) {
  return (
    <details className="group text-xs text-muted">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium text-info-700 [&::-webkit-details-marker]:hidden">
        <HelpCircle className="size-3.5" /> Why we ask
      </summary>
      <p className="mt-1 rounded-lg bg-info-50 px-3 py-2 text-info-700">{children}</p>
    </details>
  );
}

function Field({ label, hint, why, children, htmlFor }: { label: string; hint?: React.ReactNode; why?: React.ReactNode; children: React.ReactNode; htmlFor: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
      {why && <WhyWeAsk>{why}</WhyWeAsk>}
    </div>
  );
}

function ResultList({ title, tone, items }: { title: string; tone: "met" | "unknown" | "gap"; items: React.ReactNode[] }) {
  if (!items.length) return null;
  const color = tone === "met" ? "text-brand-700" : tone === "gap" ? "text-danger-600" : "text-warn-700";
  return (
    <div>
      <p className={cn("text-xs font-semibold uppercase tracking-wide", color)}>{title}</p>
      <ul className="mt-1.5 space-y-1.5">{items.map((it, i) => <li key={i} className="flex gap-2.5 text-sm">{it}</li>)}</ul>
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
  const savedStep = useAppState((s) => s.onboardingStep ?? 0);
  const [step, setStepState] = useState(0);
  const setStep = (v: number | ((prev: number) => number)) => {
    setStepState((prev) => {
      const n = typeof v === "function" ? v(prev) : v;
      update((s) => ({ ...s, onboardingStep: n }));
      return n;
    });
  };
  const [errors, setErrors] = useState<string[]>([]);

  // Prefill destination from ?country= when the profile doesn't have one yet
  useEffect(() => {
    const c = params.get("country");
    if (hydrated && c && countries.some((x) => x.slug === c) && !profile.preferredCountry) {
      update((s) => ({ ...s, profile: { ...s.profile, preferredCountry: c as CountrySlug } }));
    }
    if (hydrated && params.get("step") === "result" && profile.updatedAt) setStep(4);
    else if (hydrated && savedStep > 0) setStepState(Math.min(savedStep, profile.updatedAt ? 4 : 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  const set = <K extends keyof MigrationProfile>(key: K, value: MigrationProfile[K]) =>
    update((s) => ({ ...s, profile: { ...s.profile, [key]: value, updatedAt: new Date().toISOString() } }));
  const rcip: RcipAnswers = { ...emptyRcipAnswers(), ...(profile.rcip ?? {}) };
  const setRcip = <K extends keyof RcipAnswers>(key: K, value: RcipAnswers[K]) =>
    update((s) => ({ ...s, profile: { ...s.profile, rcip: { ...emptyRcipAnswers(), ...(s.profile.rcip ?? {}), [key]: value }, updatedAt: new Date().toISOString() } }));
  const rcipFocus = params.get("pathway") === RCIP_PATHWAY_SLUG || selectedPathway === RCIP_PATHWAY_SLUG;
  const showRcip = rcipFocus || profile.preferredCountry === "canada" || profile.preferredCountry === "";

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

  const results = useMemo(() => {
    if (step !== 4) return [];
    const all = assessAll(profile, { country: profile.preferredCountry || undefined, objective: profile.objective || undefined });
    // Someone who came to check the RCIP sees that result first.
    return rcipFocus ? [...all.filter((r) => r.pathwaySlug === RCIP_PATHWAY_SLUG), ...all.filter((r) => r.pathwaySlug !== RCIP_PATHWAY_SLUG)] : all;
  }, [profile, step, rcipFocus]);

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
                  "Most pathways need an approved English test result.",
                  "Where you want to go, why, and what you can spend.",
                ][step]
              }
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {step === 0 && (
              <>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Age" htmlFor="age" why="Some routes have age limits, and the Canadian and Australian points systems give different points at different ages.">
                    <Input id="age" inputMode="numeric" value={profile.age ?? ""} onChange={(e) => set("age", numOrNull(e.target.value))} placeholder="e.g. 29" />
                  </Field>
                  <Field label="Nationality" htmlFor="nat" why="Some requirements, such as a TB test for the UK, depend on your nationality and where you live.">
                    <Input id="nat" value={profile.nationality} onChange={(e) => set("nationality", e.target.value)} />
                  </Field>
                </div>
                <Field label="Current country of residence" htmlFor="res">
                  <Input id="res" value={profile.residence} onChange={(e) => set("residence", e.target.value)} />
                </Field>
                <Field label="Marital status" htmlFor="ms" why="A spouse or partner can change your fees, the money you need to show and, in points systems, your score.">
                  <NativeSelect id="ms" value={profile.maritalStatus} onChange={(e) => set("maritalStatus", e.target.value as MigrationProfile["maritalStatus"])}>
                    <option value="">Select…</option>
                    <option value="single">Single</option>
                    <option value="married">Married</option>
                    <option value="partner">In a long-term relationship (common-law/de facto)</option>
                    <option value="divorced">Divorced / separated</option>
                    <option value="widowed">Widowed</option>
                  </NativeSelect>
                </Field>
                <Field label="Family members moving with you" hint="Spouse/partner and children." why="Visa fees, health charges and proof of funds are often charged for each person who comes with you." htmlFor="dep">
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
                <Field label="Highest education" htmlFor="edu" why={<>Many routes set a minimum qualification, and points systems give more points for higher ones. You may need a <Term id="credential-assessment">credential assessment</Term> to prove it.</>}>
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
                  <WhyWeAsk>Some routes are only for certain jobs (for example health and care), and skilled routes need your job to be on an eligible list.</WhyWeAsk>
                </div>
                <Field label="Job title (optional)" htmlFor="title">
                  <Input id="title" value={profile.occupationTitle ?? ""} onChange={(e) => set("occupationTitle", e.target.value)} placeholder="e.g. Registered nurse" />
                </Field>
                <Field label="Years of paid work experience in your field" htmlFor="exp" hint="Enter 0 if you haven't worked yet." why="Skilled work routes often need a minimum amount of paid work in one occupation, backed by reference letters.">
                  <Input id="exp" inputMode="decimal" value={profile.experienceYears ?? ""} onChange={(e) => set("experienceYears", numOrNull(e.target.value))} placeholder="e.g. 4" />
                </Field>
              </>
            )}

            {step === 2 && (
              <>
                <Field label="Language test" htmlFor="lt" why="Almost every route needs proof of English from an approved test, and the score you need is different for each pathway.">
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
                  <WhyWeAsk>We show that country&apos;s routes. Choose &ldquo;Not sure yet&rdquo; to compare all three countries.</WhyWeAsk>
                </div>
                <div className="space-y-1.5">
                  <Label>Main objective</Label>
                  <Choice name="Objective" options={OBJECTIVES as { value: string; label: string }[]} value={profile.objective} onChange={(v) => set("objective", v as MigrationProfile["objective"])} />
                  <WhyWeAsk>Routes that match what you want to do are shown first.</WhyWeAsk>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Available migration budget (₦)" htmlFor="budget" hint={profile.budgetNgn ? formatNaira(profile.budgetNgn) : <>Include savings you could show as <Term id="proof-of-funds">proof of funds</Term>.</>} why="We compare it with official fees and the money you must show, so you can see any gap early. It stays on this device.">
                    <Input id="budget" inputMode="numeric" value={profile.budgetNgn ?? ""} onChange={(e) => set("budgetNgn", numOrNull(e.target.value))} placeholder="e.g. 15000000" />
                  </Field>
                  <Field label="When do you hope to move?" htmlFor="target" why="We use it to work out how much you would need to save each month.">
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
                  <Field label="Do you have a job offer abroad?" htmlFor="job" why={<>Work routes in the UK and Australia need a job offer from a <Term id="sponsoring-employer">sponsoring employer</Term>.</>}>
                    <NativeSelect id="job" value={profile.hasJobOffer} onChange={(e) => set("hasJobOffer", e.target.value as MigrationProfile["hasJobOffer"])}>
                      <option value="">Not sure</option>
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </NativeSelect>
                  </Field>
                  <Field label="Do you have a school admission offer?" htmlFor="adm" why="Student routes need an offer from an approved school before you can apply for the visa.">
                    <NativeSelect id="adm" value={profile.hasAdmission} onChange={(e) => set("hasAdmission", e.target.value as MigrationProfile["hasAdmission"])}>
                      <option value="">Not sure / not applicable</option>
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </NativeSelect>
                  </Field>
                </div>
                {showRcip && (
                  <details open={rcipFocus} className="rounded-xl border p-4">
                    <summary className="cursor-pointer text-sm font-medium text-navy-950">
                      Canada&apos;s Rural Community Immigration Program {rcipFocus ? "" : "(optional)"}
                      <span className="block text-xs font-normal text-muted">A few extra questions so we can check this pathway properly. Answer &ldquo;Not sure&rdquo; if you don&apos;t know.</span>
                    </summary>
                    <div className="mt-4 space-y-5">
                      <div className="grid gap-5 sm:grid-cols-2">
                        <Field label="Is the employer designated by a participating community?" htmlFor="rcip-des" why={<>Only offers from a <Term id="designated-employer">designated employer</Term> count for this program.</>}>
                          <NativeSelect id="rcip-des" value={rcip.employerDesignated} onChange={(e) => setRcip("employerDesignated", e.target.value as RcipAnswers["employerDesignated"])}>
                            <option value="">Not applicable / no offer yet</option>
                            <option value="yes">Yes, the community confirmed it</option>
                            <option value="unsure">Not sure</option>
                            <option value="no">No</option>
                          </NativeSelect>
                        </Field>
                        <Field label="Do you have a community recommendation?" htmlFor="rcip-rec" why={<>You need a <Term id="community-recommendation">community recommendation</Term> certificate before you apply for permanent residence.</>}>
                          <NativeSelect id="rcip-rec" value={rcip.recommendation} onChange={(e) => setRcip("recommendation", e.target.value as RcipAnswers["recommendation"])}>
                            <option value="">Not sure</option>
                            <option value="yes">Yes, I have the certificate</option>
                            <option value="applied">I&apos;ve applied and I&apos;m waiting</option>
                            <option value="no">No</option>
                          </NativeSelect>
                        </Field>
                      </div>
                      <Field label="Preferred rural community" htmlFor="rcip-com" hint="Communities from the previous pilot that are expected, but not yet confirmed, to take part." why="We use it to tailor your community report and roadmap.">
                        <NativeSelect id="rcip-com" value={rcip.community} onChange={(e) => setRcip("community", e.target.value)}>
                          <option value="">Not sure yet</option>
                          {RCIP_COMMUNITIES.map((c) => (
                            <option key={c.id} value={c.id}>{c.name}, {c.province}</option>
                          ))}
                        </NativeSelect>
                      </Field>
                      <div className="grid gap-5 sm:grid-cols-2">
                        <Field label="At least 1 year (1,560 hours) of related work in the last 3 years?" htmlFor="rcip-exp" why="The program counts recent work related to the job you're offered, subject to exemptions.">
                          <NativeSelect id="rcip-exp" value={rcip.recentExperience} onChange={(e) => setRcip("recentExperience", e.target.value as RcipAnswers["recentExperience"])}>
                            <option value="">Select…</option>
                            <option value="yes">Yes</option>
                            <option value="unsure">Not sure</option>
                            <option value="no">No</option>
                          </NativeSelect>
                        </Field>
                        <Field label="Canadian credential or education assessment (ECA)?" htmlFor="rcip-eca" why={<>Foreign qualifications usually need an <Term id="eca">ECA</Term>, where required.</>}>
                          <NativeSelect id="rcip-eca" value={rcip.educationAssessed} onChange={(e) => setRcip("educationAssessed", e.target.value as RcipAnswers["educationAssessed"])}>
                            <option value="">Select…</option>
                            <option value="yes">Yes, I have one</option>
                            <option value="no">Not yet</option>
                            <option value="unsure">Not sure</option>
                          </NativeSelect>
                        </Field>
                      </div>
                      <Field label="Money you could show as settlement funds (₦)" htmlFor="rcip-funds" hint={rcip.settlementFundsNgn ? formatNaira(rcip.settlementFundsNgn) : "Savings you can keep in your account, separate from fees. An estimate is fine."} why="Settlement funds may be required. We haven't verified the amount yet, so we only record what you have.">
                        <Input id="rcip-funds" inputMode="numeric" value={rcip.settlementFundsNgn ?? ""} onChange={(e) => setRcip("settlementFundsNgn", numOrNull(e.target.value))} placeholder="e.g. 8000000" />
                      </Field>
                    </div>
                  </details>
                )}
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
          <Alert variant="warn">
            <div>
            <p className="font-medium">This is a preliminary check, not a legal eligibility decision.</p>
            <p className="mt-1">
              Only the immigration authority decides if you qualify. We compare your answers with simplified rules taken from official guidance (compiled {formatDate(DATASET_COMPILED_ON)}), which still need to be checked against the official pages before you act.
            </p>
            </div>
          </Alert>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Your preliminary results</CardTitle>
              <CardDescription>
                {profile.preferredCountry ? `Pathways in ${countryName(profile.preferredCountry)}` : "Pathways across all destinations"}, best fit first. Tap a pathway to see the details.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {results.map((r, idx) => {
                const p = getPathway(r.pathwaySlug)!;
                const isSelected = selectedPathway === p.slug;
                const met = r.checks.filter((c) => c.outcome === "met");
                const unconfirmed = r.checks.filter((c) => c.outcome === "unknown" || c.outcome === "partial");
                const gaps = r.checks.filter((c) => c.outcome === "not-met");
                const actions = actionsFor(r, p, profile).slice(0, 4);
                const fitsGoal = !!profile.objective && p.objectives.includes(profile.objective as never);
                return (
                  <details key={r.pathwaySlug} open={idx === 0} className={cn("group rounded-xl border p-4", isSelected && "border-brand-600")}>
                    <summary className="flex cursor-pointer list-none flex-wrap items-start justify-between gap-2 [&::-webkit-details-marker]:hidden">
                      <div>
                        <p className="font-medium text-navy-950">{p.name}</p>
                        <p className="text-xs text-muted">
                          {countryName(p.country)} · {met.length} of {r.checks.length} checks appear met
                          {gaps.length ? ` · ${gaps.length} gap${gaps.length > 1 ? "s" : ""}` : ""}
                        </p>
                      </div>
                      <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", LEVEL_STYLE[r.level])}>{resultLabel(r)}</span>
                    </summary>

                    <div className="mt-4 space-y-4">
                      {r.verdict && (
                        <div className="rounded-lg bg-info-50 p-3 text-sm">
                          <p className="text-xs font-semibold uppercase tracking-wide text-info-700">Why you got this result</p>
                          <ul className="mt-1 list-inside list-disc space-y-0.5 text-navy-800">
                            {r.verdict.reasons.map((x) => <li key={x}>{x}</li>)}
                          </ul>
                        </div>
                      )}
                      <div className="rounded-lg bg-surface p-3 text-sm">
                        <p className="text-xs font-semibold uppercase tracking-wide text-navy-700">Why this pathway may suit you</p>
                        <p className="mt-1 text-navy-800">
                          {p.summary}
                          {fitsGoal ? " It matches the goal you chose." : ""}
                          {met.length ? ` You appear to meet: ${met.map((c) => c.factor.toLowerCase()).join(", ")}.` : ""}
                        </p>
                      </div>

                      <ResultList title="Appears to be met" tone="met" items={met.map((c) => <><OutcomeIcon outcome={c.outcome} /><span><span className="font-medium text-navy-900">{c.factor}:</span> <span className="text-muted">{c.detail}</span></span></>)} />
                      <ResultList title="Not yet confirmed" tone="unknown" items={unconfirmed.map((c) => <><OutcomeIcon outcome={c.outcome} /><span><span className="font-medium text-navy-900">{c.factor}:</span> <span className="text-muted">{c.detail}</span></span></>)} />
                      <ResultList title="Gaps to close" tone="gap" items={gaps.map((c) => <><OutcomeIcon outcome={c.outcome} /><span><span className="font-medium text-navy-900">{c.factor}:</span> <span className="text-muted">{c.detail}</span></span></>)} />

                      <div>
                        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-navy-700"><FileText className="size-3.5" /> Documents you will likely need</p>
                        <ul className="mt-1.5 list-inside list-disc space-y-0.5 text-sm text-navy-800">
                          {p.documents.slice(0, 5).map((d) => <li key={d}>{d}</li>)}
                        </ul>
                        {p.documents.length > 5 && <p className="mt-1 text-xs text-muted">+ {p.documents.length - 5} more on the requirements page.</p>}
                      </div>

                      {actions.length > 0 && (
                        <div>
                          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-navy-700"><ListChecks className="size-3.5" /> Your next steps</p>
                          <ol className="mt-1.5 list-inside list-decimal space-y-1 text-sm text-navy-800">
                            {actions.map((a) => <li key={a}>{a}</li>)}
                          </ol>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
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
                          <Link href={`/countries/${p.country}/${p.slug}`}>Full requirements</Link>
                        </Button>
                      </div>
                    </div>
                  </details>
                );
              })}
            </CardContent>
          </Card>

          <Card className="border-navy-950">
            <CardHeader>
              <Badge variant="brand" className="w-fit">Premium</Badge>
              <CardTitle className="mt-2 text-lg">Get a clearer picture of your eligibility, costs and next steps.</CardTitle>
              <CardDescription>
                The detailed eligibility report checks you against every pathway in JapaPlan, estimates your Canada and Australia points, and tells you exactly what to improve.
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
