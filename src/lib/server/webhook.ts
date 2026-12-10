import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

export const WEBHOOK_TOLERANCE_SECONDS = 300;

function safeHexEqual(expected: string, candidate: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(candidate.trim().toLowerCase(), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

function computeDigest(timestamp: number, rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${rawBody}`, "utf8").digest("hex");
}

function withinTolerance(timestamp: number, nowSec: number, toleranceSec: number): boolean {
  return Number.isSafeInteger(timestamp) && timestamp > 0 && Math.abs(nowSec - timestamp) <= toleranceSec;
}

export interface WebhookHeaders {
  signatureV2?: string | null;
  signatureV1?: string | null;
  timestamp?: string | null;
}

/**
 * Verify a Bachs webhook delivery signature.
 *
 * Docs: https://docs.bachs.io/guides/webhooks/overview#how-the-signature-works
 *  - Prefers `X-Bachs-Signature-V2` (`t=<unix>,v1=<hex>[,v1=<hex>...]`), accepting any matching
 *    `v1` digest so secret rotation works seamlessly.
 *  - Falls back to `X-Bachs-Signature` + `X-Bachs-Timestamp` when the V2 header is absent.
 *  - Enforces a 300-second replay tolerance and constant-time comparison.
 */
export function validBachsSignature(
  rawBody: string,
  headers: WebhookHeaders,
  secret: string | undefined,
  opts: { nowSec?: number; toleranceSec?: number } = {},
): boolean {
  if (!secret) return false;
  const nowSec = opts.nowSec ?? Math.floor(Date.now() / 1000);
  const toleranceSec = opts.toleranceSec ?? WEBHOOK_TOLERANCE_SECONDS;

  const v2 = headers.signatureV2?.trim();
  if (v2) {
    let timestamp: number | null = null;
    const v1Sigs: string[] = [];
    for (const part of v2.split(",")) {
      const idx = part.indexOf("=");
      if (idx <= 0) continue;
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      if (k === "t" && /^\d+$/.test(v)) timestamp = Number.parseInt(v, 10);
      else if (k === "v1" && v) v1Sigs.push(v);
    }
    if (timestamp === null || !v1Sigs.length || !withinTolerance(timestamp, nowSec, toleranceSec)) {
      return false;
    }
    const expected = computeDigest(timestamp, rawBody, secret);
    return v1Sigs.some((sig) => safeHexEqual(expected, sig));
  }

  const v1 = headers.signatureV1?.trim();
  const tsRaw = headers.timestamp?.trim();
  if (!v1 || !tsRaw || !/^\d+$/.test(tsRaw)) return false;
  const timestamp = Number.parseInt(tsRaw, 10);
  if (!withinTolerance(timestamp, nowSec, toleranceSec)) return false;
  const expected = computeDigest(timestamp, rawBody, secret);
  return safeHexEqual(expected, v1);
}
