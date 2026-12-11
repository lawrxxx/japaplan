import { isCryptoReference } from "@/data/crypto-registry";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json } from "@/lib/server/http";
import { publicCryptoOrderPayload, verifyCryptoOrderByReference } from "@/lib/server/crypto-verifier";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, context: { params: Promise<{ reference: string }> }) {
  if (!rateLimit(clientKey(req, "crypto-order-poll"), 60)) {
    return json({ error: "Checking too quickly. Please wait a few seconds." }, 429);
  }
  const { reference } = await context.params;
  const ref = reference.trim();
  if (!isCryptoReference(ref)) {
    return json({ error: "Invalid crypto payment reference." }, 400);
  }

  try {
    const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || new URL(req.url).origin;
    const { order, rpcUnavailable } = await verifyCryptoOrderByReference(ref, { origin });
    return json(
      {
        order: publicCryptoOrderPayload(order),
        unlocked: order.paymentStatus === "verified",
        rpcUnavailable: Boolean(rpcUnavailable),
      },
      200,
    );
  } catch (err) {
    if (err instanceof Error && /not found/i.test(err.message)) {
      return json({ error: "Crypto payment order not found." }, 404);
    }
    return handleError(err);
  }
}
