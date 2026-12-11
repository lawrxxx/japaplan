import { z } from "zod";
import { verifyReference } from "@/lib/server/entitlements";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";
import { recordVerifiedPurchase, updatePurchaseStatus, type PurchaseStatus } from "@/lib/server/store";
import { sendFullReportDeliveryEmail } from "@/lib/server/followups";

export const runtime = "nodejs";

const body = z.object({ reference: z.string().max(100) });

function mapFailureStatus(state: string): Exclude<PurchaseStatus, "verified"> | null {
  if (state === "failed" || state === "expired" || state === "underpaid" || state === "refunded") return state;
  if (state === "abandoned") return "cancelled";
  return null;
}

export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "verify"), 30)) return json({ error: "Too many attempts. Please wait a minute." }, 429);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: "Invalid request." }, 400);
  try {
    const ref = parsed.data.reference.trim();
    const result = await verifyReference(ref);
    if (result.ok) {
      const recorded = await recordVerifiedPurchase({
        reference: result.receipt.reference,
        provider: result.receipt.provider,
        email: result.receipt.email,
        productId: result.receipt.productId,
        amountNgn: Math.round(result.receipt.amountKobo / 100),
        paidAt: result.receipt.paidAt,
        reportToken: result.reportToken,
        providerMetadata: result.providerMetadata,
      }).catch((err) => {
        console.error("[verify] Failed to persist verified purchase", err);
        return { duplicate: false, reportToken: result.reportToken };
      });
      const reportToken = recorded.reportToken ?? result.reportToken ?? undefined;
      const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || new URL(req.url).origin;
      await sendFullReportDeliveryEmail({
        email: result.receipt.email,
        reportToken,
        reference: result.receipt.reference,
        origin,
      }).catch((err) => console.error("[verify] Full report email error", err));
      return json({
        status: "success",
        provider: result.receipt.provider ?? "bachs",
        receipt: result.receipt,
        reportToken: reportToken ?? null,
      });
    }
    const mappedStatus = mapFailureStatus(result.state);
    if (mappedStatus) {
      await updatePurchaseStatus(ref, mappedStatus).catch((err) =>
        console.error("[verify] Failed to update purchase failure status", err),
      );
    }
    return json({ status: result.state, message: result.message }, result.state === "invalid" ? 400 : 200);
  } catch (err) {
    return handleError(err);
  }
}
