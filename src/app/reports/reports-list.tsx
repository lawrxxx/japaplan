"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { repo } from "@/lib/storage/repository";
import type { PremiumReport } from "@/lib/report-types";
import { generateReport, useEntitlements } from "@/lib/payments-client";
import { products } from "@/data/products";
import { countryName } from "@/data/countries";
import { formatDate, formatNaira } from "@/lib/utils";
import { useAppState } from "@/lib/storage/local-store";

export function ReportsList() {
  const [reports, setReports] = useState<PremiumReport[] | null>(null);
  const ent = useEntitlements();
  const receipts = useAppState((s) => s.receipts);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    repo.listReports().then(setReports).catch(() => setReports([]));
  }, []);

  const create = async () => {
    setBusy(true);
    setErr("");
    const r = await generateReport();
    setBusy(false);
    if (r.ok) router.push(`/reports/${r.report.id}`);
    else setErr(r.message);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Purchased features</CardTitle>
            <CardDescription>Confirmed with our payment provider each time you open JapaPlan.</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => ent.refresh()} disabled={ent.status === "loading"}>
            {ent.status === "loading" ? <Loader2 className="animate-spin" /> : <RefreshCw />} Re-check
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {ent.status === "error" && <Alert variant="warn"><p>{ent.error}</p></Alert>}
          {receipts.length === 0 ? (
            <p className="text-sm text-muted">
              No purchases on this device yet. Bought on another device?{" "}
              <Link href="/settings" className="text-brand-700 hover:underline">Restore purchases</Link>.
            </p>
          ) : (
            <ul className="divide-y">
              {receipts.map((r) => {
                const confirmed = ent.receipts.some((x) => x.reference === r.reference);
                return (
                  <li key={r.reference} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <div>
                      <p className="font-medium">{products[r.productId].name}</p>
                      <p className="font-mono text-xs text-muted">{r.reference}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="tabular-nums">{formatNaira(r.amountKobo / 100)}</span>
                      {ent.status === "ready" && (confirmed ? <Badge variant="brand">Verified</Badge> : <Badge variant="danger">Not verified</Badge>)}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {ent.grants.length > 0 && (
            <Button onClick={create} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <FileText />} Generate a new report from my current profile
            </Button>
          )}
          {err && <p className="text-sm text-danger-600" role="alert">{err}</p>}
        </CardContent>
      </Card>

      <div>
        <h2 className="text-lg font-semibold">Saved reports</h2>
        {reports === null ? (
          <div className="mt-4 h-24 animate-pulse rounded-2xl bg-surface" />
        ) : reports.length === 0 ? (
          <p className="mt-2 text-sm text-muted">
            No reports saved on this device. {ent.grants.length ? "Generate one above." : <Link href="/plan" className="text-brand-700 hover:underline">See what a report includes</Link>}
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {reports.map((r) => (
              <Link key={r.id} href={`/reports/${r.id}`}>
                <Card className="h-full transition-shadow hover:shadow-[var(--shadow-raised)]">
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <FileText className="size-4 text-muted" />
                      <CardTitle className="text-sm">{countryName(r.destination)} migration report</CardTitle>
                    </div>
                    <CardDescription>Generated {formatDate(r.generatedAt)}</CardDescription>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {r.eligibility && <Badge>Eligibility</Badge>}
                      {r.budget && <Badge>Budget</Badge>}
                      {r.roadmap && <Badge>Roadmap</Badge>}
                    </div>
                  </CardHeader>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
