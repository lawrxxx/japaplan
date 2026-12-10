import { z } from "zod";
import { profileSchema } from "@/lib/validation";
import { verifyReference } from "@/lib/server/entitlements";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";
import { expandGrants } from "@/data/products";

export const runtime = "nodejs";

const body = z.object({ reference: z.string().trim().min(1).max(100) });

/**
 * Restoring access requires the payment ID (Bachs `chk_…` ID from the confirmation screen or
 * receipt email, or a legacy `jp_…` reference). Email lookup is not supported because Bachs
 * has no documented checkout search by email and an email address is never proof of purchase.
 */
export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "recover"), 8)) {
    return json({ error: "Too many attempts. Please wait a minute and try again." }, 429);
  }
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) {
    return json({ error: "Enter your payment ID (it starts with chk_)." }, 400);
  }
  try {
    const r = await verifyReference(parsed.data.reference);
    if (!r.ok) {
      return json({
        receipts: [],
        grants: [],
        message:
          r.state === "invalid" || r.state === "not_found"
            ? "We couldn't find a JapaPlan payment with that ID. Check it matches your confirmation page or receipt (it starts with chk_)."
            : r.message,
      });
    }
    const snap = r.snapshot ? profileSchema.safeParse(r.snapshot.profile) : null;
    return json({
      receipts: [r.receipt],
      grants: expandGrants([r.receipt.productId]),
      snapshot: snap?.success ? { profile: snap.data, pathwaySlug: r.snapshot!.pathwaySlug } : null,
    });
  } catch (err) {
    return handleError(err);
  }
}
