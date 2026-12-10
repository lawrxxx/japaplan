"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { verifyPayment, generateReport, type VerifyOutcome } from "@/lib/payments-client";
import { products } from "@/data/products";
import { formatNaira } from "@/lib/utils";
import { CopyButton } from "@/components/site/copy-button";
import { useAppState } from "@/lib/storage/local-store";

/**
 * Bachs redirects here with ?checkout_id=chk_…  The redirect itself proves nothing:
 * our server re-reads the checkout from Bachs and checks it before anything unlocks.
 */
export function CallbackView() {
  const params = useSearchParams();
  const router = useRouter();
  const reference = params.get("checkout_id") || params.get("reference") || "";
  const [result, setResult] = useState<VerifyOutcome | null>(null);
  const [busy, setBusy] = useState(true);
  const [genMsg, setGenMsg] = useState("");
  const attempts = useRef(0);
  // Remember which product this was, even after a failed attempt is cleared from the pending list.
  const pendingEntry = useAppState((s) => s.pending.find((p) => p.reference === reference));
  const pendingProduct = pendingEntry?.productId;
  const pendingMethod = pendingEntry?.method;
  const [productId, setProductId] = useState(pendingProduct);
  const [method, setMethod] = useState(pendingMethod);
  useEffect(() => {
    if (pendingProduct) setProductId(pendingProduct);
    if (pendingMethod) setMethod(pendingMethod);
  }, [pendingProduct, pendingMethod]);

  const check = useCallback(async () => {
    if (!reference) {
      setBusy(false);
      setResult({ status: "invalid", message: "No payment ID was found in the link." });
      return;
    }
    setBusy(true);
    const r = await verifyPayment(reference);
    attempts.current += 1;
    setResult(r);
    setBusy(false);
    // Bank transfers can take a few minutes to confirm — keep checking automatically for ~3 minutes.
    if (r.status === "pending" && attempts.current < 36) setTimeout(check, 5000);
  }, [reference]);

  useEffect(() => {
    void check();
  }, [check]);

  const openReport = async () => {
    setGenMsg("Generating your report…");
    const r = await generateReport();
    if (r.ok) router.push(`/reports/${r.report.id}`);
    else setGenMsg(r.message);
  };

  if (busy && !result) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <CardHeader>
          <Loader2 className="mx-auto size-8 animate-spin text-muted" />
          <CardTitle className="mt-3 text-lg">Confirming your payment…</CardTitle>
          <CardDescription>We&apos;re checking this payment with our payment provider. Please don&apos;t close this page.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (result?.status === "success") {
    const p = products[result.receipt.productId];
    return (
      <Card className="mx-auto max-w-lg text-center">
        <CardHeader>
          <CheckCircle2 className="mx-auto size-10 text-brand-600" />
          <CardTitle className="mt-3 text-xl">Payment confirmed</CardTitle>
          <CardDescription>
            {p.name} · {formatNaira(result.receipt.amountKobo / 100)}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-xl border bg-surface p-3 text-left">
            <p className="text-xs text-muted">Your payment ID</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="break-all font-mono text-sm text-navy-900">{result.receipt.reference}</span>
              <CopyButton text={result.receipt.reference} />
            </div>
            <p className="mt-2 text-xs text-muted">
              It&apos;s saved on this device. Copy it somewhere safe (or screenshot this page): you need it to open your report on another phone or computer.
            </p>
          </div>
          <Button size="lg" className="w-full" onClick={openReport}>
            Open my report
          </Button>
          {genMsg && <p className="text-sm text-muted" role="status">{genMsg}</p>}
          <Button asChild variant="ghost" className="w-full">
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const st = result?.status;
  const pending = st === "pending";
  const unreachable = st === "error";
  const expired = st === "expired";
  const retryable = st === "failed" || st === "cancelled" || expired;
  const title =
    st === "failed"
      ? "Payment didn't go through"
      : st === "cancelled"
        ? "Payment cancelled"
        : expired
          ? "Payment page expired"
          : pending
            ? "Still confirming your payment"
            : unreachable
              ? "We couldn't check your payment just now"
              : st === "legacy_unavailable"
                ? "Older payment — contact us"
                : "We couldn't verify this payment";
  return (
    <Card className="mx-auto max-w-lg text-center">
      <CardHeader>
        {pending || unreachable || expired ? <Clock className="mx-auto size-10 text-warn-700" /> : <XCircle className="mx-auto size-10 text-danger-600" />}
        <CardTitle className="mt-3 text-xl">{title}</CardTitle>
        <CardDescription>{result?.message}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {(pending || unreachable) && (
          <p className="text-sm text-muted">
            If you paid by bank transfer it can take a few minutes. We keep checking while this page is open, and your payment ID is saved — you can also check later from your dashboard.
          </p>
        )}
        {(st === "failed" || st === "cancelled") && <p className="text-sm text-muted">Your report has not been unlocked and nothing was charged. You can try again with any payment method.</p>}
        {st === "failed" && method === "card" && (
          <ul className="list-disc space-y-1 pl-5 text-left text-sm text-muted">
            <li>Check that your card is enabled for online payments and has enough balance.</li>
            <li>Enter the OTP your bank sends you before it expires.</li>
            <li>If your card keeps being declined, try Bank Transfer — no card needed.</li>
          </ul>
        )}
        {reference && (pending || unreachable || expired || st === "mismatch" || st === "legacy_unavailable") && (
          <p className="text-xs text-muted">
            Payment ID <span className="font-mono text-navy-900">{reference}</span>
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          {(pending || unreachable || expired) && (
            <Button onClick={check} disabled={busy}>
              {busy && <Loader2 className="animate-spin" />} Check again
            </Button>
          )}
          {retryable && productId && (
            <Button asChild variant="outline">
              <Link href={`/checkout?product=${productId}`}>Try again</Link>
            </Button>
          )}
          <Button asChild variant={pending || unreachable ? "outline" : "ghost"}>
            <Link href="/dashboard">Back to dashboard</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
