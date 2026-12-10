"use client";

import { useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { findPurchaseHints, restoreWithReference, type PurchaseHint } from "@/lib/payments-client";
import { useAppState } from "@/lib/storage/local-store";
import { formatDate } from "@/lib/utils";

export function RestorePurchases({ onRestored }: { onRestored?: () => void }) {
  const savedEmail = useAppState((s) => s.preferences.email);
  const [reference, setReference] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"" | "ref" | "email">("");
  const [msg, setMsg] = useState<{ kind: "success" | "danger" | "info"; text: string } | null>(null);
  const [hints, setHints] = useState<PurchaseHint[] | null>(null);

  const restore = async (e: React.FormEvent) => {
    e.preventDefault();
    const ref = reference.trim();
    if (!ref) {
      setMsg({ kind: "danger", text: "Paste your payment reference first. It starts with jp_." });
      return;
    }
    setBusy("ref");
    setMsg(null);
    const r = await restoreWithReference(ref);
    setBusy("");
    setMsg({ kind: r.ok ? "success" : "danger", text: r.message });
    if (r.ok) {
      setReference("");
      onRestored?.();
    }
  };

  const lookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const em = (email || savedEmail).trim();
    if (!em) return;
    setBusy("email");
    const r = await findPurchaseHints(em);
    setBusy("");
    setHints(r.hints);
    if (r.message) setMsg({ kind: "danger", text: r.message });
  };

  return (
    <div className="space-y-6">
      <form className="space-y-2" onSubmit={restore}>
        <Label htmlFor="r-ref">Payment reference</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input id="r-ref" placeholder="e.g. jp_mxhk25ap_a4566c0b9f6" value={reference} onChange={(e) => setReference(e.target.value)} className="font-mono" autoComplete="off" />
          <Button type="submit" disabled={busy === "ref"} className="sm:w-auto">
            {busy === "ref" ? <Loader2 className="animate-spin" /> : <Search />} Restore purchase
          </Button>
        </div>
        <p className="text-xs text-muted">
          You&apos;ll find it in the receipt email Paystack sent you, and on the confirmation page after you paid. It starts with <span className="font-mono">jp_</span>.
        </p>
      </form>

      {msg && (
        <Alert variant={msg.kind} role="status">
          <p>{msg.text}</p>
        </Alert>
      )}

      <details className="rounded-xl border bg-surface p-4">
        <summary className="cursor-pointer text-sm font-medium">Can&apos;t find your reference? Check which purchases an email has</summary>
        <form className="mt-3 space-y-2" onSubmit={lookup}>
          <Label htmlFor="r-email">Email you paid with</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input id="r-email" type="email" placeholder={savedEmail || "you@example.com"} value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button type="submit" variant="outline" disabled={busy === "email"}>
              {busy === "email" && <Loader2 className="animate-spin" />} Look up
            </Button>
          </div>
          <p className="text-xs text-muted">
            For your security we only show the last 4 characters of each reference. Search your inbox for &ldquo;Paystack&rdquo; or &ldquo;JapaPlan&rdquo; to find the full one.
          </p>
        </form>
        {hints && (
          <div className="mt-3 text-sm">
            {hints.length === 0 ? (
              <p className="text-muted">No JapaPlan purchases were found for that email.</p>
            ) : (
              <ul className="space-y-1.5">
                {hints.map((h) => (
                  <li key={h.referenceEnding + h.paidAt} className="flex flex-wrap justify-between gap-2 rounded-lg bg-white px-3 py-2">
                    <span>{h.product}</span>
                    <span className="text-muted">
                      {formatDate(h.paidAt)} · reference ending <span className="font-mono text-navy-900">…{h.referenceEnding}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </details>
    </div>
  );
}
