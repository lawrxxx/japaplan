import crypto from "node:crypto";

export interface SvixHeaders {
  svixId: string | null;
  svixTimestamp: string | null;
  svixSignature: string | null;
}

const MAX_TOLERANCE_SECONDS = 300;

/**
 * Verifies Resend (Svix) webhook signatures over the raw request body.
 * Spec: HMAC-SHA256 of `${svix-id}.${svix-timestamp}.${rawBody}` using the base64-decoded
 * signing secret (after stripping the optional `whsec_` prefix).
 */
export function verifyResendWebhookSignature(
  rawBody: string,
  headers: SvixHeaders,
  secret: string | undefined,
  nowMs = Date.now(),
): boolean {
  if (!secret || !secret.trim()) return false;
  const id = headers.svixId?.trim();
  const tsRaw = headers.svixTimestamp?.trim();
  const sigHeader = headers.svixSignature?.trim();
  if (!id || !tsRaw || !sigHeader) return false;

  const ts = Number(tsRaw);
  if (!Number.isFinite(ts)) return false;
  const nowSec = Math.floor(nowMs / 1000);
  if (Math.abs(nowSec - ts) > MAX_TOLERANCE_SECONDS) return false;

  const cleanSecret = secret.trim().startsWith("whsec_") ? secret.trim().slice(6) : secret.trim();
  let keyBytes: Buffer;
  try {
    keyBytes = Buffer.from(cleanSecret, "base64");
  } catch {
    return false;
  }
  if (keyBytes.length === 0) return false;

  const signedContent = `${id}.${tsRaw}.${rawBody}`;
  const expected = crypto.createHmac("sha256", keyBytes).update(signedContent, "utf8").digest("base64");
  const expectedBuf = Buffer.from(expected, "utf8");

  const candidates = sigHeader.split(/\s+/).filter(Boolean);
  for (const entry of candidates) {
    const [version, sig] = entry.split(",", 2);
    if (version !== "v1" || !sig) continue;
    const sigBuf = Buffer.from(sig, "utf8");
    if (sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return true;
    }
  }
  return false;
}
