import "server-only";

import { PAYMENT_METHODS, type PaymentMethodId, type PaymentMethodInfo } from "@/data/payment-methods";
import { getCheckoutSettings, type BachsCheckoutSettings } from "./bachs";

export type EnabledMethod = PaymentMethodInfo;

/**
 * Filter JapaPlan's supported NGN methods against the corridors enabled on the Bachs account.
 * Preserves Nigerian-first order: Bank Transfer (`NGN_BANK_TRANSFER`), then Card (`NGN_CARD`).
 * Never invents or enables a corridor that Bachs reports as disabled or absent.
 */
export function enabledMethodsFromSettings(settings: BachsCheckoutSettings | null): EnabledMethod[] {
  const map = settings?.enabled_payment_methods;
  if (!map || typeof map !== "object") return [];
  return PAYMENT_METHODS.filter((m) => map[m.corridor]?.enabled === true);
}

/** Query Bachs checkout settings (cached 5 minutes) and return the enabled NGN methods. */
export async function enabledMethods(force = false): Promise<{ methods: EnabledMethod[]; feePreference: string | null }> {
  const settings = await getCheckoutSettings(force);
  return {
    methods: enabledMethodsFromSettings(settings),
    feePreference: typeof settings?.fee_preference === "string" ? settings.fee_preference : null,
  };
}

export async function enabledMethod(id: string): Promise<EnabledMethod | undefined> {
  const { methods } = await enabledMethods();
  return methods.find((m) => m.id === (id as PaymentMethodId));
}
