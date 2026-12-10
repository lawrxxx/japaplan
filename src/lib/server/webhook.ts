import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Bachs webhook signatures (https://docs.bachs.io/guides/webhooks/overview, "How the signature works"):
 *  - X-Bachs-Signature-V2: `t={timestamp},v1={hex}` — repeats `v1=` once per currently valid secret
 *    (accept if ANY matches, so secret rotation keeps working). Preferred.
 *  - X-Bachs-Timestamp + X-Bachs-Signature: the same digest, kept for compatibility.
 * The digest is HMAC-SHA256 (hex) of `"{timestamp}.{raw_body}"`, keyed with the endpoint's
 * signing secret. Deliveries older than 5 minutes are rejected as possible replays.
 */
export const SIGNATURE_TOLERANCE_S = 300;

function safeEqualHex(expected: string, given: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(given.trim(), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function signPayload(raw: string, timestamp: number | string, secret: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${raw}`, "utf8").digest("hex");
}

export type SignatureCheck = { ok: true; timestamp: number } | { ok: false; reason: "no_secret" | "missing" | "malformed" | "stale" | "mismatch" };

export function verifyBachsSignature(raw: string, headers: Headers, secret: string | undefined, nowS = Math.floor(Date.now() / 1000)): SignatureCheck {
  if (!secret) return { ok: false, reason: "no_secret" };
  let timestamp: number;
  let candidates: string[];
  const v2 = headers.get("x-bachs-signature-v2");
  if (v2) {
    const parts = v2.split(",").map((p) => p.trim());
    const t = parts.find((p) => p.startsWith("t="))?.slice(2);
    candidates = parts.filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
    if (!t || !/^\d{9,11}$/.test(t) || !candidates.length) return { ok: false, reason: "malformed" };
    timestamp = Number(t);
  } else {
    const t = headers.get("x-bachs-timestamp");
    const sig = headers.get("x-bachs-signature");
    if (!t || !sig) return { ok: false, reason: "missing" };
    if (!/^\d{9,11}$/.test(t.trim())) return { ok: false, reason: "malformed" };
    timestamp = Number(t.trim());
    candidates = [sig];
  }
  if (Math.abs(nowS - timestamp) > SIGNATURE_TOLERANCE_S) return { ok: false, reason: "stale" };
  const expected = signPayload(raw, timestamp, secret);
  return candidates.some((c) => safeEqualHex(expected, c)) ? { ok: true, timestamp } : { ok: false, reason: "mismatch" };
}
