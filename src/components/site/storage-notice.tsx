"use client";

import { HardDrive, X } from "lucide-react";
import Link from "next/link";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";

export function StorageNotice() {
  const hydrated = useHydrated();
  const dismissed = useAppState((s) => s.preferences.storageNoticeDismissed);
  if (!hydrated || dismissed) return null;
  return (
    <div className="no-print flex items-start gap-3 rounded-xl border bg-white p-3.5 text-sm text-navy-800">
      <HardDrive className="mt-0.5 size-4 shrink-0 text-muted" />
      <p className="flex-1">
        Your checklist ticks and draft edits stay on this device (submitted reports and verified purchases are saved securely on our server).{" "}
        <Link href="/settings" className="font-medium text-brand-700 hover:underline">
          Export a local backup
        </Link>
        .
      </p>
      <button
        type="button"
        aria-label="Dismiss"
        className="-m-1.5 rounded-lg p-2 text-muted hover:bg-surface"
        onClick={() => update((s) => ({ ...s, preferences: { ...s.preferences, storageNoticeDismissed: true } }))}
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
