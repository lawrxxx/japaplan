"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ExternalLink, Info, Lock, RotateCcw, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert } from "@/components/ui/alert";
import { LockedFeatureCard } from "@/components/premium/locked-feature-card";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";
import { useEntitlements } from "@/lib/payments-client";
import { pathways, getPathway } from "@/data/pathways";
import { countryName } from "@/data/countries";
import { buildCostLines, COST_GROUPS, defaultCalculatorState, KIND_LABEL, totals } from "@/lib/costs";
import { Term } from "@/components/site/term";
import { DEFAULT_RATES } from "@/lib/rates";
import type { CalculatorState, CostLine } from "@/lib/types";
import { cn, formatDate, formatMoney, formatNaira, randomId } from "@/lib/utils";

const KIND_BADGE: Record<CostLine["kind"], "info" | "default" | "warn"> = { official: "info", estimate: "default", variable: "warn" };
const RATE_KEYS = ["CAD", "GBP", "AUD", "NZD", "EUR"] as const;

function NairaInput({ value, onCommit, id }: { value: number; onCommit: (n: number) => void; id: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">₦</span>
      <Input
        id={id}
        inputMode="numeric"
        className="h-10 pl-7 text-right tabular-nums"
        value={text}
        onChange={(e) => setText(e.target.value.replace(/[^\d]/g, ""))}
        onBlur={() => onCommit(Number(text || 0))}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      />
    </div>
  );
}

function roundTo50k(n: number): number {
  return Math.max(0, Math.round(n / 50_000) * 50_000);
}

