"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { PathwayPicker } from "@/components/site/pathway-picker";
import { update, useAppState, useHydrated } from "@/lib/storage/local-store";
import { getPathway } from "@/data/pathways";
import type { DocumentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { docKey } from "@/lib/documents";


const STATUS_STYLE: Record<DocumentStatus, string> = {
  "not-started": "border-l-navy-500/30",
  "in-progress": "border-l-warn-700",
  ready: "border-l-brand-600",
};

export function DocumentsView() {
  const hydrated = useHydrated();
  const selected = useAppState((s) => s.selectedPathway);
  const docs = useAppState((s) => s.documents);
  const pathway = getPathway(selected);
  if (!hydrated) return <div className="h-96 animate-pulse rounded-2xl bg-surface" />;

  const setDoc = (key: string, patch: { status?: DocumentStatus; note?: string }) =>
    update((s) => ({
      ...s,
      documents: { ...s.documents, [key]: { status: s.documents[key]?.status ?? "not-started", note: s.documents[key]?.note, ...patch, updatedAt: new Date().toISOString() } },
    }));

  const items = pathway ? pathway.documents.map((d) => ({ d, key: docKey(pathway.slug, d) })) : [];
  const ready = items.filter((i) => docs[i.key]?.status === "ready").length;

  return (
    <div className="space-y-6">
      <Alert variant="warn">
        <ShieldAlert />
        <p>
          Track the <strong>status</strong> of your documents here. Don&apos;t store passport scans or identity documents in JapaPlan — keep them in a secure place you control.
        </p>
      </Alert>
      <Card>
        <CardContent className="grid gap-5 pt-5 sm:grid-cols-2 sm:items-end sm:pt-6">
          <PathwayPicker value={selected} />
          {pathway && (
            <div>
              <div className="mb-2 flex justify-between text-sm">
                <span className="font-medium">
                  {ready} of {items.length} documents ready
                </span>
              </div>
              <Progress value={items.length ? (ready / items.length) * 100 : 0} />
            </div>
          )}
        </CardContent>
      </Card>
      {!pathway ? (
        <Card>
          <CardHeader>
            <CardTitle>Choose a pathway to see its document checklist</CardTitle>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link href="/countries">Browse pathways</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>General document checklist — {pathway.shortName}</CardTitle>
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
      )}
    </div>
  );
}
