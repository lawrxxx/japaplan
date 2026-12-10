import { enabledMethods, inAppTransfer, ussdBanks, unknownListedMethods } from "@/lib/server/payment-methods";
import { keyRecentlyRejected, logConfigProblem, paystackConfig } from "@/lib/server/paystack";
import { json } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Payment methods this deployment offers. Contains no secrets: `reason` only says WHY checkout
 * is off (e.g. "missing" key), so the owner can fix it and the buyer gets an honest message.
 */
export async function GET() {
  const cfg = paystackConfig();
  const methods = cfg.ok ? enabledMethods().map(({ id, label, hint, mayBePending }) => ({ id, label, hint, mayBePending: !!mayBePending })) : [];
  let reason: string | null = null;
  if (!cfg.ok) {
    reason = cfg.reason;
    logConfigProblem(cfg.reason);
  } else if (keyRecentlyRejected()) {
    reason = "rejected";
  } else if (!methods.length) {
    reason = "no_methods";
    logConfigProblem(`ok but PAYSTACK_PAYMENT_METHODS enables nothing (unknown: ${unknownListedMethods().join(",") || "none"})`);
  }
  return json({
    configured: cfg.ok && reason !== "rejected",
    reason,
    mode: cfg.ok ? cfg.mode : null,
    methods: reason ? [] : methods,
    inApp: { transfer: inAppTransfer(), ussdBanks: ussdBanks() },
  });
}
