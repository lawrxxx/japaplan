import { z } from "zod";
import { emailSchema } from "@/lib/validation";
import { recoverByEmail, verifyReference } from "@/lib/server/entitlements";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";
import { expandGrants } from "@/data/products";

export const runtime = "nodejs";

const body = z.union([z.object({ email: emailSchema }), z.object({ reference: z.string().max(100) })]);

export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "recover"), 8)) return json({ error: "Too many attempts. Please wait a minute." }, 429);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: "Enter a valid email address or payment reference." }, 400);
  try {
    if ("reference" in parsed.data) {
      const r = await verifyReference(parsed.data.reference.trim());
      if (!r.ok) return json({ receipts: [], grants: [], message: r.message });
      return json({ receipts: [r.receipt], grants: expandGrants([r.receipt.productId]) });
    }
    return json(await recoverByEmail(parsed.data.email));
  } catch (err) {
    return handleError(err);
  }
}
