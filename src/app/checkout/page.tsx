import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutView } from "./checkout-view";

export const metadata: Metadata = { title: "Pay online", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-[600px] max-w-xl animate-pulse bg-surface" />}>
      <CheckoutView />
    </Suspense>
  );
}
