import { z } from "zod";
import { profileSchema } from "@/lib/validation";
import { verifyReference } from "@/lib/server/entitlements";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";
import { expandGrants } from "@/data/products";

export const runtime = "nodejs";

const body = z.object({ reference: z.string().max(100) });

/**
 * Restore access on another device with the payment ID (chk_… from Bachs, or an older jp_ reference).
 * The ID is re-verified with the payment provider; knowing someone's email address is not proof of
 * purchase, so there is no lookup by email.
 */
export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "recover"), 8)) return json({ error: "Too many attempts. Please wait a minute and try again." }, 429);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: "Enter your payment ID." }, 400);
  try {
    const r = await verifyReference(parsed.data.reference.trim());
    if (!r.ok) {
      return json({
        receipts: [],
        grants: [],
        state: r.state,
        message:
          r.state === "invalid" || r.state === "not_found"
            ? "We couldn't find a JapaPlan payment with that ID. Check it matches the one on your confirmation page (it starts with chk_)."
            : r.state === "pending"
              ? "That payment hasn't been confirmed yet. Bank transfers can take a few minutes — try again shortly."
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
