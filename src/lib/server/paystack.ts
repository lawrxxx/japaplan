import "server-only";

import crypto from "node:crypto";
import { normaliseSecret } from "./bachs";

export const PAYSTACK_LIVE_BASE = "https://api.paystack.co";

/**
 * Why Paystack payments can't run on this server. Safe to expose: never contains a key.
 *  - missing:            PAYSTACK_SECRET_KEY is not set
 *  - invalid_format:     PAYSTACK_SECRET_KEY is not a sk_live_... or sk_test_... secret key
 *  - test_in_production: a test key was configured when VERCEL_ENV=production
 *  - invalid_base_url:   PAYSTACK_BASE_URL is malformed or points to localhost outside E2E
 *  - mode_mismatch:      PAYSTACK_PUBLIC_KEY test/live mode disagrees with PAYSTACK_SECRET_KEY
 *  - rejected:           Paystack returned 401 (revoked/wrong key) or 403
 */
export type PaystackConfigReason =
  | "missing"
  | "invalid_format"
  | "test_in_production"
  | "invalid_base_url"
  | "mode_mismatch"
  | "rejected";

export class PaystackConfigError extends Error {
  constructor(public reason: PaystackConfigReason) {
    super(`Paystack is not configured on the server (${reason}).`);
  }
}

/** Paystack couldn't be reached, timed out, or had a server-side outage. Safe to retry or switch providers. */
export class PaystackUnavailableError extends Error {
  constructor(public kind: "network" | "timeout" | "outage", detail: string) {
    super(`Paystack unavailable (${kind}): ${detail}`);
  }
}

const SECRET_KEY_RE = /^sk_(test|live)_[A-Za-z0-9_-]{8,}$/;
const PUBLIC_KEY_RE = /^pk_(test|live)_[A-Za-z0-9_-]{8,}$/;

/**
 * Paystack docs: "Unique transaction reference. Only -, ., = and alphanumeric characters allowed."
 * New JapaPlan Paystack references use `jp-ps-...` (alphanumeric + hyphen only).
 * Legacy pre-migration Paystack references (`jp_...`) are also accepted for read-only verification/recovery.
 */
export const PAYSTACK_REF_RE = /^jp-ps-[a-z0-9-]{8,80}$/;
export const LEGACY_PAYSTACK_REF_RE = /^jp_[a-z0-9_]{8,80}$/;

export function isNewPaystackReference(ref: unknown): ref is string {
  return typeof ref === "string" && PAYSTACK_REF_RE.test(ref);
}

export function isPaystackReference(ref: unknown): ref is string {
  return typeof ref === "string" && (PAYSTACK_REF_RE.test(ref) || LEGACY_PAYSTACK_REF_RE.test(ref));
}

function isLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "::1" || h === "[::1]" || h.endsWith(".localhost");
}

export function paystackConfig(env: Record<string, string | undefined> = process.env):
  | { ok: true; mode: "test" | "live"; baseUrl: string; secretKey: string; publicKey: string | null }
  | { ok: false; reason: Exclude<PaystackConfigReason, "rejected"> } {
  const secretKey = normaliseSecret(env.PAYSTACK_SECRET_KEY);
  if (!secretKey) return { ok: false, reason: "missing" };
  const secretMatch = secretKey.match(SECRET_KEY_RE);
  if (!secretMatch) return { ok: false, reason: "invalid_format" };
  const mode = secretMatch[1] as "test" | "live";

  const isVercelProd = env.VERCEL_ENV === "production";
  if (mode === "test" && isVercelProd) {
    return { ok: false, reason: "test_in_production" };
  }

  const publicKey = normaliseSecret(env.PAYSTACK_PUBLIC_KEY) || null;
  if (publicKey) {
    const pubMatch = publicKey.match(PUBLIC_KEY_RE);
    if (!pubMatch) return { ok: false, reason: "invalid_format" };
    if (pubMatch[1] !== mode) return { ok: false, reason: "mode_mismatch" };
  }

  const rawBase = normaliseSecret(env.PAYSTACK_BASE_URL) || PAYSTACK_LIVE_BASE;
  let url: URL;
  try {
    url = new URL(rawBase);
  } catch {
    return { ok: false, reason: "invalid_base_url" };
  }

  const allowMock = env.JAPAPLAN_E2E === "1" && !isVercelProd;
  const local = isLocalHost(url.hostname);
  if (local) {
    if (!allowMock || (url.protocol !== "http:" && url.protocol !== "https:")) {
      return { ok: false, reason: "invalid_base_url" };
    }
  } else {
    if (url.protocol !== "https:") return { ok: false, reason: "invalid_base_url" };
    if (url.hostname.toLowerCase() !== "api.paystack.co") {
      return { ok: false, reason: "invalid_base_url" };
    }
  }

  return { ok: true, mode, baseUrl: rawBase.replace(/\/+$/, ""), secretKey, publicKey };
}

