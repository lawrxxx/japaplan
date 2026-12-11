"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowLeftRight,
  Building2,
  Check,
  Clock,
  Coins,
  CreditCard,
  ExternalLink,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { CryptoCheckoutPanel } from "@/components/checkout/crypto-checkout-panel";
import { FULL_REPORT_PRODUCT_ID, INDIVIDUAL_PRODUCTS, isPurchasableProductId, priceFor, products } from "@/data/products";
import {
  PAYMENT_PROVIDERS,
  calculateFee,
  calculateProviderFee,
  type PaymentMethodId,
  type PaymentProvider,
} from "@/data/payment-methods";
import {
  dismissPending,
  fetchPaymentMethods,
  isPendingResumable,
  startCheckout,
  useEntitlements,
  verifyPayment,
  type AvailableProvider,
  type MethodsInfo,
} from "@/lib/payments-client";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";
import { cn, formatNairaExact } from "@/lib/utils";
import type { ProductId } from "@/lib/types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type CheckoutChoice = PaymentProvider | "crypto";

function MethodIcon({ id }: { id: PaymentMethodId }) {
  const cls = "size-6 text-brand-700";
  return id === "bank_transfer" ? <ArrowLeftRight className={cls} /> : <CreditCard className={cls} />;
}

function ProviderIcon({ id }: { id: CheckoutChoice }) {
  const cls = "size-5 text-brand-700";
  if (id === "crypto") return <Coins className={cls} />;
  return id === "paystack" ? <CreditCard className={cls} /> : <Building2 className={cls} />;
}

type Msg = {
  kind: "danger" | "warn" | "info" | "success";
  text: string;
  retry?: boolean;
  switchTo?: CheckoutChoice;
};

/** Honest messages when checkout is switched off. Never reveals secrets. */
const UNAVAILABLE_TEXT: Record<string, string> = {
  missing: "Online payment is switched off because of a setup problem on our side, not anything you did.",
  invalid_format: "Online payment is switched off because of a setup problem on our side, not anything you did.",
  sandbox_in_production: "Online payment is switched off because of a setup problem on our side, not anything you did.",
  test_in_production: "Online payment is switched off because of a setup problem on our side, not anything you did.",
  invalid_base_url: "Online payment is switched off because of a setup problem on our side, not anything you did.",
  mode_mismatch: "Online payment is switched off because of a setup problem on our side, not anything you did.",
  rejected: "Our payment provider did not accept our account details just now, so online payment is paused. This is on our side, not yours.",
  no_methods: "No payment methods are switched on for this site right now.",
  outage: "Our payment providers are experiencing a temporary problem right now.",
  unreachable: "We could not reach our payment providers right now.",
};

