/**
 * Payment methods JapaPlan offers through Bachs Hosted Checkout (NGN only).
 *
 * Corridor names and NGN processing fee rates come directly from the official Bachs docs:
 *  - Corridors: https://docs.bachs.io/guides/payments/payment-method-support
 *  - Fees:      https://docs.bachs.io/for-you/fees
 *
 * Processing fees are paid by the customer (added by Bachs on top of the product price via
 * `customer_bears_fee: true`). JapaPlan displays the published fee before redirecting and
 * never adds the fee to the amount sent to Bachs, so the customer is never charged twice.
 */
export type PaymentMethodId = "bank_transfer" | "card";

export type BachsCorridor = "NGN_BANK_TRANSFER" | "NGN_CARD";

export interface PaymentMethodInfo {
  id: PaymentMethodId;
  /** Exact Bachs corridor sent in `payment_method_types` and checked in checkout settings. */
  corridor: BachsCorridor;
  label: string;
  /** One short line shown under the name. */
  hint: string;
  /** Published percentage fee rate as a decimal (e.g. 0.015 = 1.5%). */
  feeRate: number;
  /** Optional fee cap in NGN (null = uncapped). */
  feeCapNgn: number | null;
  /** Short human-readable fee summary shown on checkout. */
  feeSummary: string;
  /** Payments that can take a few minutes to confirm. */
  mayBePending?: boolean;
}

/** Ordered for Nigerian buyers: bank transfer first, then card. */
export const PAYMENT_METHODS: PaymentMethodInfo[] = [
  {
    id: "bank_transfer",
    corridor: "NGN_BANK_TRANSFER",
    label: "Bank Transfer",
    hint: "Transfer from any Nigerian bank app using a one-time account on Bachs. No card required.",
    feeRate: 0.015,
    feeCapNgn: 2000,
    feeSummary: "1.5% processing fee (capped at ₦2,000)",
    mayBePending: true,
  },
  {
    id: "card",
    corridor: "NGN_CARD",
    label: "Card",
    hint: "Pay with your Nigerian Visa or Mastercard debit card on Bachs.",
    feeRate: 0.02,
    feeCapNgn: null,
    feeSummary: "2% processing fee",
  },
];

export const PAYMENT_METHOD_IDS = PAYMENT_METHODS.map((m) => m.id) as [PaymentMethodId, ...PaymentMethodId[]];

export function paymentMethod(id: string): PaymentMethodInfo | undefined {
  return PAYMENT_METHODS.find((m) => m.id === id);
}

export type PaymentProvider = "paystack" | "bachs";

export const PAYMENT_PROVIDER_IDS: [PaymentProvider, PaymentProvider] = ["paystack", "bachs"];

export interface PaymentProviderInfo {
  id: PaymentProvider;
  label: string;
  description: string;
  recommended: boolean;
}

export const PAYMENT_PROVIDERS: Record<PaymentProvider, PaymentProviderInfo> = {
  paystack: {
    id: "paystack",
    label: "Paystack",
    description: "Pay securely using your debit card or another available payment method.",
    recommended: true,
  },
  bachs: {
    id: "bachs",
    label: "Bachs",
    description: "Pay using the available bank transfer options.",
    recommended: false,
  },
};

export interface FeeBreakdown {
  priceNgn: number;
  feeNgn: number;
  totalNgn: number;
  priceKobo: number;
  feeKobo: number;
  totalKobo: number;
}

/**
 * Compute the published Bachs NGN processing fee and total in exact kobo to avoid
 * floating-point drift. Used for display and the server's `expectedTotalNgn` check;
 * JapaPlan still sends only `priceNgn` to Bachs with `customer_bears_fee: true`.
 */
export function calculateFee(priceNgn: number, methodId: PaymentMethodId): FeeBreakdown {
  const m = paymentMethod(methodId);
  const priceKobo = Math.max(0, Math.round(priceNgn * 100));
  if (!m || priceKobo === 0) {
    return { priceNgn: priceKobo / 100, feeNgn: 0, totalNgn: priceKobo / 100, priceKobo, feeKobo: 0, totalKobo: priceKobo };
  }
  const rawFeeKobo = Math.round(priceKobo * m.feeRate);
  const capKobo = m.feeCapNgn != null ? Math.round(m.feeCapNgn * 100) : Infinity;
  const feeKobo = Math.min(rawFeeKobo, capKobo);
  const totalKobo = priceKobo + feeKobo;
  return {
    priceNgn: priceKobo / 100,
    feeNgn: feeKobo / 100,
    totalNgn: totalKobo / 100,
    priceKobo,
    feeKobo,
    totalKobo,
  };
}

/**
 * Compute exact price, fee, and total for either provider.
 * - Paystack: customer pays exact report price (₦3,000, 0 added customer fee; Paystack deducts
 *   its local 1.5% + ₦100 merchant fee from settlement rather than adding a customer surcharge).
 * - Bachs: customer pays Bachs's published NGN processing fee on top (1.5% bank transfer / 2% card).
 */
export function calculateProviderFee(
  priceNgn: number,
  provider: PaymentProvider,
  bachsMethodId: PaymentMethodId = "bank_transfer",
): FeeBreakdown {
  if (provider === "paystack") {
    const priceKobo = Math.max(0, Math.round(priceNgn * 100));
    return {
      priceNgn: priceKobo / 100,
      feeNgn: 0,
      totalNgn: priceKobo / 100,
      priceKobo,
      feeKobo: 0,
      totalKobo: priceKobo,
    };
  }
  return calculateFee(priceNgn, bachsMethodId);
}
