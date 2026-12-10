/**
 * Payment methods JapaPlan can offer through Paystack Checkout.
 *
 * `channel` is the value sent in the `channels` array of Paystack's Initialize Transaction API.
 * The built-in identifiers below (bank_transfer, card, ussd, bank) are Paystack's
 * documented channel values. Re-check them against https://paystack.com/docs/api/transaction/
 * when you change Paystack settings.
 *
 * Opay has NO built-in identifier on purpose: we don't guess one. If Paystack confirms the
 * channel value for your account and NGN, set PAYSTACK_CHANNEL_OPAY and add "opay" to
 * PAYSTACK_PAYMENT_METHODS. Until then it is never shown.
 */
export type PaymentMethodId = "bank_transfer" | "card" | "ussd" | "opay" | "bank";

export interface PaymentMethodInfo {
  id: PaymentMethodId;
  label: string;
  /** One short line shown under the name. */
  hint: string;
  /** Documented Paystack channel value, or null when it must come from server config. */
  channel: string | null;
  /** Env var holding the channel value for methods without a built-in one. */
  channelEnv?: string;
  /** Payments that can stay pending for a while (shown to the buyer). */
  mayBePending?: boolean;
}

/** In the order shown at checkout: most familiar to Nigerian buyers first. */
export const PAYMENT_METHODS: PaymentMethodInfo[] = [
  { id: "bank_transfer", label: "Bank Transfer", hint: "Transfer from any bank app using a temporary account number. No card required.", channel: "bank_transfer", mayBePending: true },
  { id: "card", label: "Card", hint: "Pay with your Verve, Mastercard or Visa debit card.", channel: "card" },
  { id: "ussd", label: "USSD", hint: "Pay using your bank's USSD code. Useful when you have limited internet access.", channel: "ussd", mayBePending: true },
  { id: "opay", label: "Opay", hint: "Pay directly using Opay, if available.", channel: null, channelEnv: "PAYSTACK_CHANNEL_OPAY" },
  { id: "bank", label: "Bank", hint: "Pay through your bank using Paystack's direct bank payment option.", channel: "bank" },
];

export const PAYMENT_METHOD_IDS = PAYMENT_METHODS.map((m) => m.id) as [PaymentMethodId, ...PaymentMethodId[]];

/** Methods enabled when PAYSTACK_PAYMENT_METHODS isn't set. */
export const DEFAULT_ENABLED: PaymentMethodId[] = ["bank_transfer", "card", "ussd", "bank"];

export function paymentMethod(id: string): PaymentMethodInfo | undefined {
  return PAYMENT_METHODS.find((m) => m.id === id);
}
