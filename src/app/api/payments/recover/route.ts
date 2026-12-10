import { z } from "zod";
import { emailSchema, profileSchema } from "@/lib/validation";
import { purchasesForEmail, verifyReference } from "@/lib/server/entitlements";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";
import { expandGrants, products } from "@/data/products";

export const runtime = "nodejs";

const body = z.union([z.object({ reference: z.string().max(100) }), z.object({ email: emailSchema })]);

/**
 * Restoring access needs the payment REFERENCE (sent by Paystack in the receipt email),
 * because knowing someone's email address is not proof of purchase.
 * An email lookup only returns masked hints to help the buyer find the right receipt.
 */
export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "recover"), 8)) return json({ error: "Too many attempts. Please wait a minute and try again." }, 429);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: "Enter a valid email address or payment reference." }, 400);
  try {
    if ("reference" in parsed.data) {
      const r = await verifyReference(parsed.data.reference.trim());
      if (!r.ok) {
        return json({
          receipts: [],
          grants: [],
          message:
            r.state === "invalid" || r.state === "not_found"
              ? "We couldn't find a JapaPlan payment with that reference. Check it matches your Paystack receipt (it starts with jp_)."
              : r.message,
        });
      }
      const snap = r.snapshot ? profileSchema.safeParse(r.snapshot.profile) : null;
      return json({
        receipts: [r.receipt],
        grants: expandGrants([r.receipt.productId]),
        snapshot: snap?.success ? { profile: snap.data, pathwaySlug: r.snapshot!.pathwaySlug } : null,
      });
    }
    const found = await purchasesForEmail(parsed.data.email);
    return json({
      hints: found.receipts.map((r) => ({
        product: products[r.productId].name,
        paidAt: r.paidAt,
        referenceEnding: r.reference.slice(-4),
      })),
    });
  } catch (err) {
    return handleError(err);
  }
}
