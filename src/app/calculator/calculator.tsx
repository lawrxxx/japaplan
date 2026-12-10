"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ExternalLink, RotateCcw, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert } from "@/components/ui/alert";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";
import { pathways, getPathway } from "@/data/pathways";
import { countryName } from "@/data/countries";
import { buildCostLines, defaultCalculatorState, KIND_LABEL, totals } from "@/lib/costs";
import { DEFAULT_RATES } from "@/lib/rates";
import type { CalculatorState, CostLine } from "@/lib/types";
import { cn, formatDate, formatMoney, formatNaira, randomId } from "@/lib/utils";

const KIND_BADGE: Record<CostLine["kind"], "info" | "default" | "warn"> = { official: "info", estimate: "default", variable: "warn" };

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

export function Calculator() {
  const hydrated = useHydrated();
  const params = useSearchParams();
  const stored = useAppState((s) => s.calculator);
  const selected = useAppState((s) => s.selectedPathway);
  const profile = useAppState((s) => s.profile);
  const saved = useAppState((s) => s.savedCalculations);
  const [savedMsg, setSavedMsg] = useState("");

  const initialSlug =
    params.get("pathway") ||
    stored?.pathwaySlug ||
    selected ||
    pathways.find((p) => p.country === profile.preferredCountry)?.slug ||
    pathways[0].slug;

  // Initialise or switch calculator state when pathway changes
  useEffect(() => {
    if (!hydrated) return;
    const p = getPathway(initialSlug) ?? pathways[0];
    if (!stored || stored.pathwaySlug !== p.slug) {
      update((s) => ({ ...s, calculator: { ...defaultCalculatorState(p, 1 + (s.profile.dependants || 0)), rates: s.calculator?.rates ?? { ...DEFAULT_RATES } } }));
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
    update((s) => ({ ...s, calculator: { ...defaultCalculatorState(p, state.applicants), rates: state.rates } }));
  };

  const hasPerYear = pathway.fees.some((f) => f.perYear);
  const groups: { kind: CostLine["kind"]; title: string; desc: string }[] = [
    { kind: "official", title: "Official government fees", desc: "From the government fee tables, converted at your exchange rates." },
    { kind: "estimate", title: "Your estimates", desc: "Tests, assessments, medicals and documents — replace the starting figures with real quotes." },
    { kind: "variable", title: "Variable expenses", desc: "Costs that depend on your choices and timing." },
  ];
  const budget = profile.budgetNgn;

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
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Assumptions</CardTitle>
            <CardDescription>Change any of these and the totals update instantly. Everything is saved on this device.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="pw">Pathway</Label>
              <NativeSelect id="pw" value={pathway.slug} onChange={(e) => switchPathway(e.target.value)}>
                {pathways.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {countryName(p.country)} — {p.shortName}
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
              <div className="mt-2 grid grid-cols-3 gap-3">
                {(["CAD", "GBP", "AUD"] as const).map((c) => (
                  <div key={c} className="space-y-1">
                    <Label htmlFor={`r-${c}`} className="text-xs text-muted">
                      1 {c}
                    </Label>
                    <Input
                      id={`r-${c}`}
                      inputMode="decimal"
                      className="h-10 tabular-nums"
                      defaultValue={state.rates[c]}
                      key={`${c}-${state.rates[c]}`}
                      onBlur={(e) => {
                        const v = Number(e.target.value);
                        if (v > 0) patch({ rates: { ...state.rates, [c]: v, updatedAt: new Date().toISOString().slice(0, 10) } });
                      }}
                    />
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">
                Default assumptions, not live rates (set {formatDate(DEFAULT_RATES.updatedAt)}). Use today&apos;s rate from your bank for accuracy.
              </p>
            </div>
            {pathway.proofOfFunds && (
              <label className="flex items-start gap-3 text-sm">
                <Checkbox checked={state.includeProofOfFunds} onCheckedChange={(v) => patch({ includeProofOfFunds: v === true })} className="mt-0.5" />
                <span>
                  Include proof of funds
                  <span className="block text-xs text-muted">Money you must show in your account. It isn&apos;t spent on fees, but you need to have it.</span>
                </span>
              </label>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => patch({ overrides: {}, rates: { ...DEFAULT_RATES } })}>
                <RotateCcw /> Reset to defaults
              </Button>
            </div>
          </CardContent>
        </Card>

        {groups.map((g) => {
          const items = lines.filter((l) => l.kind === g.kind && !l.isHeldFunds);
          if (!items.length) return null;
          return (
            <Card key={g.kind}>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <CardTitle>{g.title}</CardTitle>
                  <Badge variant={KIND_BADGE[g.kind]}>{KIND_LABEL[g.kind]}</Badge>
                </div>
                <CardDescription>{g.desc}</CardDescription>
              </CardHeader>
              <CardContent className="divide-y p-0 sm:p-0">
                {items.map((l) => (
                  <div key={l.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-6">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-navy-900">{l.label}</p>
                      {l.note && <p className="mt-0.5 text-xs leading-relaxed text-muted">{l.note}</p>}
                      {l.kind === "official" && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                          {l.original && <span className="text-navy-700">{formatMoney(l.original.amount, l.original.currency)}</span>}
                          {l.status === "needs-verification" && (
                            <span className="inline-flex items-center gap-1 text-warn-700">
                              <AlertTriangle className="size-3" /> Requires verification
                            </span>
                          )}
                          {l.sourceUrl && (
                            <a href={l.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-700 hover:underline">
                              <ExternalLink className="size-3" /> Source
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="sm:w-40">
                      {l.kind === "official" ? (
                        <p className="text-right text-sm font-semibold tabular-nums">{formatNaira(l.amountNgn)}</p>
                      ) : (
                        <>
                          <Label htmlFor={`o-${l.id}`} className="sr-only">
                            {l.label} amount in naira
                          </Label>
                          <NairaInput id={`o-${l.id}`} value={l.amountNgn} onCommit={(n) => patch({ overrides: { ...state.overrides, [l.id]: n } })} />
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          );
        })}

        {lines.filter((l) => l.isHeldFunds).map((l) => (
          <Card key={l.id}>
            <CardHeader>
              <div className="flex items-center gap-2">
                <CardTitle>Proof of funds</CardTitle>
                <Badge variant="info">Official requirement</Badge>
              </div>
              <CardDescription>{l.note}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-muted">
                {l.original && <span className="mr-2 text-navy-700">{formatMoney(l.original.amount, l.original.currency)}</span>}
                {l.sourceUrl && (
                  <a href={l.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-brand-700 hover:underline">
                    Official source
                  </a>
                )}
              </div>
              <p className="text-lg font-semibold tabular-nums">{formatNaira(l.amountNgn)}</p>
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
            {[
              ["Official fees", t.official],
              ["Your estimates", t.estimates],
              ["Variable expenses", t.variable],
            ].map(([k, v]) => (
              <div key={k as string} className="flex justify-between text-sm">
                <span className="text-muted">{k}</span>
                <span className="tabular-nums">{formatNaira(v as number)}</span>
              </div>
            ))}
            <div className="flex justify-between border-t pt-3 font-medium">
              <span>Money you&apos;ll spend</span>
              <span className="tabular-nums">{formatNaira(t.spend)}</span>
            </div>
            {t.held > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-muted">+ Proof of funds to hold</span>
                <span className="tabular-nums">{formatNaira(t.held)}</span>
              </div>
            )}
            <div className="rounded-xl bg-navy-950 p-4 text-white">
              <p className="text-xs text-white/70">Total you need access to</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{formatNaira(t.grand)}</p>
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
              <Button asChild variant="outline">
                <Link href="/plan">Get a detailed budget report</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
        {saved.length > 0 && (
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