let rejectedAt = 0;
export function paystackRecentlyRejected(): boolean {
  return Date.now() - rejectedAt < 10 * 60_000;
}
export function resetPaystackStateForTests() {
  rejectedAt = 0;
}

const logged = new Set<string>();
export function logPaystackProblem(reason: string) {
  if (logged.has(reason)) return;
  logged.add(reason);
  console.error(`[paystack] payments disabled: ${reason} (env: ${process.env.VERCEL_ENV ?? process.env.NODE_ENV})`);
}

function resolvedConfig() {
  const cfg = paystackConfig();
  if (!cfg.ok) {
    logPaystackProblem(cfg.reason);
    throw new PaystackConfigError(cfg.reason);
  }
  return cfg;
}

export interface PaystackApiEnvelope<T> {
  status?: boolean;
  message?: string;
  data?: T;
  code?: string;
}

export interface PaystackInitData {
  authorization_url: string;
  access_code: string;
  reference: string;
}

export interface PaystackTransaction {
  id?: number | string;
  status: string;
  reference: string;
  amount: number;
  currency: string;
  channel?: string | null;
  gateway_response?: string | null;
  paid_at?: string | null;
  created_at?: string | null;
  customer?: { email?: string | null; first_name?: string | null; last_name?: string | null } | null;
  metadata?: unknown;
}

const TIMEOUT_MS = 20_000;

