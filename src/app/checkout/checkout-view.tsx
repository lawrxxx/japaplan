"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowLeftRight, Check, CreditCard, Loader2, Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { isProductId, priceFor, products } from "@/data/products";
import { processingFee, type PaymentMethodId } from "@/data/payment-methods";
import { fetchPaymentMethods, resumablePayment, startCheckout, useEntitlements, verifyPayment, type MethodsInfo } from "@/lib/payments-client";
import { useAppState, useHydrated } from "@/lib/storage/local-store";
import { cn, formatNairaExact } from "@/lib/utils";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function MethodIcon({ id }: { id: PaymentMethodId }) {
  const cls = "size-6 text-brand-700";
  return id === "bank_transfer" ? <ArrowLeftRight className={cls} /> : <CreditCard className={cls} />;
}

type Msg = { kind: "danger" | "warn" | "success" | "info"; text: string; retry?: boolean; owned?: boolean };

/** What the buyer sees when checkout is off. Honest, no jargon, and never a dead end. */
const SETUP_PROBLEM = "Online payment is switched off because of a setup problem on our side — not anything you did.";
const UNAVAILABLE_TEXT: Record<string, string> = {
  rejected: "Our payment provider didn't accept our account details just now, so online payment is paused. This is on our side, not yours.",
  account_not_activated: "Our payment account is still being approved, so online payment isn't open yet.",
  no_methods: "No payment methods are switched on for this site right now.",
  unreachable: "We couldn't reach our payment provider just now.",
};

