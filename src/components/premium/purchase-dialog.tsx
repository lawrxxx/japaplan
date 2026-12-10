"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Lock, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button, type ButtonProps } from "@/components/ui/button";
import { products, priceFor } from "@/data/products";
import type { ProductId } from "@/lib/types";
import { useEntitlements } from "@/lib/payments-client";
import { useAppState } from "@/lib/storage/local-store";
import { formatNaira } from "@/lib/utils";

export function PurchaseButton({
  productId = "bundle",
  reportToken,
  children,
  onOwned,
  ...buttonProps
}: { productId?: ProductId; reportToken?: string; children?: React.ReactNode; onOwned?: () => void } & ButtonProps) {
  const effectiveId: ProductId = "bundle";
  const product = products[effectiveId];
  const ent = useEntitlements();
  const savedToken = useAppState((s) => s.latestReportToken);
  const [open, setOpen] = useState(false);
  const owned = ent.has(productId);
  const displayPrice = priceFor(effectiveId, ent.grants);
  const tokenParam = reportToken || savedToken;
  const checkoutHref = tokenParam
    ? `/checkout?product=${effectiveId}&report=${encodeURIComponent(tokenParam)}`
    : `/checkout?product=${effectiveId}`;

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
        <Button {...buttonProps}>{children ?? <>Get my full report for {formatNaira(displayPrice)}</>}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{product.name}</DialogTitle>
        <DialogDescription>One-time payment. No subscriptions. Here is what you receive:</DialogDescription>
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
        <p className="mt-2 text-xs text-muted">A small Bachs processing fee is added based on your payment method and shown clearly before you pay.</p>
        {displayPrice < product.priceNgn && (
          <p className="mt-2 text-xs text-muted">Includes credit for earlier JapaPlan purchases on this device. Use the same email you paid with before.</p>
        )}
        <ol className="mt-4 space-y-1 text-xs text-muted">
          <li>1. Choose Bank Transfer or Card and review the exact fee and total before paying.</li>
          <li>2. We verify your payment with Bachs on our server before unlocking your report.</li>
          <li>3. Your Full Migration Report unlocks immediately and you can download it as a PDF.</li>
        </ol>
        <Button asChild className="mt-5 w-full" size="lg" variant="brand">
          <Link href={checkoutHref}>
            <Lock /> Continue to checkout · {formatNaira(displayPrice)}
          </Link>
        </Button>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted">
          <ShieldCheck className="size-3.5" /> Payments are processed securely by Bachs. We never see your card details.
        </p>
      </DialogContent>
    </Dialog>
  );
}
