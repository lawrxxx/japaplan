"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowLeftRight, Check, CheckCircle2, Clock, CreditCard, Hash, Landmark, Loader2, Lock, Phone, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { CopyButton } from "@/components/site/copy-button";
import { isProductId, priceFor, products } from "@/data/products";
import type { PaymentMethodId } from "@/data/payment-methods";
import { dismissPending, fetchPaymentMethods, generateReport, startCheckout, useEntitlements, verifyPayment, type MethodsInfo } from "@/lib/payments-client";
import { useAppState, useHydrated } from "@/lib/storage/local-store";
import type { PendingPayment } from "@/lib/types";
import { cn, formatNaira } from "@/lib/utils";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const POLL_MS = 10_000;
const POLL_LIMIT = 90; // ~15 minutes of automatic checks; the buyer can keep checking by hand

function MethodIcon({ id }: { id: PaymentMethodId }) {
  const cls = "size-6 text-brand-700";
  switch (id) {
    case "bank_transfer":
      return <ArrowLeftRight className={cls} />;
    case "card":
      return <CreditCard className={cls} />;
    case "ussd":
      return <Hash className={cls} />;
    case "bank":
      return <Landmark className={cls} />;
    default:
      // Neutral letter mark: we don't reproduce third-party logos.
      return (
        <span className="grid size-7 place-items-center rounded-full bg-navy-950 text-xs font-semibold text-white" aria-hidden>
          O
        </span>
      );
  }
}

function useCountdown(iso?: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!iso) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [iso]);
  if (!iso) return null;
  const end = Date.parse(iso);
  if (!Number.isFinite(end)) return null;
  const ms = end - now;
  if (ms <= 0) return { expired: true, label: "Expired" };
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return { expired: false, label: `${m}:${String(s).padStart(2, "0")}` };
}

/**
 * Waiting screen for an in-app bank transfer or USSD payment. It checks the payment with our server
 * (which asks Paystack) every few seconds; nothing unlocks until Paystack reports success.
 */
