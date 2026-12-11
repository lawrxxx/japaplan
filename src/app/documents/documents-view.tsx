"use client";

import Link from "next/link";
import { FileText, ShieldAlert } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LockedFeatureCard } from "@/components/premium/locked-feature-card";
import { PathwayPicker } from "@/components/site/pathway-picker";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";
import { useEntitlements } from "@/lib/payments-client";
import { getPathway } from "@/data/pathways";
import type { DocumentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { docKey } from "@/lib/documents";

const STATUS_STYLE: Record<DocumentStatus, string> = {
  "not-started": "border-l-navy-500/30",
  "in-progress": "border-l-warn-700",
  ready: "border-l-brand-600",
};

const FREE_PREVIEW_COUNT = 3;

export function DocumentsView() {
  const hydrated = useHydrated();
  const selected = useAppState((s) => s.selectedPathway);
  const docs = useAppState((s) => s.documents);
  const ent = useEntitlements();
  const unlocked = ent.has("bundle") || ent.has("roadmap");
  const pathway = getPathway(selected);
  if (!hydrated) return <div className="h-96 animate-pulse rounded-2xl bg-surface" />;

  const setDoc = (key: string, patch: { status?: DocumentStatus; note?: string }) =>
    update((s) => ({
      ...s,
      documents: { ...s.documents, [key]: { status: s.documents[key]?.status ?? "not-started", note: s.documents[key]?.note, ...patch, updatedAt: new Date().toISOString() } },
    }));

  const items = pathway ? pathway.documents.map((d) => ({ d, key: docKey(pathway.slug, d) })) : [];
  const ready = items.filter((i) => docs[i.key]?.status === "ready").length;
  const previewItems = items.slice(0, FREE_PREVIEW_COUNT);
  const lockedCount = Math.max(0, items.length - FREE_PREVIEW_COUNT);

  return (
    <div className="space-y-6">
      <Alert variant="warn">
        <ShieldAlert />
        <p>
          Track the <strong>status</strong> of your documents here. Do not store passport scans or identity files in JapaPlan. Keep them in a secure place you control.
        </p>
      </Alert>
      <Card>
        <CardContent className="grid gap-5 pt-5 sm:grid-cols-2 sm:items-end sm:pt-6">
          <PathwayPicker value={selected} />
          {pathway && unlocked && (
            <div>
              <div className="mb-2 flex justify-between text-sm">
                <span className="font-medium">
                  {ready} of {items.length} documents ready
                </span>
              </div>
              <Progress value={items.length ? (ready / items.length) * 100 : 0} />
            </div>
          )}
          {pathway && !unlocked && (
            <div className="flex items-center justify-between rounded-xl border bg-surface/60 px-4 py-3 text-sm">
              <span className="text-muted">Total pathway documents</span>
              <Badge variant="outline">{items.length} items</Badge>
            </div>
          )}
        </CardContent>
      </Card>
      {!pathway ? (
        <Card>
          <CardHeader>
            <CardTitle>Choose a visa option to preview its documents</CardTitle>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link href="/countries">Browse countries and options</Link>
            </Button>
          </CardContent>
        </Card>
      ) : unlocked ? (
        <Card>
          <CardHeader>
            <CardTitle>Document checklist: {pathway.shortName}</CardTitle>
            <CardDescription>From the official guidance for this pathway. Your situation may need extra documents.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {items.map(({ d, key }) => {
              const entry = docs[key];
              const status = entry?.status ?? "not-started";
              return (
                <div key={key} className={cn("rounded-xl border border-l-4 p-3.5", STATUS_STYLE[status])}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm font-medium text-navy-900">{d}</p>
                    <NativeSelect
                      aria-label={`Status for ${d}`}
                      className="h-9 sm:w-40"
                      value={status}
                      onChange={(e) => setDoc(key, { status: e.target.value as DocumentStatus })}
                    >
                      <option value="not-started">Not started</option>
                      <option value="in-progress">In progress</option>
                      <option value="ready">Ready</option>
                    </NativeSelect>
                  </div>
                  <Input
                    aria-label={`Note for ${d}`}
                    className="mt-2 h-9 text-sm"
                    placeholder="Add a note (e.g. requested from school on 3 March)"
                    defaultValue={entry?.note ?? ""}
                    key={`${key}-${entry?.updatedAt ?? ""}`}
                    maxLength={200}
                    onBlur={(e) => e.target.value !== (entry?.note ?? "") && setDoc(key, { note: e.target.value })}
                  />
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Starter documents for {pathway.shortName}</CardTitle>
                  <CardDescription>
                    Track your first {previewItems.length} of {items.length} documents free right here (saved automatically on this device).
                  </CardDescription>
                </div>
                <Badge variant="outline">
                  {previewItems.filter((i) => docs[i.key]?.status === "ready").length}/{previewItems.length} ready
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {previewItems.map(({ d, key }) => {
                const status = docs[key]?.status ?? "not-started";
                return (
                  <div
                    key={key}
                    className={cn(
                      "flex flex-col gap-3 rounded-xl border border-l-4 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between",
                      STATUS_STYLE[status],
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <FileText className="mt-0.5 size-4 shrink-0 text-brand-700" />
                      <p className="text-sm font-medium text-navy-900">{d}</p>
                    </div>
                    <NativeSelect
                      aria-label={`Status for ${d}`}
                      className="h-9 sm:w-40"
                      value={status}
                      onChange={(e) => setDoc(key, { status: e.target.value as DocumentStatus })}
                    >
                      <option value="not-started">Not started</option>
                      <option value="in-progress">In progress</option>
                      <option value="ready">Ready</option>
                    </NativeSelect>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <LockedFeatureCard
            title={
              lockedCount > 0
                ? `Unlock ${lockedCount} more pathway documents, notes and Nigeria prep steps`
                : `Unlock personal document notes and full 5-country checklists`
            }
            description="Your Full Migration Report gives you every document for your matched routes, personal notes, Nigeria-specific preparation steps (transcripts, PCC, TB clinics, WES/Ecctis) and a printable PDF."
            highlights={[
              `Complete ${items.length}-item checklist for ${pathway.shortName}`,
              "Personal notes and tailored Available vs To Obtain grouping",
              "Personalised 5-country eligibility and cost breakdown",
              "Step-by-step migration roadmap with target dates",
            ]}
          />
        </div>
      )}
    </div>
  );
}
