"use client";

import { useState } from "react";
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
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);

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

  const pay = async () => {
    const e = (email || savedEmail).trim().toLowerCase();
    if (!EMAIL_RE.test(e)) {
      setMsg({ kind: "error", text: "Enter a valid email address for your receipt." });
      return;
    }
    setBusy(true);
    setMsg(null);
    const r = await startCheckout(productId, e);
    if (r.kind === "already-owned") {
      setMsg({ kind: "success", text: r.message });
      setBusy(false);
      onOwned?.();
    } else if (r.kind === "error") {
      setMsg({ kind: "error", text: r.message });
      setBusy(false);
    }
    // redirect: keep spinner while the browser navigates to Paystack
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { setEmail(savedEmail); setMsg(null); } }}>
      <DialogTrigger asChild>
        <Button {...buttonProps}>{children ?? <>Unlock for {formatNaira(displayPrice)}</>}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{product.name}</DialogTitle>
        <DialogDescription>One payment. No subscriptions.</DialogDescription>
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
          <p className="mt-2 text-xs text-muted">Includes credit for reports you already own. Use the same email you paid with before.</p>
        )}
        <div className="mt-4 space-y-1.5">
          <Label htmlFor="pay-email">Email for your receipt</Label>
          <Input id="pay-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          <p className="text-xs text-muted">Used by Paystack for your receipt and to restore purchases on another device.</p>
        </div>
        {msg && (
          <Alert variant={msg.kind === "error" ? "danger" : "success"} className="mt-4">
            <p>{msg.text}</p>
          </Alert>
        )}
        <Button className="mt-5 w-full" size="lg" variant="brand" onClick={pay} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Lock />} Pay {formatNaira(displayPrice)} with Paystack
        </Button>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted">
          <ShieldCheck className="size-3.5" /> Card, bank transfer or USSD via Paystack. Unlocked only after we verify your payment.
        </p>
      </DialogContent>
    </Dialog>
  );
}
