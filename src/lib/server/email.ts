import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

export interface EmailSendInput {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
  /** Stable idempotency key so retries never produce duplicate emails in Resend. */
  idempotencyKey?: string;
}

export type EmailDeliveryStatus =
  | "queued"
  | "accepted"
  | "delivered"
  | "bounced"
  | "failed"
  | "simulated"
  | "unconfigured";

export interface EmailSendResult {
  ok: boolean;
  status: EmailDeliveryStatus;
  providerId?: string;
  error?: string;
  attempts: number;
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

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

export function isProductionRuntime(): boolean {
  return process.env.VERCEL_ENV === "production";
}

export function isSimulationForced(): boolean {
  const mode = (process.env.EMAIL_MODE ?? "").trim().toLowerCase();
  return mode === "log" || process.env.JAPAPLAN_E2E === "1";
}

export function isEmailConfigured(): boolean {
  const key = (process.env.RESEND_API_KEY ?? "").trim();
  return !!key && !isSimulationForced();
}

export function configuredEmailFrom(): string {
  return (process.env.EMAIL_FROM ?? "").trim() || "JapaPlan <onboarding@resend.dev>";
}

function configuredReplyTo(explicit?: string): string | undefined {
  const raw = (explicit || process.env.EMAIL_REPLY_TO || "").trim();
  return raw && SIMPLE_EMAIL_RE.test(raw) ? raw : undefined;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Sends transactional or consented follow-up email via Resend REST API.
 * - Never fakes "simulated" success in Vercel Production when RESEND_API_KEY is missing.
 * - Distinguishes provider acceptance ("accepted") from confirmed inbox delivery ("delivered" via webhook).
 * - Retries transient network/429/5xx failures up to 3 times using Resend Idempotency-Key so retries never send duplicates.
 */
/** Off switch: set EMAIL_DISABLED=true to stop all email sending (e.g. when the daily limit is hit). */
export function isEmailDisabled(): boolean {
  return ["1", "true", "yes", "on"].includes((process.env.EMAIL_DISABLED ?? "").trim().toLowerCase());
}

export async function sendEmail(input: EmailSendInput): Promise<EmailSendResult> {
  if (isEmailDisabled()) {
    return { ok: false, status: "unconfigured", error: "Email sending is switched off.", attempts: 0 };
  }
  const recipient = input.to.trim().toLowerCase();
  if (!SIMPLE_EMAIL_RE.test(recipient)) {
    return { ok: false, status: "failed", error: "Invalid recipient email address.", attempts: 0 };
  }

  if (isSimulationForced()) {
    return { ok: true, status: "simulated", providerId: `sim_email_${Date.now()}`, attempts: 1 };
  }

  const apiKey = (process.env.RESEND_API_KEY ?? "").trim();
  if (!apiKey) {
    if (isProductionRuntime()) {
      const error = "Email delivery is not configured on the server yet (RESEND_API_KEY is missing in Vercel Production).";
      console.error("[email]", error, { to: recipient, subject: input.subject });
      return { ok: false, status: "unconfigured", error, attempts: 0 };
    }
    return { ok: true, status: "simulated", providerId: `sim_email_${Date.now()}`, attempts: 1 };
  }

  const from = configuredEmailFrom();
  const replyTo = configuredReplyTo(input.replyTo);
  const maxAttempts = 3;
  let lastError = "Email delivery failed.";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      };
      if (input.idempotencyKey) {
        headers["Idempotency-Key"] = input.idempotencyKey;
      }

      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers,
        body: JSON.stringify({
          from,
          to: [recipient],
          subject: input.subject,
          text: input.text,
          html: input.html,
          ...(replyTo ? { reply_to: replyTo } : {}),
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      });

      const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
      if (res.ok && body.id) {
        return { ok: true, status: "accepted", providerId: body.id, attempts: attempt };
      }

      lastError = body.message || `Email provider returned HTTP ${res.status}`;
      console.error("[email] Resend error", {
        attempt,
        status: res.status,
        name: body.name,
        message: lastError,
        from,
        to: recipient,
      });

      // Retry only on rate limit or 5xx transient server errors.
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt === maxAttempts) {
        return { ok: false, status: "failed", error: lastError, attempts: attempt };
      }
      await sleep(attempt * 400);
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Network error contacting email provider";
      console.error("[email] Network failure", { attempt, error: lastError, to: recipient });
      if (attempt === maxAttempts) {
        return { ok: false, status: "failed", error: lastError, attempts: attempt };
      }
      await sleep(attempt * 400);
    }
  }

  return { ok: false, status: "failed", error: lastError, attempts: maxAttempts };
}

/**
 * Converts internal email provider or server errors into safe, plain-English messages
 * suitable for display to customers (never leaking Resend error payloads, API key status
 * or internal HTTP status codes).
 */
export function sanitizeEmailErrorForUser(
  status?: EmailDeliveryStatus | string | null,
  rawError?: string | null,
): string | null {
  if (!rawError && status !== "failed" && status !== "bounced" && status !== "unconfigured") {
    return null;
  }
  if (status === "unconfigured") {
    return "Email sending is temporarily paused on our server. Your report is safely saved at this link, so please bookmark or copy it.";
  }
  if (status === "bounced") {
    return "The receiving inbox rejected or bounced this email address. Check for typos below and update your email to resend.";
  }
  if (rawError && /invalid recipient|typo|ending of your email/i.test(rawError)) {
    return "That email address could not be reached. Check for typos below and update your email to resend.";
  }
  return "We could not deliver your report email just now. Check your email address below to update it, or copy this page link directly.";
}
