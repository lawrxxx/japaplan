import { enabledMethods, inAppTransfer, ussdBanks } from "@/lib/server/payment-methods";
import { json } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Payment methods this deployment offers. Contains no secrets. */
export async function GET() {
  const configured = !!process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_");
  const methods = configured
    ? enabledMethods().map(({ id, label, hint, mayBePending }) => ({ id, label, hint, mayBePending: !!mayBePending }))
    : [];
  // In-app flows: transfer details / USSD code shown inside JapaPlan (otherwise Paystack's page).
  return json({ configured, methods, inApp: { transfer: inAppTransfer(), ussdBanks: ussdBanks() } });
}
