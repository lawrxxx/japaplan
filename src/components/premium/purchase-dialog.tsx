"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Loader2, Lock, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { products, priceFor } from "@/data/products";
import type { ProductId } from "@/lib/types";
import { startCheckout, useEntitlements } from "@/lib/payments-client";
import { useAppState } from "@/lib/storage/local-store";
import { formatNaira } from "@/lib/utils";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function PurchaseButton({
  productId,
  children,
  onOwned,
  ...buttonProps
}: { productId: ProductId; children?: React.ReactNode; onOwned?: () => void } & ButtonProps) {
  const product = products[productId];
  const ent = useEntitlements();
  const savedEmail = useAppState((s) => s.preferences.email);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "success" | "warn"; text: string } | null>(null);
  const [needsRef, setNeedsRef] = useState<null | { creditAvailable: boolean }>(null);

  const owned = ent.has(productId);
  // Display price; the server recalculates the real charge from verified purchases.
  const displayPrice = priceFor(productId, ent.grants);

  if (owned) {
    return (
      <Button variant="outline" {...buttonProps} onClick={onOwned} disabled={!onOwned}>
        <Check className="text-brand-600" /> Purchased
      </Button>
    );
  }

  const pay = async (acceptFullPrice = false) => {
    const e = (email || savedEmail).trim().toLowerCase();
    if (!EMAIL_RE.test(e)) {
      setMsg({ kind: "error", text: "Enter a valid email address for your receipt." });
      return;
    }
    setBusy(true);
    setMsg(null);
    setNeedsRef(null);
    const r = await startCheckout(productId, e, { acceptFullPrice });
    if (r.kind === "already-owned") {
      setMsg({ kind: "success", text: r.message });
      setBusy(false);
      onOwned?.();
    } else if (r.kind === "needs-reference") {
      setMsg({ kind: "warn", text: r.message });
      setNeedsRef({ creditAvailable: r.creditAvailable });
      setBusy(false);
    } else if (r.kind === "error") {
      setMsg({ kind: "error", text: r.message });
      setBusy(false);
    }
    // redirect: keep spinner while the browser navigates to Paystack
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { setEmail(savedEmail); setMsg(null); setNeedsRef(null); } }}>
      <DialogTrigger asChild>
        <Button {...buttonProps}>{children ?? <>Unlock for {formatNaira(displayPrice)}</>}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{product.name}</DialogTitle>
        <DialogDescription>One payment. No subscriptions. Here&apos;s exactly what you get:</DialogDescription>
        <ul className="mt-4 space-y-2">
          {product.includes.map((i) => (
            <li key={i} className="flex gap-2 text-sm text-navy-800">
              <Check className="mt-0.5 size-4 shrink-0 text-brand-600" /> {i}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex items-baseline justify-between rounded-xl bg-surface p-4">
          <span className="text-sm text-muted">Total</span>
          <span className="text-2xl font-semibold">{formatNaira(displayPrice)}</span>
        </div>
        {productId === "bundle" && displayPrice < product.priceNgn && (
          <p className="mt-2 text-xs text-muted">Includes credit for reports you already own on this device. Use the same email you paid with before.</p>
        )}
        <div className="mt-4 space-y-1.5">
          <Label htmlFor="pay-email">Email for your receipt</Label>
          <Input id="pay-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          <p className="text-xs text-muted">Paystack emails your receipt here. Keep it: the payment reference on it lets you restore this purchase on another device.</p>
        </div>
        {msg && (
          <Alert variant={msg.kind === "error" ? "danger" : msg.kind === "warn" ? "warn" : "success"} className="mt-4">
            <div className="space-y-2">
              <p>{msg.text}</p>
              {needsRef && (
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm" variant="outline">
                    <Link href="/settings">Restore my purchase</Link>
                  </Button>
                  {needsRef.creditAvailable && (
                    <Button size="sm" variant="ghost" onClick={() => pay(true)} disabled={busy}>
                      Pay the full price instead
                    </Button>
                  )}
                </div>
              )}
            </div>
          </Alert>
        )}
        <ol className="mt-4 space-y-1 text-xs text-muted">
          <li>1. You&apos;ll go to Paystack&apos;s secure page to pay by card, bank transfer or USSD.</li>
          <li>2. We confirm the payment with Paystack before unlocking anything.</li>
          <li>3. Your report opens straight away and is saved on this device. You can download it as a PDF.</li>
        </ol>
        <p className="mt-2 text-xs text-muted">
          To let you restore your report on another device, the answers from your plan (not your name) are saved with your payment at Paystack.{" "}
          <Link href="/privacy" className="underline">Privacy policy</Link>
        </p>
        <Button className="mt-5 w-full" size="lg" variant="brand" onClick={() => pay(false)} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Lock />} Pay {formatNaira(displayPrice)} with Paystack
        </Button>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted">
          <ShieldCheck className="size-3.5" /> Payments are processed securely by Paystack. We never see your card details.
        </p>
      </DialogContent>
    </Dialog>
  );
}
