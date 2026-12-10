"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Lock, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button, type ButtonProps } from "@/components/ui/button";
import { products, priceFor } from "@/data/products";
import type { ProductId } from "@/lib/types";
import { useEntitlements } from "@/lib/payments-client";
import { formatNaira } from "@/lib/utils";

export function PurchaseButton({
  productId,
  children,
  onOwned,
  ...buttonProps
}: { productId: ProductId; children?: React.ReactNode; onOwned?: () => void } & ButtonProps) {
  const product = products[productId];
  const ent = useEntitlements();
  const [open, setOpen] = useState(false);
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

  return (
    <Dialog open={open} onOpenChange={setOpen}>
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
          <span className="text-sm text-muted">Report price</span>
          <span className="text-2xl font-semibold">{formatNaira(displayPrice)}</span>
        </div>
        <p className="mt-2 text-xs text-muted">A small Bachs processing fee is added based on your payment method and shown before you pay.</p>
        {productId === "bundle" && displayPrice < product.priceNgn && (
          <p className="mt-2 text-xs text-muted">Includes credit for reports you already own on this device. Use the same email you paid with before.</p>
        )}
        <ol className="mt-4 space-y-1 text-xs text-muted">
          <li>1. Choose Bank Transfer or Card and see the exact processing fee and total before paying.</li>
          <li>2. We confirm the payment with Bachs on our server before unlocking anything.</li>
          <li>3. Your report opens straight away and is saved on this device. You can download it as a PDF.</li>
        </ol>
        <Button asChild className="mt-5 w-full" size="lg" variant="brand">
          <Link href={`/checkout?product=${productId}`}>
            <Lock /> Choose how to pay · {formatNaira(displayPrice)}
          </Link>
        </Button>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted">
          <ShieldCheck className="size-3.5" /> Payments are processed securely by Bachs. We never see your card details.
        </p>
      </DialogContent>
    </Dialog>
  );
}
