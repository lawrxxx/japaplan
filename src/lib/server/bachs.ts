import "server-only";

/**
 * Bachs API client (server only). Every endpoint, field and header used here is taken from
 * https://docs.bachs.io (checked 2026-12-10):
 *  - Auth: `Authorization: Bearer sk_live_…` (production) or `sk_sandbox_…` (sandbox)  — /authentication
 *  - Base URLs: production https://api.bachs.io, sandbox https://sandbox-api.bachs.io  — /authentication
 *  - POST /v1/checkout-sessions        create a hosted checkout   — /api-reference/payments/create-checkout-session
 *  - GET  /v1/checkout-sessions/{id}   verify a checkout          — /api-reference/checkout-sessions/get-checkout-session
 *  - GET  /v1/accounts/checkout/settings  enabled payment methods — /api-reference/organizations/get-checkout-settings
 *  - Idempotency-Key header on POST                               — /guides/idempotency
 *  - Money is a decimal string ("3000.00") with an ISO 4217 currency, never minor units.
 * The key never leaves this module: it is not logged and never sent to the browser.
 */

export const BACHS_LIVE_BASE = "https://api.bachs.io";
export const BACHS_SANDBOX_BASE = "https://sandbox-api.bachs.io";

export type BachsMode = "live" | "sandbox";

/**
 * Why payments can't run on this server. Safe to show: it never contains the key.
 *  - missing:              BACHS_API_KEY is not set in this deployment
 *  - not_secret_key:       something other than a secret key was pasted (e.g. a webhook secret)
 *  - invalid_format:       the value is set but isn't an sk_live_/sk_sandbox_ key
 *  - base_url_invalid:     BACHS_BASE_URL is not one of Bachs' documented API addresses
 *  - environment_mismatch: a live key with the sandbox URL, or a sandbox key with the live URL
 *  - sandbox_in_production: the production site is set up with a sandbox key
 *  - rejected:             Bachs refused the key (401: revoked, rotated or mistyped)
 *  - forbidden:            the key lacks a scope JapaPlan needs (403)
 *  - account_not_activated: Bachs hasn't approved the account for live payments yet
 */
export type BachsConfigReason =
  | "missing"
  | "not_secret_key"
  | "invalid_format"
  | "base_url_invalid"
  | "environment_mismatch"
  | "sandbox_in_production"
  | "rejected"
  | "forbidden"
  | "account_not_activated";

export class BachsConfigError extends Error {
  constructor(public reason: BachsConfigReason) {
    super(`Bachs is not configured on the server (${reason}).`);
  }
}

/** Bachs couldn't be reached, timed out, rate-limited us or had a server-side problem. Safe to retry. */
export class BachsUnavailableError extends Error {
  constructor(public kind: "network" | "timeout" | "outage", detail: string) {
    super(`Bachs unavailable (${kind}): ${detail}`);
  }
}

type Env = Record<string, string | undefined>;

const KEY_RE = /^sk_(live|sandbox)_[A-Za-z0-9_-]{8,}$/;

