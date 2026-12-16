"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  CircleDashed,
  Compass,
  Globe2,
  GraduationCap,
  HeartPulse,
  HelpCircle,
  Home,
  Languages,
  Loader2,
  Mail,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Alert } from "@/components/ui/alert";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";
import { GERMAN_LABEL } from "@/lib/eligibility";
import {
  CURRENT_EDUCATION_OPTIONS,
  PROFESSIONAL_FIELD_OPTIONS,
  isLegacyAmbiguousEducation,
  isPostSecondaryEducation,
} from "@/lib/qualifications";
import { emptyRcipAnswers } from "@/lib/rcip-assessment";
import { emptyAuSkilledAnswers } from "@/lib/au-skilled-assessment";
import { AU_OCCUPATIONS, AU_SKILLED_PATHWAY_SLUG, AU_STATE_AGENCIES, auRegulationFor, getAuOccupation } from "@/data/au-skilled";
import { RCIP_COMMUNITIES, RCIP_PATHWAY_SLUG } from "@/data/rcip";
import { SCORE_HINT, SCORE_OPTIONS, TEST_NAME } from "@/lib/language";
import { countries } from "@/data/countries";
import { getPathway } from "@/data/pathways";
import { COUNTRY_MEDIA } from "@/data/country-media";
import { trackEvent } from "@/lib/analytics-client";
import { hasBlockedTypoTld, suggestEmailCorrection } from "@/lib/email-typo";
import type {
  CountrySlug,
  EmploymentDetails,
  FinancialDetails,
  ImmigrationHistory,
  LanguageSubScores,
  MigrationProfile,
  ProfessionalBackground,
  QualificationDetails,
  RcipAnswers,
  AuSkilledAnswers,
  SponsorshipDetails,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const STEPS = [
  { label: "Countries", icon: Compass },
  { label: "About you", icon: User },
  { label: "Education & work", icon: GraduationCap },
  { label: "Language & budget", icon: Languages },
  { label: "Get your free report", icon: Mail },
];

const OCCUPATIONS: { value: MigrationProfile["occupation"]; label: string }[] = [
  { value: "nursing-midwifery", label: "Nursing or midwifery" },
  { value: "medical-doctor", label: "Medical doctor" },
  { value: "allied-health", label: "Other healthcare (pharmacy, lab, physio, radiography)" },
  { value: "technology", label: "Technology or IT" },
  { value: "engineering", label: "Engineering" },
  { value: "finance-business", label: "Finance, accounting or business" },
  { value: "education", label: "Teaching or education" },
  { value: "skilled-trades", label: "Skilled trades (electrician, plumber, mechanic, builder)" },
  { value: "student", label: "Student or recent graduate" },
  { value: "other", label: "Other work field" },
];

const OBJECTIVES: { value: MigrationProfile["objective"]; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { value: "work", label: "Work abroad", icon: Briefcase },
  { value: "permanent-residence", label: "Move permanently", icon: Home },
  { value: "study", label: "Study abroad", icon: GraduationCap },
  { value: "healthcare-career", label: "Healthcare career abroad", icon: HeartPulse },
  { value: "family", label: "Move with my family", icon: Users },
];

function WhyWeAsk({ children }: { children: React.ReactNode }) {
  return (
    <details className="group text-xs text-muted">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium text-info-700 [&::-webkit-details-marker]:hidden">
        <HelpCircle className="size-3.5" /> Why we ask this
      </summary>
      <p className="mt-1 rounded-lg bg-info-50 px-3 py-2 text-info-700">{children}</p>
    </details>
  );
}

function Field({
  label,
  hint,
  why,
  children,
  htmlFor,
}: {
  label: string;
  hint?: React.ReactNode;
  why?: React.ReactNode;
  children: React.ReactNode;
  htmlFor: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
      {why && <WhyWeAsk>{why}</WhyWeAsk>}
    </div>
  );
}

function Choice({
  options,
  value,
  onChange,
  name,
}: {
  options: { value: string; label: string; icon?: React.ComponentType<{ className?: string }> }[];
  value: string;
  onChange: (v: string) => void;
  name: string;
}) {
  return (
    <div role="radiogroup" aria-label={name} className="grid gap-2.5 sm:grid-cols-2">
      {options.map((o) => {
        const Icon = o.icon;
        const selected = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex min-h-12 items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-all",
              selected
                ? "border-brand-600 bg-brand-50 font-medium text-navy-950 shadow-[var(--shadow-soft)]"
                : "bg-white hover:border-navy-500/35 hover:bg-surface",
            )}
          >
            <span className="flex items-center gap-2.5">
              {Icon && (
                <Icon className={cn("size-4 shrink-0", selected ? "text-brand-700" : "text-muted")} />
              )}
              <span>{o.label}</span>
            </span>
            {selected ? (
              <Check className="size-4 shrink-0 text-brand-600" />
            ) : (
              <CircleDashed className="size-4 shrink-0 text-navy-500/40" />
            )}
          </button>
        );
      })}
    </div>
  );
}

