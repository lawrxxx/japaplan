import { json } from "@/lib/server/http";
import { reconcileOpenCryptoOrders } from "@/lib/server/crypto-verifier";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Scheduled server-side reconciliation for open crypto orders.
 * Protected by CRON_SECRET so payments are detected and unlocked even if the customer closes their browser.
 */
export async function GET(req: Request) {
  const secret = (process.env.CRON_SECRET ?? "").trim();
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || auth !== `Bearer ${secret}`) {
    return json({ error: "Unauthorized" }, 401);
  }

  const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || new URL(req.url).origin;
  const summary = await reconcileOpenCryptoOrders(origin);
  return json({ ok: true, ...summary });
}
