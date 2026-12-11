import { z } from "zod";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { isCryptoReference } from "@/data/crypto-registry";
import { handleError, json, readJson } from "@/lib/server/http";
import { resolveCryptoOrderManually } from "@/lib/server/crypto-verifier";

export const runtime = "nodejs";

const resolveSchema = z.object({
  action: z.enum(["approve_and_unlock", "mark_failed", "mark_refunded"]),
  note: z.string().trim().min(8).max(500),
  transactionHash: z.string().trim().max(128).optional(),
});

export async function POST(req: Request, context: { params: Promise<{ reference: string }> }) {
  if (!(await isAdminRequest())) {
    return json({ error: "Unauthorized" }, 401);
  }

  const { reference } = await context.params;
  const ref = reference.trim();
  if (!isCryptoReference(ref)) {
    return json({ error: "Invalid crypto payment reference." }, 400);
  }

  const parsed = resolveSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    return json({ error: "Provide an action and a documented reason (at least 8 characters)." }, 400);
  }

  try {
    const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || new URL(req.url).origin;
    const order = await resolveCryptoOrderManually({
      uniqueReference: ref,
      action: parsed.data.action,
      note: parsed.data.note,
      transactionHash: parsed.data.transactionHash,
      origin,
    });
    return json({ ok: true, order });
  } catch (err) {
    if (err instanceof Error && /not found|documented reason|transaction hash|already linked/i.test(err.message)) {
      return json({ error: err.message }, 400);
    }
    return handleError(err);
  }
}
