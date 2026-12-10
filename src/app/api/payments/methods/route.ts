import { FEES_CHECKED_ON, FEES_SOURCE } from "@/data/payment-methods";
import { enabledMethods } from "@/lib/server/payment-methods";
import { BachsConfigError, BachsUnavailableError, bachsConfig, getCheckoutSettings, logConfigProblem, recentAccountProblem } from "@/lib/server/bachs";
import { json } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Payment methods the Bachs merchant account has enabled (GET /v1/accounts/checkout/settings),
 * in JapaPlan's display order. Contains no secrets: `reason` only says WHY checkout is off
 * (e.g. "missing" key), so the owner can fix it and the buyer gets an honest message.
 */
export async function GET() {
  const cfg = bachsConfig();
  const base = { fees: { source: FEES_SOURCE, checkedOn: FEES_CHECKED_ON } };
  if (!cfg.ok) {
    logConfigProblem(cfg.reason);
    return json({ ...base, configured: false, reason: cfg.reason, mode: null, methods: [] });
  }
  try {
    const settings = await getCheckoutSettings();
    const methods = enabledMethods(settings).map(({ id, label, hint, fee, mayBePending }) => ({ id, label, hint, fee, mayBePending: !!mayBePending }));
    const reason = recentAccountProblem() ?? (methods.length ? null : "no_methods");
    if (reason === "no_methods") logConfigProblem("no NGN_BANK_TRANSFER or NGN_CARD corridor is enabled on the Bachs account");
    return json({ ...base, configured: !reason, reason, mode: cfg.mode, feePreference: settings.fee_preference ?? null, methods: reason ? [] : methods });
  } catch (err) {
    if (err instanceof BachsConfigError) return json({ ...base, configured: false, reason: err.reason, mode: cfg.mode, methods: [] });
    if (err instanceof BachsUnavailableError) return json({ ...base, configured: false, reason: "unreachable", mode: cfg.mode, methods: [] });
    throw err;
  }
}