async function call<T>(
  path: string,
  init: RequestInit = {},
): Promise<{ ok: true; status: number; data: T } | { ok: false; status: number; message: string; code?: string }> {
  const cfg = resolvedConfig();
  const route = path.split("?")[0].replace(/\/transaction\/verify\/[^/]+$/, "/transaction/verify/:reference");
  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${cfg.secretKey}`,
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    const timeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    console.error(`[paystack] ${route}: ${timeout ? "timed out" : "network error"}`, err instanceof Error ? err.message : err);
    throw new PaystackUnavailableError(timeout ? "timeout" : "network", route);
  }

  let body: PaystackApiEnvelope<T> | null = null;
  try {
    body = (await res.json()) as PaystackApiEnvelope<T>;
  } catch {
    body = null;
  }

  if (res.status === 401 || res.status === 403) {
    rejectedAt = Date.now();
    console.error(`[paystack] ${new Date().toISOString()} ${route}: ${res.status} ${body?.message ?? ""}`.trim());
    throw new PaystackConfigError("rejected");
  }
  if (res.status >= 500) {
    console.error(`[paystack] ${new Date().toISOString()} ${route}: ${res.status} ${body?.message ?? ""}`.trim());
    throw new PaystackUnavailableError("outage", `${route} ${res.status}`);
  }
  if (!res.ok || !body?.status || !body.data) {
    const message = body?.message || `Unexpected response from Paystack (${res.status})`;
    if (res.status !== 404) {
      console.error(`[paystack] ${new Date().toISOString()} ${route}: ${res.status} ${message}`.trim());
    }
    return { ok: false, status: res.status, message, code: body?.code };
  }
  return { ok: true, status: res.status, data: body.data };
}

/**
 * Initialize a Paystack transaction on the server.
 * Docs: https://paystack.com/docs/api/transaction/#initialize
 * Amount is always passed in kobo (NGN * 100) as a string/integer per Paystack spec.
 */
export async function initializePaystackTransaction(input: {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  cancelUrl: string;
  metadata: Record<string, unknown>;
}) {
  return call<PaystackInitData>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: input.email,
      amount: String(Math.max(0, Math.round(input.amountKobo))),
      currency: "NGN",
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: {
        ...input.metadata,
        cancel_action: input.cancelUrl,
      },
    }),
  });
}

/**
 * Verify a Paystack transaction by its reference.
 * Docs: https://paystack.com/docs/api/transaction/#verify
 */
export async function verifyPaystackTransaction(reference: string) {
  return call<PaystackTransaction>(`/transaction/verify/${encodeURIComponent(reference)}`);
}

/** Turn a failed Paystack initialization response into an actionable plain-English message. */
export function paystackInitFailure(status: number, message: string): { error: string; code: string; retryable: boolean } {
  const lower = message.toLowerCase();
  if (/duplicate|reference/.test(lower)) {
    return {
      error: "This payment attempt could not be started with that reference. Please try again or switch payment providers.",
      code: "reference",
      retryable: true,
    };
  }
  if (/email/.test(lower)) {
    return {
      error: "Paystack did not accept that email address. Check it for typos and try again.",
      code: "invalid_email",
      retryable: true,
    };
  }
  if (/currency/.test(lower)) {
    return {
      error: "Naira payments are not available on Paystack right now. Please try Bachs instead.",
      code: "currency",
      retryable: false,
    };
  }
  if (status === 429) {
    return {
      error: "Too many payment requests right now. Wait a moment and try again.",
      code: "rate_limited",
      retryable: true,
    };
  }
  return {
    error: "We could not start your payment with Paystack. Please try again or choose another payment option.",
    code: "init_failed",
    retryable: true,
  };
}

const DEFAULT_TOLERANCE_SECONDS = 300;
const HEX_SHA512_RE = /^[a-f0-9]{128}$/i;

function timingSafeHexEqual(expectedHex: string, candidateHex: string): boolean {
  if (!HEX_SHA512_RE.test(candidateHex)) return false;
  const a = Buffer.from(expectedHex.toLowerCase(), "hex");
  const b = Buffer.from(candidateHex.toLowerCase(), "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Verify a Paystack webhook signature per https://paystack.com/docs/payments/webhooks/
 *
 * Supports both official Paystack verification formats:
 *  1. `Paystack-Signature` header (`t=<unix_sec>,v1=<key_id>:<hex_sha512>`) signed with
 *     `PAYSTACK_WEBHOOK_SECRET` over `${t}.${rawBody}` with a 300-second replay tolerance.
 *  2. Legacy `X-Paystack-Signature` header (`<hex_sha512>`) signed with `PAYSTACK_SECRET_KEY`
 *     over `rawBody` when `Paystack-Signature` is absent.
 */
export function validPaystackSignature(
  rawBody: string,
  headers: {
    paystackSignature?: string | null;
    xPaystackSignature?: string | null;
  },
  secrets: {
    webhookSecret?: string;
    secretKey?: string;
  } = {
    webhookSecret: normaliseSecret(process.env.PAYSTACK_WEBHOOK_SECRET) || undefined,
    secretKey: normaliseSecret(process.env.PAYSTACK_SECRET_KEY) || undefined,
  },
  nowSeconds = Math.floor(Date.now() / 1000),
  toleranceSeconds = DEFAULT_TOLERANCE_SECONDS,
): boolean {
  const webhookSecret = normaliseSecret(secrets.webhookSecret);
  const secretKey = normaliseSecret(secrets.secretKey);

  // 1. Modern Paystack-Signature header (HMAC-SHA512 over `${t}.${rawBody}` with whsec_ signing secret)
  const v2 = headers.paystackSignature?.trim();
  if (v2 && webhookSecret) {
    let ts: string | null = null;
    const sigs: string[] = [];
    for (const part of v2.split(",")) {
      const idx = part.indexOf("=");
      if (idx <= 0) continue;
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      if (k === "t" && v) ts = v;
      if (k === "v1" && v) {
        const colon = v.indexOf(":");
        sigs.push(colon > 0 ? v.slice(colon + 1).trim() : v);
      }
    }
    if (ts && sigs.length) {
      const tsNum = Number.parseInt(ts, 10);
      if (Number.isFinite(tsNum) && Math.abs(nowSeconds - tsNum) <= toleranceSeconds) {
        const expected = crypto.createHmac("sha512", webhookSecret).update(`${ts}.${rawBody}`).digest("hex");
        if (sigs.some((candidate) => timingSafeHexEqual(expected, candidate))) {
          return true;
        }
      }
    }
    return false;
  }

  // 2. Classic X-Paystack-Signature header (HMAC-SHA512 over rawBody with secret key)
  const v1 = headers.xPaystackSignature?.trim();
  if (v1) {
    const keys = [secretKey, webhookSecret].filter(Boolean);
    for (const k of keys) {
      const expected = crypto.createHmac("sha512", k).update(rawBody).digest("hex");
      if (timingSafeHexEqual(expected, v1)) return true;
    }
  }

  return false;
}
