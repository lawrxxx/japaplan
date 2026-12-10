import type { ExchangeRates, ForeignCurrency } from "./types";

/**
 * Default naira exchange-rate assumptions. NOT live rates.
 * Users can change them in the calculator; the date shows when the default was set.
 */
export const DEFAULT_RATES: ExchangeRates = {
  CAD: 1100,
  GBP: 2050,
  AUD: 1000,
  updatedAt: "2026-12-10",
};

export function toNaira(amount: number, currency: ForeignCurrency, rates: ExchangeRates): number {
  return Math.round(amount * rates[currency]);
}
