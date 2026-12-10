import "server-only";

const LIVE_BASE = "https://api.paystack.co";
/** PAYSTACK_API_BASE exists only so the end-to-end test can point at a local mock. Ignored in production. */
const BASE = process.env.NODE_ENV !== "production" || process.env.JAPAPLAN_E2E === "1" ? process.env.PAYSTACK_API_BASE || LIVE_BASE : LIVE_BASE;

export class PaystackConfigError extends Error {}

function secret(): string {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key || !key.startsWith("sk_")) throw new PaystackConfigError("PAYSTACK_SECRET_KEY is not configured on the server.");
  return key;
}

async function call<T>(path: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; body: PaystackEnvelope<T> }> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${secret()}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
  let body: PaystackEnvelope<T>;
  try {
    body = (await res.json()) as PaystackEnvelope<T>;
  } catch {
    body = { status: false, message: `Unexpected response from Paystack (${res.status})` } as PaystackEnvelope<T>;
  }
  return { ok: res.ok && body.status === true, status: res.status, body };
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
