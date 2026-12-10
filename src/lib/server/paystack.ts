import "server-only";

const LIVE_BASE = "https://api.paystack.co";
/** PAYSTACK_API_BASE exists only so the end-to-end test can point at a local mock. Ignored in production. */
const BASE = process.env.NODE_ENV !== "production" || process.env.JAPAPLAN_E2E === "1" ? process.env.PAYSTACK_API_BASE || LIVE_BASE : LIVE_BASE;

/**
 * Why payments can't run on this server. Safe to show: it never contains the key.
 *  - missing:        PAYSTACK_SECRET_KEY is not set in this deployment's environment
 *  - public_key:     a public key (pk_…) was pasted where the secret key (sk_…) belongs
 *  - invalid_format: the value is set but isn't an sk_test_/sk_live_ key
 *  - rejected:       the key looks right but Paystack refused it (revoked, wrong account, typo)
 */
export type PaystackConfigReason = "missing" | "public_key" | "invalid_format" | "rejected";

export class PaystackConfigError extends Error {
  constructor(public reason: PaystackConfigReason) {
    super(`Paystack is not configured on the server (${reason}).`);
  }
}

/** Paystack couldn't be reached, timed out, or had a server-side outage. Safe to retry. */
export class PaystackUnavailableError extends Error {
  constructor(public kind: "network" | "timeout" | "outage", detail: string) {
    super(`Paystack unavailable (${kind}): ${detail}`);
  }
}

const KEY_RE = /^sk_(test|live)_[A-Za-z0-9]{10,}$/;

/** The secret key with copy-paste noise removed (spaces, line breaks, wrapping quotes). */
export function normaliseSecret(raw: string | undefined): string {
  return (raw ?? "").trim().replace(/^["']+|["']+$/g, "").trim();
}

export function paystackConfig(env: Record<string, string | undefined> = process.env):
  | { ok: true; mode: "test" | "live" }
  | { ok: false; reason: Exclude<PaystackConfigReason, "rejected"> } {
  const key = normaliseSecret(env.PAYSTACK_SECRET_KEY);
  if (!key) return { ok: false, reason: "missing" };
  if (key.startsWith("pk_")) return { ok: false, reason: "public_key" };
  const m = key.match(KEY_RE);
  if (!m) return { ok: false, reason: "invalid_format" };
  return { ok: true, mode: m[1] as "test" | "live" };
}

let rejectedAt = 0;
/** Paystack refused the key recently (401). Remembered briefly so checkout can say so. */
export function keyRecentlyRejected(): boolean {
  return Date.now() - rejectedAt < 10 * 60_000;
}

const logged = new Set<string>();
/** Log a configuration problem once per server instance. Never logs the key. */
export function logConfigProblem(reason: string) {
  if (logged.has(reason)) return;
  logged.add(reason);
  console.error(`[paystack] payments disabled: PAYSTACK_SECRET_KEY ${reason} (env: ${process.env.VERCEL_ENV ?? process.env.NODE_ENV})`);
}

function secret(): string {
  const cfg = paystackConfig();
  if (!cfg.ok) {
    logConfigProblem(cfg.reason);
    throw new PaystackConfigError(cfg.reason);
  }
  return normaliseSecret(process.env.PAYSTACK_SECRET_KEY);
}

const TIMEOUT_MS = 20_000;

async function call<T>(path: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; body: PaystackEnvelope<T> }> {
  const key = secret();
  const route = path.split("?")[0].replace(/\/(verify|customer)\/.+$/, "/$1/:id");
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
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
  let body: PaystackEnvelope<T>;
  try {
    body = (await res.json()) as PaystackEnvelope<T>;
  } catch {
    body = { status: false, message: `Unexpected response from Paystack (${res.status})` } as PaystackEnvelope<T>;
  }
  if (res.status === 401) {
    rejectedAt = Date.now();
    console.error(`[paystack] ${route}: 401 key rejected — ${body.message}`);
    throw new PaystackConfigError("rejected");
  }
  if (res.status >= 500) {
    console.error(`[paystack] ${route}: ${res.status} — ${body.message}`);
    throw new PaystackUnavailableError("outage", `${route} ${res.status}`);
  }
  const ok = res.ok && body.status === true;
  // 404 on customer lookup and verify is normal (new buyer / unknown reference); log the rest.
  if (!ok && !(res.status === 404 || (res.status === 400 && /not found/i.test(body.message ?? "")))) {
    console.error(`[paystack] ${route}: ${res.status} — ${body.message}`);
  }
  return { ok, status: res.status, body };
}

export interface PaystackEnvelope<T> {
  status: boolean;
  message: string;
  data?: T;
  meta?: unknown;
}

export interface PaystackTransaction {
  id: number;
  status: "success" | "failed" | "abandoned" | "ongoing" | "pending" | "processing" | "queued" | "reversed" | string;
  reference: string;
  amount: number;
  currency: string;
  paid_at: string | null;
  created_at?: string;
  gateway_response?: string;
  customer?: { email?: string; id?: number; customer_code?: string };
  metadata?: unknown;
}

export async function initializeTransaction(input: {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
  /** Paystack channel values to offer at checkout, e.g. ["bank_transfer"]. */
  channels?: string[];
}) {
  return call<{ authorization_url: string; access_code: string; reference: string }>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: input.email,
      amount: input.amountKobo,
      currency: "NGN",
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: input.metadata,
      ...(input.channels?.length ? { channels: input.channels } : {}),
    }),
  });
}

