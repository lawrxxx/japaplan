import { enabledMethods } from "@/lib/server/payment-methods";
import { json } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Payment methods this deployment offers. Contains no secrets. */
export async function GET() {
  const configured = !!process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_");
  const methods = configured
    ? enabledMethods().map(({ id, label, hint, needsApplePay, mayBePending }) => ({ id, label, hint, needsApplePay: !!needsApplePay, mayBePending: !!mayBePending }))
    : [];
  return json({ configured, methods });
}
