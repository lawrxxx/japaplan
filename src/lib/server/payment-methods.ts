import "server-only";

import { DEFAULT_ENABLED, PAYMENT_METHODS, type PaymentMethodId, type PaymentMethodInfo } from "@/data/payment-methods";

const CHANNEL_RE = /^[a-z][a-z0-9_]{1,39}$/;

export interface EnabledMethod extends PaymentMethodInfo {
  channel: string;
}

/**
 * Methods this deployment offers. A method is enabled only if:
 *  - it is listed in PAYSTACK_PAYMENT_METHODS (comma-separated ids; defaults to DEFAULT_ENABLED), and
 *  - it has a Paystack channel value (built in, or set in its PAYSTACK_CHANNEL_* variable).
 * List only what is switched on for your Paystack business (Dashboard → Settings → Preferences/Payment channels).
 */
export function enabledMethods(env: Record<string, string | undefined> = process.env): EnabledMethod[] {
  const listed = (env.PAYSTACK_PAYMENT_METHODS ?? DEFAULT_ENABLED.join(","))
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const out: EnabledMethod[] = [];
  for (const m of PAYMENT_METHODS) {
    if (!listed.includes(m.id)) continue;
    const channel = m.channel ?? (m.channelEnv ? env[m.channelEnv]?.trim().toLowerCase() : undefined);
    if (!channel || !CHANNEL_RE.test(channel)) continue;
    out.push({ ...m, channel });
  }
  return out;
}

export function enabledMethod(id: string, env?: Record<string, string | undefined>): EnabledMethod | undefined {
  return enabledMethods(env).find((m) => m.id === (id as PaymentMethodId));
}

/**
 * Banks offered for in-app USSD, from PAYSTACK_USSD_BANKS, e.g. "GTBank:737,UBA:919".
 * Only list banks Paystack confirms for your account. Empty = USSD uses Paystack's hosted page,
 * which shows its own bank list and code.
 */
export function ussdBanks(env: Record<string, string | undefined> = process.env): { name: string; type: string }[] {
  return (env.PAYSTACK_USSD_BANKS ?? "")
    .split(",")
    .map((pair) => {
      const i = pair.lastIndexOf(":");
      return { name: pair.slice(0, i).trim().slice(0, 40), type: pair.slice(i + 1).trim() };
    })
    .filter((b) => b.name && /^\d{3}$/.test(b.type));
}

/** Whether bank transfer should be shown in-app (Charge API). Set PAYSTACK_INAPP_TRANSFER=0 to always use the hosted page. */
export function inAppTransfer(env: Record<string, string | undefined> = process.env): boolean {
  return env.PAYSTACK_INAPP_TRANSFER !== "0";
}

/** Ids in PAYSTACK_PAYMENT_METHODS that JapaPlan doesn't recognise (logged to help fix typos). */
export function unknownListedMethods(env: Record<string, string | undefined> = process.env): string[] {
  const known = new Set(PAYMENT_METHODS.map((m) => m.id as string));
  return (env.PAYSTACK_PAYMENT_METHODS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s && !known.has(s))
    .slice(0, 10)
    .map((s) => s.slice(0, 30));
}
