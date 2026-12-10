/**
 * Payment methods JapaPlan can offer through Paystack Checkout.
 *
 * `channel` is the value sent in the `channels` array of Paystack's Initialize Transaction API.
 * The built-in identifiers below (card, bank_transfer, ussd, bank, apple_pay) are Paystack's
 * documented channel values. Re-check them against https://paystack.com/docs/api/transaction/
 * when you change Paystack settings.
 *
 * Opay, PocketApp and Zap have NO built-in identifier on purpose: we don't guess one.
 * If Paystack confirms the channel value for your account, set it in the server environment
 * (PAYSTACK_CHANNEL_OPAY, PAYSTACK_CHANNEL_POCKETAPP, PAYSTACK_CHANNEL_ZAP) and add the method to
 * PAYSTACK_PAYMENT_METHODS. Until then the method is never shown.
 */
export type PaymentMethodId = "card" | "bank_transfer" | "opay" | "bank" | "ussd" | "pocketapp" | "apple_pay" | "zap";

export interface PaymentMethodInfo {
  id: PaymentMethodId;
  label: string;
  /** One short line shown under the name. */
  hint: string;
  /** Documented Paystack channel value, or null when it must come from server config. */
  channel: string | null;
  /** Env var holding the channel value for methods without a built-in one. */
  channelEnv?: string;
  /** Only show where the browser can actually use it. */
  needsApplePay?: boolean;
  /** Payments that can stay pending for a while (shown to the buyer). */
  mayBePending?: boolean;
}

export const PAYMENT_METHODS: PaymentMethodInfo[] = [
  { id: "card", label: "Card", hint: "Visa, Mastercard or Verve debit/credit card", channel: "card" },
  { id: "bank_transfer", label: "Bank Transfer", hint: "Transfer to a one-time account number", channel: "bank_transfer", mayBePending: true },
  { id: "opay", label: "Opay", hint: "Pay from your Opay account", channel: null, channelEnv: "PAYSTACK_CHANNEL_OPAY" },
  { id: "bank", label: "Bank", hint: "Pay directly from your bank account", channel: "bank" },
  { id: "ussd", label: "USSD", hint: "Dial a code on your phone — no internet needed", channel: "ussd", mayBePending: true },
  { id: "pocketapp", label: "PocketApp", hint: "Pay with your Pocket account", channel: null, channelEnv: "PAYSTACK_CHANNEL_POCKETAPP" },
  { id: "apple_pay", label: "Apple Pay", hint: "Pay with a card saved on your Apple device", channel: "apple_pay", needsApplePay: true },
  { id: "zap", label: "Zap", hint: "Pay with your Zap account", channel: null, channelEnv: "PAYSTACK_CHANNEL_ZAP" },
];

export const PAYMENT_METHOD_IDS = PAYMENT_METHODS.map((m) => m.id) as [PaymentMethodId, ...PaymentMethodId[]];

/** Methods enabled when PAYSTACK_PAYMENT_METHODS isn't set. Apple Pay needs domain setup on Paystack first, so it is opt-in. */
export const DEFAULT_ENABLED: PaymentMethodId[] = ["card", "bank_transfer", "bank", "ussd"];

export function paymentMethod(id: string): PaymentMethodInfo | undefined {
  return PAYMENT_METHODS.find((m) => m.id === id);
}