export async function verifyTransaction(reference: string) {
  return call<PaystackTransaction>(`/transaction/verify/${encodeURIComponent(reference)}`);
}

export async function fetchCustomer(email: string) {
  return call<{ id: number; customer_code: string; email: string }>(`/customer/${encodeURIComponent(email)}`);
}

export async function listSuccessfulTransactions(customerId: number) {
  return call<PaystackTransaction[]>(`/transaction?customer=${customerId}&status=success&perPage=100`);
}

export function parseMetadata(m: unknown): Record<string, unknown> {
  if (!m) return {};
  if (typeof m === "string") {
    try {
      const v = JSON.parse(m);
      return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return typeof m === "object" ? (m as Record<string, unknown>) : {};
}

/**
 * Paystack Charge API, used for in-app bank transfer ("Pay with Transfer") and USSD so the
 * buyer sees the account number or USSD code inside JapaPlan. The response shape is read
 * defensively by the caller; anything missing makes it fall back to the hosted checkout.
 */
export async function chargeTransaction(input: {
  email: string;
  amountKobo: number;
  reference: string;
  metadata: Record<string, unknown>;
  bankTransfer?: boolean;
  ussdType?: string;
}) {
  return call<Record<string, unknown>>("/charge", {
    method: "POST",
    body: JSON.stringify({
      email: input.email,
      amount: input.amountKobo,
      currency: "NGN",
      reference: input.reference,
      metadata: input.metadata,
      ...(input.bankTransfer ? { bank_transfer: {} } : {}),
      ...(input.ussdType ? { ussd: { type: input.ussdType } } : {}),
    }),
  });
}

/** Turn a failed initialize/charge response into a message the buyer can act on. */
export function initFailure(status: number, message: string | undefined): { error: string; code: string; retryable: boolean } {
  const m = (message ?? "").toLowerCase();
  if (/email/.test(m)) return { error: "Paystack didn't accept that email address. Check it and try again.", code: "invalid_email", retryable: true };
  if (/channel/.test(m)) return { error: "That payment method isn't available for this account right now. Please choose another one.", code: "unsupported_method", retryable: true };
  if (/currency/.test(m)) return { error: "Naira payments aren't enabled for this account yet. Please try again later.", code: "currency", retryable: false };
  if (/duplicate|reference/.test(m)) return { error: "That payment couldn't be started. Please try again — a new reference will be used.", code: "reference", retryable: true };
  return { error: `We couldn't start the payment (${status}). Please try again in a moment.`, code: "init_failed", retryable: true };
}
