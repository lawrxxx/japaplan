"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { verifyPayment, generateReport, type VerifyOutcome } from "@/lib/payments-client";
import { FULL_REPORT_PRODUCT_ID, products } from "@/data/products";
import { formatNairaExact } from "@/lib/utils";
import { CopyButton } from "@/components/site/copy-button";
import { useAppState } from "@/lib/storage/local-store";

/**
 * Bachs redirects here with ?checkout_id=chk_...  The redirect itself proves nothing:
 * we ask our server to verify the checkout session with Bachs before unlocking.
 * Also supports legacy ?reference=jp_... links for pre-migration bookmarks.
 */
export function CallbackView() {
  const params = useSearchParams();
  const router = useRouter();
  const reference = params.get("checkout_id") || params.get("reference") || params.get("trxref") || "";
  const reportParam = params.get("report") || "";
  const savedReportToken = useAppState((s) => s.latestReportToken);
  const [result, setResult] = useState<VerifyOutcome | null>(null);
  const [busy, setBusy] = useState(true);
  const [genMsg, setGenMsg] = useState("");
  const attempts = useRef(0);

  const pendingEntry = useAppState((s) => s.pending.find((p) => p.reference === reference));
  const pendingMethod = pendingEntry?.method;
  const [method, setMethod] = useState(pendingMethod);
  useEffect(() => {
    if (pendingMethod) setMethod(pendingMethod);
  }, [pendingMethod]);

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
    // Bank transfers can take a moment to confirm, so retry a few times automatically.
    if (r.status === "pending" && attempts.current < 6) setTimeout(check, 5000);
  }, [reference]);

  useEffect(() => {
    void check();
  }, [check]);

  const targetReportToken =
    (result?.status === "success" ? result.reportToken : null) || reportParam || savedReportToken || "";

  const openReport = async () => {
    setGenMsg("Preparing your Full Migration Report...");
    const refQuery = result?.status === "success" ? `?ref=${encodeURIComponent(result.receipt.reference)}` : "";
    const r = await generateReport(targetReportToken || undefined);
    if (r.ok) {
      if (targetReportToken) router.push(`/report/${targetReportToken}${refQuery}`);
      else router.push(`/reports/${r.report.id}`);
    } else if (targetReportToken) {
      router.push(`/report/${targetReportToken}${refQuery}`);
    } else {
      setGenMsg(r.message);
    }
  };

  const isPaystackRef = reference.startsWith("jp-ps-") || reference.startsWith("jp_");
  const isCryptoRef = reference.startsWith("jp-cry-");
  const providerLabel = isCryptoRef ? "the blockchain network" : isPaystackRef ? "Paystack" : "Bachs";
  const alternateProvider = isPaystackRef ? "bachs" : "paystack";
  const alternateProviderLabel = isPaystackRef ? "Bachs" : "Paystack";

  if (busy && !result) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <CardHeader>
          <Loader2 className="mx-auto size-8 animate-spin text-muted" />
          <CardTitle className="mt-3 text-lg">Confirming your payment...</CardTitle>
          <CardDescription>We are checking this payment with {providerLabel}. Please keep this page open.</CardDescription>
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
            {p.name} ·{" "}
            {isCryptoRef ? `$${(result.receipt.amountKobo / 100).toFixed(2)} in crypto` : formatNairaExact(result.receipt.amountKobo / 100)}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-xl border bg-surface p-3 text-left">
            <p className="text-xs text-muted">Your payment reference</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="break-all font-mono text-sm text-navy-900">{result.receipt.reference}</span>
              <CopyButton text={result.receipt.reference} />
            </div>
            <p className="mt-2 text-xs text-muted">
              It is saved on this device. Keep a copy of it so you can restore your report on another phone or computer.
            </p>
          </div>
          <Button size="lg" className="w-full" onClick={openReport}>
            Open my Full Migration Report
          </Button>
          {genMsg && (
            <div className="space-y-1.5 rounded-xl border bg-surface p-3 text-left text-xs text-muted" role="status">
              <p>{genMsg}</p>
              <p>
                Your payment was successful, but your report is taking longer to unlock. Copy your payment reference above and{" "}
                <Link href="/dashboard#restore" className="font-medium text-brand-700 underline">
                  restore your purchase from your dashboard
                </Link>
                .
              </p>
            </div>
          )}
          <Button asChild variant="ghost" className="w-full">
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const pending = result?.status === "pending";
  const unreachable = result?.status === "error";
  const expired = result?.status === "expired";
  const abandoned = result?.status === "abandoned";
  const underpaid = result?.status === "underpaid";
  const refunded = result?.status === "refunded";
  const failed = result?.status === "failed";

  const reportSuffix = targetReportToken ? `&report=${encodeURIComponent(targetReportToken)}` : "";

  return (
    <Card className="mx-auto max-w-lg text-center">
      <CardHeader>
        {pending || unreachable || expired ? <Clock className="mx-auto size-10 text-warn-700" /> : <XCircle className="mx-auto size-10 text-danger-600" />}
        <CardTitle className="mt-3 text-xl">
          {expired
            ? "Payment expired"
            : abandoned
              ? "Payment not completed"
              : underpaid
                ? "Payment was underpaid"
                : refunded
                  ? "Payment refunded"
                  : failed
                    ? "Payment failed"
                    : pending
                      ? "Still confirming your payment"
                      : unreachable
                        ? "We could not reach payment verification"
                        : "We could not verify this payment"}
        </CardTitle>
        <CardDescription>{result?.message}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {(pending || unreachable) && (
          <p className="text-sm text-muted">
            Your payment is still being confirmed. Please wait before trying again. Your payment reference is saved so you can check again from your dashboard.
          </p>
        )}
        {(abandoned || failed || expired || underpaid || refunded) && (
          <p className="text-sm text-muted">
            Your report has not been unlocked. You can return to checkout and try again with {alternateProviderLabel} or another payment option.
          </p>
        )}
        {failed && method === "card" && (
          <ul className="list-disc space-y-1 pl-5 text-left text-sm text-muted">
            <li>Check that your card is enabled for online payments and has enough balance.</li>
            <li>Enter the OTP your bank sends you before it expires.</li>
            <li>If your card keeps being declined, try {alternateProviderLabel} or Bank Transfer instead.</li>
          </ul>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
          {(pending || unreachable || abandoned || expired) && (
            <Button onClick={check} disabled={busy}>
              {busy && <Loader2 className="animate-spin" />} Check again
            </Button>
          )}
          {(abandoned || failed || expired || underpaid || refunded) && (
            <>
              <Button asChild variant="brand">
                <Link href={`/checkout?product=${FULL_REPORT_PRODUCT_ID}&provider=${alternateProvider}${reportSuffix}`}>
                  Try with {alternateProviderLabel}
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href={`/checkout?product=${FULL_REPORT_PRODUCT_ID}${reportSuffix}`}>Back to checkout</Link>
              </Button>
            </>
          )}
          <Button asChild variant={pending || unreachable ? "outline" : "ghost"}>
            <Link href={targetReportToken ? `/report/${targetReportToken}` : "/plan"}>Back to my report</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
