import "server-only";

import type { BachsCorridor } from "@/data/payment-methods";

export const BACHS_LIVE_BASE = "https://api.bachs.io";
export const BACHS_SANDBOX_BASE = "https://sandbox-api.bachs.io";

/**
 * Why payments can't run on this server. Safe to expose: never contains the key.
 *  - missing:               BACHS_API_KEY is not set
 *  - invalid_format:        BACHS_API_KEY isn't a sk_live_… or sk_sandbox_… secret key
 *  - sandbox_in_production: a sandbox key was configured when VERCEL_ENV=production
 *  - invalid_base_url:      BACHS_BASE_URL is malformed or points to localhost outside E2E
 *  - mode_mismatch:         sk_live_ paired with sandbox URL or sk_sandbox_ paired with live URL
 *  - rejected:              Bachs returned 401 (revoked/wrong key) or 403 (missing scope)
 */
export type BachsConfigReason =
  | "missing"
  | "invalid_format"
  | "sandbox_in_production"
  | "invalid_base_url"
  | "mode_mismatch"
  | "rejected";

export class BachsConfigError extends Error {
  constructor(public reason: BachsConfigReason) {
    super(`Bachs is not configured on the server (${reason}).`);
  }
}

/** Bachs couldn't be reached, timed out, or had a server-side outage. Safe to retry. */
export class BachsUnavailableError extends Error {
  constructor(public kind: "network" | "timeout" | "outage", detail: string) {
    super(`Bachs unavailable (${kind}): ${detail}`);
  }
}

const KEY_RE = /^sk_(sandbox|live)_[A-Za-z0-9_-]{8,}$/;

/** Strip accidental copy-paste noise (spaces, line breaks, wrapping quotes). */
export function normaliseSecret(raw: string | undefined): string {
  return (raw ?? "").trim().replace(/^["']+|["']+$/g, "").trim();
}

function isLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "::1" || h === "[::1]" || h.endsWith(".localhost");
}

export function bachsConfig(env: Record<string, string | undefined> = process.env):
  | { ok: true; mode: "sandbox" | "live"; baseUrl: string; key: string }
  | { ok: false; reason: Exclude<BachsConfigReason, "rejected"> } {
  const key = normaliseSecret(env.BACHS_API_KEY);
  if (!key) return { ok: false, reason: "missing" };
  const match = key.match(KEY_RE);
  if (!match) return { ok: false, reason: "invalid_format" };
  const mode = match[1] as "sandbox" | "live";

  const isVercelProd = env.VERCEL_ENV === "production";
  if (mode === "sandbox" && isVercelProd) {
    return { ok: false, reason: "sandbox_in_production" };
  }

  const rawBase = normaliseSecret(env.BACHS_BASE_URL) || (mode === "live" ? BACHS_LIVE_BASE : BACHS_SANDBOX_BASE);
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
    const host = url.hostname.toLowerCase();
    if (host !== "api.bachs.io" && host !== "sandbox-api.bachs.io") {
      return { ok: false, reason: "invalid_base_url" };
    }
    if (mode === "live" && host === "sandbox-api.bachs.io") return { ok: false, reason: "mode_mismatch" };
    if (mode === "sandbox" && host === "api.bachs.io") return { ok: false, reason: "mode_mismatch" };
  }

  const baseUrl = rawBase.replace(/\/+$/, "");
  return { ok: true, mode, baseUrl, key };
}

let rejectedAt = 0;
export function keyRecentlyRejected(): boolean {
  return Date.now() - rejectedAt < 10 * 60_000;
}
export function resetBachsStateForTests() {
  rejectedAt = 0;
  settingsCache = null;
}

const logged = new Set<string>();
export function logConfigProblem(reason: string) {
  if (logged.has(reason)) return;
  logged.add(reason);
  console.error(`[bachs] payments disabled: ${reason} (env: ${process.env.VERCEL_ENV ?? process.env.NODE_ENV})`);
}

function resolvedConfig() {
  const cfg = bachsConfig();
  if (!cfg.ok) {
    logConfigProblem(cfg.reason);
    throw new BachsConfigError(cfg.reason);
  }
  return cfg;
}

/** Format integer kobo into a 2-decimal major-unit string required by Bachs (e.g. 50000 -> "500.00"). */
export function formatKoboAsDecimal(kobo: number): string {
  const safe = Math.max(0, Math.round(kobo));
  const major = Math.floor(safe / 100);
  const minor = safe % 100;
  return `${major}.${String(minor).padStart(2, "0")}`;
}

/** Parse a Bachs decimal amount string (e.g. "3000.00" or "507.50") into exact integer kobo, or null if invalid. */
export function parseDecimalToKobo(raw: unknown): number | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  const m = s.match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!m) return null;
  const major = Number.parseInt(m[1], 10);
  const minorStr = (m[2] ?? "").padEnd(2, "0");
  const minor = Number.parseInt(minorStr, 10);
  const kobo = major * 100 + minor;
  return Number.isSafeInteger(kobo) ? kobo : null;
}

