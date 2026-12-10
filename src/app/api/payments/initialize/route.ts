import { initFailure, initializeTransaction } from "@/lib/server/paystack";
import { checkoutBody, preparePurchase } from "@/lib/server/checkout";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { badRequest, handleError, json, readJson } from "@/lib/server/http";

export const runtime = "nodejs";

/** Starts a Paystack hosted checkout restricted to the chosen channel. */
export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "init"), 10)) return json({ error: "Too many attempts. Please wait a minute and try again." }, 429);
  const parsed = checkoutBody.safeParse(await readJson(req));
  if (!parsed.success) return json(badRequest(parsed.error.issues), 400);
  try {
    const p = await preparePurchase(parsed.data);
    if (!p.ok) return json(p.body, p.status);
    const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || new URL(req.url).origin;
    const res = await initializeTransaction({
      email: p.email,
      amountKobo: p.finalNgn * 100,
      reference: p.reference,
      callbackUrl: `${origin}/payment/callback`,
      channels: [p.method.channel],
      metadata: p.metadata,
    });
    if (!res.ok || !res.body.data) return json(initFailure(res.status, res.body.message), 502);
    return json({ reference: res.body.data.reference, authorizationUrl: res.body.data.authorization_url, amountNgn: p.finalNgn, receipts: p.provenReceipts });
  } catch (err) {
    return handleError(err);
  }
}
