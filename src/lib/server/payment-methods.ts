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
