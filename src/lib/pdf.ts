"use client";

import type { PremiumReport } from "./report-types";

export const PDF_ERROR_MESSAGE =
  "We couldn't prepare your PDF right now. Your full report is still available here. Please try again shortly.";

export type PdfDownloadResult =
  | { ok: true; filename: string; mode: "download" | "tab" }
  | { ok: false; message: string };

export function tokenReportPdfUrls(token: string, ref?: string | null) {
  const base = `/api/reports/access/${encodeURIComponent(token)}/pdf`;
  const cleanRef = ref?.trim();
  const downloadQs = new URLSearchParams();
  const inlineQs = new URLSearchParams({ disposition: "inline" });
  if (cleanRef) {
    downloadQs.set("ref", cleanRef);
    inlineQs.set("ref", cleanRef);
  }
  const dq = downloadQs.toString();
  const iq = inlineQs.toString();
  return {
    downloadUrl: dq ? `${base}?${dq}` : base,
    inlineUrl: `${base}?${iq}`,
  };
}

function isIosOrInAppBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && typeof navigator.maxTouchPoints === "number" && navigator.maxTouchPoints > 1);
  const isInApp = /FBAN|FBAV|Instagram|WhatsApp|Line\/|MicroMessenger|Twitter|Snapchat|GSA\/|CriOS|FxiOS/i.test(ua);
  return isIos || isInApp;
}

function filenameFromDisposition(header: string | null, fallbackDate?: string): string {
  if (header) {
    const quoted = /filename="([^"]+)"/i.exec(header);
    if (quoted?.[1]) return quoted[1];
    const bare = /filename=([^;\s]+)/i.exec(header);
    if (bare?.[1]) return bare[1].replace(/^["']|["']$/g, "");
  }
  const datePart =
    fallbackDate && /^\d{4}-\d{2}-\d{2}/.test(fallbackDate)
      ? fallbackDate.slice(0, 10)
      : new Date().toISOString().slice(0, 10);
  return `japaplan-full-migration-report-${datePart}.pdf`;
}

async function verifyPdfResponse(res: Response, fallbackDate?: string): Promise<{ blob: Blob; filename: string } | null> {
  if (!res.ok) return null;
  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  if (!contentType.includes("application/pdf")) return null;
  const blob = await res.blob();
  if (blob.size < 500) return null;
  const headerText = await blob.slice(0, 5).text();
  if (headerText !== "%PDF-") return null;
  return {
    blob,
    filename: filenameFromDisposition(res.headers.get("content-disposition"), fallbackDate),
  };
}

function triggerBlobDownload(blob: Blob, filename: string): "download" | "tab" {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener noreferrer";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Keep the blob URL alive long enough for slower mobile download managers to finish reading it.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return "download";
}

/**
 * Downloads the verified Full Migration Report PDF for a token-backed report (/report/[token]).
 * Validates that the server returned a real application/pdf file before reporting success,
 * and uses native HTTP PDF delivery on iOS / mobile in-app browsers where blob downloads fail.
 */
export async function downloadTokenReportPdf(
  token: string,
  ref?: string | null,
  generatedAt?: string,
): Promise<PdfDownloadResult> {
  const { downloadUrl } = tokenReportPdfUrls(token, ref);

  try {
    const res = await fetch(downloadUrl, {
      method: "GET",
      cache: "no-store",
      credentials: "same-origin",
      headers: { Accept: "application/pdf" },
    });

    const verified = await verifyPdfResponse(res, generatedAt);
    if (!verified) {
      return { ok: false, message: PDF_ERROR_MESSAGE };
    }

    if (isIosOrInAppBrowser()) {
      // iOS Safari, iOS Chrome and mobile in-app browsers block synthetic <a download="blob:...">.
      // Navigating to the verified attachment endpoint is never blocked by Safari's popup blocker
      // and keeps the current report page open while triggering the native OS PDF download.
      window.location.assign(downloadUrl);
      return { ok: true, filename: verified.filename, mode: "download" };
    }

    const mode = triggerBlobDownload(verified.blob, verified.filename);
    return { ok: true, filename: verified.filename, mode };
  } catch {
    return { ok: false, message: PDF_ERROR_MESSAGE };
  }
}

/** Downloads the Free Migration Report PDF for a token-backed report. No payment is needed. */
export async function downloadFreeReportPdf(token: string, generatedAt?: string): Promise<PdfDownloadResult> {
  const url = `/api/reports/access/${encodeURIComponent(token)}/free-pdf`;
  try {
    const res = await fetch(url, {
      method: "GET",
      cache: "no-store",
      credentials: "same-origin",
      headers: { Accept: "application/pdf" },
    });
    const verified = await verifyPdfResponse(res, generatedAt);
    if (!verified) {
      return { ok: false, message: "We couldn't prepare your PDF right now. Please try again shortly." };
    }
    if (isIosOrInAppBrowser()) {
      window.location.assign(url);
      return { ok: true, filename: verified.filename, mode: "download" };
    }
    return { ok: true, filename: verified.filename, mode: triggerBlobDownload(verified.blob, verified.filename) };
  } catch {
    return { ok: false, message: "We couldn't prepare your PDF right now. Please try again shortly." };
  }
}

/**
 * Downloads the verified Full Migration Report PDF for local-device reports (/reports/[id])
 * via the server-verified POST /api/reports/pdf endpoint.
 */
export async function downloadReportPdf(report: PremiumReport): Promise<PdfDownloadResult> {
  if (!report.references?.length) {
    return { ok: false, message: PDF_ERROR_MESSAGE };
  }

  try {
    const res = await fetch("/api/reports/pdf", {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/pdf" },
      body: JSON.stringify({
        references: report.references,
        profile: report.profile,
        pathwaySlug: report.pathwaySlug || "",
        calculator: null,
        disposition: "attachment",
      }),
    });

    const verified = await verifyPdfResponse(res, report.generatedAt);
    if (!verified) {
      return { ok: false, message: PDF_ERROR_MESSAGE };
    }

    if (isIosOrInAppBrowser()) {
      const url = URL.createObjectURL(verified.blob);
      const opened = window.open(url, "_blank", "noopener,noreferrer");
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      if (opened) {
        return { ok: true, filename: verified.filename, mode: "tab" };
      }
    }

    const mode = triggerBlobDownload(verified.blob, verified.filename);
    return { ok: true, filename: verified.filename, mode };
  } catch {
    return { ok: false, message: PDF_ERROR_MESSAGE };
  }
}
