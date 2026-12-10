import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

/** Paystack signs webhooks with an HMAC-SHA512 of the raw request body, keyed with the secret key. */
export function validSignature(raw: string, signature: string | null, secret: string | undefined): boolean {
  if (!signature || !secret) return false;
  const expected = createHmac("sha512", secret).update(raw).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