function PaymentInProgress({ pending, onRestart }: { pending: PendingPayment; onRestart: () => void }) {
  const router = useRouter();
  const [state, setState] = useState<"waiting" | "checking" | "success" | "failed">("waiting");
  const [note, setNote] = useState("");
  const [genMsg, setGenMsg] = useState("");
  const polls = useRef(0);
  const countdown = useCountdown(pending.transfer?.expiresAt);
  const amount = pending.amountNgn ?? 0;

  const check = useCallback(
    async (manual: boolean) => {
      if (manual) setState("checking");
      const r = await verifyPayment(pending.reference);
      if (r.status === "success") {
        setState("success");
        return;
      }
      if (r.status === "failed" || r.status === "mismatch") {
        setState("failed");
        setNote(r.message);
        return;
      }
      setState("waiting");
      if (manual) setNote(r.status === "abandoned" ? "We haven't received this payment yet." : r.message);
    },
    [pending.reference],
  );

  useEffect(() => {
    if (state === "success" || state === "failed") return;
    const t = setInterval(() => {
      if (document.visibilityState !== "visible" || polls.current >= POLL_LIMIT) return;
      polls.current += 1;
      void check(false);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [check, state]);

  const openReport = async () => {
    setGenMsg("Generating your report…");
    const r = await generateReport();
    if (r.ok) router.push(`/reports/${r.report.id}`);
    else setGenMsg(r.message);
  };

  if (state === "success") {
    return (
      <div className="space-y-4 px-4 py-8 text-center sm:px-6" role="status">
        <CheckCircle2 className="mx-auto size-12 text-brand-600" />
        <h2 className="text-xl font-semibold">Payment confirmed</h2>
        <p className="text-sm text-muted">
          {products[pending.productId].name} is unlocked. Your payment reference is <span className="font-mono text-navy-900">{pending.reference}</span> — keep it to restore on another device.
        </p>
        <Button size="lg" className="w-full" onClick={openReport}>
          Open my report
        </Button>
        {genMsg && <p className="text-sm text-muted">{genMsg}</p>}
      </div>
    );
  }

  const expired = countdown?.expired;
  return (
    <div className="space-y-4 px-4 py-5 sm:px-6">
      {pending.transfer ? (
        <>
          <div>
            <h2 className="text-lg font-semibold text-navy-950">Transfer {formatNaira(amount)}</h2>
            <p className="text-sm text-muted">Send exactly this amount from any bank app to the account below.</p>
          </div>
          <dl className={cn("divide-y rounded-2xl border bg-white", expired && "opacity-60")}>
            <div className="flex items-center justify-between gap-3 p-4">
              <div>
                <dt className="text-xs text-muted">Amount</dt>
                <dd className="text-xl font-semibold tabular-nums">{formatNaira(amount)}</dd>
              </div>
              <CopyButton text={String(amount)} />
            </div>
            <div className="flex items-center justify-between gap-3 p-4">
              <div>
                <dt className="text-xs text-muted">Account number</dt>
                <dd className="font-mono text-2xl font-semibold tracking-wider">{pending.transfer.accountNumber}</dd>
              </div>
              <CopyButton text={pending.transfer.accountNumber} />
            </div>
            <div className="p-4">
              <dt className="text-xs text-muted">Bank</dt>
              <dd className="font-medium">{pending.transfer.bankName}</dd>
            </div>
            {pending.transfer.accountName && (
              <div className="p-4">
                <dt className="text-xs text-muted">Account name</dt>
                <dd className="font-medium">{pending.transfer.accountName}</dd>
              </div>
            )}
          </dl>
          <Alert variant="info">
            <div className="space-y-1">
              <p>This account number is only for this payment. Don&apos;t save it or use it again.</p>
              {countdown && !expired && <p className="font-medium">Make the transfer within {countdown.label}.</p>}
              {pending.transfer.displayText && <p className="text-xs">{pending.transfer.displayText}</p>}
            </div>
          </Alert>
        </>
      ) : pending.ussd ? (
        <>
          <div>
            <h2 className="text-lg font-semibold text-navy-950">Dial this code to pay {formatNaira(amount)}</h2>
            <p className="text-sm text-muted">Use the phone line registered with your bank, then follow your bank&apos;s menu to approve the payment.</p>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-2xl border bg-white p-4">
            <span className="break-all font-mono text-2xl font-semibold">{pending.ussd.code}</span>
            <CopyButton text={pending.ussd.code} />
          </div>
          <Button asChild variant="outline" className="w-full">
            <a href={`tel:${pending.ussd.code.replace(/#/g, "%23")}`}>
              <Phone /> Dial now
            </a>
          </Button>
          {pending.ussd.displayText && <p className="text-xs text-muted">{pending.ussd.displayText}</p>}
        </>
      ) : null}

      {expired ? (
        <Alert variant="warn">
          <div className="space-y-2">
            <p>This payment window has expired. If you already sent the money, check the status — it can still be confirmed. Otherwise start a new payment.</p>
            <Button size="sm" variant="outline" onClick={onRestart}>
              Start a new payment
            </Button>
          </div>
        </Alert>
      ) : null}

      {state === "failed" ? (
        <Alert variant="danger">
          <div className="space-y-2">
            <p>{note}</p>
            <Button size="sm" variant="outline" onClick={onRestart}>
              Try again
            </Button>
          </div>
        </Alert>
      ) : (
        <div className="flex items-start gap-3 rounded-xl bg-surface p-3 text-sm" role="status">
          <Clock className="mt-0.5 size-4 shrink-0 text-warn-700" />
          <p>
            <span className="font-medium">Waiting for your payment.</span> We check with Paystack automatically. Your report unlocks as soon as the payment is confirmed — this can take a few minutes.
          </p>
        </div>
      )}
      {note && state !== "failed" && <p className="text-sm text-muted">{note}</p>}

      <Button size="lg" variant="brand" className="h-14 w-full text-base" onClick={() => check(true)} disabled={state === "checking"}>
        {state === "checking" ? <Loader2 className="animate-spin" /> : null} I&apos;ve paid — check status
      </Button>
      <div className="flex flex-col gap-2 text-center text-sm">
        <Link href="/dashboard" className="text-brand-700 hover:underline">
          Leave and check later from my dashboard
        </Link>
        <button type="button" className="text-muted hover:text-navy-950" onClick={onRestart}>
          Use a different payment method
        </button>
      </div>
      <p className="text-center text-xs text-muted">
        Reference <span className="font-mono">{pending.reference}</span>
      </p>
    </div>
  );
}

type Msg = { kind: "danger" | "warn" | "success"; text: string; needsReference?: boolean; creditAvailable?: boolean; retry?: boolean };

/** What the buyer sees when checkout is off. Honest, no jargon, and never a dead end. */
const UNAVAILABLE_TEXT: Record<string, string> = {
  missing: "Online payment is switched off because of a setup problem on our side — not anything you did.",
  public_key: "Online payment is switched off because of a setup problem on our side — not anything you did.",
  invalid_format: "Online payment is switched off because of a setup problem on our side — not anything you did.",
  rejected: "Our payment provider didn't accept our account details just now, so online payment is paused. This is on our side, not yours.",
  no_methods: "No payment methods are switched on for this site right now.",
};

export function CheckoutView() {
  const hydrated = useHydrated();
  const router = useRouter();
  const params = useSearchParams();
  const productParam = params.get("product") ?? "";
  const ent = useEntitlements();
  const savedEmail = useAppState((s) => s.preferences.email);
  const pendingList = useAppState((s) => s.pending);

  const [info, setInfo] = useState<MethodsInfo | null>(null);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState<PaymentMethodId | "">("");
  const [ussdType, setUssdType] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [msg, setMsg] = useState<Msg | null>(null);
  const [active, setActive] = useState<PendingPayment | null>(null);

  const load = async () => {
    setLoadError("");
    setInfo(null);
    const r = await fetchPaymentMethods();
    if (!r.ok) {
      setLoadError(r.message);
      setInfo({ configured: true, methods: [], inApp: { transfer: false, ussdBanks: [] } });
      return;
    }
    setInfo(r);
    // Bank transfer is the default choice when it's available.
    setSelected((cur) => cur || (r.methods.find((m) => m.id === "bank_transfer") ?? r.methods[0])?.id || "");
  };

  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (hydrated) setEmail((e) => e || savedEmail);
  }, [hydrated, savedEmail]);

  // Resume an unfinished in-app transfer/USSD payment for this product instead of starting a second one.
  useEffect(() => {
    if (!hydrated || active) return;
    const resume = pendingList.find(
      (p) => p.productId === productParam && (p.transfer || p.ussd) && Date.now() - Date.parse(p.createdAt) < 24 * 3600 * 1000,
    );
    if (resume) setActive(resume);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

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
  const methods = info?.methods ?? null;
  const chosen = methods?.find((m) => m.id === selected);
  const ussdInApp = selected === "ussd" && (info?.inApp.ussdBanks.length ?? 0) > 0;
  const transferInApp = selected === "bank_transfer" && !!info?.inApp.transfer;
  const emailValid = EMAIL_RE.test(email.trim());
  const canPay = !!chosen && (!ussdInApp || !!ussdType) && emailValid && hydrated && !busy;

  const back = () => (window.history.length > 1 ? router.back() : router.push("/pricing"));

  const restart = () => {
    if (active) dismissPending(active.reference);
    setActive(null);
    setMsg(null);
  };

  const pay = async (acceptFullPrice = false) => {
    if (!chosen || inFlight.current) return; // one initialization at a time, however fast the taps
    const e = email.trim().toLowerCase();
    if (!EMAIL_RE.test(e)) {
      setEmailTouched(true);
      setMsg({ kind: "danger", text: "Enter a valid email address for your receipt." });
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setMsg(null);
    const r = await startCheckout(product.id, e, {
      acceptFullPrice,
      method: chosen.id,
      inApp: transferInApp || ussdInApp,
      ussdType: ussdInApp ? ussdType : undefined,
    });
    if (r.kind === "redirect") return; // keep the processing state while the browser goes to Paystack
    inFlight.current = false;
    setBusy(false);
    if (r.kind === "transfer" || r.kind === "ussd") {
      setActive(r.pending);
      window.scrollTo({ top: 0 });
    }
    else if (r.kind === "already-owned") setMsg({ kind: "success", text: r.message });
    else if (r.kind === "needs-reference") setMsg({ kind: "warn", text: r.message, needsReference: true, creditAvailable: r.creditAvailable });
    else {
      setMsg({ kind: "danger", text: r.message, retry: r.retryable !== false });
      // The server may have found a configuration problem: refresh the methods so the page reflects it.
      if (r.code === "not_configured") void load();
    }
  };

  return (
    <div className="mx-auto max-w-xl pb-10">
      <div className="flex items-center gap-3 border-b px-4 py-4 sm:px-6">
        <button type="button" onClick={active ? restart : back} aria-label="Go back" className="rounded-lg p-1.5 hover:bg-surface">
          <ArrowLeft className="size-5" />
        </button>
        <h1 className="text-xl font-semibold tracking-tight">Pay Online</h1>
      </div>

      <div className="px-4 pt-5 sm:px-6">
        <div className="flex items-start justify-between gap-4 rounded-2xl border bg-white p-4">
          <div>
            <p className="font-medium text-navy-950">{product.name}</p>
            <p className="mt-0.5 text-xs text-muted">One-time payment · no subscription</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted">Total</p>
            <p className="text-xl font-semibold tabular-nums">{hydrated ? formatNaira(active?.amountNgn ?? amount) : "…"}</p>
          </div>
        </div>
        {hydrated && !active && product.id === "bundle" && amount < product.priceNgn && (
          <p className="mt-2 text-xs text-muted">Includes credit for reports you already own on this device.</p>
        )}
      </div>

      {active ? (
        <PaymentInProgress key={active.reference} pending={active} onRestart={restart} />
      ) : hydrated && owned ? (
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
              {[0, 1, 2, 3].map((i) => (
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
                    {UNAVAILABLE_TEXT[info?.reason ?? ""] ?? "Online payment isn't available right now."} Nothing has been charged. All free planning tools still work, and you can check again at any time.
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
            {ussdInApp && (
              <div className="space-y-1.5">
                <Label htmlFor="ussd-bank">Your bank</Label>
                <NativeSelect id="ussd-bank" value={ussdType} onChange={(e) => setUssdType(e.target.value)}>
                  <option value="">Choose your bank…</option>
                  {info!.inApp.ussdBanks.map((b) => (
                    <option key={b.type} value={b.type}>
                      {b.name}
                    </option>
                  ))}
                </NativeSelect>
                <p className="text-xs text-muted">We&apos;ll show your bank&apos;s USSD code to dial. Your bank isn&apos;t listed? Choose Bank Transfer or Card.</p>
              </div>
            )}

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
                  {email.trim() ? "That email address doesn't look right. Check it for typos." : "Enter your email address so Paystack can send your receipt."}
                </p>
              )}
              <p id="pay-email-help" className="text-xs text-muted">Paystack sends your receipt here. Keep it: the payment reference on it restores your purchase on another device.</p>
            </div>

            {selected === "bank_transfer" && (
              <p className="rounded-xl bg-info-50 px-3 py-2 text-xs text-info-700">
                {transferInApp
                  ? "You'll get a one-time account number here. Send the exact amount from any bank app and we'll confirm it automatically."
                  : "Paystack will show you a one-time account number. Send the exact amount from any bank app."}{" "}
                Not the same as <span className="font-medium">Bank</span>, which logs in to your bank to approve the payment.
              </p>
            )}
            {selected === "bank" && (
              <p className="rounded-xl bg-info-50 px-3 py-2 text-xs text-info-700">
                Paystack will ask you to choose your bank and approve the payment there. Not the same as <span className="font-medium">Bank Transfer</span>, where you send money to an account number.
              </p>
            )}
            {selected === "ussd" && !ussdInApp && (
              <p className="rounded-xl bg-info-50 px-3 py-2 text-xs text-info-700">Paystack will show your bank&apos;s USSD code. Dial it on your phone and follow your bank&apos;s menu.</p>
            )}
            {selected === "card" && (
              <p className="rounded-xl bg-info-50 px-3 py-2 text-xs text-info-700">Your bank may send you an OTP to approve the payment on Paystack&apos;s secure page.</p>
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
                  {msg.retry && (
                    <Button size="sm" variant="outline" onClick={() => pay(false)} disabled={!canPay}>
                      Try again
                    </Button>
                  )}
                  {msg.kind === "success" && (
                    <Button asChild size="sm">
                      <Link href="/reports">Go to my reports</Link>
                    </Button>
                  )}
                </div>
              </Alert>
            )}

            <Button size="lg" variant="brand" className="h-14 w-full text-base" onClick={() => pay(false)} disabled={!canPay}>
              {busy ? (
                <>
                  <Loader2 className="animate-spin" /> {transferInApp || ussdInApp ? "Getting your payment details…" : "Taking you to Paystack…"}
                </>
              ) : (
                <>
                  <Lock /> Make Payment{chosen && hydrated ? ` · ${formatNaira(amount)}` : ""}
                </>
              )}
            </Button>
            {!chosen && methods && methods.length > 0 && <p className="text-center text-xs text-muted">Choose a payment method to continue.</p>}
            {ussdInApp && !ussdType && <p className="text-center text-xs text-muted">Choose your bank to continue.</p>}
            {chosen && (!ussdInApp || ussdType) && !emailValid && <p className="text-center text-xs text-muted">Enter your email address to continue.</p>}
            {info?.mode === "test" && methods && methods.length > 0 && (
              <p className="rounded-xl bg-warn-50 px-3 py-2 text-center text-xs text-warn-700">Test mode: this site is using Paystack test keys, so no real money will move.</p>
            )}

            <p className="flex items-start justify-center gap-1.5 text-center text-xs text-muted">
              <ShieldCheck className="mt-px size-3.5 shrink-0" /> Payments are processed by Paystack. We confirm every payment with Paystack before anything unlocks, and we never see your card or bank login.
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
