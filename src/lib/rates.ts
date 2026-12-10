import type { ExchangeRates, ForeignCurrency } from "./types";

/**
 * Default naira exchange-rate assumptions for planning. These are not live bank rates.
 * Users can edit any rate in the calculator.
 */
export const DEFAULT_RATES: ExchangeRates = {
  CAD: 1100,
  GBP: 2050,
  AUD: 1000,
  NZD: 920,
  EUR: 1700,
  updatedAt: "2026-12-10",
};

export function toNaira(amount: number, currency: ForeignCurrency, rates: ExchangeRates): number {
  const rate = rates[currency] ?? DEFAULT_RATES[currency];
  return Math.round(amount * rate);
}
