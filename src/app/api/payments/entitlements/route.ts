import { z } from "zod";
import { referenceList } from "@/lib/validation";
import { entitlementsFor } from "@/lib/server/entitlements";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";

export const runtime = "nodejs";

const body = z.object({ references: referenceList });

export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "ent"), 30)) return json({ error: "Too many attempts." }, 429);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: "Invalid request." }, 400);
  if (!parsed.data.references.length) return json({ receipts: [], grants: [] });
  try {
    return json(await entitlementsFor(parsed.data.references));
  } catch (err) {
    return handleError(err);
  }
}
