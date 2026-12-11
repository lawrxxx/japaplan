"use client";

import { useRef, useState } from "react";
import { Download, RotateCcw, Upload } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, DialogClose } from "@/components/ui/dialog";
import { repo } from "@/lib/storage/repository";
import { refreshEntitlements } from "@/lib/payments-client";
import { RestorePurchases } from "@/components/premium/restore-purchases";
import { useAppState, useHydrated } from "@/lib/storage/local-store";
import { SCHEMA_VERSION } from "@/lib/storage/schema";

export function SettingsView() {
  const fileRef = useRef<HTMLInputElement>(null);
  const clientId = useAppState((s) => s.clientId);
  const hydrated = useHydrated();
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
      setMsg({ kind: "success", text: "Backup restored. Purchases are being re-verified on our server." });
    } catch (e) {
      setMsg({ kind: "danger", text: e instanceof Error ? e.message : "Could not read this file." });
    }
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
          <CardDescription>
            Paid on another phone or computer, or cleared your browser? Enter your payment reference to unlock your reports here. If you have no saved answers on this device, we&apos;ll also bring back the answers you gave when you paid.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RestorePurchases />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your local browser data</CardTitle>
          <CardDescription>
            Draft edits, calculator tweaks and checklist progress are stored in this browser (localStorage and IndexedDB). Submitted reports and verified purchases remain saved securely on our server so you can restore them anytime.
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
                  This deletes your profile, progress, saved calculations, reports and saved payment IDs from this browser. You can still restore paid purchases later with your payment ID (<span className="font-mono">chk_…</span>).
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