export function CheckoutView() {
  const hydrated = useHydrated();
  const router = useRouter();
  const params = useSearchParams();
  const rawProductParam = params.get("product") ?? FULL_REPORT_PRODUCT_ID;
  const reportTokenParam = params.get("report") ?? "";
  const providerParamRaw = params.get("provider");
  const requestedProvider: CheckoutChoice | null =
    providerParamRaw === "paystack" || providerParamRaw === "bachs" || providerParamRaw === "crypto"
      ? providerParamRaw
      : null;
  const cancelled = params.get("cancelled") === "1";
  const ent = useEntitlements();
  const savedEmail = useAppState((s) => s.preferences.email);
  const savedReportToken = useAppState((s) => s.latestReportToken);
  const hasSavedProfile = useAppState((s) =>
    Boolean(s.profile.updatedAt || s.profile.age != null || s.profile.education || s.profile.occupation || s.selectedPathway),
  );
  const pendingList = useAppState((s) => s.pending);

  const [info, setInfo] = useState<MethodsInfo | null>(null);
  const [loadError, setLoadError] = useState("");
  const [provider, setProvider] = useState<CheckoutChoice | "">("");
  const [selected, setSelected] = useState<PaymentMethodId | "">("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkingPending, setCheckingPending] = useState(false);
  const inFlight = useRef(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [msg, setMsg] = useState<Msg | null>(null);

  const load = async () => {
    setLoadError("");
    setInfo(null);
    const r = await fetchPaymentMethods();
    if (!r.ok) {
      setLoadError(r.message);
      setInfo({ configured: true, methods: [], providers: [] });
      return;
    }
    setInfo(r);
    const providersList = r.providers ?? [];
    const paystackEntry = providersList.find((p) => p.id === "paystack");
    const bachsEntry = providersList.find((p) => p.id === "bachs");
    const cryptoAvailable = Boolean(r.crypto?.available && r.crypto.networks.length > 0);

    const preferredMethod = (r.methods.find((m) => m.id === "bank_transfer") ?? r.methods[0])?.id || "";
    setSelected((cur) => cur || preferredMethod);

    setProvider((cur) => {
      if (cur === "crypto" && cryptoAvailable) return "crypto";
      if (cur && cur !== "crypto") {
        const curAvail = providersList.find((p) => p.id === cur)?.available;
        if (curAvail) return cur;
      }
      if (requestedProvider === "crypto" && cryptoAvailable) return "crypto";
      if (requestedProvider && requestedProvider !== "crypto" && providersList.find((p) => p.id === requestedProvider)?.available) {
        return requestedProvider;
      }
      if (paystackEntry?.available) return "paystack";
      if (bachsEntry?.available || r.methods.length > 0) return "bachs";
      if (cryptoAvailable) return "crypto";
      return "";
    });
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (hydrated) setEmail((e) => e || savedEmail);
  }, [hydrated, savedEmail]);

  useEffect(() => {
    if (hydrated && reportTokenParam && reportTokenParam !== savedReportToken) {
      update((s) => ({ ...s, latestReportToken: reportTokenParam }));
    }
  }, [hydrated, reportTokenParam, savedReportToken]);

  const wasDiscontinuedIndividual = INDIVIDUAL_PRODUCTS.includes(rawProductParam as ProductId);
  const isValidOrMigrated = isPurchasableProductId(rawProductParam) || wasDiscontinuedIndividual || rawProductParam === "";

  if (!isValidOrMigrated) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="font-medium">We could not tell which report you want to buy.</p>
        <Button asChild className="mt-4">
          <Link href="/pricing">See report pricing</Link>
        </Button>
      </div>
    );
  }

  const product = products[FULL_REPORT_PRODUCT_ID];
  const owned = ent.has(product.id);
  const baseAmount = priceFor(product.id, ent.grants);
  const methods = info?.methods ?? null;

  const fiatProviders: AvailableProvider[] =
    info?.providers && info.providers.length > 0
      ? info.providers.filter((p) => p.id === "paystack" || p.id === "bachs")
      : [
          {
            ...PAYMENT_PROVIDERS.paystack,
            available: false,
            mode: null,
            reason: "missing",
            feeNgn: 0,
            feeSummary: "No extra processing fee added",
          },
          {
            ...PAYMENT_PROVIDERS.bachs,
            available: (methods?.length ?? 0) > 0,
            mode: info?.mode ?? null,
            reason: info?.reason ?? null,
            methods: methods ?? [],
          },
        ];

  const cryptoInfo = info?.crypto;
  const cryptoAvailable = Boolean(cryptoInfo?.available && cryptoInfo.networks.length > 0);
  const paystackProvider = fiatProviders.find((p) => p.id === "paystack");
  const bachsProvider = fiatProviders.find((p) => p.id === "bachs");
  const anyProviderAvailable = fiatProviders.some((p) => p.available) || cryptoAvailable;
  const activeProvider: CheckoutChoice | "" =
    provider === "crypto"
      ? cryptoAvailable
        ? "crypto"
        : ""
      : provider && fiatProviders.find((p) => p.id === provider)?.available
        ? provider
        : "";
  const activeProviderObj =
    activeProvider && activeProvider !== "crypto"
      ? fiatProviders.find((p) => p.id === activeProvider)
      : undefined;
  const fallbackProvider: CheckoutChoice | undefined =
    activeProvider === "paystack" && bachsProvider?.available
      ? "bachs"
      : activeProvider === "bachs" && paystackProvider?.available
        ? "paystack"
        : cryptoAvailable && activeProvider !== "crypto"
          ? "crypto"
          : undefined;

  const chosenBachsMethod = methods?.find((m) => m.id === selected);
  const breakdown =
    activeProvider === "paystack"
      ? calculateProviderFee(baseAmount, "paystack")
      : activeProvider === "bachs" && chosenBachsMethod
        ? calculateProviderFee(baseAmount, "bachs", chosenBachsMethod.id)
        : null;

  const emailValid = EMAIL_RE.test(email.trim());
  const canPay =
    !!activeProvider &&
    activeProvider !== "crypto" &&
    (activeProvider === "paystack" || !!chosenBachsMethod) &&
    !!breakdown &&
    emailValid &&
    hydrated &&
    !busy;
  const effectiveReportToken = reportTokenParam || savedReportToken || undefined;

  const resumable = hydrated
    ? pendingList.find((p) => p.productId === product.id && isPendingResumable(p))
    : undefined;

  const back = () => (window.history.length > 1 ? router.back() : router.push("/pricing"));

  const switchProvider = (next: CheckoutChoice) => {
    setProvider(next);
    setMsg(null);
  };

  const checkResumable = async () => {
    if (!resumable) return;
    setCheckingPending(true);
    const r = await verifyPayment(resumable.reference);
    setCheckingPending(false);
    if (r.status === "success") {
      setMsg({ kind: "success", text: `Payment confirmed. ${products[r.receipt.productId].name} is now unlocked.` });
    } else {
      setMsg({ kind: "info", text: r.message });
    }
  };

  const pay = async () => {
    if (!activeProvider || activeProvider === "crypto" || !breakdown || inFlight.current) return;
    if (activeProvider === "bachs" && !chosenBachsMethod) return;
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
      provider: activeProvider,
      method: activeProvider === "bachs" ? chosenBachsMethod?.id : undefined,
      expectedTotalNgn: breakdown.totalNgn,
      reportToken: effectiveReportToken,
    });
    if (r.kind === "redirect") return;
    inFlight.current = false;
    setBusy(false);
    if (r.kind === "already-owned") {
      setMsg({ kind: "success", text: r.message });
    } else if (r.kind === "total-changed") {
      setMsg({ kind: "warn", text: r.message, retry: true });
    } else {
      setMsg({
        kind: "danger",
        text: r.message,
        retry: r.retryable !== false,
        switchTo: fallbackProvider,
      });
      if (r.code === "not_configured") void load();
    }
  };

  const isTestOrSandbox = activeProviderObj?.mode === "test" || activeProviderObj?.mode === "sandbox";

  return (
    <div className="mx-auto max-w-xl pb-10">
      <div className="flex items-center gap-3 border-b px-4 py-4 sm:px-6">
        <button type="button" onClick={back} aria-label="Go back" className="rounded-lg p-1.5 hover:bg-surface">
          <ArrowLeft className="size-5" />
        </button>
        <h1 className="text-xl font-semibold tracking-tight">Checkout</h1>
      </div>

      {wasDiscontinuedIndividual && (
        <div className="px-4 pt-4 sm:px-6">
          <Alert variant="info">
            <p className="text-xs">
              Individual reports are no longer sold separately. Everything is now combined in the Full Migration Report (₦3,000), covering all 5 countries, costs, documents and your step-by-step plan.
            </p>
          </Alert>
        </div>
      )}

      {/* Product & live price breakdown */}
      <div className="px-4 pt-5 sm:px-6">
        <div className="rounded-2xl border bg-white p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-medium text-navy-950">{product.name}</p>
              <p className="mt-0.5 text-xs text-muted">One-time payment · no subscription · NGN</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted">Report price</p>
              <p className="text-lg font-semibold tabular-nums">{hydrated ? formatNairaExact(baseAmount) : "..."}</p>
            </div>
          </div>

          {hydrated && breakdown && activeProvider && (
            <div className="mt-3 border-t pt-3">
              <dl className="space-y-1.5 text-sm">
                <div className="flex items-center justify-between text-muted">
                  <dt>Report price</dt>
                  <dd className="tabular-nums">{formatNairaExact(breakdown.priceNgn)}</dd>
                </div>
                <div className="flex items-center justify-between text-muted">
                  <dt>
                    {activeProvider === "paystack"
                      ? "Processing fee (Paystack)"
                      : `Bachs processing fee (${chosenBachsMethod?.label ?? "Bank Transfer"} · ${chosenBachsMethod?.id === "bank_transfer" ? "1.5%" : "2%"})`}
                  </dt>
                  <dd className="tabular-nums" data-fee-amount>
                    {formatNairaExact(breakdown.feeNgn)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between border-t pt-2 font-semibold text-navy-950">
                  <dt>Total to pay</dt>
                  <dd className="text-xl tabular-nums" data-total-amount>
                    {formatNairaExact(breakdown.totalNgn)}
                  </dd>
                </div>
              </dl>
              <p className="mt-2 text-xs text-muted">
                {activeProvider === "paystack"
                  ? `No extra processing fee is added when you pay with Paystack. You pay ${formatNairaExact(breakdown.totalNgn)} in total.`
                  : chosenBachsMethod?.id === "bank_transfer"
                    ? `Bachs charges a 1.5% processing fee on Nigerian bank transfers (capped at ₦2,000). JapaPlan receives ${formatNairaExact(breakdown.priceNgn)} for your report.`
                    : `Bachs charges a 2% processing fee on Nigerian debit cards. JapaPlan receives ${formatNairaExact(breakdown.priceNgn)} for your report.`}
              </p>
            </div>
          )}
          {hydrated && activeProvider === "crypto" && (
            <div className="mt-3 border-t pt-3">
              <dl className="space-y-1.5 text-sm">
                <div className="flex items-center justify-between text-muted">
                  <dt>Report price (crypto)</dt>
                  <dd className="tabular-nums">$2.50</dd>
                </div>
                <div className="flex items-center justify-between text-muted">
                  <dt>JapaPlan processing fee</dt>
                  <dd className="tabular-nums">$0.00</dd>
                </div>
                <div className="flex items-baseline justify-between border-t pt-2 font-semibold text-navy-950">
                  <dt>Transfer amount</dt>
                  <dd className="text-xl tabular-nums" data-total-amount>
                    about 2.50 USDC / USDT
                  </dd>
                </div>
              </dl>
              <p className="mt-2 text-xs text-muted">
                Your exact amount (for example 2.500137) is shown at the next step so we can match your payment automatically. Standard blockchain network gas fees are paid by your wallet.
              </p>
            </div>
          )}
        </div>

        {hydrated && baseAmount < product.priceNgn && (
          <p className="mt-2 text-xs text-muted">Includes credit for earlier JapaPlan purchases on this device. Use the same email you paid with before.</p>
        )}
      </div>

      {hydrated && owned ? (
        <div className="px-4 pt-5 sm:px-6">
          <Alert variant="success">
            <div>
              <p className="font-medium">You already own the Full Migration Report.</p>
              <p className="mt-1">There is nothing to pay. Open your saved report or rebuild it for free.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {effectiveReportToken && (
                  <Button asChild size="sm">
                    <Link href={`/report/${effectiveReportToken}`}>Open my report</Link>
                  </Button>
                )}
                <Button asChild size="sm" variant={effectiveReportToken ? "outline" : "default"}>
                  <Link href="/reports">Go to my reports</Link>
                </Button>
              </div>
            </div>
          </Alert>
        </div>
      ) : hydrated && !effectiveReportToken && !hasSavedProfile ? (
        <div className="px-4 pt-5 sm:px-6">
          <div className="space-y-4 rounded-2xl border bg-white p-6 shadow-[var(--shadow-card)]" data-testid="checkout-assessment-gate">
            <div className="space-y-1.5">
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-brand-700">Step 1 before payment</p>
              <h2 className="font-display text-xl font-semibold text-navy-950">Create your free migration report first</h2>
              <p className="text-sm leading-relaxed text-muted">
                Your Full Migration Report is built directly from your own assessment answers (countries, age, education, work experience, language score and budget). Complete the quick 3-minute assessment first so you can preview your free report and unlock your full personalised report right after.
              </p>
            </div>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Button asChild size="lg" variant="brand" className="flex-1">
                <Link href="/eligibility">Start my free 3-minute assessment</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/settings">Already paid? Restore access</Link>
              </Button>
            </div>
            <p className="text-xs text-muted">
              No payment is taken until you have generated your report and confirmed checkout. Read our{" "}
              <Link href="/refund-policy" className="underline">
                Refund policy
              </Link>
              ,{" "}
              <Link href="/terms" className="underline">
                Terms
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className="underline">
                Privacy policy
              </Link>
              .
            </p>
          </div>
        </div>
      ) : (
        <>
          {cancelled && !msg && (
            <div className="px-4 pt-4 sm:px-6">
              <Alert variant="info" role="status">
                <p>
                  You returned before completing payment. Nothing unlocks unless payment is confirmed. You can try again below, resume an open payment, or switch payment providers.
                </p>
              </Alert>
            </div>
          )}

          {resumable && (
            <div className="px-4 pt-4 sm:px-6">
              <Alert variant="warn" role="status">
                <div className="space-y-2">
                  <p className="flex items-center gap-1.5 font-medium">
                    <Clock className="size-4 shrink-0" /> You have an unfinished payment for this report
                  </p>
                  <p className="text-xs">
                    Reference <span className="font-mono">{resumable.reference}</span>
                    {resumable.provider ? ` (${resumable.provider === "paystack" ? "Paystack" : "Bachs"})` : ""}
                    {resumable.totalNgn ? ` · ${formatNairaExact(resumable.totalNgn)}` : ""}. If you already paid, wait a few minutes and click Check status instead of starting a second payment.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm">
                      <a href={resumable.checkoutUrl}>
                        Continue payment <ExternalLink className="size-3.5" />
                      </a>
                    </Button>
                    <Button size="sm" variant="outline" onClick={checkResumable} disabled={checkingPending}>
                      {checkingPending && <Loader2 className="animate-spin" />} Check status
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => dismissPending(resumable.reference)}>
                      Start new payment
                    </Button>
                  </div>
                </div>
              </Alert>
            </div>
          )}

          {/* Provider selection section */}
          <div className="mt-5 bg-surface px-4 py-4 sm:px-6">
            <h2 className="text-lg font-semibold text-navy-950">How would you like to pay?</h2>
            <p className="text-sm text-muted">
              Both options unlock the exact same Full Migration Report. You can switch providers at any time before paying.
            </p>
          </div>

          {info === null ? (
            <div aria-busy="true" aria-label="Loading payment options">
              {[0, 1].map((i) => (
                <div key={i} className="h-[80px] animate-pulse border-b bg-white" />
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
          ) : !anyProviderAvailable ? (
            <div className="px-4 py-5 sm:px-6">
              <Alert variant="warn" role="status" data-unavailable-reason={info?.reason ?? "unknown"}>
                <div>
                  <p className="font-medium">Online payment is temporarily unavailable</p>
                  <p className="mt-1">
                    {UNAVAILABLE_TEXT[info?.reason ?? ""] ?? "Online payment is not available right now."} All free planning tools still work, and you can check again at any time.
                  </p>
                  <Button size="sm" variant="outline" className="mt-3" onClick={load}>
                    Check again
                  </Button>
                </div>
              </Alert>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Provider selector: Paystack (recommended), Bachs, and Pay with Crypto when active */}
              <div role="radiogroup" aria-label="Payment provider" className="divide-y border-b bg-white">
                {fiatProviders.map((prov) => {
                  const isSelected = activeProvider === prov.id;
                  const disabled = busy || !prov.available;
                  const provFee =
                    prov.id === "paystack"
                      ? calculateProviderFee(baseAmount, "paystack")
                      : calculateProviderFee(baseAmount, "bachs", chosenBachsMethod?.id ?? "bank_transfer");
                  return (
                    <button
                      key={prov.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={disabled}
                      data-provider-option={prov.id}
                      onClick={() => switchProvider(prov.id)}
                      className={cn(
                        "flex min-h-[82px] w-full items-center gap-4 px-4 py-3.5 text-left transition-colors sm:px-6",
                        isSelected
                          ? "bg-brand-50 shadow-[inset_3px_0_0_var(--color-brand-600)]"
                          : prov.available
                            ? "bg-white hover:bg-surface"
                            : "cursor-not-allowed bg-surface/50 opacity-60",
                      )}
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl border bg-white">
                        <ProviderIcon id={prov.id} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span data-provider-label className="text-[17px] font-medium text-navy-950">
                            {prov.label}
                          </span>
                          {prov.recommended && prov.available && (
                            <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-medium text-brand-800">
                              Recommended
                            </span>
                          )}
                          {!prov.available && (
                            <span className="rounded-full bg-navy-100 px-2 py-0.5 text-[11px] font-medium text-muted">
                              Unavailable right now
                            </span>
                          )}
                          {hydrated && prov.available && (
                            <span className="text-xs font-medium text-muted">
                              {prov.id === "paystack"
                                ? `${formatNairaExact(provFee.totalNgn)} total`
                                : `+${formatNairaExact(provFee.feeNgn)} fee`}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-xs leading-snug text-muted">{prov.description}</span>
                      </span>
                      <span
                        className={cn(
                          "grid size-6 shrink-0 place-items-center rounded-full border-2",
                          isSelected ? "border-brand-600 bg-brand-600 text-white" : "border-navy-950/60",
                        )}
                        aria-hidden
                      >
                        {isSelected && <Check className="size-3.5" strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}

                {cryptoAvailable && cryptoInfo && (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={activeProvider === "crypto"}
                    disabled={busy}
                    data-provider-option="crypto"
                    onClick={() => switchProvider("crypto")}
                    className={cn(
                      "flex min-h-[82px] w-full items-center gap-4 px-4 py-3.5 text-left transition-colors sm:px-6",
                      activeProvider === "crypto"
                        ? "bg-brand-50 shadow-[inset_3px_0_0_var(--color-brand-600)]"
                        : "bg-white hover:bg-surface",
                    )}
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl border bg-white">
                      <ProviderIcon id="crypto" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span data-provider-label className="text-[17px] font-medium text-navy-950">
                          Pay with Crypto
                        </span>
                        <span className="rounded-full bg-navy-100 px-2 py-0.5 text-[11px] font-medium text-navy-900">
                          $2.50 fixed
                        </span>
                        <span className="text-xs font-medium text-muted">USDC / USDT</span>
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-muted">
                        Pay 2.50 USDC or USDT directly on {cryptoInfo.networks.map((n) => n.name).join(", ")}.
                      </span>
                    </span>
                    <span
                      className={cn(
                        "grid size-6 shrink-0 place-items-center rounded-full border-2",
                        activeProvider === "crypto" ? "border-brand-600 bg-brand-600 text-white" : "border-navy-950/60",
                      )}
                      aria-hidden
                    >
                      {activeProvider === "crypto" && <Check className="size-3.5" strokeWidth={3} />}
                    </span>
                  </button>
                )}
              </div>

              {/* Bachs corridor selector when Bachs is active */}
              {activeProvider === "bachs" && methods && methods.length > 0 && (
                <div>
                  <div className="bg-surface/70 px-4 py-2.5 sm:px-6">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">Bachs payment method</p>
                  </div>
                  <div role="radiogroup" aria-label="Payment method">
                    {methods.map((m, i) => {
                      const on = selected === m.id;
                      const methodFee = calculateFee(baseAmount, m.id);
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
                            <span className="flex flex-wrap items-center gap-2">
                              <span data-method-label className="text-[17px] text-navy-950">
                                {m.label}
                              </span>
                              {i === 0 && m.id === "bank_transfer" && (
                                <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-medium text-brand-800">Most popular</span>
                              )}
                              {hydrated && (
                                <span className="text-xs font-medium text-muted">
                                  +{formatNairaExact(methodFee.feeNgn)} fee
                                </span>
                              )}
                            </span>
                            <span className="block text-xs leading-snug text-muted">{m.hint}</span>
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
                </div>
              )}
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
                  {email.trim()
                    ? "That email address does not look right. Check it for typos."
                    : "Enter your email address so your payment receipt can be sent."}
                </p>
              )}
              <p id="pay-email-help" className="text-xs text-muted">
                Your receipt is sent here. Keep your payment reference from the confirmation page to restore your report on another device.
              </p>
            </div>

            {activeProvider === "paystack" && (
              <p className="rounded-xl bg-info-50 px-3 py-2 text-xs text-info-700">
                You will be taken to Paystack&apos;s secure checkout to pay ₦{baseAmount.toLocaleString("en-NG")} using your debit card, bank transfer, or USSD.
              </p>
            )}
            {activeProvider === "bachs" && selected === "bank_transfer" && (
              <p className="rounded-xl bg-info-50 px-3 py-2 text-xs text-info-700">
                Bachs will show you a one-time Nigerian bank account number. Transfer the exact total shown on Bachs from any bank app.
              </p>
            )}
            {activeProvider === "bachs" && selected === "card" && (
              <p className="rounded-xl bg-info-50 px-3 py-2 text-xs text-info-700">
                Pay securely on Bachs with your Nigerian card. Your bank may send an OTP to approve the payment.
              </p>
            )}

            {msg && (
              <Alert variant={msg.kind} role="status">
                <div className="space-y-2">
                  <p>{msg.text}</p>
                  <div className="flex flex-wrap gap-2">
                    {msg.retry && (
                      <Button size="sm" variant="outline" onClick={pay} disabled={!canPay}>
                        Try again
                      </Button>
                    )}
                    {msg.switchTo && (
                      <Button size="sm" variant="brand" onClick={() => switchProvider(msg.switchTo!)}>
                        Switch to {msg.switchTo === "paystack" ? "Paystack" : "Bachs"}
                      </Button>
                    )}
                    {msg.kind === "success" && (
                      <Button asChild size="sm">
                        <Link href={effectiveReportToken ? `/report/${effectiveReportToken}` : "/reports"}>Open my report</Link>
                      </Button>
                    )}
                  </div>
                </div>
              </Alert>
            )}

            {activeProvider === "crypto" && cryptoInfo ? (
              <CryptoCheckoutPanel
                networks={cryptoInfo.networks}
                email={email}
                emailValid={emailValid}
                reportToken={effectiveReportToken}
                onEmailInvalid={() => {
                  setEmailTouched(true);
                  setMsg({ kind: "danger", text: "Enter a valid email address for your receipt before creating a crypto quote." });
                }}
                onUnlocked={(ref, tok) => {
                  void ent.refresh();
                  setMsg({
                    kind: "success",
                    text: `Crypto payment verified (${ref}). Your Full Migration Report is now unlocked.`,
                  });
                  // Same confirmation screen as Paystack and Bachs: reference, open report, PDF, recovery.
                  router.push(
                    `/payment/callback?reference=${encodeURIComponent(ref)}${tok ? `&report=${encodeURIComponent(tok)}` : ""}`,
                  );
                }}
              />
            ) : (
              <>
                <Button size="lg" variant="brand" className="h-14 w-full text-base" onClick={pay} disabled={!canPay}>
                  {busy ? (
                    <>
                      <Loader2 className="animate-spin" /> Taking you to {activeProvider === "paystack" ? "Paystack" : "Bachs"}...
                    </>
                  ) : (
                    <>
                      <Lock /> Make Payment{breakdown && hydrated ? ` · ${formatNairaExact(breakdown.totalNgn)}` : ""}
                    </>
                  )}
                </Button>
                {activeProvider && (
                  <p className="text-center text-xs text-muted">
                    Selected provider: <span className="font-medium text-navy-950">{activeProvider === "paystack" ? "Paystack" : "Bachs"}</span>
                  </p>
                )}
                {!activeProvider && anyProviderAvailable && (
                  <p className="text-center text-xs text-muted">Choose a payment provider to continue.</p>
                )}
                {activeProvider && !emailValid && (
                  <p className="text-center text-xs text-muted">Enter your email address to continue.</p>
                )}
                {isTestOrSandbox && anyProviderAvailable && (
                  <p className="rounded-xl bg-warn-50 px-3 py-2 text-center text-xs text-warn-700">
                    {activeProvider === "paystack"
                      ? "Test mode: Paystack is running with test keys, so no real money will move."
                      : "Sandbox mode: this site is using Bachs sandbox keys, so no real money will move."}
                  </p>
                )}

                <p className="flex items-start justify-center gap-1.5 text-center text-xs text-muted">
                  <ShieldCheck className="mt-px size-3.5 shrink-0" /> We verify every payment directly with {activeProvider === "paystack" ? "Paystack" : "Bachs"} on our server before unlocking your report, and we never see your card or bank login.
                </p>
              </>
            )}
            <p className="text-center text-xs text-muted">
              Already paid?{" "}
              <Link href="/dashboard#restore" className="font-medium text-brand-700 underline">
                Restore access with your payment reference
              </Link>
              . By continuing, you confirm you have reviewed our{" "}
              <Link href="/refund-policy" className="underline">
                Refund policy
              </Link>
              ,{" "}
              <Link href="/terms" className="underline">
                Terms of service
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className="underline">
                Privacy policy
              </Link>
              . Need help?{" "}
              <Link href="/contact" className="underline">
                Contact support
              </Link>
              .
            </p>
          </div>
        </>
      )}
    </div>
  );
}
