"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowLeftRight, Check, CreditCard, Landmark, Loader2, Lock, ShieldCheck, Smartphone, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { isProductId, priceFor, products } from "@/data/products";
import type { PaymentMethodId } from "@/data/payment-methods";
import { fetchPaymentMethods, startCheckout, useEntitlements, type AvailableMethod } from "@/lib/payments-client";
import { useAppState, useHydrated } from "@/lib/storage/local-store";
import { cn, formatNaira } from "@/lib/utils";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Generic icons for generic methods; a neutral letter mark for named wallets (we don't copy their logos). */
function MethodIcon({ id }: { id: PaymentMethodId }) {
  const cls = "size-6 text-brand-700";
  switch (id) {
    case "card":
      return <CreditCard className={cls} />;
    case "bank_transfer":
      return <ArrowLeftRight className={cls} />;
    case "bank":
      return <Landmark className={cls} />;
    case "ussd":
      return <Smartphone className={cls} />;
    case "apple_pay":
      return <Wallet className={cls} />;
    default:
      return (
        <span className="grid size-7 place-items-center rounded-full bg-navy-950 text-xs font-semibold text-white" aria-hidden>
          {id === "opay" ? "O" : id === "pocketapp" ? "P" : "Z"}
        </span>
      );
  }
}

type Msg = { kind: "danger" | "warn" | "success"; text: string; needsReference?: boolean; creditAvailable?: boolean };

export function CheckoutView() {
  const hydrated = useHydrated();
  const router = useRouter();
  const params = useSearchParams();
  const productParam = params.get("product") ?? "";
  const ent = useEntitlements();
  const savedEmail = useAppState((s) => s.preferences.email);

  const [methods, setMethods] = useState<AvailableMethod[] | null>(null);
  const [configured, setConfigured] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState<PaymentMethodId | "">("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg | null>(null);

  const load = async () => {
    setLoadError("");
    setMethods(null);
    const r = await fetchPaymentMethods();
    if (!r.ok) {
      setLoadError(r.message);
      setMethods([]);
      return;
    }
    setConfigured(r.configured);
    setMethods(r.methods);
  };

  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (hydrated) setEmail((e) => e || savedEmail);
  }, [hydrated, savedEmail]);

  if (!isProductId(productParam)) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="font-medium">We couldn&apos;t tell which report you want to buy.</p>
        <Button asChild className="mt-4">
          <Link href="/pricing">See reports and prices</Link>
        </Button>
      </div>
    );
  }
  const product = products[productParam];
  const owned = ent.has(product.id);
  const amount = priceFor(product.id, ent.grants);
  const chosen = methods?.find((m) => m.id === selected);

  const back = () => (window.history.length > 1 ? router.back() : router.push("/pricing"));

  const pay = async (acceptFullPrice = false) => {
    if (!selected) return;
    const e = email.trim().toLowerCase();
    if (!EMAIL_RE.test(e)) {
      setMsg({ kind: "danger", text: "Enter a valid email address for your receipt." });
      return;
    }
    setBusy(true);
    setMsg(null);
    const r = await startCheckout(product.id, e, { acceptFullPrice, method: selected });
    if (r.kind === "redirect") return; // keep the processing state while the browser goes to Paystack
    setBusy(false);
    if (r.kind === "already-owned") setMsg({ kind: "success", text: r.message });
    else if (r.kind === "needs-reference") setMsg({ kind: "warn", text: r.message, needsReference: true, creditAvailable: r.creditAvailable });
    else setMsg({ kind: "danger", text: r.message });
  };

  return (
    <div className="mx-auto max-w-xl pb-10">
      <div className="flex items-center gap-3 border-b px-4 py-4 sm:px-6">
        <button type="button" onClick={back} aria-label="Go back" className="rounded-lg p-1.5 hover:bg-surface">
          <ArrowLeft className="size-5" />
        </button>
        <h1 className="text-xl font-semibold tracking-tight">Pay Online</h1>
      </div>

      <div className="px-4 py-5 sm:px-6">
        <div className="flex items-start justify-between gap-4 rounded-2xl border bg-white p-4">
          <div>
            <p className="font-medium text-navy-950">{product.name}</p>
            <p className="mt-0.5 text-xs text-muted">One-time payment · no subscription</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted">Amount</p>
            <p className="text-xl font-semibold tabular-nums">{hydrated ? formatNaira(amount) : "…"}</p>
          </div>
        </div>
        {hydrated && product.id === "bundle" && amount < product.priceNgn && (
          <p className="mt-2 text-xs text-muted">Includes credit for reports you already own on this device.</p>
        )}
      </div>

      {hydrated && owned ? (
        <div className="px-4 sm:px-6">
          <Alert variant="success">
            <div>
              <p className="font-medium">You already own this.</p>
              <p className="mt-1">There&apos;s nothing to pay. Open your reports to view or rebuild it for free.</p>
              <Button asChild size="sm" className="mt-3">
                <Link href="/reports">Go to my reports</Link>
              </Button>
            </div>
          </Alert>
        </div>
      ) : (
        <>
          <h2 className="bg-surface px-4 py-4 text-lg font-semibold text-navy-950 sm:px-6">How would you like to pay?</h2>

          {methods === null ? (
            <div className="space-y-px" aria-busy="true" aria-label="Loading payment options">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-[68px] animate-pulse border-b bg-white" />
              ))}
            </div>
          ) : loadError ? (
            <div className="px-4 py-5 sm:px-6">
              <Alert variant="danger">
                <div>
                  <p>{loadError}</p>
                  <Button size="sm" variant="outline" className="mt-3" onClick={load}>
                    Try again
                  </Button>
                </div>
              </Alert>
            </div>
          ) : !configured || methods.length === 0 ? (
            <div className="px-4 py-5 sm:px-6">
              <Alert variant="warn">
                <p>Online payment isn&apos;t available right now. Please try again later. All free planning tools still work.</p>
              </Alert>
            </div>
          ) : (
            <div role="radiogroup" aria-label="Payment method">
              {methods.map((m) => {
                const on = selected === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => {
                      setSelected(m.id);
                      setMsg(null);
                    }}
                    disabled={busy}
                    className={cn(
                      "flex min-h-[68px] w-full items-center gap-4 border-b px-4 py-3 text-left transition-colors sm:px-6",
                      on ? "bg-brand-50" : "bg-white hover:bg-surface",
                    )}
                  >
                    <span className="grid w-8 shrink-0 place-items-center">
                      <MethodIcon id={m.id} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[17px] text-navy-950">{m.label}</span>
                      <span className="block text-xs text-muted">{m.hint}</span>
                    </span>
                    <span
                      className={cn(
                        "grid size-6 shrink-0 place-items-center rounded-full border-2",
                        on ? "border-brand-600 bg-brand-600 text-white" : "border-navy-950/70",
                      )}
                      aria-hidden
                    >
                      {on && <Check className="size-3.5" strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="space-y-4 px-4 pt-6 sm:px-6">
            <div className="space-y-1.5">
              <Label htmlFor="pay-email">Email for your receipt</Label>
              <Input id="pay-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              <p className="text-xs text-muted">Paystack sends your receipt here. Keep it: the payment reference on it restores your purchase on another device.</p>
            </div>

            {chosen?.mayBePending && (
              <p className="rounded-xl bg-info-50 px-3 py-2 text-xs text-info-700">
                {chosen.label} payments can take a few minutes to confirm. Your report unlocks only after Paystack confirms the money arrived — you can check the status from your dashboard.
              </p>
            )}

            {msg && (
              <Alert variant={msg.kind} role="status">
                <div className="space-y-2">
                  <p>{msg.text}</p>
                  {msg.needsReference && (
                    <div className="flex flex-wrap gap-2">
                      <Button asChild size="sm" variant="outline">
                        <Link href="/settings">Restore my purchase</Link>
                      </Button>
                      {msg.creditAvailable && (
                        <Button size="sm" variant="ghost" onClick={() => pay(true)} disabled={busy}>
                          Pay the full price instead
                        </Button>
                      )}
                    </div>
                  )}
                  {msg.kind === "success" && (
                    <Button asChild size="sm">
                      <Link href="/reports">Go to my reports</Link>
                    </Button>
                  )}
                </div>
              </Alert>
            )}

            <Button size="lg" variant="brand" className="h-14 w-full text-base" onClick={() => pay(false)} disabled={!selected || busy || !hydrated}>
              {busy ? (
                <>
                  <Loader2 className="animate-spin" /> Taking you to Paystack…
                </>
              ) : (
                <>
                  <Lock /> Make Payment{selected && hydrated ? ` · ${formatNaira(amount)}` : ""}
                </>
              )}
            </Button>
            {!selected && methods && methods.length > 0 && <p className="text-center text-xs text-muted">Choose a payment method to continue.</p>}

            <p className="flex items-start justify-center gap-1.5 text-center text-xs text-muted">
              <ShieldCheck className="mt-px size-3.5 shrink-0" /> You&apos;ll finish on Paystack&apos;s secure page. We confirm every payment with Paystack before anything unlocks, and we never see your card or bank details.
            </p>
            <p className="text-center text-xs text-muted">
              Your plan answers (not your name) are saved with the payment so you can restore the report on another device.{" "}
              <Link href="/privacy" className="underline">
                Privacy
              </Link>
            </p>
          </div>
        </>
      )}
    </div>
  );
}
