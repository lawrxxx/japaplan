"use client";

import { useRef, useState } from "react";
import { Download, Loader2, RotateCcw, Search, Upload } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, DialogClose } from "@/components/ui/dialog";
import { repo } from "@/lib/storage/repository";
import { recoverPurchases, refreshEntitlements } from "@/lib/payments-client";
import { useAppState, useHydrated } from "@/lib/storage/local-store";
import { SCHEMA_VERSION } from "@/lib/storage/schema";

export function SettingsView() {
  const fileRef = useRef<HTMLInputElement>(null);
  const savedEmail = useAppState((s) => s.preferences.email);
  const clientId = useAppState((s) => s.clientId);
  const hydrated = useHydrated();
  const [email, setEmail] = useState("");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ kind: "success" | "danger" | "info"; text: string } | null>(null);

  const doExport = async () => {
    const bundle = await repo.exportAll();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `japaplan-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg({ kind: "success", text: "Backup downloaded. Keep it somewhere safe." });
  };

  const doImport = async (file: File) => {
    try {
      const text = await file.text();
      await repo.importAll(JSON.parse(text));
      await refreshEntitlements(true);
      setMsg({ kind: "success", text: "Backup restored. Purchases are being re-verified with Paystack." });
    } catch (e) {
      setMsg({ kind: "danger", text: e instanceof Error ? e.message : "Could not read this file." });
    }
  };

  const recover = async (input: { email: string } | { reference: string }, key: string) => {
    setBusy(key);
    setMsg(null);
    const r = await recoverPurchases(input);
    setBusy("");
    setMsg({ kind: r.found ? "success" : "info", text: r.message });
  };

  return (
    <div className="space-y-6">
      {msg && (
        <Alert variant={msg.kind} role="status">
          <p>{msg.text}</p>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Restore purchases</CardTitle>
          <CardDescription>Paid on another device or cleared your browser? We&apos;ll look up your verified JapaPlan payments with Paystack.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              recover({ email: (email || savedEmail).trim() }, "email");
            }}
          >
            <Label htmlFor="r-email">Email you paid with</Label>
            <div className="flex gap-2">
              <Input id="r-email" type="email" placeholder={savedEmail || "you@example.com"} value={email} onChange={(e) => setEmail(e.target.value)} />
              <Button type="submit" disabled={busy === "email"}>
                {busy === "email" ? <Loader2 className="animate-spin" /> : <Search />} Find
              </Button>
            </div>
          </form>
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (reference.trim()) recover({ reference: reference.trim() }, "ref");
            }}
          >
            <Label htmlFor="r-ref">Or a payment reference</Label>
            <div className="flex gap-2">
              <Input id="r-ref" placeholder="jp_…" value={reference} onChange={(e) => setReference(e.target.value)} className="font-mono" />
              <Button type="submit" variant="outline" disabled={busy === "ref" || !reference.trim()}>
                {busy === "ref" ? <Loader2 className="animate-spin" /> : <Search />} Verify
              </Button>
            </div>
            <p className="text-xs text-muted">Shown on your Paystack email receipt.</p>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your data</CardTitle>
          <CardDescription>
            Everything is stored in this browser only (localStorage and IndexedDB). Clearing your browser data removes it, so export a backup if your plan matters to you.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button onClick={doExport}>
              <Download /> Export backup
            </Button>
            <Button variant="outline" onClick={() => fileRef.current?.click()}>
              <Upload /> Import backup
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void doImport(f);
                e.target.value = "";
              }}
            />
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="destructive">
                  <RotateCcw /> Reset all data
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogTitle>Reset all data on this device?</DialogTitle>
                <DialogDescription>
                  This deletes your profile, progress, saved calculations, reports and saved payment references from this browser. Paid purchases can still be restored later with your email or reference.
                </DialogDescription>
                <div className="mt-6 flex justify-end gap-2">
                  <DialogClose asChild>
                    <Button variant="outline">Cancel</Button>
                  </DialogClose>
                  <DialogClose asChild>
                    <Button
                      variant="destructive"
                      onClick={async () => {
                        await repo.resetAll();
                        await refreshEntitlements(true);
                        setMsg({ kind: "info", text: "All data on this device has been reset." });
                      }}
                    >
                      Yes, reset everything
                    </Button>
                  </DialogClose>
                </div>
              </DialogContent>
            </Dialog>
          </div>
          <p className="text-xs text-muted">
            Data format version {SCHEMA_VERSION} · Device ID <span className="font-mono">{hydrated ? clientId : "…"}</span>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
