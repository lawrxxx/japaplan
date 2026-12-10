/**
 * Payment methods JapaPlan offers through Bachs hosted checkout, in display order.
 *
 * `corridor` is Bachs' exact `payment_method_types` value
 * (https://docs.bachs.io/guides/payments/payment-method-support). A method is only shown when
 * the merchant account has that corridor enabled (GET /v1/accounts/checkout/settings).
 *
 * Processing fees: the customer pays them. Bachs adds the fee on top of the price itself when a
 * checkout is created with `customer_bears_fee: true`
 * (https://docs.bachs.io/connect/processing-fees). The figures below are Bachs' published NGN
 * rates (https://docs.bachs.io/for-you/fees, checked 2026-12-10) and are used only to SHOW the fee
 * before the buyer leaves JapaPlan. JapaPlan never adds the fee to the price it sends, so it can't
 * be charged twice. If Bachs gives the account different, account-specific rates, update this file.
 */
export type PaymentMethodId = "bank_transfer" | "card";

export interface FeeRule {
  /** Percentage of the price, e.g. 1.5 for 1.5%. */
  percent: number;
  /** Highest fee in naira, if capped. */
  capNgn?: number;
  /** Plain-language description of the published rate. */
  label: string;
}

export interface PaymentMethodInfo {
  id: PaymentMethodId;
  label: string;
  /** One short line shown under the name. */
  hint: string;
  corridor: "NGN_BANK_TRANSFER" | "NGN_CARD";
  fee: FeeRule;
  /** Payments that can take a few minutes to confirm (shown to the buyer). */
  mayBePending?: boolean;
}

export const FEES_SOURCE = "https://docs.bachs.io/for-you/fees";
export const FEES_CHECKED_ON = "2026-12-10";

export const PAYMENT_METHODS: PaymentMethodInfo[] = [
  {
    id: "bank_transfer",
    label: "Bank Transfer",
    hint: "Transfer from any Nigerian bank app to a one-time account number. No card needed.",
    corridor: "NGN_BANK_TRANSFER",
    fee: { percent: 1.5, capNgn: 2000, label: "1.5%, capped at ₦2,000" },
    mayBePending: true,
  },
  {
    id: "card",
    label: "Debit or credit card",
    hint: "Pay with a Nigerian Verve, Mastercard or Visa card.",
    corridor: "NGN_CARD",
    fee: { percent: 2, label: "2%" },
  },
];

export const PAYMENT_METHOD_IDS = PAYMENT_METHODS.map((m) => m.id) as [PaymentMethodId, ...PaymentMethodId[]];

export function paymentMethod(id: string): PaymentMethodInfo | undefined {
  return PAYMENT_METHODS.find((m) => m.id === id);
}

/** The processing fee in naira (to the kobo) for a price, under the published rate for a method. */
export function processingFee(method: PaymentMethodId, priceNgn: number): number {
  const rule = paymentMethod(method)?.fee;
  if (!rule || priceNgn <= 0) return 0;
  const kobo = Math.round(priceNgn * 100 * (rule.percent / 100));
  const capped = rule.capNgn !== undefined ? Math.min(kobo, rule.capNgn * 100) : kobo;
  return capped / 100;
}