function numOrNull(v: string): number | null {
  if (v.trim() === "") return null;
  const n = Number(v.replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function formatBudgetDisplay(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "";
  return Math.round(n).toLocaleString("en-NG");
}

function parseBudgetInput(raw: string): { value: number | null; valid: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: null, valid: true };
  // Allow optional leading ₦/NGN, digits, commas, and spaces only; reject words like "eight million".
  const stripped = trimmed.replace(/^₦\s*/i, "").replace(/^ngn\s*/i, "").trim();
  if (!/^[\d,\s]+$/.test(stripped)) {
    return { value: null, valid: false };
  }
  const digits = stripped.replace(/[,\s]/g, "");
  if (!digits) return { value: null, valid: false };
  const n = Number(digits);
  if (!Number.isFinite(n) || n < 0 || n > 1e12) return { value: null, valid: false };
  return { value: Math.round(n), valid: true };
}

export function EligibilityForm() {
  const hydrated = useHydrated();
  const router = useRouter();
  const params = useSearchParams();
  const state = useAppState((s) => s);
  const profile = state.profile;
  const savedStep = state.onboardingStep ?? 0;

  const [step, setStepState] = useState(0);
  const [maxStepReached, setMaxStepReached] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [budgetText, setBudgetText] = useState("");
  const [budgetInvalid, setBudgetInvalid] = useState(false);
  const [earlyWorkConfirmed, setEarlyWorkConfirmed] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [emailConsent, setEmailConsent] = useState(false);
  const [whatsappConsent, setWhatsappConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const startedSent = useRef(false);

  const setStep = (v: number | ((prev: number) => number)) => {
    setStepState((prev) => {
      const n = typeof v === "function" ? v(prev) : v;
      setMaxStepReached((m) => Math.max(m, n));
      update((s) => ({ ...s, onboardingStep: n }));
      return n;
    });
  };

  useEffect(() => {
    if (!hydrated) return;
    if (!startedSent.current) {
      startedSent.current = true;
      trackEvent("assessment_started", { country: params.get("country") || undefined });
    }
    setFirstName((prev) => prev || state.preferences.firstName || profile.fullName || "");
    setEmail((prev) => prev || state.preferences.email || "");
    setWhatsapp((prev) => prev || state.preferences.whatsapp || "");
    if (profile.budgetNgn != null && !budgetText) {
      setBudgetText(formatBudgetDisplay(profile.budgetNgn));
    }

    const c = params.get("country");
    const pw = params.get("pathway");
    const profParam = params.get("profession");
    const validProf =
      profParam && PROFESSIONAL_FIELD_OPTIONS.some((opt) => opt.value === profParam && opt.value !== "none")
        ? (profParam as ProfessionalBackground["field"])
        : "";
    if ((c && countries.some((x) => x.slug === c)) || pw || validProf) {
      update((s) => {
        const hasValidCountry = Boolean(c && countries.some((x) => x.slug === c));
        const list = s.profile.interestedCountries?.length
          ? s.profile.interestedCountries
          : hasValidCountry
            ? [c as CountrySlug]
            : [];
        const nextCountries =
          hasValidCountry && !list.includes(c as CountrySlug) ? [...list, c as CountrySlug] : list;
        return {
          ...s,
          selectedPathway: pw || s.selectedPathway,
          profile: {
            ...s.profile,
            ...(hasValidCountry
              ? { preferredCountry: c as CountrySlug, interestedCountries: nextCountries }
              : {}),
            ...(validProf
              ? {
                  professional: {
                    hasRegistration: s.profile.professional?.hasRegistration ?? "",
                    ...(s.profile.professional ?? {}),
                    field: validProf,
                  },
                }
              : {}),
          },
        };
      });
    }

    if (savedStep > 0 && savedStep < STEPS.length) {
      setStepState(savedStep);
      setMaxStepReached(savedStep);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  const set = <K extends keyof MigrationProfile>(key: K, value: MigrationProfile[K]) =>
    update((s) => ({ ...s, profile: { ...s.profile, [key]: value, updatedAt: new Date().toISOString() } }));

  const selectedCountries: CountrySlug[] = profile.interestedCountries?.length
    ? profile.interestedCountries
    : profile.preferredCountry
      ? [profile.preferredCountry]
      : [];

  const toggleCountry = (slug: CountrySlug) => {
    const next = selectedCountries.includes(slug)
      ? selectedCountries.filter((c) => c !== slug)
      : [...selectedCountries, slug];
    update((s) => ({
      ...s,
      profile: {
        ...s.profile,
        interestedCountries: next,
        preferredCountry: next[0] ?? "",
        updatedAt: new Date().toISOString(),
      },
    }));
  };

  const selectAllCountries = () => {
    const all = countries.map((c) => c.slug);
    update((s) => ({
      ...s,
      profile: {
        ...s.profile,
        interestedCountries: all,
        preferredCountry: "",
        updatedAt: new Date().toISOString(),
      },
    }));
  };

  const rcip: RcipAnswers = { ...emptyRcipAnswers(), ...(profile.rcip ?? {}) };
  const setRcip = <K extends keyof RcipAnswers>(key: K, value: RcipAnswers[K]) =>
    update((s) => ({
      ...s,
      profile: {
        ...s.profile,
        rcip: { ...emptyRcipAnswers(), ...(s.profile.rcip ?? {}), [key]: value },
        updatedAt: new Date().toISOString(),
      },
    }));

  const au: AuSkilledAnswers = { ...emptyAuSkilledAnswers(), ...(profile.auSkilled ?? {}) };
  const setAu = <K extends keyof AuSkilledAnswers>(key: K, value: AuSkilledAnswers[K]) =>
    update((s) => ({
      ...s,
      profile: {
        ...s.profile,
        auSkilled: { ...emptyAuSkilledAnswers(), ...(s.profile.auSkilled ?? {}), [key]: value },
        updatedAt: new Date().toISOString(),
      },
    }));
  const toggleAuExtra = (x: AuSkilledAnswers["extras"][number]) =>
    setAu("extras", au.extras.includes(x) ? au.extras.filter((e) => e !== x) : [...au.extras, x]);

  const qualDetails: QualificationDetails = {
    exactTitle: "",
    fieldOfStudy: "",
    awardingInstitution: "",
    countryObtained: "",
    yearCompleted: null,
    ...(profile.qualificationDetails ?? {}),
  };
  const setQual = <K extends keyof QualificationDetails>(key: K, value: QualificationDetails[K]) =>
    update((s) => ({
      ...s,
      profile: {
        ...s.profile,
        qualificationDetails: { ...(s.profile.qualificationDetails ?? {}), [key]: value },
        updatedAt: new Date().toISOString(),
      },
    }));

  const prof: ProfessionalBackground = {
    field: "",
    otherField: "",
    hasRegistration: "",
    registrationBody: "",
    registrationCountry: "",
    registrationStatus: "",
    relevantExperienceYears: null,
    examHistory: "",
    ...(profile.professional ?? {}),
  };
  const setProf = (patch: Partial<ProfessionalBackground>) =>
    update((s) => ({
      ...s,
      profile: {
        ...s.profile,
        professional: {
          field: "",
          hasRegistration: "",
          ...(s.profile.professional ?? {}),
          ...patch,
        },
        updatedAt: new Date().toISOString(),
      },
    }));

  const empDetails: EmploymentDetails = {
    employmentType: "",
    paid: "",
    hasEvidence: "",
    ...(profile.employmentDetails ?? {}),
  };
  const setEmpDetails = (patch: Partial<EmploymentDetails>) =>
    update((s) => ({
      ...s,
      profile: {
        ...s.profile,
        employmentDetails: { ...(s.profile.employmentDetails ?? {}), ...patch },
        updatedAt: new Date().toISOString(),
      },
    }));

  const langSub: LanguageSubScores = {
    listening: null,
    reading: null,
    writing: null,
    speaking: null,
    testDate: "",
    valid: "",
    ...(profile.languageSubScores ?? {}),
  };
  const setLangSub = (patch: Partial<LanguageSubScores>) =>
    update((s) => ({
      ...s,
      profile: {
        ...s.profile,
        languageSubScores: { ...(s.profile.languageSubScores ?? {}), ...patch },
        updatedAt: new Date().toISOString(),
      },
    }));

  const sponsorDetails: SponsorshipDetails = {
    employerSponsored: "",
    employerAccredited: "",
    occupationCode: "",
    ...(profile.sponsorshipDetails ?? {}),
  };
  const setSponsorDetails = (patch: Partial<SponsorshipDetails>) =>
    update((s) => ({
      ...s,
      profile: {
        ...s.profile,
        sponsorshipDetails: { ...(s.profile.sponsorshipDetails ?? {}), ...patch },
        updatedAt: new Date().toISOString(),
      },
    }));

  const finDetails: FinancialDetails = {
    currency: "NGN",
    sourceOfFunds: "",
    canFundDependants: "",
    ...(profile.financialDetails ?? {}),
  };
  const setFinDetails = (patch: Partial<FinancialDetails>) =>
    update((s) => ({
      ...s,
      profile: {
        ...s.profile,
        financialDetails: { ...(s.profile.financialDetails ?? {}), ...patch },
        updatedAt: new Date().toISOString(),
      },
    }));

  const immHistory: ImmigrationHistory = {
    priorRefusal: "",
    priorOverstay: "",
    notes: "",
    ...(profile.immigrationHistory ?? {}),
  };
  const setImmHistory = (patch: Partial<ImmigrationHistory>) =>
    update((s) => ({
      ...s,
      profile: {
        ...s.profile,
        immigrationHistory: { ...(s.profile.immigrationHistory ?? {}), ...patch },
        updatedAt: new Date().toISOString(),
      },
    }));

  const familyCountries: CountrySlug[] = profile.familyInDestination ?? [];
  const toggleFamilyCountry = (slug: CountrySlug) => {
    const nextList = familyCountries.includes(slug)
      ? familyCountries.filter((c) => c !== slug)
      : [...familyCountries, slug];
    set("familyInDestination", nextList);
  };

  const auFocus = params.get("pathway") === AU_SKILLED_PATHWAY_SLUG || state.selectedPathway === AU_SKILLED_PATHWAY_SLUG;
  const auSelected = auFocus || selectedCountries.includes("australia");
  const rcipFocus = params.get("pathway") === RCIP_PATHWAY_SLUG || state.selectedPathway === RCIP_PATHWAY_SLUG;
  const germanySelected = selectedCountries.length === 0 || selectedCountries.includes("germany");

  const needsEarlyWorkConfirm =
    profile.age != null &&
    profile.experienceYears != null &&
    profile.age >= 16 &&
    profile.experienceYears > Math.max(0, profile.age - 18) &&
    profile.experienceYears <= Math.max(0, profile.age - 14);

  const validate = (i: number): string[] => {
    const e: string[] = [];
    if (i === 0) {
      if (selectedCountries.length === 0) e.push("Choose at least one country, or tap Compare all 5 countries.");
    }
    if (i === 1) {
      if (profile.age == null || profile.age < 16 || profile.age > 80) e.push("Please enter your age (between 16 and 80).");
      if (!profile.maritalStatus) e.push("Please choose your family or marital status.");
    }
    if (i === 2) {
      if (!profile.education) {
        e.push("Please choose your highest completed qualification.");
      } else if (isLegacyAmbiguousEducation(profile.education)) {
        e.push("Your earlier answer combined multiple qualifications. Please choose your exact qualification from the updated list.");
      }
      if (prof.field === "other" && !prof.otherField?.trim()) {
        e.push("Please specify your regulated or professional occupation.");
      }
      if (prof.field && prof.field !== "none" && !prof.hasRegistration) {
        e.push("Please tell us whether you are currently registered with a professional body.");
      }
      if (prof.field && prof.field !== "none" && prof.hasRegistration === "yes" && !prof.registrationStatus) {
        e.push("Please tell us whether your professional registration is currently active.");
      }
      if (!profile.occupation) e.push("Please choose your main work field.");
      if (profile.experienceYears == null) {
        e.push("Please enter how many years of work experience you have (0 if none).");
      } else if (profile.experienceYears < 0 || profile.experienceYears > 60) {
        e.push("Please enter a valid number of years of paid work experience (0 to 60).");
      } else if (profile.age != null && profile.age >= 16 && profile.experienceYears > Math.max(0, profile.age - 14)) {
        e.push(
          `Work experience (${profile.experienceYears} years) is not plausible for age ${profile.age}. Please check your age or years of experience.`,
        );
      } else if (needsEarlyWorkConfirm && !earlyWorkConfirmed) {
        e.push(
          `You entered ${profile.experienceYears} years of paid work experience at age ${profile.age}. Please tick the confirmation box below or update the number.`,
        );
      }
    }
    if (i === 3) {
      if (!profile.languageTest) e.push("Please tell us whether you have taken an English test.");
      else if (profile.languageTest !== "none" && profile.languageBand === 0) e.push("Please choose your English test score.");
      if (!profile.objective) e.push("Please choose your main goal.");
      if (budgetInvalid) {
        e.push("Enter your budget using numbers only (for example 8,000,000). Words like 'eight million' cannot be calculated.");
      } else if (profile.budgetNgn == null) {
        e.push("Please enter your rough budget in naira using numbers (an estimate is fine, for example 8,000,000).");
      }
    }
    if (i === 4) {
      if (!firstName.trim()) e.push("Please enter your first name.");
      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        e.push("Please enter a valid email address so we can send your report link.");
      } else if (hasBlockedTypoTld(email)) {
        const suggestion = suggestEmailCorrection(email);
        e.push(
          suggestion
            ? `Your email address looks mistyped. Did you mean ${suggestion}?`
            : "Check the ending of your email address (for example, .com instead of .con).",
        );
      }
      if (whatsappConsent && !whatsapp.trim()) e.push("Please enter your WhatsApp number if you want WhatsApp updates, or untick the WhatsApp box.");
    }
    return e;
  };

  const next = () => {
    const e = validate(step);
    setErrors(e);
    if (e.length) return;
    if (step === 3) {
      trackEvent("assessment_completed", { country: selectedCountries[0] || "all" });
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const back = () => {
    setErrors([]);
    setStep((s) => Math.max(0, s - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submitFreeReport = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const e = validate(4);
    setErrors(e);
    if (e.length) return;

    setSubmitting(true);
    setSubmitError("");
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const res = await fetch("/api/leads/capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: state.clientId,
          firstName: firstName.trim(),
          email: normalizedEmail,
          whatsappNumber: whatsapp.trim(),
          emailMarketingConsent: emailConsent,
          whatsappConsent: whatsappConsent && Boolean(whatsapp.trim()),
          interestedCountries: selectedCountries,
          profile: {
            ...profile,
            fullName: firstName.trim(),
            interestedCountries: selectedCountries,
            preferredCountry: selectedCountries[0] ?? "",
          },
          pathwaySlug: rcipFocus ? RCIP_PATHWAY_SLUG : auFocus ? AU_SKILLED_PATHWAY_SLUG : state.selectedPathway,
          calculator: state.calculator,
          existingReportToken: state.latestReportToken || undefined,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        freeReport?: { possibleOptions?: Array<{ pathwaySlug: string; country?: CountrySlug }> };
        error?: string;
      };
      if (!res.ok || !data.token) {
        setSubmitError(data.error || "Could not create your free report right now. Please try again.");
        setSubmitting(false);
        return;
      }

      const topPathway = rcipFocus ? RCIP_PATHWAY_SLUG : auFocus ? AU_SKILLED_PATHWAY_SLUG : data.freeReport?.possibleOptions?.[0]?.pathwaySlug || state.selectedPathway;
      const topCountry = getPathway(topPathway)?.country ?? selectedCountries[0] ?? "";
      update((s) => ({
        ...s,
        selectedPathway: topPathway,
        latestReportToken: data.token!,
        onboardingStep: 0,
        profile: {
          ...s.profile,
          fullName: firstName.trim(),
          interestedCountries: selectedCountries,
          preferredCountry: topCountry,
          updatedAt: new Date().toISOString(),
        },
        preferences: {
          ...s.preferences,
          firstName: firstName.trim(),
          email: normalizedEmail,
          whatsapp: whatsapp.trim(),
        },
      }));

      router.push(`/report/${data.token}`);
    } catch {
      setSubmitError("Network error while building your report. Check your connection and try again.");
      setSubmitting(false);
    }
  };

  if (!hydrated) {
    return <div className="mx-auto h-96 max-w-2xl animate-pulse rounded-2xl bg-surface" aria-busy="true" />;
  }

  const StepIcon = STEPS[step].icon;
  const completedStepsCount = submitting ? STEPS.length : step;
  const progressPct = Math.round((completedStepsCount / STEPS.length) * 100);

  const jumpToStep = (target: number) => {
    if (target === step) return;
    if (target < step) {
      setErrors([]);
      setStep(target);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (target <= maxStepReached) {
      const e = validate(step);
      setErrors(e);
      if (e.length) return;
      setStep(target);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="inline-flex items-center gap-2 font-medium text-navy-950">
            <StepIcon className="size-4 text-accent-600" />
            Step {step + 1} of {STEPS.length}: {STEPS[step].label}
          </span>
          <span className="font-mono text-xs text-muted">{progressPct}% complete</span>
        </div>
        <Progress value={progressPct} />
        <ol className="mt-3 flex flex-wrap gap-1.5 sm:gap-2">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            const reachable = i <= Math.max(step, maxStepReached);
            return (
              <li key={s.label}>
                <button
                  type="button"
                  disabled={!reachable}
                  onClick={() => jumpToStep(i)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs transition-colors sm:px-3",
                    i === step
                      ? "bg-navy-950 font-medium text-white"
                      : reachable
                        ? "bg-brand-50 font-medium text-brand-700 hover:bg-brand-100"
                        : "cursor-not-allowed text-muted",
                  )}
                >
                  <Icon className="size-3" />
                  {s.label}
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <Card className="shadow-[var(--shadow-raised)]">
        <CardHeader className="border-b bg-surface/40">
          <CardTitle className="font-display text-2xl font-semibold">
            {
              [
                "Which countries are you interested in?",
                "Tell us a little about yourself",
                "Your education and work experience",
                "Your language score, goal and budget",
                "Where should we send your free migration report?",
              ][step]
            }
          </CardTitle>
          <CardDescription>
            {
              [
                "Pick one or more countries, or compare all 5. Your answers save automatically so you can return later.",
                "These basic details help check age rules and family costs.",
                "Your qualification and job field decide which visa options are open to you.",
                "Most countries ask for a language test and proof that you can support yourself.",
                "Your free report opens straight away on this screen, and we email you a secure link so you never lose it.",
              ][step]
            }
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5 pt-6">
          {/* STEP 0: COUNTRIES */}
          {step === 0 && (
            <>
              <div className="rounded-xl border border-brand-200/70 bg-brand-50/45 p-3.5 text-xs leading-relaxed text-navy-800">
                <strong className="text-navy-950">What to expect (about 3 minutes):</strong> We ask about your target countries, age, education, work experience, English test status and rough naira budget. On the final step we ask for your email so we can save and email your free report link. WhatsApp and marketing tips are completely optional.
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {countries.map((c) => {
                  const active = selectedCountries.includes(c.slug);
                  const media = COUNTRY_MEDIA[c.slug];
                  return (
                    <button
                      key={c.slug}
                      type="button"
                      onClick={() => toggleCountry(c.slug)}
                      aria-pressed={active}
                      className={cn(
                        "group relative flex items-center gap-3.5 overflow-hidden rounded-xl border p-2.5 text-left transition-all",
                        active
                          ? "border-brand-600 bg-brand-50/70 ring-1 ring-brand-600 shadow-[var(--shadow-soft)]"
                          : "bg-white hover:border-navy-500/35 hover:bg-surface/60",
                      )}
                    >
                      <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-surface-2">
                        <Image
                          src={media.image}
                          alt={media.alt}
                          fill
                          sizes="64px"
                          className="object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-navy-950">{c.name}</p>
                        <p className="mt-0.5 truncate text-xs text-muted">{media.city}</p>
                        <p className="mt-0.5 font-mono text-xs text-accent-600">{c.currency}</p>
                      </div>
                      <span
                        className={cn(
                          "mr-1 grid size-6 shrink-0 place-items-center rounded-full border transition-colors",
                          active ? "border-brand-600 bg-brand-600 text-white" : "border-navy-500/25 bg-white text-transparent",
                        )}
                      >
                        <Check className="size-3.5" />
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={selectAllCountries}
                  className={cn(
                    "flex min-h-[86px] items-center justify-between gap-3 rounded-xl border border-dashed p-4 text-left transition-colors",
                    selectedCountries.length === countries.length
                      ? "border-brand-600 bg-brand-50/70 ring-1 ring-brand-600"
                      : "bg-surface hover:bg-surface-2",
                  )}
                >
                  <div className="flex items-center gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-white text-brand-700 shadow-[var(--shadow-soft)]">
                      <Globe2 className="size-5" />
                    </span>
                    <div>
                      <p className="font-medium text-navy-950">Compare all 5 countries</p>
                      <p className="mt-0.5 text-xs text-muted">Not sure yet? Check every country.</p>
                    </div>
                  </div>
                  <Check
                    className={cn(
                      "size-4 shrink-0",
                      selectedCountries.length === countries.length ? "text-brand-600" : "text-muted",
                    )}
                  />
                </button>
              </div>
              <p className="text-xs text-muted">
                You can change your countries at any time. Your free report will rank options across your chosen countries first.
              </p>
            </>
          )}

          {/* STEP 1: ABOUT YOU */}
          {step === 1 && (
            <>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label="How old are you?"
                  htmlFor="age"
                  why="Some visas have age cut-offs, and countries like Canada and Australia award points based on age."
                >
                  <Input
                    id="age"
                    inputMode="numeric"
                    value={profile.age ?? ""}
                    onChange={(e) => set("age", numOrNull(e.target.value))}
                    placeholder="e.g. 29"
                  />
                </Field>
                <Field
                  label="How many family members are moving with you?"
                  htmlFor="dep"
                  hint="Enter 0 if you are planning to move alone."
                  why="Partner and children add to visa fees and the living money you must show in your bank account."
                >
                  <NativeSelect id="dep" value={profile.dependants} onChange={(e) => set("dependants", Number(e.target.value))}>
                    {[0, 1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n === 0 ? "Just me (0 dependants)" : `${n} family member${n > 1 ? "s" : ""}`}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
              </div>
              <Field label="Marital status" htmlFor="marital">
                <Choice
                  name="Marital status"
                  value={profile.maritalStatus}
                  onChange={(v) => set("maritalStatus", v as MigrationProfile["maritalStatus"])}
                  options={[
                    { value: "single", label: "Single" },
                    { value: "married", label: "Married" },
                    { value: "partner", label: "With a partner" },
                  ]}
                />
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Nationality" htmlFor="nat">
                  <Input
                    id="nat"
                    value={profile.nationality}
                    onChange={(e) => set("nationality", e.target.value)}
                    placeholder="e.g. Nigerian"
                    maxLength={60}
                  />
                </Field>
                <Field label="Country where you currently live" htmlFor="res" hint="Determines TB testing, panel clinics and embassy processing.">
                  <Input
                    id="res"
                    value={profile.residence}
                    onChange={(e) => set("residence", e.target.value)}
                    placeholder="e.g. Nigeria"
                    maxLength={60}
                  />
                </Field>
              </div>
              <details className="rounded-xl border bg-surface/50 p-4">
                <summary className="cursor-pointer text-sm font-medium text-navy-950">
                  Family abroad and immigration history (optional)
                </summary>
                <div className="mt-4 space-y-4">
                  <div>
                    <p className="text-xs font-medium text-navy-900">Do you have close family (spouse, sibling or parent) living in any of these countries?</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {countries.map((c) => {
                        const active = familyCountries.includes(c.slug);
                        return (
                          <button
                            key={c.slug}
                            type="button"
                            onClick={() => toggleFamilyCountry(c.slug)}
                            aria-pressed={active}
                            className={cn(
                              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                              active ? "border-brand-600 bg-brand-50 text-brand-800" : "bg-white text-navy-700 hover:bg-surface",
                            )}
                          >
                            {c.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Have you ever had a visa refusal?" htmlFor="hist-refusal">
                      <NativeSelect
                        id="hist-refusal"
                        value={immHistory.priorRefusal ?? ""}
                        onChange={(e) => setImmHistory({ priorRefusal: e.target.value as ImmigrationHistory["priorRefusal"] })}
                      >
                        <option value="">Prefer not to say / No</option>
                        <option value="no">No prior visa refusals</option>
                        <option value="yes">Yes, I have had a prior refusal</option>
                      </NativeSelect>
                    </Field>
                    <Field label="Have you ever overstayed a visa?" htmlFor="hist-overstay">
                      <NativeSelect
                        id="hist-overstay"
                        value={immHistory.priorOverstay ?? ""}
                        onChange={(e) => setImmHistory({ priorOverstay: e.target.value as ImmigrationHistory["priorOverstay"] })}
                      >
                        <option value="">Prefer not to say / No</option>
                        <option value="no">No prior overstays</option>
                        <option value="yes">Yes, I have overstayed before</option>
                      </NativeSelect>
                    </Field>
                  </div>
                </div>
              </details>
            </>
          )}

          {/* STEP 2: EDUCATION, PROFESSIONAL BACKGROUND & WORK */}
          {step === 2 && (
            <>
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">Academic qualification</p>
                  <p className="mt-0.5 text-xs text-muted">
                    Choose your exact highest completed academic qualification. We assess each qualification separately rather than combining degrees and diplomas.
                  </p>
                </div>

                {isLegacyAmbiguousEducation(profile.education) && (
                  <Alert variant="warn" role="alert">
                    <p>
                      Your earlier saved answer used a combined qualification option. Please choose your exact qualification below (for example Bachelor&apos;s degree or HND) so your assessment stays accurate.
                    </p>
                  </Alert>
                )}

                <Field
                  label="What is your highest completed qualification?"
                  htmlFor="edu"
                  why="Destination countries assess OND, NCE, HND, Bachelor's, Medical/Dental and postgraduate qualifications differently through formal credential bodies."
                >
                  <NativeSelect
                    id="edu"
                    value={isLegacyAmbiguousEducation(profile.education) ? "" : profile.education}
                    onChange={(e) => set("education", e.target.value as MigrationProfile["education"])}
                  >
                    <option value="">Choose your exact qualification...</option>
                    {CURRENT_EDUCATION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>

                {isPostSecondaryEducation(profile.education) && !isLegacyAmbiguousEducation(profile.education) && (
                  <details className="rounded-xl border bg-surface/50 p-4">
                    <summary className="cursor-pointer text-sm font-medium text-navy-950">
                      Add qualification details (optional, helps refine your report)
                    </summary>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <Field label="Exact qualification title" htmlFor="qual-title" hint="e.g. B.Sc. Computer Science, HND Electrical Engineering, MBBS">
                        <Input
                          id="qual-title"
                          value={qualDetails.exactTitle ?? ""}
                          onChange={(e) => setQual("exactTitle", e.target.value)}
                          placeholder="e.g. B.Sc. Nursing"
                          maxLength={120}
                        />
                      </Field>
                      <Field label="Field of study" htmlFor="qual-field" hint="e.g. Medicine and Surgery, Accounting">
                        <Input
                          id="qual-field"
                          value={qualDetails.fieldOfStudy ?? ""}
                          onChange={(e) => setQual("fieldOfStudy", e.target.value)}
                          placeholder="e.g. Civil Engineering"
                          maxLength={120}
                        />
                      </Field>
                      <Field label="Awarding institution" htmlFor="qual-inst" hint="University, polytechnic or college name">
                        <Input
                          id="qual-inst"
                          value={qualDetails.awardingInstitution ?? ""}
                          onChange={(e) => setQual("awardingInstitution", e.target.value)}
                          placeholder="e.g. University of Lagos"
                          maxLength={160}
                        />
                      </Field>
                      <Field label="Country obtained" htmlFor="qual-country">
                        <Input
                          id="qual-country"
                          value={qualDetails.countryObtained ?? ""}
                          onChange={(e) => setQual("countryObtained", e.target.value)}
                          placeholder="e.g. Nigeria"
                          maxLength={80}
                        />
                      </Field>
                      <Field label="Year completed" htmlFor="qual-year">
                        <Input
                          id="qual-year"
                          inputMode="numeric"
                          value={qualDetails.yearCompleted ?? ""}
                          onChange={(e) => {
                            const n = numOrNull(e.target.value);
                            setQual("yearCompleted", n ? Math.trunc(n) : null);
                          }}
                          placeholder="e.g. 2020"
                          maxLength={4}
                        />
                      </Field>
                      <Field label="Credential evaluation status" htmlFor="qual-eca" hint="e.g. WES/ECA, UK Ecctis, NZQA or Anabin/ZAB">
                        <NativeSelect
                          id="qual-eca"
                          value={qualDetails.credentialEvaluationStatus ?? ""}
                          onChange={(e) =>
                            setQual(
                              "credentialEvaluationStatus",
                              e.target.value as QualificationDetails["credentialEvaluationStatus"],
                            )
                          }
                        >
                          <option value="">Not started / not sure</option>
                          <option value="not-started">Not started yet</option>
                          <option value="in-progress">In progress</option>
                          <option value="completed">Completed</option>
                          <option value="unsure">Not sure if required</option>
                        </NativeSelect>
                      </Field>
                    </div>
                  </details>
                )}
              </div>

              <div className="space-y-4 rounded-xl border bg-surface/40 p-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">Professional background</p>
                  <p className="mt-0.5 text-xs text-muted">
                    Academic degrees and professional licences are assessed separately. An active licence in Nigeria does not automatically give you permission to practise abroad.
                  </p>
                </div>

                <Field
                  label="Do you have a professional qualification or registration?"
                  htmlFor="prof-field"
                  why="Regulated professions such as medicine, nursing, dentistry, physiotherapy, pharmacy, teaching, engineering and law require separate licensing in destination countries."
                >
                  <NativeSelect
                    id="prof-field"
                    value={prof.field || "none"}
                    onChange={(e) => {
                      const nextField = e.target.value as ProfessionalBackground["field"];
                      if (nextField === "none" || !nextField) {
                        setProf({
                          field: nextField,
                          otherField: "",
                          hasRegistration: "",
                          registrationBody: "",
                          registrationCountry: "",
                          registrationStatus: "",
                          relevantExperienceYears: null,
                        });
                      } else {
                        setProf({ field: nextField });
                      }
                    }}
                  >
                    {PROFESSIONAL_FIELD_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>

                {prof.field === "other" && (
                  <Field label="Specify your regulated or professional occupation" htmlFor="prof-other">
                    <Input
                      id="prof-other"
                      value={prof.otherField ?? ""}
                      onChange={(e) => setProf({ otherField: e.target.value })}
                      placeholder="e.g. Optometry, Architecture, Social work"
                      maxLength={100}
                    />
                  </Field>
                )}

                {prof.field && prof.field !== "none" && (
                  <div className="space-y-4 border-t pt-4">
                    <Field label="Are you currently registered with a professional body?" htmlFor="prof-has-reg">
                      <NativeSelect
                        id="prof-has-reg"
                        value={prof.hasRegistration}
                        onChange={(e) => {
                          const v = e.target.value as ProfessionalBackground["hasRegistration"];
                          setProf({
                            hasRegistration: v,
                            ...(v === "no"
                              ? { registrationBody: "", registrationCountry: "", registrationStatus: "not-registered" }
                              : { registrationStatus: prof.registrationStatus === "not-registered" ? "" : prof.registrationStatus }),
                          });
                        }}
                      >
                        <option value="">Choose one...</option>
                        <option value="yes">Yes, I hold a professional registration</option>
                        <option value="no">No, I am not registered with a professional body</option>
                      </NativeSelect>
                    </Field>

                    {prof.hasRegistration === "yes" && (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field
                          label="Which professional body issued your registration?"
                          htmlFor="prof-body"
                          hint="Do not enter your licence number."
                        >
                          <Input
                            id="prof-body"
                            value={prof.registrationBody ?? ""}
                            onChange={(e) => setProf({ registrationBody: e.target.value })}
                            placeholder="e.g. MDCN, NMCN, MRTB, PCN, COREN"
                            maxLength={120}
                          />
                        </Field>
                        <Field label="Which country is your registration valid in?" htmlFor="prof-country">
                          <Input
                            id="prof-country"
                            value={prof.registrationCountry ?? ""}
                            onChange={(e) => setProf({ registrationCountry: e.target.value })}
                            placeholder="e.g. Nigeria"
                            maxLength={80}
                          />
                        </Field>
                        <Field label="Is your registration currently active?" htmlFor="prof-status">
                          <NativeSelect
                            id="prof-status"
                            value={prof.registrationStatus ?? ""}
                            onChange={(e) => setProf({ registrationStatus: e.target.value as ProfessionalBackground["registrationStatus"] })}
                          >
                            <option value="">Choose status...</option>
                            <option value="active">Yes, currently active</option>
                            <option value="inactive">No, inactive or expired</option>
                            <option value="in-progress">Application or renewal in progress</option>
                          </NativeSelect>
                        </Field>
                        <Field
                          label="Years of relevant professional experience"
                          htmlFor="prof-exp"
                          hint="Optional if same as total work experience below."
                        >
                          <Input
                            id="prof-exp"
                            inputMode="numeric"
                            value={prof.relevantExperienceYears ?? ""}
                            onChange={(e) => setProf({ relevantExperienceYears: numOrNull(e.target.value) })}
                            placeholder="e.g. 4"
                          />
                        </Field>
                      </div>
                    )}

                    {prof.hasRegistration === "no" && (
                      <Field
                        label="Years of relevant professional work experience (optional)"
                        htmlFor="prof-exp-unreg"
                        hint="Leave blank if you have not started practising yet."
                      >
                        <Input
                          id="prof-exp-unreg"
                          inputMode="numeric"
                          value={prof.relevantExperienceYears ?? ""}
                          onChange={(e) => setProf({ relevantExperienceYears: numOrNull(e.target.value) })}
                          placeholder="e.g. 1"
                        />
                      </Field>
                    )}

                    <Field
                      label="Licensing exams taken or planned (optional)"
                      htmlFor="prof-exams"
                      hint="e.g. PLAB 1 passed, NMC CBT/OSCE, MCCQE1, AMC MCQ, NCLEX"
                    >
                      <Input
                        id="prof-exams"
                        value={prof.examHistory ?? ""}
                        onChange={(e) => setProf({ examHistory: e.target.value })}
                        placeholder="e.g. None yet, or PLAB 1 booked"
                        maxLength={200}
                      />
                    </Field>
                  </div>
                )}
              </div>

              <Field
                label="What type of work do you do?"
                htmlFor="occ"
                why="Healthcare, IT, engineering and skilled trades often have faster or lower-cost visa routes."
              >
                <NativeSelect id="occ" value={profile.occupation} onChange={(e) => set("occupation", e.target.value as MigrationProfile["occupation"])}>
                  <option value="">Choose your work field...</option>
                  {OCCUPATIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </NativeSelect>
              </Field>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label="Years of paid work experience"
                  htmlFor="exp"
                  hint="Enter 0 if you are a student or fresh graduate."
                >
                  <Input
                    id="exp"
                    inputMode="numeric"
                    value={profile.experienceYears ?? ""}
                    onChange={(e) => {
                      setEarlyWorkConfirmed(false);
                      set("experienceYears", numOrNull(e.target.value));
                    }}
                    placeholder="e.g. 3"
                  />
                </Field>
                <Field label="Do you already have a job offer abroad?" htmlFor="job">
                  <NativeSelect id="job" value={profile.hasJobOffer} onChange={(e) => set("hasJobOffer", e.target.value as MigrationProfile["hasJobOffer"])}>
                    <option value="no">No job offer yet</option>
                    <option value="yes">Yes, I have a job offer</option>
                  </NativeSelect>
                </Field>
              </div>

              {profile.age != null &&
                profile.experienceYears != null &&
                profile.age >= 16 &&
                profile.experienceYears > Math.max(0, profile.age - 14) && (
                  <Alert variant="danger" role="alert">
                    <p>
                      Work experience ({profile.experienceYears} years) is not plausible for age {profile.age}. Please check your age or years of paid work experience.
                    </p>
                  </Alert>
                )}

              {needsEarlyWorkConfirm && (
                <div className="rounded-xl border border-warn-200 bg-warn-50 p-3.5 text-xs text-warn-800">
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <Checkbox
                      id="confirm-early-work"
                      checked={earlyWorkConfirmed}
                      onCheckedChange={(v) => setEarlyWorkConfirmed(v === true)}
                      className="mt-0.5"
                    />
                    <span>
                      You entered <strong>{profile.experienceYears} years</strong> of paid experience at age <strong>{profile.age}</strong>. Tick to confirm you started paid work before age 18, or adjust the number above.
                    </span>
                  </label>
                </div>
              )}

              {profile.hasJobOffer === "yes" && (
                <div className="grid gap-4 rounded-xl border border-brand-200 bg-brand-50/40 p-4 sm:grid-cols-2">
                  <Field label="Is the employer licensed or accredited to sponsor visas?" htmlFor="sponsor-acc">
                    <NativeSelect
                      id="sponsor-acc"
                      value={sponsorDetails.employerAccredited ?? ""}
                      onChange={(e) =>
                        setSponsorDetails({
                          employerAccredited: e.target.value as SponsorshipDetails["employerAccredited"],
                          employerSponsored: e.target.value as SponsorshipDetails["employerSponsored"],
                        })
                      }
                    >
                      <option value="">Not sure yet</option>
                      <option value="yes">Yes, licensed / accredited sponsor</option>
                      <option value="no">No / not confirmed</option>
                      <option value="unsure">Not sure</option>
                    </NativeSelect>
                  </Field>
                  <Field label="Occupation code if known (optional)" htmlFor="sponsor-code" hint="e.g. NOC, UK SOC, ANZSCO or KldB">
                    <Input
                      id="sponsor-code"
                      value={sponsorDetails.occupationCode ?? ""}
                      onChange={(e) => setSponsorDetails({ occupationCode: e.target.value })}
                      placeholder="e.g. NOC 21231"
                      maxLength={40}
                    />
                  </Field>
                </div>
              )}

              <details className="rounded-xl border bg-surface/50 p-4">
                <summary className="cursor-pointer text-sm font-medium text-navy-950">
                  Job title and employment proof (optional)
                </summary>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label="Exact job title" htmlFor="occ-title" hint="Helps match occupation lists accurately.">
                    <Input
                      id="occ-title"
                      value={profile.occupationTitle ?? ""}
                      onChange={(e) => set("occupationTitle", e.target.value)}
                      placeholder="e.g. Registered Nurse, Software Engineer"
                      maxLength={80}
                    />
                  </Field>
                  <Field label="Employment type" htmlFor="emp-type">
                    <NativeSelect
                      id="emp-type"
                      value={empDetails.employmentType ?? ""}
                      onChange={(e) => setEmpDetails({ employmentType: e.target.value as EmploymentDetails["employmentType"] })}
                    >
                      <option value="">Not specified</option>
                      <option value="full-time">Full-time employee</option>
                      <option value="part-time">Part-time employee</option>
                      <option value="self-employed">Self-employed / contractor</option>
                    </NativeSelect>
                  </Field>
                  <Field label="Was your work experience paid?" htmlFor="emp-paid">
                    <NativeSelect
                      id="emp-paid"
                      value={empDetails.paid ?? ""}
                      onChange={(e) => setEmpDetails({ paid: e.target.value as EmploymentDetails["paid"] })}
                    >
                      <option value="">Not specified</option>
                      <option value="yes">Yes, paid employment</option>
                      <option value="no">No, unpaid / volunteer only</option>
                    </NativeSelect>
                  </Field>
                  <Field label="Can you provide reference letters, payslips or tax records?" htmlFor="emp-ev">
                    <NativeSelect
                      id="emp-ev"
                      value={empDetails.hasEvidence ?? ""}
                      onChange={(e) => setEmpDetails({ hasEvidence: e.target.value as EmploymentDetails["hasEvidence"] })}
                    >
                      <option value="">Not specified</option>
                      <option value="yes">Yes, full documentation available</option>
                      <option value="partial">Partial records available</option>
                      <option value="no">No formal evidence yet</option>
                    </NativeSelect>
                  </Field>
                </div>
              </details>
            </>
          )}

          {/* STEP 3: LANGUAGE, GOAL & BUDGET */}
          {step === 3 && (
            <>
              <Field
                label="Have you taken an English language test?"
                htmlFor="lang"
                why="Almost every work, study and permanent residence route asks for proof of English (such as IELTS, PTE, CELPIP or OET)."
              >
                <NativeSelect
                  id="lang"
                  value={profile.languageTest}
                  onChange={(e) => {
                    const v = e.target.value as MigrationProfile["languageTest"];
                    set("languageTest", v);
                    if (v === "none" || v === "") set("languageBand", 0);
                  }}
                >
                  <option value="">Choose one...</option>
                  <option value="none">Not taken yet</option>
                  {(Object.keys(TEST_NAME) as Array<keyof typeof TEST_NAME>).map((k) => (
                    <option key={k} value={k}>
                      {TEST_NAME[k]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>

              {profile.languageTest && profile.languageTest !== "none" && (
                <>
                  <Field
                    label={`What was your ${TEST_NAME[profile.languageTest]} score?`}
                    htmlFor="score"
                    hint={SCORE_HINT[profile.languageTest]}
                  >
                    <NativeSelect
                      id="score"
                      value={profile.languageBand || ""}
                      onChange={(e) => set("languageBand", Number(e.target.value) as MigrationProfile["languageBand"])}
                    >
                      <option value="">Choose your score range...</option>
                      {SCORE_OPTIONS[profile.languageTest].map((o) => (
                        <option key={o.band} value={o.band}>
                          {o.label}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>

                  <details className="rounded-xl border bg-surface/50 p-4">
                    <summary className="cursor-pointer text-sm font-medium text-navy-950">
                      Add individual skill scores and test validity (optional)
                    </summary>
                    <p className="mt-1.5 text-xs text-muted">
                      Most skilled routes check your lowest single skill (Listening, Reading, Writing or Speaking), not just your overall average.
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <Field label="Listening" htmlFor="lang-l">
                        <Input
                          id="lang-l"
                          inputMode="decimal"
                          value={langSub.listening ?? ""}
                          onChange={(e) => setLangSub({ listening: numOrNull(e.target.value) })}
                          placeholder="e.g. 7.5"
                        />
                      </Field>
                      <Field label="Reading" htmlFor="lang-r">
                        <Input
                          id="lang-r"
                          inputMode="decimal"
                          value={langSub.reading ?? ""}
                          onChange={(e) => setLangSub({ reading: numOrNull(e.target.value) })}
                          placeholder="e.g. 7.0"
                        />
                      </Field>
                      <Field label="Writing" htmlFor="lang-w">
                        <Input
                          id="lang-w"
                          inputMode="decimal"
                          value={langSub.writing ?? ""}
                          onChange={(e) => setLangSub({ writing: numOrNull(e.target.value) })}
                          placeholder="e.g. 6.5"
                        />
                      </Field>
                      <Field label="Speaking" htmlFor="lang-s">
                        <Input
                          id="lang-s"
                          inputMode="decimal"
                          value={langSub.speaking ?? ""}
                          onChange={(e) => setLangSub({ speaking: numOrNull(e.target.value) })}
                          placeholder="e.g. 7.0"
                        />
                      </Field>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <Field label="Is your test result still valid (under 2 years old)?" htmlFor="lang-valid">
                        <NativeSelect
                          id="lang-valid"
                          value={langSub.valid ?? ""}
                          onChange={(e) => setLangSub({ valid: e.target.value as LanguageSubScores["valid"] })}
                        >
                          <option value="">Not sure</option>
                          <option value="yes">Yes, currently valid</option>
                          <option value="no">No, expired or expiring soon</option>
                          <option value="unsure">Not sure of validity</option>
                        </NativeSelect>
                      </Field>
                      <Field label="Test month/year (optional)" htmlFor="lang-date">
                        <Input
                          id="lang-date"
                          value={langSub.testDate ?? ""}
                          onChange={(e) => setLangSub({ testDate: e.target.value })}
                          placeholder="e.g. 2026-06"
                          maxLength={20}
                        />
                      </Field>
                    </div>
                  </details>
                </>
              )}

              {germanySelected && (
                <Field
                  label="Do you speak any German? (Optional, helps for Germany)"
                  htmlFor="german"
                  why="You do not always need German for an EU Blue Card or Opportunity Card, but A1 or B1 German can open more options."
                >
                  <NativeSelect
                    id="german"
                    value={profile.germanLevel || "none"}
                    onChange={(e) => set("germanLevel", e.target.value as MigrationProfile["germanLevel"])}
                  >
                    {(Object.keys(GERMAN_LABEL) as Array<keyof typeof GERMAN_LABEL>).map((k) => (
                      <option key={k} value={k}>
                        {GERMAN_LABEL[k]}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
              )}

              <Field label="What is your main goal?" htmlFor="obj">
                <Choice
                  name="Main goal"
                  value={profile.objective}
                  onChange={(v) => set("objective", v as MigrationProfile["objective"])}
                  options={OBJECTIVES}
                />
              </Field>

              {profile.objective === "study" && (
                <Field label="Do you already have a school admission offer abroad?" htmlFor="adm">
                  <NativeSelect id="adm" value={profile.hasAdmission} onChange={(e) => set("hasAdmission", e.target.value as MigrationProfile["hasAdmission"])}>
                    <option value="no">Not yet</option>
                    <option value="yes">Yes, I have an admission offer</option>
                  </NativeSelect>
                </Field>
              )}

              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label="Rough budget available (in naira)"
                  htmlFor="budget"
                  hint="Include savings you can show in your bank account. Enter numbers only, for example 8,000,000."
                  why="Comparing your budget against typical visa fees and living funds helps highlight realistic options first."
                >
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-muted">
                      ₦
                    </span>
                    <Input
                      id="budget"
                      inputMode="numeric"
                      aria-invalid={budgetInvalid}
                      className="pl-8 tabular-nums"
                      value={budgetText || (budgetInvalid ? budgetText : formatBudgetDisplay(profile.budgetNgn))}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const parsed = parseBudgetInput(raw);
                        if (!parsed.valid) {
                          setBudgetText(raw);
                          setBudgetInvalid(true);
                          set("budgetNgn", null);
                        } else if (parsed.value == null) {
                          setBudgetText("");
                          setBudgetInvalid(false);
                          set("budgetNgn", null);
                        } else {
                          setBudgetText(formatBudgetDisplay(parsed.value));
                          setBudgetInvalid(false);
                          set("budgetNgn", parsed.value);
                        }
                      }}
                      placeholder="e.g. 8,000,000"
                    />
                  </div>
                  {budgetInvalid && (
                    <p className="text-xs text-danger-600" role="alert">
                      Enter numbers only (for example 8,000,000). Words like &quot;eight million&quot; cannot be calculated.
                    </p>
                  )}
                </Field>
                <Field label="When do you hope to move?" htmlFor="months">
                  <NativeSelect id="months" value={profile.targetMonths} onChange={(e) => set("targetMonths", Number(e.target.value))}>
                    <option value={6}>Within 6 months</option>
                    <option value={12}>Within 12 months</option>
                    <option value={18}>Within 18 months</option>
                    <option value={24}>Within 2 years</option>
                    <option value={36}>2 to 3 years</option>
                  </NativeSelect>
                </Field>
              </div>

              <details className="rounded-xl border bg-surface/50 p-4">
                <summary className="cursor-pointer text-sm font-medium text-navy-950">
                  Funds currency and source of funds (optional)
                </summary>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label="Main currency your funds are held in" htmlFor="fin-curr">
                    <NativeSelect
                      id="fin-curr"
                      value={finDetails.currency ?? "NGN"}
                      onChange={(e) => setFinDetails({ currency: e.target.value as FinancialDetails["currency"] })}
                    >
                      <option value="NGN">Nigerian Naira (NGN)</option>
                      <option value="USD">US Dollars (USD)</option>
                      <option value="GBP">British Pounds (GBP)</option>
                      <option value="CAD">Canadian Dollars (CAD)</option>
                      <option value="EUR">Euros (EUR)</option>
                      <option value="AUD">Australian Dollars (AUD)</option>
                      <option value="NZD">New Zealand Dollars (NZD)</option>
                    </NativeSelect>
                  </Field>
                  <Field label="Primary source of funds" htmlFor="fin-src">
                    <NativeSelect
                      id="fin-src"
                      value={finDetails.sourceOfFunds ?? ""}
                      onChange={(e) => setFinDetails({ sourceOfFunds: e.target.value as FinancialDetails["sourceOfFunds"] })}
                    >
                      <option value="">Not specified</option>
                      <option value="personal-savings">Personal bank savings</option>
                      <option value="salary-and-savings">Ongoing salary and savings</option>
                      <option value="family-sponsor">Family sponsor (e.g. parent or spouse)</option>
                      <option value="loan-or-scholarship">Education loan or scholarship</option>
                      <option value="mixed">Mix of personal savings and support</option>
                    </NativeSelect>
                  </Field>
                  {profile.dependants > 0 && (
                    <Field label="Can your funds cover accompanying dependants too?" htmlFor="fin-dep">
                      <NativeSelect
                        id="fin-dep"
                        value={finDetails.canFundDependants ?? ""}
                        onChange={(e) => setFinDetails({ canFundDependants: e.target.value as FinancialDetails["canFundDependants"] })}
                      >
                        <option value="">Not sure yet</option>
                        <option value="yes">Yes</option>
                        <option value="no">Not yet (will need to save more)</option>
                        <option value="unsure">Not sure</option>
                      </NativeSelect>
                    </Field>
                  )}
                </div>
              </details>

              {auSelected && (
                <details className="rounded-xl border bg-surface p-4" open={auFocus}>
                  <summary className="cursor-pointer text-sm font-semibold text-navy-950">Australia skilled migration details (optional)</summary>
                  <p className="mt-2 text-xs text-muted">
                    These answers let us check your occupation against Australia&apos;s official lists and estimate your points for subclasses 189, 190 and 491.
                  </p>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <Field
                        label="Your nominated occupation"
                        htmlFor="au-occ"
                        hint="Pick the closest match. If yours isn't here, check the official skilled occupation list."
                      >
                        <NativeSelect id="au-occ" value={au.anzsco} onChange={(e) => setAu("anzsco", e.target.value)}>
                          <option value="">Not listed / not sure</option>
                          {AU_OCCUPATIONS.map((o) => (
                            <option key={o.anzsco} value={o.anzsco}>
                              {o.title} ({o.anzsco})
                            </option>
                          ))}
                        </NativeSelect>
                      </Field>
                    </div>
                    <Field label="Skills assessment" htmlFor="au-sa">
                      <NativeSelect id="au-sa" value={au.skillsAssessment} onChange={(e) => setAu("skillsAssessment", e.target.value as AuSkilledAnswers["skillsAssessment"])}>
                        <option value="">Not sure</option>
                        <option value="positive">I have a positive assessment</option>
                        <option value="applied">Applied, waiting for the result</option>
                        <option value="no">Not started</option>
                      </NativeSelect>
                    </Field>
                    {(() => {
                      const occ = getAuOccupation(au.anzsco);
                      const reg = occ ? auRegulationFor(occ) : null;
                      if (!reg) return null;
                      return (
                        <Field label="Registration or licence to work in Australia" htmlFor="au-reg" hint={`Registered by ${reg.registeredBy}.`}>
                          <NativeSelect id="au-reg" value={au.registration} onChange={(e) => setAu("registration", e.target.value as AuSkilledAnswers["registration"])}>
                            <option value="">Not sure</option>
                            <option value="yes">I have it</option>
                            <option value="applied">Applied</option>
                            <option value="no">Not started</option>
                          </NativeSelect>
                        </Field>
                      );
                    })()}
                    <Field label="Years of skilled work in Australia (last 10 years)" htmlFor="au-exp">
                      <Input
                        id="au-exp"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={50}
                        value={au.australianExperienceYears ?? ""}
                        onChange={(e) => setAu("australianExperienceYears", e.target.value === "" ? null : Math.max(0, Math.min(50, Number(e.target.value))))}
                        placeholder="0"
                      />
                    </Field>
                    {!["single", "divorced", "widowed"].includes(profile.maritalStatus) && (
                      <Field label="Your partner" htmlFor="au-partner">
                        <NativeSelect id="au-partner" value={au.partner} onChange={(e) => setAu("partner", e.target.value as AuSkilledAnswers["partner"])}>
                          <option value="">Not sure / no partner</option>
                          <option value="skilled">Under 45, competent English and a skills assessment</option>
                          <option value="competent-english">Has competent English</option>
                          <option value="citizen-or-pr">Is an Australian citizen or permanent resident</option>
                          <option value="neither">None of these</option>
                        </NativeSelect>
                      </Field>
                    )}
                    <Field label="Open to state or regional nomination?" htmlFor="au-nom">
                      <NativeSelect id="au-nom" value={au.nomination} onChange={(e) => setAu("nomination", e.target.value as AuSkilledAnswers["nomination"])}>
                        <option value="">Not sure</option>
                        <option value="either">Yes, state (190) or regional (491)</option>
                        <option value="190">State nomination (190) only</option>
                        <option value="491">Regional (491) only</option>
                        <option value="no">No</option>
                      </NativeSelect>
                    </Field>
                    <Field label="Preferred state or territory (optional)" htmlFor="au-state">
                      <NativeSelect id="au-state" value={au.state} onChange={(e) => setAu("state", e.target.value)}>
                        <option value="">No preference</option>
                        {AU_STATE_AGENCIES.map((st) => (
                          <option key={st.code} value={st.code}>
                            {st.name}
                          </option>
                        ))}
                      </NativeSelect>
                    </Field>
                    {profile.hasJobOffer === "yes" && (
                      <Field label="Is your Australian job offer in regional Australia?" htmlFor="au-regional">
                        <NativeSelect id="au-regional" value={au.offerRegional} onChange={(e) => setAu("offerRegional", e.target.value as AuSkilledAnswers["offerRegional"])}>
                          <option value="">Not sure</option>
                          <option value="yes">Yes</option>
                          <option value="no">No</option>
                          <option value="unsure">Don&apos;t know</option>
                        </NativeSelect>
                      </Field>
                    )}
                    <fieldset className="space-y-2 sm:col-span-2">
                      <legend className="text-sm font-medium text-navy-950">Extra points you can prove (tick any)</legend>
                      {(
                        [
                          ["australian-study", "Australian degree, diploma or trade qualification (Australian study requirement)"],
                          ["specialist-education", "Australian master's or doctorate by research in a STEM field"],
                          ["professional-year", "Professional Year in Australia"],
                          ["community-language", "NAATI community language credential"],
                          ["regional-study", "Studied and lived in regional Australia"],
                        ] as const
                      ).map(([id, label]) => (
                        <label key={id} className="flex min-h-11 items-start gap-2 text-sm text-navy-900">
                          <input type="checkbox" className="mt-1 size-4" checked={au.extras.includes(id)} onChange={() => toggleAuExtra(id)} />
                          <span>{label}</span>
                        </label>
                      ))}
                    </fieldset>
                  </div>
                </details>
              )}

              {rcipFocus && (
                <div className="space-y-4 rounded-xl border bg-surface p-4">
                  <p className="text-sm font-semibold text-navy-950">Canada Rural Community (RCIP) details</p>
                  <Field label="Preferred participating community (optional)" htmlFor="rcip-comm">
                    <NativeSelect id="rcip-comm" value={rcip.community} onChange={(e) => setRcip("community", e.target.value)}>
                      <option value="">Not chosen yet</option>
                      {RCIP_COMMUNITIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}, {c.province}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Field label="Have you worked at least 1 year (1,560 hours) in a related job in the last 3 years?" htmlFor="rcip-rec">
                    <NativeSelect
                      id="rcip-rec"
                      value={rcip.recentExperience}
                      onChange={(e) => setRcip("recentExperience", e.target.value as RcipAnswers["recentExperience"])}
                    >
                      <option value="unsure">Not sure</option>
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </NativeSelect>
                  </Field>
                </div>
              )}
            </>
          )}

          {/* STEP 4: CONTACT DETAILS & EXPLICIT OPTIONAL CONSENT */}
          {step === 4 && (
            <form id="lead-capture-form" onSubmit={submitFreeReport} className="space-y-5">
              <div className="rounded-xl bg-brand-50/70 p-4 text-sm text-navy-900">
                <p className="flex items-center gap-2 font-medium text-brand-700">
                  <Mail className="size-4" /> Your free migration report is ready to generate
                </p>
                <p className="mt-1 text-xs leading-relaxed text-navy-800">
                  We ask for your email address so we can send you a secure link to your free report. That way you can open it again later on any phone or computer.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="First name" htmlFor="firstName">
                  <Input
                    id="firstName"
                    autoComplete="given-name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. Chidi"
                    required
                  />
                </Field>
                <Field label="Email address" htmlFor="leadEmail" hint="Needed to send you a copy and saved link to your report.">
                  <Input
                    id="leadEmail"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                  {(() => {
                    const suggestion = suggestEmailCorrection(email);
                    if (!suggestion) return null;
                    return (
                      <p className="mt-1.5 text-xs text-warn-700" role="status">
                        Did you mean{" "}
                        <button
                          type="button"
                          onClick={() => setEmail(suggestion)}
                          className="font-semibold text-brand-700 underline hover:text-brand-800"
                        >
                          {suggestion}
                        </button>
                        ? Click to fix before we send your report.
                      </p>
                    );
                  })()}
                </Field>
              </div>

              <Field
                label="WhatsApp number (optional)"
                htmlFor="leadWhatsapp"
                hint="Only needed if you want occasional WhatsApp tips below. Leave blank if you prefer not to share it."
              >
                <Input
                  id="leadWhatsapp"
                  type="tel"
                  autoComplete="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="e.g. +234 803 000 0000"
                />
              </Field>

              <div className="space-y-3 rounded-xl border bg-surface p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Optional updates (you can leave both unticked)</p>
                <label className="flex cursor-pointer items-start gap-3 text-sm text-navy-900">
                  <Checkbox
                    id="consent-email"
                    checked={emailConsent}
                    onCheckedChange={(v) => setEmailConsent(v === true)}
                    className="mt-0.5"
                  />
                  <span>
                    Email me useful migration tips and updates.
                    <span className="block text-xs text-muted">Short tips matched to your chosen countries. Unsubscribe in one click any time.</span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-3 text-sm text-navy-900">
                  <Checkbox
                    id="consent-whatsapp"
                    checked={whatsappConsent}
                    onCheckedChange={(v) => setWhatsappConsent(v === true)}
                    className="mt-0.5"
                  />
                  <span>
                    Send me migration tips and updates on WhatsApp.
                    <span className="block text-xs text-muted">Only sent if you tick this box and add your number. Reply STOP at any time.</span>
                  </span>
                </label>
              </div>

              {submitError && (
                <Alert variant="danger" role="alert">
                  <p>{submitError}</p>
                </Alert>
              )}

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
                <Button type="button" variant="outline" onClick={back} disabled={submitting}>
                  <ArrowLeft /> Back
                </Button>
                <Button type="submit" size="lg" variant="brand" disabled={submitting} className="w-full sm:w-auto">
                  {submitting ? (
                    <>
                      <Loader2 className="animate-spin" /> Building your free report...
                    </>
                  ) : (
                    <>
                      Show my free migration report <ArrowRight />
                    </>
                  )}
                </Button>
              </div>
              <p className="flex items-center justify-center gap-1.5 text-xs text-muted">
                <ShieldCheck className="size-3.5" /> Free report costs ₦0. No payment or marketing sign-up is required.
              </p>
            </form>
          )}

          {errors.length > 0 && (
            <Alert variant="danger" role="alert">
              <ul className="list-inside list-disc space-y-1 text-sm">
                {errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </Alert>
          )}

          {step < 4 && (
            <div className="flex items-center justify-between gap-3 border-t pt-4">
              {step > 0 ? (
                <Button type="button" variant="outline" onClick={back}>
                  <ArrowLeft /> Back
                </Button>
              ) : (
                <span className="text-xs text-muted">Takes about 3 minutes</span>
              )}
              <Button type="button" onClick={next}>
                Continue <ArrowRight />
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
