"use client";

import { useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { restoreWithReference } from "@/lib/payments-client";

export function RestorePurchases({ onRestored }: { onRestored?: () => void }) {
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "danger" | "info"; text: string } | null>(null);

  const restore = async (e: React.FormEvent) => {
    e.preventDefault();
    const ref = reference.trim();
    if (!ref) {
      setMsg({
        kind: "danger",
        text: "Paste your payment reference first (jp-ps- for Paystack, chk_ for Bachs, or jp-cry- for Crypto).",
      });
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
    <div className="space-y-4">
      <form className="space-y-2" onSubmit={restore}>
        <Label htmlFor="r-ref">Payment reference</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="r-ref"
            placeholder="e.g. jp-ps-abc123, chk_2N3o4P5q, or jp-cry-..."
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            className="font-mono"
            autoComplete="off"
          />
          <Button type="submit" disabled={busy} className="sm:w-auto">
            {busy ? <Loader2 className="animate-spin" /> : <Search />} Restore purchase
          </Button>
        </div>
        <p className="text-xs text-muted">
          Enter your payment reference from your confirmation page or receipt email. Paystack starts with{" "}
          <span className="font-mono">jp-ps-</span> (or <span className="font-mono">jp_</span>), Bachs starts with{" "}
          <span className="font-mono">chk_</span>, and Crypto starts with <span className="font-mono">jp-cry-</span>.
        </p>
      </form>

      {msg && (
        <Alert variant={msg.kind} role="status">
          <p>{msg.text}</p>
        </Alert>
      )}
    </div>
  );
}
