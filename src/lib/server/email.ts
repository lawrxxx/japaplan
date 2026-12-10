import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

export interface EmailSendInput {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailSendResult {
  ok: boolean;
  status: "sent" | "simulated" | "failed";
  providerId?: string;
  error?: string;
}

function unsubSecret(): string {
  return (process.env.APP_SECRET || process.env.BACHS_WEBHOOK_SECRET || process.env.ADMIN_PASSWORD || "japaplan-local-dev-secret").trim();
}

export function createUnsubscribeToken(email: string, channel: "email" | "whatsapp" | "all" = "all"): string {
  const payload = Buffer.from(JSON.stringify({ e: email.trim().toLowerCase(), c: channel }), "utf8").toString("base64url");
  const sig = createHmac("sha256", unsubSecret()).update(payload, "utf8").digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyUnsubscribeToken(token: string): { email: string; channel: "email" | "whatsapp" | "all" } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = createHmac("sha256", unsubSecret()).update(payload, "utf8").digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { e?: string; c?: string };
    if (typeof parsed.e !== "string" || !parsed.e.includes("@")) return null;
    const c = parsed.c === "email" || parsed.c === "whatsapp" ? parsed.c : "all";
    return { email: parsed.e, channel: c };
  } catch {
    return null;
  }
}

export function isEmailConfigured(): boolean {
  const key = (process.env.RESEND_API_KEY ?? "").trim();
  const mode = (process.env.EMAIL_MODE ?? "").trim().toLowerCase();
  return !!key && mode !== "log" && process.env.JAPAPLAN_E2E !== "1";
}

/**
 * Sends transactional or consented follow-up email via Resend REST API.
 * When RESEND_API_KEY is unset (or EMAIL_MODE=log / JAPAPLAN_E2E=1), safely simulates delivery
 * without sending live emails to real addresses during testing.
 */
export async function sendEmail(input: EmailSendInput): Promise<EmailSendResult> {
  if (!isEmailConfigured()) {
    return { ok: true, status: "simulated", providerId: `sim_email_${Date.now()}` };
  }
  const apiKey = process.env.RESEND_API_KEY!.trim();
  const from = (process.env.EMAIL_FROM || "JapaPlan <reports@japaplan.com>").trim();
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        text: input.text,
        html: input.html,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) {
      return { ok: false, status: "failed", error: body.message || `Resend returned ${res.status}` };
    }
    return { ok: true, status: "sent", providerId: body.id };
  } catch (err) {
    return { ok: false, status: "failed", error: err instanceof Error ? err.message : "Email network error" };
  }
}
