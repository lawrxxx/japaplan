"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { verifyPayment, generateReport, type VerifyOutcome } from "@/lib/payments-client";
import { products } from "@/data/products";
import { formatNairaExact } from "@/lib/utils";
import { CopyButton } from "@/components/site/copy-button";
import { useAppState } from "@/lib/storage/local-store";

/**
 * Bachs redirects here with ?checkout_id=chk_…  The redirect itself proves nothing:
 * we ask our server to verify the checkout session with Bachs before unlocking.
 * Also supports legacy ?reference=jp_… links for pre-migration bookmarks.
 */
export function CallbackView() {
  const params = useSearchParams();
  const router = useRouter();
  const reference = params.get("checkout_id") || params.get("reference") || params.get("trxref") || "";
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
    // Bank transfers can take a moment to confirm — retry a few times automatically.
    if (r.status === "pending" && attempts.current < 6) setTimeout(check, 5000);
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
          <CardDescription>We&apos;re verifying this payment with Bachs. Please don&apos;t close this page.</CardDescription>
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
            {p.name} · {formatNairaExact(result.receipt.amountKobo / 100)}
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
              It&apos;s saved on this device. Keep a copy of it: you need it to restore your report on another phone or computer.
            </p>
          </div>
          <Button size="lg" className="w-full" onClick={openReport}>
            Open my report
          </Button>
          {genMsg && (
            <p className="text-sm text-muted" role="status">
              {genMsg}
            </p>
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
  const failed = result?.status === "failed";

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
                : failed
                  ? "Payment failed"
                  : pending
                    ? "Still confirming your payment"
                    : unreachable
                      ? "We couldn't reach payment verification"
                      : "We couldn't verify this payment"}
        </CardTitle>
        <CardDescription>{result?.message}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {(pending || unreachable) && (
          <p className="text-sm text-muted">
            If you paid by bank transfer it can take a few minutes. Your payment ID is saved — you can check again from your dashboard.
          </p>
        )}
        {(abandoned || failed || expired || underpaid) && (
          <p className="text-sm text-muted">Your report has not been unlocked. You can try again with any available payment method.</p>
        )}
        {failed && method === "card" && (
          <ul className="list-disc space-y-1 pl-5 text-left text-sm text-muted">
            <li>Check that your card is enabled for online payments and has enough balance.</li>
            <li>Enter the OTP your bank sends you before it expires.</li>
            <li>If your card keeps being declined, try Bank Transfer — no card needed.</li>
          </ul>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          {(pending || unreachable || abandoned || expired) && (
            <Button onClick={check} disabled={busy}>
              {busy && <Loader2 className="animate-spin" />} Check again
            </Button>
          )}
          {(abandoned || failed || expired || underpaid) && productId && (
            <Button asChild variant="outline">
              <Link href={`/checkout?product=${productId}`}>Try again</Link>
            </Button>
          )}
          <Button asChild variant={pending || unreachable ? "outline" : "ghost"}>
            <Link href="/plan">Back to my plan</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
