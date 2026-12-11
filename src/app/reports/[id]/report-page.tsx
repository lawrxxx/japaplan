"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, Download, Loader2, Printer, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { repo } from "@/lib/storage/repository";
import type { PremiumReport } from "@/lib/report-types";
import { generateReport, useEntitlements } from "@/lib/payments-client";
import { downloadReportPdf } from "@/lib/pdf";
import { ReportContent } from "@/components/premium/report-view";
import { countryName } from "@/data/countries";
import { formatDate } from "@/lib/utils";

export function ReportPage({ id }: { id: string }) {
  const [report, setReport] = useState<PremiumReport | null | undefined>(undefined);
  const ent = useEntitlements();
  const router = useRouter();
  const [busy, setBusy] = useState<"" | "pdf" | "regen">("");
  const [msg, setMsg] = useState("");
  const [pdfNotice, setPdfNotice] = useState("");
  const [pdfError, setPdfError] = useState("");

  useEffect(() => {
    repo.getReport(id).then((r) => setReport(r ?? null)).catch(() => setReport(null));
  }, [id]);

  if (report === undefined || ent.status === "idle" || ent.status === "loading") {
    return (
      <div className="flex items-center gap-2 text-sm text-muted">
        <Loader2 className="size-4 animate-spin" /> Loading and confirming your purchase…
      </div>
    );
  }
  if (report === null) {
    return (
      <Alert variant="warn">
        <p>
          This report isn&apos;t saved on this device. <Link href="/reports" className="font-medium underline">Go to your reports</Link>.
        </p>
      </Alert>
    );
  }
  // A stored report is only shown when the server has confirmed at least one of its purchases.
  const verified = report.products.some((p) => ent.grants.includes(p));
  if (!verified) {
    return (
      <Alert variant="warn">
        <div className="space-y-2">
          <p>{ent.status === "error" ? ent.error : "We couldn't confirm the purchase for this report on this device."}</p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => ent.refresh()}>Try again</Button>
            <Button size="sm" variant="ghost" asChild><Link href="/settings">Restore purchases</Link></Button>
          </div>
        </div>
      </Alert>
    );
  }

  const handleDownloadPdf = async () => {
    setBusy("pdf");
    setPdfError("");
    setPdfNotice("");
    const result = await downloadReportPdf(report);
    setBusy("");
    if (result.ok) {
      setPdfNotice(
        result.mode === "tab"
          ? "Your PDF opened in a new tab. Use your browser menu to save or share it."
          : `Downloaded ${result.filename}.`,
      );
    } else {
      setPdfError(result.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/reports" className="inline-flex items-center gap-1 text-sm text-muted hover:text-navy-950">
          <ChevronLeft className="size-4" /> All reports
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button onClick={handleDownloadPdf} disabled={!!busy}>
            {busy === "pdf" ? <Loader2 className="animate-spin" /> : <Download />}
            {busy === "pdf" ? "Preparing PDF..." : "Download PDF"}
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer /> Print
          </Button>
          <Button
            variant="outline"
            disabled={!!busy}
            onClick={async () => {
              setBusy("regen");
              setMsg("");
              const r = await generateReport();
              setBusy("");
              if (r.ok) router.push(`/reports/${r.report.id}`);
              else setMsg(r.message);
            }}
          >
            {busy === "regen" ? <Loader2 className="animate-spin" /> : <RefreshCw />} Regenerate
          </Button>
          <Button
            variant="ghost"
            aria-label="Delete report"
            onClick={async () => {
              if (!confirm("Delete this report from this device? You can regenerate it for free.")) return;
              await repo.deleteReport(report.id);
              router.push("/reports");
            }}
          >
            <Trash2 />
          </Button>
        </div>
      </div>
      {pdfError && (
        <Alert variant="warn" role="alert">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p>{pdfError}</p>
            <Button size="sm" variant="outline" onClick={handleDownloadPdf} disabled={!!busy} className="shrink-0 bg-white">
              <RefreshCw /> Try again
            </Button>
          </div>
        </Alert>
      )}
      {pdfNotice && !pdfError && (
        <Alert variant="success" role="status">
          <p>{pdfNotice}</p>
        </Alert>
      )}
      {msg && <Alert variant="danger"><p>{msg}</p></Alert>}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{countryName(report.destination)} migration report</h1>
        <p className="mt-1 text-sm text-muted">Generated {formatDate(report.generatedAt)}</p>
      </div>
      <ReportContent report={report} />
    </div>
  );
}