export function Calculator() {
  const hydrated = useHydrated();
  const params = useSearchParams();
  const stored = useAppState((s) => s.calculator);
  const selected = useAppState((s) => s.selectedPathway);
  const profile = useAppState((s) => s.profile);
  const saved = useAppState((s) => s.savedCalculations);
  const ent = useEntitlements();
  const unlocked = ent.has("bundle") || ent.has("budget_report");
  const [savedMsg, setSavedMsg] = useState("");
  const [rateError, setRateError] = useState("");

  const initialSlug =
    params.get("pathway") ||
    stored?.pathwaySlug ||
    selected ||
    pathways.find((p) => p.country === profile.preferredCountry)?.slug ||
    pathways[0].slug;

  useEffect(() => {
    if (!hydrated) return;
    const p = getPathway(initialSlug) ?? pathways[0];
    if (!stored || stored.pathwaySlug !== p.slug) {
      update((s) => ({
        ...s,
        calculator: {
          ...defaultCalculatorState(p, 1 + (s.profile.dependants || 0)),
          rates: { ...DEFAULT_RATES, ...(s.calculator?.rates ?? {}) },
        },
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, initialSlug]);

  const state = stored && getPathway(stored.pathwaySlug) ? stored : null;
  const pathway = state ? getPathway(state.pathwaySlug)! : null;
  const lines = useMemo(() => (pathway && state ? buildCostLines(pathway, state) : []), [pathway, state]);
  const t = useMemo(() => totals(lines), [lines]);

  if (!hydrated || !state || !pathway) return <div className="h-[600px] animate-pulse rounded-2xl bg-surface" aria-busy="true" />;

  const patch = (p: Partial<CalculatorState>) =>
    update((s) => (s.calculator ? { ...s, calculator: { ...s.calculator, ...p, updatedAt: new Date().toISOString() } } : s));

  const switchPathway = (slug: string) => {
    const p = getPathway(slug)!;
    setRateError("");
    update((s) => ({ ...s, calculator: { ...defaultCalculatorState(p, state.applicants), rates: { ...DEFAULT_RATES, ...state.rates } } }));
  };

  const hasPerYear = pathway.fees.some((f) => f.perYear);
  const groupTotals = COST_GROUPS.map((g) => ({ ...g, items: lines.filter((l) => g.categories.includes(l.category) && !l.isHeldFunds) }))
    .map((g) => ({ ...g, total: g.items.reduce((s, l) => s + l.amountNgn, 0) }))
    .filter((g) => g.items.length > 0);
  const ratesAreDefault = RATE_KEYS.every((c) => (state.rates[c] ?? DEFAULT_RATES[c]) === DEFAULT_RATES[c]);
  const budget = profile.budgetNgn;
  const blankOfficialLeft = lines.filter((l) => l.unverified && !l.edited).length;
  const rangeLow = roundTo50k(t.grand * 0.9);
  const rangeHigh = roundTo50k(t.grand * 1.15);

  const saveCalc = () => {
    update((s) => ({
      ...s,
      savedCalculations: [
        { id: randomId("calc"), label: `${pathway.shortName} · ${state.applicants} person${state.applicants > 1 ? "s" : ""}`, pathwaySlug: pathway.slug, totalNgn: t.spend, heldNgn: t.held, createdAt: new Date().toISOString(), state },
        ...s.savedCalculations,
      ].slice(0, 20),
    }));
    setSavedMsg("Saved to your dashboard.");
    setTimeout(() => setSavedMsg(""), 2500);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-6">
        <Alert variant="warn" className="flex gap-3">
          <Info className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-medium">This is a planning estimate, not a final bill.</p>
            <p className="mt-0.5">
              Government fees and exchange rates change regularly. Adjust your currency rates below to see reconciled naira totals.
            </p>
          </div>
        </Alert>
        <Card>
          <CardHeader>
            <CardTitle>Your assumptions</CardTitle>
            <CardDescription>Choose a country option, family size and exchange rates to calculate your relocation estimate.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="pw">Country and visa option</Label>
              <NativeSelect id="pw" value={pathway.slug} onChange={(e) => switchPathway(e.target.value)}>
                {pathways.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {countryName(p.country)}: {p.shortName}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ap">People applying</Label>
                <NativeSelect id="ap" value={state.applicants} onChange={(e) => patch({ applicants: Number(e.target.value) })}>
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              {hasPerYear && (
                <div className="space-y-1.5">
                  <Label htmlFor="vy">Visa length (years)</Label>
                  <NativeSelect id="vy" value={state.visaYears} onChange={(e) => patch({ visaYears: Number(e.target.value) })}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              )}
            </div>
            <div>
              <p className="text-sm font-medium text-navy-900">Exchange rates (₦ per unit)</p>
              <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-5">
                {RATE_KEYS.map((c) => {
                  const val = state.rates[c] ?? DEFAULT_RATES[c];
                  return (
                    <div key={c} className="space-y-1">
                      <Label htmlFor={`r-${c}`} className="text-xs text-muted">
                        1 {c}
                      </Label>
                      <Input
                        id={`r-${c}`}
                        inputMode="decimal"
                        className="h-10 tabular-nums"
                        defaultValue={val}
                        key={`${c}-${val}`}
                        onBlur={(e) => {
                          const raw = e.target.value.trim();
                          const v = Number(raw);
                          if (!raw || !Number.isFinite(v) || v <= 0 || v > 1_000_000) {
                            setRateError(`Exchange rate for ${c} must be a positive number greater than 0. Keeping ₦${val.toLocaleString("en-NG")}.`);
                            e.target.value = String(val);
                            return;
                          }
                          setRateError("");
                          if (v !== val) {
                            patch({ rates: { ...DEFAULT_RATES, ...state.rates, [c]: v, updatedAt: new Date().toISOString().slice(0, 10) } });
                          }
                        }}
                      />
                    </div>
                  );
                })}
              </div>
              {rateError && (
                <Alert variant="danger" role="alert" className="mt-2">
                  <p className="text-xs">{rateError}</p>
                </Alert>
              )}
              <p className="mt-2 rounded-lg bg-info-50 px-3 py-2 text-xs text-info-700">
                {ratesAreDefault
                  ? `Using JapaPlan planning rates (dated ${formatDate(DEFAULT_RATES.updatedAt)}). Enter your bank's rate for today if you want closer naira figures.`
                  : `Using your custom rates (updated ${formatDate(state.rates.updatedAt)}).`}
              </p>
            </div>
            {pathway.proofOfFunds && (
              <label className="flex items-start gap-3 text-sm">
                <Checkbox checked={state.includeProofOfFunds} onCheckedChange={(v) => patch({ includeProofOfFunds: v === true })} className="mt-0.5" />
                <span>
                  Include money you need to show when you arrive
                  <span className="block text-xs text-muted">This is money kept in your bank account to support yourself, not a fee you lose.</span>
                </span>
              </label>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setRateError("");
                  patch({ overrides: {}, rates: { ...DEFAULT_RATES } });
                }}
              >
                <RotateCcw /> Reset to defaults
              </Button>
            </div>
          </CardContent>
        </Card>

        {unlocked ? (
          groupTotals.map((g) => (
            <Card key={g.id}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>{g.title}</CardTitle>
                  <span className="text-sm font-semibold tabular-nums">{formatNaira(g.total)}</span>
                </div>
                <CardDescription>{g.desc}</CardDescription>
              </CardHeader>
              <CardContent className="divide-y p-0 sm:p-0">
                {g.items.map((l) => (
                  <div key={l.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-6">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-navy-900">{l.label}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                        <Badge variant={KIND_BADGE[l.kind]}>{l.edited ? "Updated by you" : KIND_LABEL[l.kind]}</Badge>
                        {l.unverified && !l.edited && (
                          <span className="font-medium text-muted">Enter the current fee from the official page</span>
                        )}
                        {l.original && !l.edited && <span className="text-navy-700">{formatMoney(l.original.amount, l.original.currency)}</span>}
                        {l.sourceUrl && (
                          <a href={l.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-700 hover:underline">
                            <ExternalLink className="size-3" /> Official source
                          </a>
                        )}
                      </div>
                      {l.note && <p className="mt-1 text-xs leading-relaxed text-muted">{l.note}</p>}
                    </div>
                    <div className="sm:w-40">
                      <Label htmlFor={`o-${l.id}`} className="sr-only">
                        {l.label} amount in naira
                      </Label>
                      <NairaInput id={`o-${l.id}`} value={l.amountNgn} onCommit={(n) => patch({ overrides: { ...state.overrides, [l.id]: n } })} />
                      {l.edited && (
                        <button
                          type="button"
                          className="mt-1 w-full text-right text-xs text-brand-700 hover:underline"
                          onClick={() => {
                            const next = { ...state.overrides };
                            delete next[l.id];
                            patch({ overrides: next });
                          }}
                        >
                          {l.unverified ? "Clear my figure" : "Use default figure"}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))
        ) : (
          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Category cost overview for {pathway.shortName}</CardTitle>
                <CardDescription>
                  Free summary separating official government fees, estimated relocation expenses and held living funds for {state.applicants} applicant{state.applicants > 1 ? "s" : ""}.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5 text-sm">
                {groupTotals.map((g) => (
                  <div key={g.id} className="flex items-center justify-between gap-3 border-b pb-2 last:border-b-0">
                    <div>
                      <p className="font-medium text-navy-900">{g.title}</p>
                      <p className="text-xs text-muted">{g.desc}</p>
                    </div>
                    <span className="shrink-0 font-mono font-medium tabular-nums text-navy-950">
                      {g.total > 0 ? formatNaira(g.total) : "Confirm on official site"}
                    </span>
                  </div>
                ))}
                {t.held > 0 && (
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-surface p-3">
                    <div>
                      <p className="font-medium text-navy-950">Proof of funds (held in your bank account)</p>
                      <p className="text-xs text-muted">Stays in your account to live on after arrival, not a fee you lose.</p>
                    </div>
                    <span className="shrink-0 font-mono font-semibold tabular-nums text-navy-950">
                      {formatNaira(t.held)}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>

            <LockedFeatureCard
              title={`Unlock editable line-by-line fees (${lines.length} items) & saved comparisons`}
              description="Your free calculator shows the category summary and totals above. Unlock your Full Migration Report to edit individual naira overrides, compare costs across all 5 countries, get a monthly savings plan and download a PDF."
              highlights={[
                `${lines.length} editable line-by-line fees in foreign currency and naira`,
                "Saved budget comparisons and monthly naira savings plan",
                "Direct official government fee page links",
                "Full 5-country report, document checklist, roadmap and PDF",
              ]}
            />
          </div>
        )}

        {unlocked &&
          lines.filter((l) => l.isHeldFunds).map((l) => (
            <Card key={l.id}>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <CardTitle>Money you need to show</CardTitle>
                  <Badge variant="info">Kept in your account</Badge>
                </div>
                <CardDescription>
                  {l.note}. You show this in your bank account as <Term id="proof-of-funds">proof of funds</Term>, and it stays yours to live on after arrival.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1 text-xs text-muted">
                  {l.unverified && !l.edited && (
                    <p className="font-medium text-muted">Enter the figure for your family size from the official page.</p>
                  )}
                  <p>
                    {l.original && !l.edited && <span className="mr-2 text-navy-700">{formatMoney(l.original.amount, l.original.currency)}</span>}
                    {l.edited && <span className="mr-2 text-navy-700">Entered by you</span>}
                    {l.sourceUrl && (
                      <a href={l.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-brand-700 hover:underline">
                        Official source
                      </a>
                    )}
                  </p>
                </div>
                <div className="sm:w-40">
                  <Label htmlFor={`o-${l.id}`} className="sr-only">
                    {l.label} amount in naira
                  </Label>
                  <NairaInput id={`o-${l.id}`} value={l.amountNgn} onCommit={(n) => patch({ overrides: { ...state.overrides, [l.id]: n } })} />
                  {l.edited && (
                    <button
                      type="button"
                      className="mt-1 w-full text-right text-xs text-brand-700 hover:underline"
                      onClick={() => {
                        const next = { ...state.overrides };
                        delete next[l.id];
                        patch({ overrides: next });
                      }}
                    >
                      {l.unverified ? "Clear my figure" : "Use default figure"}
                    </button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <Card className="shadow-[var(--shadow-raised)]">
          <CardHeader>
            <CardTitle>Estimated total</CardTitle>
            <CardDescription>{pathway.name}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {unlocked ? (
              <>
                {groupTotals.map((g) => (
                  <div key={g.id} className="flex justify-between gap-3 text-sm">
                    <span className="text-muted">{g.title}</span>
                    <span className="tabular-nums">{formatNaira(g.total)}</span>
                  </div>
                ))}
                <p className="text-xs text-muted">
                  Official government fees make up {formatNaira(t.official)} of this. The rest are personal planning estimates.
                </p>
                {blankOfficialLeft > 0 && (
                  <p className="rounded-lg bg-info-50 px-3 py-2 text-xs text-info-700">
                    {blankOfficialLeft} official figure{blankOfficialLeft > 1 ? "s are" : " is"} set to Confirm on official site until you enter {blankOfficialLeft > 1 ? "them" : "it"} from the official link.
                  </p>
                )}
                <div className="flex justify-between border-t pt-3 font-medium">
                  <span>Money you spend</span>
                  <span className="tabular-nums">{formatNaira(t.spend)}</span>
                </div>
                {t.held > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted">+ Living funds to hold</span>
                    <span className="tabular-nums">{formatNaira(t.held)}</span>
                  </div>
                )}
                <div className="rounded-xl bg-navy-950 p-4 text-white">
                  <p className="text-xs text-white/70">Total you need access to</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{formatNaira(t.grand)}</p>
                  <p className="mt-1 text-xs text-white/70">
                    Estimate only (rates updated {formatDate(state.rates.updatedAt)})
                  </p>
                </div>
                {budget != null && budget > 0 && (
                  <Alert variant={budget >= t.grand ? "success" : "warn"}>
                    <p>
                      Your budget of <strong>{formatNaira(budget)}</strong>{" "}
                      {budget >= t.grand ? "covers this estimate." : `is ${formatNaira(t.grand - budget)} short of this estimate.`}
                    </p>
                  </Alert>
                )}
                <div className="flex flex-col gap-2 pt-1">
                  <Button onClick={saveCalc}>
                    <Save /> Save this calculation
                  </Button>
                  {savedMsg && <p className="text-center text-xs text-brand-700" role="status">{savedMsg}</p>}
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between gap-3">
                    <span className="text-muted">Official government fees</span>
                    <span className="tabular-nums">{t.official > 0 ? formatNaira(t.official) : "Confirm on official site"}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted">Money you spend (incl. tests &amp; flights)</span>
                    <span className="tabular-nums">{formatNaira(t.spend)}</span>
                  </div>
                  {t.held > 0 && (
                    <div className="flex justify-between gap-3">
                      <span className="text-muted">+ Proof of funds (held)</span>
                      <span className="tabular-nums">{formatNaira(t.held)}</span>
                    </div>
                  )}
                </div>
                <div className="rounded-xl bg-navy-950 p-4 text-white">
                  <p className="text-xs text-white/70">Total access needed (reconciled estimate)</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{formatNaira(t.grand)}</p>
                  <p className="mt-1 text-xs text-white/70">
                    Planning range: {formatNaira(rangeLow)} to {formatNaira(rangeHigh)} · {state.applicants} applicant{state.applicants > 1 ? "s" : ""} (rates {formatDate(state.rates.updatedAt)})
                  </p>
                </div>
                {budget != null && budget > 0 && (
                  <Alert variant={budget >= t.grand ? "success" : "warn"}>
                    <p className="text-xs">
                      Your budget of <strong>{formatNaira(budget)}</strong>{" "}
                      {budget >= t.grand ? "covers this estimate." : `is ${formatNaira(t.grand - budget)} short of this estimate.`}
                    </p>
                  </Alert>
                )}
                <div className="flex items-start gap-2 rounded-xl border border-dashed bg-surface/60 p-3 text-xs text-muted">
                  <Lock className="mt-0.5 size-3.5 shrink-0 text-navy-700" />
                  <span>
                    Editable line-by-line overrides, saved comparisons and your personalised monthly savings target are included in the Full Migration Report.
                  </span>
                </div>
                <div className="flex flex-col gap-2 pt-1">
                  <Button asChild variant="brand">
                    <Link href="/eligibility">Get my free report first</Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/pricing">See Full Migration Report (₦3,000)</Link>
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
        {unlocked && saved.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Saved calculations</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {saved.slice(0, 5).map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 text-sm">
                  <button
                    type="button"
                    className={cn("min-w-0 flex-1 truncate text-left hover:text-brand-700")}
                    onClick={() => update((s) => ({ ...s, calculator: c.state }))}
                    title="Load this calculation"
                  >
                    {c.label}
                    <span className="block text-xs text-muted">
                      {formatNaira(c.totalNgn + c.heldNgn)} · {formatDate(c.createdAt)}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label="Delete saved calculation"
                    className="rounded p-1 text-muted hover:bg-surface hover:text-danger-600"
                    onClick={() => update((s) => ({ ...s, savedCalculations: s.savedCalculations.filter((x) => x.id !== c.id) }))}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </aside>
    </div>
  );
}