/** A secret with copy-paste noise removed (spaces, line breaks, wrapping quotes). */
export function normaliseSecret(raw: string | undefined): string {
  return (raw ?? "").trim().replace(/^["']+|["']+$/g, "").trim();
}

/** The local mock API is allowed only for automated tests, never on a Vercel production deployment. */
function mockAllowed(env: Env): boolean {
  return env.JAPAPLAN_E2E === "1" && env.VERCEL_ENV !== "production";
}

export type BachsConfig =
  | { ok: true; mode: BachsMode; baseUrl: string }
  | { ok: false; reason: Exclude<BachsConfigReason, "rejected" | "forbidden" | "account_not_activated"> };

export function bachsConfig(env: Env = process.env): BachsConfig {
  const key = normaliseSecret(env.BACHS_API_KEY);
  if (!key) return { ok: false, reason: "missing" };
  if (!key.startsWith("sk_")) return { ok: false, reason: "not_secret_key" };
  const m = key.match(KEY_RE);
  if (!m) return { ok: false, reason: "invalid_format" };
  const mode = m[1] as BachsMode;

  const rawBase = normaliseSecret(env.BACHS_BASE_URL).replace(/\/+$/, "");
  const expected = mode === "live" ? BACHS_LIVE_BASE : BACHS_SANDBOX_BASE;
  let baseUrl = rawBase || expected;
  if (rawBase) {
    const isMock = mockAllowed(env) && /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/.test(rawBase);
    if (!isMock) {
      if (rawBase !== BACHS_LIVE_BASE && rawBase !== BACHS_SANDBOX_BASE) return { ok: false, reason: "base_url_invalid" };
      if (rawBase !== expected) return { ok: false, reason: "environment_mismatch" };
    }
    baseUrl = rawBase;
  }
  // The live site must never take sandbox (simulated) payments.
  if (mode === "sandbox" && env.VERCEL_ENV === "production") return { ok: false, reason: "sandbox_in_production" };
  return { ok: true, mode, baseUrl };
}

let accountProblem: { reason: BachsConfigReason; at: number } | null = null;
/** A key/account problem Bachs reported recently (401/403/not activated), remembered for 10 minutes. */
export function recentAccountProblem(): BachsConfigReason | null {
  return accountProblem && Date.now() - accountProblem.at < 10 * 60_000 ? accountProblem.reason : null;
}
function noteAccountProblem(reason: BachsConfigReason) {
  accountProblem = { reason, at: Date.now() };
  logConfigProblem(reason);
}

const logged = new Set<string>();
/** Log a configuration problem once per server instance. Never logs the key. */
export function logConfigProblem(reason: string) {
  if (logged.has(reason)) return;
  logged.add(reason);
  console.error(`[bachs] payments disabled: ${reason} (env: ${process.env.VERCEL_ENV ?? process.env.NODE_ENV})`);
}

const TIMEOUT_MS = 20_000;

export interface BachsError {
  detail?: string;
  error_code?: string;
  errors?: unknown;
}

export interface BachsResult<T> {
  ok: boolean;
  status: number;
  body: T & BachsError;
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown, idempotencyKey?: string): Promise<BachsResult<T>> {
  const cfg = bachsConfig();
  if (!cfg.ok) {
    logConfigProblem(cfg.reason);
    throw new BachsConfigError(cfg.reason);
  }
  const route = path.replace(/chk_[A-Za-z0-9]+/g, ":id");
  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${normaliseSecret(process.env.BACHS_API_KEY)}`,
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    const timeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    console.error(`[bachs] ${method} ${route}: ${timeout ? "timed out" : "network error"} ${err instanceof Error ? err.message : ""}`);
    throw new BachsUnavailableError(timeout ? "timeout" : "network", route);
  }
  let parsed: T & BachsError;
  try {
    parsed = (await res.json()) as T & BachsError;
  } catch {
    parsed = { detail: `Unexpected response (${res.status})` } as T & BachsError;
  }
  if (res.status === 401) {
    noteAccountProblem("rejected");
    throw new BachsConfigError("rejected");
  }
  if (res.status === 403) {
    console.error(`[bachs] ${method} ${route}: 403 ${parsed.error_code ?? ""} — the API key is missing a scope`);
    noteAccountProblem("forbidden");
    throw new BachsConfigError("forbidden");
  }
  if (parsed.error_code === "ACCOUNT_NOT_ACTIVATED") {
    noteAccountProblem("account_not_activated");
    throw new BachsConfigError("account_not_activated");
  }
  if (res.status >= 500 || res.status === 429 || parsed.error_code === "IDEMPOTENCY_IN_PROGRESS") {
    console.error(`[bachs] ${method} ${route}: ${res.status} ${parsed.error_code ?? ""}`);
    throw new BachsUnavailableError("outage", `${route} ${res.status}`);
  }
  if (!res.ok && res.status !== 404) {
    console.error(`[bachs] ${method} ${route}: ${res.status} ${parsed.error_code ?? ""} — ${String(parsed.detail ?? "").slice(0, 200)}`);
  }
  return { ok: res.ok, status: res.status, body: parsed };
}

/* ------------------------------- types ------------------------------- */

/** The corridors JapaPlan offers, in display order. Names are Bachs' exact `payment_method_types` values. */
export type BachsCorridor = "NGN_BANK_TRANSFER" | "NGN_CARD";

export interface CheckoutSettings {
  organization_id?: string;
  enabled_payment_methods?: Record<string, { enabled?: boolean; currencies?: Record<string, boolean> }>;
  fee_preference?: "customer_pays" | "org_pays";
}

export interface CreateCheckoutResponse {
  checkout_id?: string;
  checkout_url?: string;
  status?: "open" | "completed" | "expired" | "cancelled";
  expires_at?: string;
  created_at?: string;
  reference?: string | null;
}

export interface BachsCharge {
  payment_id?: string;
  checkout_id?: string | null;
  status?: string;
  failure_message?: string | null;
  amount?: string;
  amount_paid?: string | null;
  currency?: string;
  fees?: { amount: string; currency: string } | null;
  completed_at?: string | null;
}

export interface BachsCheckout {
  checkout_id: string;
  status: "open" | "completed" | "expired" | "cancelled";
  payment_status?: string | null;
  amount?: string;
  currency?: string;
  reference?: string | null;
  charge?: BachsCharge | null;
  payment_method?: string | null;
  customer?: { id?: string; email?: string; name?: string } | null;
  customer_details?: { email?: string; name?: string } | null;
  metadata?: Record<string, unknown> | null;
  created_at?: string;
  expires_at?: string;
  completed_at?: string | null;
}

/* ------------------------------ endpoints ------------------------------ */

export interface CreateCheckoutInput {
  amountNgn: number;
  productName: string;
  email: string;
  reference: string;
  corridor: BachsCorridor;
  successUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
}

/** A naira amount as Bachs expects it: a decimal string at 2 decimal places. */
export function ngnString(amountNgn: number): string {
  return amountNgn.toFixed(2);
}

/** Whole kobo from a Bachs decimal string, for exact comparison (never compare floats). */
export function toKobo(amount: string | null | undefined): number | null {
  if (typeof amount !== "string" || !/^\d+(\.\d{1,2})?$/.test(amount.trim())) return null;
  const [whole, frac = ""] = amount.trim().split(".");
  return Number(whole) * 100 + Number((frac + "00").slice(0, 2));
}

export function createCheckoutSession(input: CreateCheckoutInput) {
  return call<CreateCheckoutResponse>(
    "POST",
    "/v1/checkout-sessions",
    {
      // A raw NGN amount (no catalogue product): the server catalogue in src/data/products.ts is the price list.
      pricing: { currency: "NGN", name: input.productName, amount: ngnString(input.amountNgn) },
      customer: { email: input.email },
      reference: input.reference,
      metadata: input.metadata,
      // Only the method the buyer chose, so the fee we showed matches the method they pay with.
      payment_method_types: [input.corridor],
      // Bachs' own customer-pays-fee mechanism: the processing fee is added on top for this checkout.
      customer_bears_fee: true,
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      expires_in_minutes: 60,
    },
    input.reference,
  );
}

const CHECKOUT_ID_RE = /^chk_[A-Za-z0-9]{6,64}$/;
export function isCheckoutId(v: unknown): v is string {
  return typeof v === "string" && CHECKOUT_ID_RE.test(v);
}

export function getCheckoutSession(checkoutId: string) {
  if (!isCheckoutId(checkoutId)) throw new Error("invalid checkout id");
  return call<BachsCheckout>("GET", `/v1/checkout-sessions/${checkoutId}`);
}

let settingsCache: { at: number; value: CheckoutSettings } | null = null;
/** The account's checkout settings, cached for 5 minutes per server instance. */
export async function getCheckoutSettings(): Promise<CheckoutSettings> {
  if (settingsCache && Date.now() - settingsCache.at < 5 * 60_000) return settingsCache.value;
  const res = await call<CheckoutSettings>("GET", "/v1/accounts/checkout/settings");
  if (!res.ok) throw new BachsUnavailableError("outage", `checkout settings ${res.status}`);
  settingsCache = { at: Date.now(), value: res.body };
  return res.body;
}

/** Test hook: forget cached settings and account problems. */
export function resetBachsCaches() {
  settingsCache = null;
  accountProblem = null;
}

/** Map a failed checkout creation to a clear, retryable message for the buyer. */
export function createFailure(status: number, body: BachsError): { error: string; code: string; retryable: boolean } {
  const code = body.error_code ?? "";
  const text = `${body.detail ?? ""} ${JSON.stringify(body.errors ?? "")}`.toLowerCase();
  if (code === "VALIDATION_ERROR" && text.includes("email")) {
    return { error: "The payment provider didn't accept that email address. Check it and try again.", code: "invalid_email", retryable: true };
  }
  if (code === "CHECKOUT_RESTRICTION_LEAVES_NO_PAYMENT_METHOD" || code === "CHECKOUT_HAS_NO_PAYMENT_METHOD" || code === "ACCOUNT_PAYMENT_METHODS_RESTRICTED") {
    return { error: "That payment method isn't available right now. Please choose another one.", code: "unsupported_method", retryable: true };
  }
  if (code === "IDEMPOTENCY_CONFLICT") {
    return { error: "This payment was already started. Please refresh the page and try again.", code: "duplicate", retryable: true };
  }
  return {
    error: "We couldn't start the payment. Nothing has been charged. Please try again.",
    code: status === 400 || status === 422 ? "init_rejected" : "init_failed",
    retryable: true,
  };
}
