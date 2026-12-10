"use client";

import { useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { restoreWithReference } from "@/lib/payments-client";

/**
 * Restore a purchase on another device with its payment ID. There is no lookup by email:
 * an email address isn't proof of purchase, and JapaPlan keeps no accounts.
 */
export function RestorePurchases({ onRestored }: { onRestored?: () => void }) {
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "danger" | "info"; text: string } | null>(null);

  const restore = async (e: React.FormEvent) => {
    e.preventDefault();
    const ref = reference.trim();
    if (!ref) {
      setMsg({ kind: "danger", text: "Paste your payment ID first. It starts with chk_." });
      return;
    }
    setBusy(true);
    setMsg(null);
    const r = await restoreWithReference(ref);
    setBusy(false);
    setMsg({ kind: r.ok ? "success" : "danger", text: r.message });
    if (r.ok) {
      setReference("");
      onRestored?.();
    }
  };

  return (
    <div className="space-y-6">
      <form className="space-y-2" onSubmit={restore}>
        <Label htmlFor="r-ref">Payment ID</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input id="r-ref" placeholder="e.g. chk_2N3o4P5q6R7s8T9u" value={reference} onChange={(e) => setReference(e.target.value)} className="font-mono" autoComplete="off" />
          <Button type="submit" disabled={busy} className="sm:w-auto">
            {busy ? <Loader2 className="animate-spin" /> : <Search />} Restore purchase
          </Button>
        </div>
        <p className="text-xs text-muted">
          It&apos;s shown on the confirmation page after you pay and starts with <span className="font-mono">chk_</span>. Purchases made before December 2026 have a reference starting with{" "}
          <span className="font-mono">jp_</span> — paste that instead.
        </p>
      </form>

      {msg && (
        <Alert variant={msg.kind} role="status">
          <p>{msg.text}</p>
        </Alert>
      )}

      <p className="rounded-xl border bg-surface p-4 text-xs text-muted">
        Lost your payment ID? Contact us with the email you paid with and roughly when you paid, and we&apos;ll look it up for you.
      </p>
    </div>
  );
}
