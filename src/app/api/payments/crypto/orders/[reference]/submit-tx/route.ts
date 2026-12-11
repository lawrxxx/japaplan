import { z } from "zod";
import { isCryptoReference } from "@/data/crypto-registry";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";
import { publicCryptoOrderPayload, submitTxHashForOrder } from "@/lib/server/crypto-verifier";

export const runtime = "nodejs";

const submitTxSchema = z.object({
  txHash: z.string().trim().min(20).max(128),
});

export async function POST(req: Request, context: { params: Promise<{ reference: string }> }) {
  if (!rateLimit(clientKey(req, "crypto-submit-tx"), 20)) {
    return json({ error: "Too many attempts. Please wait a minute and try again." }, 429);
  }
  const { reference } = await context.params;
  const ref = reference.trim();
  if (!isCryptoReference(ref)) {
    return json({ error: "Invalid crypto payment reference." }, 400);
  }

  const parsed = submitTxSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    return json({ error: "Enter a valid transaction hash or Solana signature." }, 400);
  }

  try {
    const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || new URL(req.url).origin;
    const res = await submitTxHashForOrder({
      uniqueReference: ref,
      txHash: parsed.data.txHash,
      origin,
    });
    if (!res.ok) {
      return json({ error: res.error }, res.status);
    }
    return json({
      order: publicCryptoOrderPayload(res.order),
      unlocked: res.order.paymentStatus === "verified",
    });
  } catch (err) {
    return handleError(err);
  }
}
