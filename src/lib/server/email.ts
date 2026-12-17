import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed unsubscribe tokens. JapaPlan no longer sends email; these stay so that unsubscribe links
 * in emails sent before email was switched off keep working.
 */
function primaryUnsubSecret(): string {
  return (process.env.APP_SECRET || process.env.BACHS_WEBHOOK_SECRET || process.env.ADMIN_PASSWORD || "japaplan-local-dev-secret").trim();
}

function unsubVerifySecrets(): string[] {
  const candidates = [
    process.env.APP_SECRET?.trim(),
    process.env.BACHS_WEBHOOK_SECRET?.trim(),
    process.env.ADMIN_PASSWORD?.trim(),
  ].filter((v): v is string => Boolean(v));
  if (candidates.length === 0) candidates.push("japaplan-local-dev-secret");
  return [...new Set(candidates)];
}

export function createUnsubscribeToken(email: string, channel: "email" | "whatsapp" | "all" = "all"): string {
  const payload = Buffer.from(JSON.stringify({ e: email.trim().toLowerCase(), c: channel }), "utf8").toString("base64url");
  const sig = createHmac("sha256", primaryUnsubSecret()).update(payload, "utf8").digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyUnsubscribeToken(token: string): { email: string; channel: "email" | "whatsapp" | "all" } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const a = Buffer.from(sig, "utf8");
  const valid = unsubVerifySecrets().some((secret) => {
    const expected = createHmac("sha256", secret).update(payload, "utf8").digest("base64url");
    const b = Buffer.from(expected, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  });
  if (!valid) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { e?: string; c?: string };
    if (typeof parsed.e !== "string" || !parsed.e.includes("@")) return null;
    const c = parsed.c === "email" || parsed.c === "whatsapp" ? parsed.c : "all";
    return { email: parsed.e, channel: c };
  } catch {
    return null;
  }
}
