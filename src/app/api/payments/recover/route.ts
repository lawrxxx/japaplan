import { z } from "zod";
import { profileSchema } from "@/lib/validation";
import { verifyReference } from "@/lib/server/entitlements";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";
import { expandGrants } from "@/data/products";
import { recordVerifiedPurchase } from "@/lib/server/store";

export const runtime = "nodejs";

const body = z.object({ reference: z.string().trim().min(1).max(100) });

/**
 * Restores access using a verified payment reference from Paystack (`jp-ps-...` or legacy `jp_...`),
 * Bachs (`chk_...`), or Crypto (`jp-cry-...`). Never trusts an email address alone as proof of purchase.
 */
export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "recover"), 8)) {
    return json({ error: "Too many attempts. Please wait a minute and try again." }, 429);
  }
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) {
    return json(
      { error: "Enter your payment reference (jp-ps- for Paystack, chk_ for Bachs, or jp-cry- for Crypto)." },
      400,
    );
  }
  try {
    const r = await verifyReference(parsed.data.reference);
    if (!r.ok) {
      return json({
        receipts: [],
        grants: [],
        message:
          r.state === "invalid" || r.state === "not_found"
            ? "We could not find a JapaPlan payment with that reference. Check your receipt (Paystack starts with jp-ps- or jp_, Bachs starts with chk_, and Crypto starts with jp-cry-)."
            : r.message,
      });
    }
    await recordVerifiedPurchase({
      reference: r.receipt.reference,
      provider: r.receipt.provider,
      email: r.receipt.email,
      productId: r.receipt.productId,
      amountNgn: Math.round(r.receipt.amountKobo / 100),
      paidAt: r.receipt.paidAt,
      reportToken: r.reportToken,
      providerMetadata: r.providerMetadata,
    }).catch(() => {});
    const snap = r.snapshot ? profileSchema.safeParse(r.snapshot.profile) : null;
    return json({
      receipts: [r.receipt],
      grants: expandGrants([r.receipt.productId]),
      reportToken: r.reportToken ?? null,
      snapshot: snap?.success ? { profile: snap.data, pathwaySlug: r.snapshot!.pathwaySlug } : null,
    });
  } catch (err) {
    return handleError(err);
  }
}
