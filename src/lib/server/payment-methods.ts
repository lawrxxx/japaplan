import "server-only";

import { PAYMENT_METHODS, type PaymentMethodId, type PaymentMethodInfo } from "@/data/payment-methods";
import type { CheckoutSettings } from "./bachs";

/**
 * Methods the Bachs merchant account can take, from GET /v1/accounts/checkout/settings
 * (`enabled_payment_methods`, keyed by corridor). Anything not explicitly enabled is hidden.
 */
export function enabledMethods(settings: CheckoutSettings): PaymentMethodInfo[] {
  const enabled = settings.enabled_payment_methods ?? {};
  return PAYMENT_METHODS.filter((m) => enabled[m.corridor]?.enabled === true);
}

export function enabledMethod(settings: CheckoutSettings, id: string): PaymentMethodInfo | undefined {
  return enabledMethods(settings).find((m) => m.id === (id as PaymentMethodId));
}
