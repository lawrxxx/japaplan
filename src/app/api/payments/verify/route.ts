import { z } from "zod";
import { verifyReference } from "@/lib/server/entitlements";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";
import { recordVerifiedPurchase } from "@/lib/server/store";

export const runtime = "nodejs";

const body = z.object({ reference: z.string().max(100) });

export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "verify"), 30)) return json({ error: "Too many attempts. Please wait a minute." }, 429);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: "Invalid request." }, 400);
  try {
    const result = await verifyReference(parsed.data.reference.trim());
    if (result.ok) {
      const recorded = await recordVerifiedPurchase({
        reference: result.receipt.reference,
        email: result.receipt.email,
        productId: result.receipt.productId,
        amountNgn: Math.round(result.receipt.amountKobo / 100),
        paidAt: result.receipt.paidAt,
        reportToken: result.reportToken,
      }).catch(() => ({ duplicate: false, reportToken: result.reportToken }));
      return json({ status: "success", receipt: result.receipt, reportToken: recorded.reportToken ?? result.reportToken ?? null });
    }
    return json({ status: result.state, message: result.message }, result.state === "invalid" ? 400 : 200);
  } catch (err) {
    return handleError(err);
  }
}
