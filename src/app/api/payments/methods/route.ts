import { enabledMethods } from "@/lib/server/payment-methods";
import { BachsConfigError, bachsConfig, keyRecentlyRejected, logConfigProblem } from "@/lib/server/bachs";
import { handleError, json } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Payment methods enabled on this Bachs account (NGN Bank Transfer first, then NGN Card).
 * Contains no secrets: `reason` only explains why checkout is unavailable when it is.
 */
export async function GET() {
  const cfg = bachsConfig();
  if (!cfg.ok) {
    logConfigProblem(cfg.reason);
    return json({ configured: false, reason: cfg.reason, mode: null, methods: [] });
  }
  if (keyRecentlyRejected()) {
    return json({ configured: false, reason: "rejected", mode: cfg.mode, methods: [] });
  }
  try {
    const { methods } = await enabledMethods();
    if (!methods.length) {
      logConfigProblem("ok but Bachs account has neither NGN_BANK_TRANSFER nor NGN_CARD enabled");
      return json({ configured: true, reason: "no_methods", mode: cfg.mode, methods: [] });
    }
    return json({
      configured: true,
      reason: null,
      mode: cfg.mode,
      methods: methods.map(({ id, label, hint, feeRate, feeCapNgn, feeSummary, mayBePending }) => ({
        id,
        label,
        hint,
        feeRate,
        feeCapNgn,
        feeSummary,
        mayBePending: !!mayBePending,
      })),
    });
  } catch (err) {
    if (err instanceof BachsConfigError) {
      return json({ configured: false, reason: err.reason, mode: cfg.mode, methods: [] });
    }
    return handleError(err);
  }
}