export function CheckoutView() {
  const hydrated = useHydrated();
  const router = useRouter();
  const params = useSearchParams();
  const productParam = params.get("product") ?? "";
  const cameBackCancelled = params.get("cancelled") === "1";
  const ent = useEntitlements();
  const savedEmail = useAppState((s) => s.preferences.email);
  const pendingList = useAppState((s) => s.pending);

  const [info, setInfo] = useState<MethodsInfo | null>(null);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState<PaymentMethodId | "">("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [msg, setMsg] = useState<Msg | null>(null);

  const load = async () => {
    setLoadError("");
    setInfo(null);
    const r = await fetchPaymentMethods();
    if (!r.ok) {
      setLoadError(r.message);
      setInfo({ configured: true, methods: [] });
      return;
    }
    setInfo(r);
    // Bank transfer is the default choice when it's available.
    setSelected((cur) => (cur && r.methods.some((m) => m.id === cur) ? cur : (r.methods.find((m) => m.id === "bank_transfer") ?? r.methods[0])?.id || ""));
  };

  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (hydrated) setEmail((e) => e || savedEmail);
  }, [hydrated, savedEmail]);

  // Back from Bachs without finishing: check the latest checkout once (a transfer may already be on its way).
  const checkedReturn = useRef(false);
  useEffect(() => {
    if (!hydrated || !cameBackCancelled || checkedReturn.current) return;
    checkedReturn.current = true;
    const latest = [...pendingList].reverse().find((p) => p.productId === productParam);
    // Show the method they were paying with, so "Continue payment" reopens the same checkout.
    if (latest?.method === "bank_transfer" || latest?.method === "card") setSelected(latest.method);
    if (!latest) {
      setMsg({ kind: "info", text: "Payment not completed. Nothing was charged, and you can try again whenever you're ready." });
      return;
    }
    void verifyPayment(latest.reference).then((r) => {
      if (r.status === "success") setMsg({ kind: "success", text: "Good news — that payment did go through, and your purchase is unlocked.", owned: true });
      else setMsg({ kind: "info", text: "Payment not completed. Nothing was charged. You can pay now, or continue where you left off." });
    });
  }, [hydrated, cameBackCancelled, pendingList, productParam]);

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
  const price = priceFor(product.id, ent.grants);
  const methods = info?.methods ?? null;
  const chosen = methods?.find((m) => m.id === selected);
  const fee = chosen ? processingFee(chosen.id, price) : 0;
  const total = Math.round((price + fee) * 100) / 100;
  const resume = hydrated && chosen ? resumablePayment(product.id, chosen.id) : undefined;
  const emailValid = EMAIL_RE.test(email.trim());
  const canPay = !!chosen && emailValid && hydrated && !busy;

  const back = () => (window.history.length > 1 ? router.back() : router.push("/pricing"));

  const pay = async () => {
    if (!chosen || inFlight.current) return; // one checkout at a time, however fast the taps
    const e = email.trim().toLowerCase();
    if (!EMAIL_RE.test(e)) {
      setEmailTouched(true);
      setMsg({ kind: "danger", text: "Enter a valid email address for your receipt." });
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setMsg(null);
    const r = await startCheckout(product.id, e, { method: chosen.id, expectedTotalNgn: total });
    if (r.kind === "redirect") return; // keep the processing state while the browser goes to Bachs
    inFlight.current = false;
    setBusy(false);
    if (r.kind === "already-owned") setMsg({ kind: "success", text: r.message, owned: true });
    else if (r.kind === "total-changed") {
      await ent.refresh();
      setMsg({ kind: "warn", text: r.message });
    } else {
      setMsg({ kind: "danger", text: r.message, retry: r.retryable !== false });
      // The server may have found a configuration problem: refresh the methods so the page reflects it.
      if (r.code === "not_configured") void load();
    }
  };

  return (
    <div className="mx-auto max-w-xl pb-10">
      <div className="flex items-center gap-3 border-b px-4 py-4 sm:px-6">
        <button type="button" onClick={back} aria-label="Go back" className="rounded-lg p-1.5 hover:bg-surface">
          <ArrowLeft className="size-5" />
        </button>
        <h1 className="text-xl font-semibold tracking-tight">Pay Online</h1>
      </div>

      <div className="px-4 pt-5 sm:px-6">
        <div className="rounded-2xl border bg-white p-4">
          <p className="font-medium text-navy-950">{product.name}</p>
          <p className="mt-0.5 text-xs text-muted">One-time payment · no subscription</p>
          <dl className="mt-3 space-y-1.5 border-t pt-3 text-sm" aria-label="Order summary">
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Price</dt>
              <dd className="tabular-nums" data-testid="price">{hydrated ? formatNairaExact(price) : "…"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Processing fee{chosen ? ` (${chosen.label.toLowerCase()})` : ""}</dt>
              <dd className="tabular-nums" data-testid="fee">{hydrated && chosen ? formatNairaExact(fee) : "—"}</dd>
            </div>
            <div className="flex justify-between gap-4 border-t pt-2 text-base font-semibold">
              <dt>Total to pay</dt>
              <dd className="tabular-nums" data-testid="total">{hydrated && chosen ? formatNairaExact(total) : "—"}</dd>
            </div>
          </dl>
        </div>
        {hydrated && product.id === "bundle" && price < product.priceNgn && (
          <p className="mt-2 text-xs text-muted">Includes credit for reports you already own on this device.</p>
        )}
      </div>

      {hydrated && owned ? (
        <div className="px-4 pt-5 sm:px-6">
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
          <div className="mt-5 bg-surface px-4 py-4 sm:px-6">
            <h2 className="text-lg font-semibold text-navy-950">How would you like to pay?</h2>
            <p className="text-sm text-muted">Choose the payment method that works best for you.</p>
          </div>

          {methods === null ? (
            <div aria-busy="true" aria-label="Loading payment options">
              {[0, 1].map((i) => (
                <div key={i} className="h-[76px] animate-pulse border-b bg-white" />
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
          ) : !info?.configured || methods.length === 0 ? (
            <div className="px-4 py-5 sm:px-6">
              <Alert variant="warn" role="status" data-unavailable-reason={info?.reason ?? "unknown"}>
                <div>
                  <p className="font-medium">Online payment is temporarily unavailable</p>
                  <p className="mt-1">
                    {UNAVAILABLE_TEXT[info?.reason ?? ""] ?? SETUP_PROBLEM} Nothing has been charged. All free planning tools still work, and you can check again at any time.
                  </p>
                  <Button size="sm" variant="outline" className="mt-3" onClick={load}>
                    Check again
                  </Button>
                </div>
              </Alert>
            </div>
          ) : (
            <div role="radiogroup" aria-label="Payment method">
              {methods.map((m, i) => {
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
                      "flex min-h-[76px] w-full items-center gap-4 border-b px-4 py-3 text-left transition-colors sm:px-6",
                      on ? "bg-brand-50 shadow-[inset_3px_0_0_var(--color-brand-600)]" : "bg-white hover:bg-surface",
                    )}
                  >
                    <span className="grid w-8 shrink-0 place-items-center">
                      <MethodIcon id={m.id} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span data-method-label className="text-[17px] text-navy-950">{m.label}</span>
                        {i === 0 && m.id === "bank_transfer" && <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-medium text-brand-800">Most popular</span>}
                      </span>
                      <span className="block text-xs leading-snug text-muted">{m.hint}</span>
                      <span className="block text-xs leading-snug text-muted">
                        Fee {hydrated ? formatNairaExact(processingFee(m.id, price)) : "…"} ({m.fee.label})
                      </span>
                    </span>
                    <span
                      className={cn("grid size-6 shrink-0 place-items-center rounded-full border-2", on ? "border-brand-600 bg-brand-600 text-white" : "border-navy-950/70")}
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
              <Input
                id="pay-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => setEmailTouched(true)}
                aria-invalid={emailTouched && !emailValid}
                aria-describedby="pay-email-help"
                placeholder="you@example.com"
              />
              {emailTouched && !emailValid && (
                <p className="text-xs text-danger-600" role="alert">
                  {email.trim() ? "That email address doesn't look right. Check it for typos." : "Enter your email address for your receipt."}
                </p>
              )}
              <p id="pay-email-help" className="text-xs text-muted">We use it only for your payment receipt. After paying you get a payment ID — keep it to open your report on another device.</p>
            </div>

            {selected === "bank_transfer" && (
              <p className="rounded-xl bg-info-50 px-3 py-2 text-xs text-info-700">
                You&apos;ll see a one-time account number on the next page. Send exactly {hydrated ? formatNairaExact(total) : "the total"} from any bank app. It usually confirms within a few minutes.
              </p>
            )}
            {selected === "card" && <p className="rounded-xl bg-info-50 px-3 py-2 text-xs text-info-700">Your bank may send you a code (OTP) to approve the payment on the secure payment page.</p>}

            {chosen && (
              <p className="text-xs text-muted">
                You pay the processing fee, shown above, so the report price stays the same. It&apos;s worked out from our payment provider&apos;s published rate for {chosen.label.toLowerCase()} ({chosen.fee.label}). The secure payment page shows the final total again before you confirm.
              </p>
            )}

            {msg && (
              <Alert variant={msg.kind === "info" ? "info" : msg.kind} role="status">
                <div className="space-y-2">
                  <p>{msg.text}</p>
                  {msg.retry && (
                    <Button size="sm" variant="outline" onClick={pay} disabled={!canPay}>
                      Try again
                    </Button>
                  )}
                  {msg.owned && (
                    <Button asChild size="sm">
                      <Link href="/reports">Go to my reports</Link>
                    </Button>
                  )}
                </div>
              </Alert>
            )}

            <Button size="lg" variant="brand" className="h-14 w-full text-base" onClick={pay} disabled={!canPay}>
              {busy ? (
                <>
                  <Loader2 className="animate-spin" /> Taking you to the secure payment page…
                </>
              ) : (
                <>
                  <Lock /> {resume ? "Continue payment" : "Make Payment"}
                  {chosen && hydrated ? ` · ${formatNairaExact(total)}` : ""}
                </>
              )}
            </Button>
            {resume && !busy && <p className="text-center text-xs text-muted">You started this payment earlier. We&apos;ll take you back to the same payment page, so you won&apos;t be charged twice.</p>}
            {!chosen && methods && methods.length > 0 && <p className="text-center text-xs text-muted">Choose a payment method to continue.</p>}
            {chosen && !emailValid && <p className="text-center text-xs text-muted">Enter your email address to continue.</p>}
            {info?.mode === "sandbox" && methods && methods.length > 0 && (
              <p className="rounded-xl bg-warn-50 px-3 py-2 text-center text-xs text-warn-700">Test mode: this site is using sandbox keys, so no real money will move.</p>
            )}

            <p className="flex items-start justify-center gap-1.5 text-center text-xs text-muted">
              <ShieldCheck className="mt-px size-3.5 shrink-0" /> Payments are processed securely by Bachs. We confirm every payment with Bachs before anything unlocks, and we never see your card or bank login.
            </p>
            <p className="text-center text-xs text-muted">
              Your plan answers (not your name) are saved with the payment so you can restore the report on another device.{" "}
              <Link href="/privacy" className="underline">
                Privacy
              </Link>
            </p>
            <p className="text-center text-sm">
              <Link href="/dashboard" className="text-brand-700 hover:underline">
                Back to dashboard
              </Link>
            </p>
          </div>
        </>
      )}
    </div>
  );
}