export interface BachsErrorBody {
  detail?: string;
  error_code?: string;
  errors?: { field?: string; message?: string; type?: string; code?: string }[];
  doc_url?: string;
}

export interface BachsCheckoutCreateResponse {
  checkout_id: string;
  checkout_url: string;
  status: "open" | "completed" | "expired" | "cancelled" | string;
  expires_at?: string | null;
  created_at?: string;
  reference?: string | null;
}

export interface BachsCharge {
  payment_id?: string;
  id?: string;
  status: string;
  amount: string;
  amount_paid?: string | null;
  amount_remaining?: string | null;
  currency: string;
  failure_message?: string | null;
  payment_method?: string | null;
  customer?: { name?: string | null; email?: string | null } | null;
  completed_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface BachsCheckoutSession {
  checkout_id: string;
  status: "open" | "completed" | "expired" | "cancelled" | string;
  payment_status?: string | null;
  amount: string;
  currency: string;
  billing_currency?: string | null;
  reference?: string | null;
  charge?: BachsCharge | null;
  payment_method?: string | null;
  customer?: { id?: string | null; email?: string | null; name?: string | null } | null;
  customer_details?: { email?: string | null; name?: string | null } | null;
  metadata?: Record<string, unknown> | null;
  created_at?: string;
  expires_at?: string | null;
  completed_at?: string | null;
  updated_at?: string;
}

export interface BachsCheckoutSettings {
  organization_id?: string;
  enabled_payment_methods?: Record<string, { enabled?: boolean; currencies?: Record<string, boolean> }>;
  fee_preference?: "customer_pays" | "org_pays" | string;
  adaptive_pricing?: boolean;
  available_currencies?: Record<string, string[]>;
}

const TIMEOUT_MS = 20_000;

async function call<T>(
  path: string,
  init: RequestInit = {},
): Promise<{ ok: true; status: number; data: T } | { ok: false; status: number; error: BachsErrorBody }> {
  const cfg = resolvedConfig();
  const route = path.split("?")[0].replace(/\/checkout-sessions\/[^/]+$/, "/checkout-sessions/:id");
  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${cfg.key}`,
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    const timeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    console.error(`[bachs] ${route}: ${timeout ? "timed out" : "network error"}`, err instanceof Error ? err.message : err);
    throw new BachsUnavailableError(timeout ? "timeout" : "network", route);
  }

  const requestId = res.headers.get("x-request-id") ?? res.headers.get("x-railway-request-id") ?? "";
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (res.status === 401 || res.status === 403) {
    rejectedAt = Date.now();
    const errBody = (body && typeof body === "object" ? body : {}) as BachsErrorBody;
    console.error(
      `[bachs] ${new Date().toISOString()} ${route}: ${res.status} (${errBody.error_code ?? "auth"}) ${errBody.detail ?? ""} ${requestId ? `req=${requestId}` : ""}`.trim(),
    );
    throw new BachsConfigError("rejected");
  }
  if (res.status >= 500) {
    const errBody = (body && typeof body === "object" ? body : {}) as BachsErrorBody;
    console.error(
      `[bachs] ${new Date().toISOString()} ${route}: ${res.status} ${errBody.error_code ?? ""} ${errBody.detail ?? ""} ${requestId ? `req=${requestId}` : ""}`.trim(),
    );
    throw new BachsUnavailableError("outage", `${route} ${res.status}`);
  }
  if (!res.ok) {
    const errBody = (body && typeof body === "object" ? body : { detail: `Unexpected response from Bachs (${res.status})` }) as BachsErrorBody;
    if (res.status !== 404) {
      console.error(
        `[bachs] ${new Date().toISOString()} ${route}: ${res.status} ${errBody.error_code ?? ""} ${errBody.detail ?? ""} ${requestId ? `req=${requestId}` : ""}`.trim(),
      );
    }
    return { ok: false, status: res.status, error: errBody };
  }
  return { ok: true, status: res.status, data: body as T };
}

/**
 * Bachs rejects `cancel_url` / `success_url` strings longer than ~500 chars with HTTP 500 INTERNAL_ERROR.
 * Ensure every redirect URL sent to Bachs stays safely under 450 characters by dropping bulky query params
 * (such as stateless `rpt_s_...` report tokens, which are carried safely inside `metadata.report_token`).
 */
export const MAX_BACHS_REDIRECT_URL_LENGTH = 450;

export function safeBachsRedirectUrl(rawUrl: string): string {
  if (rawUrl.length <= MAX_BACHS_REDIRECT_URL_LENGTH) return rawUrl;
  try {
    const u = new URL(rawUrl);
    u.searchParams.delete("report");
    if (u.toString().length <= MAX_BACHS_REDIRECT_URL_LENGTH) return u.toString();
    u.search = "";
    return u.toString().slice(0, MAX_BACHS_REDIRECT_URL_LENGTH);
  } catch {
    return rawUrl.slice(0, MAX_BACHS_REDIRECT_URL_LENGTH);
  }
}

/**
 * Create a Bachs hosted checkout session.
 * Docs:
 *  - https://docs.bachs.io/api-reference/payments/create-checkout-session
 *  - https://docs.bachs.io/guides/checkout/checkout-sessions
 *  - https://docs.bachs.io/connect/processing-fees (`customer_bears_fee: true`)
 */
export async function createCheckoutSession(input: {
  email: string;
  productName: string;
  amountKobo: number;
  corridor: BachsCorridor;
  reference: string;
  successUrl: string;
  cancelUrl: string;
  metadata: Record<string, unknown>;
  idempotencyKey?: string;
}) {
  return call<BachsCheckoutCreateResponse>("/v1/checkout-sessions", {
    method: "POST",
    headers: input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : undefined,
    body: JSON.stringify({
      pricing: {
        currency: "NGN",
        name: input.productName,
        amount: formatKoboAsDecimal(input.amountKobo),
      },
      billing_currency: "NGN",
      customer: { email: input.email },
      payment_method_types: [input.corridor],
      customer_bears_fee: true,
      success_url: safeBachsRedirectUrl(input.successUrl),
      cancel_url: safeBachsRedirectUrl(input.cancelUrl),
      reference: input.reference,
      metadata: input.metadata,
    }),
  });
}

/**
 * Retrieve a checkout session by its `chk_…` ID.
 * Docs: https://docs.bachs.io/api-reference/checkout-sessions/get-checkout-session
 */
export async function getCheckoutSession(checkoutId: string) {
  return call<BachsCheckoutSession>(`/v1/checkout-sessions/${encodeURIComponent(checkoutId)}`);
}

const SETTINGS_TTL_MS = 5 * 60_000;
let settingsCache: { keyPrefix: string; baseUrl: string; fetchedAt: number; data: BachsCheckoutSettings } | null = null;

/**
 * Retrieve the account's checkout settings (enabled corridors, fee preference).
 * Cached for 5 minutes per server instance.
 * Docs: https://docs.bachs.io/api-reference/organizations/get-checkout-settings
 */
export async function getCheckoutSettings(force = false): Promise<BachsCheckoutSettings | null> {
  const cfg = resolvedConfig();
  const keyPrefix = cfg.key.slice(0, 16);
  if (
    !force &&
    settingsCache &&
    settingsCache.keyPrefix === keyPrefix &&
    settingsCache.baseUrl === cfg.baseUrl &&
    Date.now() - settingsCache.fetchedAt < SETTINGS_TTL_MS
  ) {
    return settingsCache.data;
  }
  const res = await call<BachsCheckoutSettings>("/v1/accounts/checkout/settings");
  if (!res.ok) return null;
  settingsCache = { keyPrefix, baseUrl: cfg.baseUrl, fetchedAt: Date.now(), data: res.data };
  return res.data;
}

/** Turn a failed Bachs checkout creation response into an actionable message for the buyer. */
export function initFailure(status: number, err: BachsErrorBody): { error: string; code: string; retryable: boolean } {
  const code = (err.error_code ?? "").toUpperCase();
  const detail = (err.detail ?? "").toLowerCase();
  const fieldErrs = (err.errors ?? []).map((e) => `${e.field ?? ""} ${e.message ?? ""}`.toLowerCase()).join(" ");

  if (code === "ACCOUNT_NOT_ACTIVATED" || code === "ACCOUNT_PAYMENT_METHODS_RESTRICTED") {
    return {
      error: "Online payment isn't active on our account yet. Nothing has been charged. Please try again later.",
      code: "account_not_ready",
      retryable: false,
    };
  }
  if (code === "CHECKOUT_RESTRICTION_LEAVES_NO_PAYMENT_METHOD" || code === "CHECKOUT_HAS_NO_PAYMENT_METHOD") {
    return {
      error: "That payment method isn't enabled right now. Please choose another payment method.",
      code: "unsupported_method",
      retryable: true,
    };
  }
  if (code === "VALIDATION_ERROR" && (/email/.test(detail) || /email/.test(fieldErrs))) {
    return { error: "Bachs didn't accept that email address. Check it for typos and try again.", code: "invalid_email", retryable: true };
  }
  if (/currency/.test(detail) || /currency/.test(fieldErrs)) {
    return { error: "Naira payments aren't available right now. Please try again later.", code: "currency", retryable: false };
  }
  if (code === "CONFLICT" || /reference/.test(detail)) {
    return { error: "That payment could not be started. Please try again and a fresh session will be created.", code: "reference", retryable: true };
  }
  if (status === 429 || code === "TOO_MANY_REQUESTS") {
    return { error: "Too many payment requests right now. Wait a moment and try again.", code: "rate_limited", retryable: true };
  }
  return { error: `We couldn't start the payment (${status}). Nothing was charged. Please try again in a moment.`, code: "init_failed", retryable: true };
}
