import { PAYMENT_PROVIDERS } from "@/data/payment-methods";
import { enabledMethods } from "@/lib/server/payment-methods";
import { BachsConfigError, BachsUnavailableError, bachsConfig, keyRecentlyRejected, logConfigProblem } from "@/lib/server/bachs";
import { logPaystackProblem, paystackConfig, paystackRecentlyRejected } from "@/lib/server/paystack";
import { json } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Payment providers and methods enabled on this server (Paystack + Bachs).
 * Each provider is evaluated independently so downtime or missing config on one
 * never blocks customers from paying with the other. Contains no secrets.
 */
export async function GET() {
  // 1. Evaluate Paystack availability
  const psCfg = paystackConfig();
  let paystackAvailable = false;
  let paystackMode: "test" | "live" | null = null;
  let paystackReason: string | null = null;

  if (!psCfg.ok) {
    paystackReason = psCfg.reason;
    if (psCfg.reason !== "missing") logPaystackProblem(psCfg.reason);
  } else if (paystackRecentlyRejected()) {
    paystackMode = psCfg.mode;
    paystackReason = "rejected";
  } else {
    paystackAvailable = true;
    paystackMode = psCfg.mode;
  }

  // 2. Evaluate Bachs availability (non-blocking if Paystack is available)
  const bCfg = bachsConfig();
  let bachsAvailable = false;
  let bachsMode: "sandbox" | "live" | null = null;
  let bachsReason: string | null = null;
  let bachsMethods: Array<{
    id: string;
    label: string;
    hint: string;
    feeRate: number;
    feeCapNgn: number | null;
    feeSummary: string;
    mayBePending: boolean;
  }> = [];

  if (!bCfg.ok) {
    bachsReason = bCfg.reason;
    logConfigProblem(bCfg.reason);
  } else if (keyRecentlyRejected()) {
    bachsMode = bCfg.mode;
    bachsReason = "rejected";
  } else {
    bachsMode = bCfg.mode;
    try {
      const { methods } = await enabledMethods();
      if (!methods.length) {
        logConfigProblem("ok but Bachs account has neither NGN_BANK_TRANSFER nor NGN_CARD enabled");
        bachsReason = "no_methods";
      } else {
        bachsAvailable = true;
        bachsMethods = methods.map(({ id, label, hint, feeRate, feeCapNgn, feeSummary, mayBePending }) => ({
          id,
          label,
          hint,
          feeRate,
          feeCapNgn,
          feeSummary,
          mayBePending: !!mayBePending,
        }));
      }
    } catch (err) {
      if (err instanceof BachsConfigError) {
        bachsReason = err.reason;
      } else if (err instanceof BachsUnavailableError) {
        bachsReason = err.kind === "outage" ? "outage" : "unreachable";
      } else {
        bachsReason = "unavailable";
      }
    }
  }

  const providers = [
    {
      ...PAYMENT_PROVIDERS.paystack,
      available: paystackAvailable,
      mode: paystackMode,
      reason: paystackReason,
      feeNgn: 0,
      feeSummary: "No extra processing fee added",
    },
    {
      ...PAYMENT_PROVIDERS.bachs,
      available: bachsAvailable,
      mode: bachsMode,
      reason: bachsReason,
      methods: bachsMethods,
    },
  ];

  const anyAvailable = paystackAvailable || bachsAvailable;
  const defaultProvider = paystackAvailable ? "paystack" : bachsAvailable ? "bachs" : null;

  // Preserve top-level `configured`, `reason`, `mode`, `methods` for existing callers/tests.
  const topConfigured = anyAvailable || (bCfg.ok && !keyRecentlyRejected());
  const topReason = anyAvailable ? null : bachsReason ?? paystackReason ?? "missing";
  const topMode = bachsMode ?? (paystackMode === "test" ? "sandbox" : paystackMode);

  return json({
    configured: topConfigured,
    reason: topReason,
    mode: topMode,
    methods: bachsMethods,
    defaultProvider,
    providers,
  });
}
