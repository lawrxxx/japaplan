import { z } from "zod";
import { recordAnalyticsEvent } from "@/lib/server/store";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { json, readJson } from "@/lib/server/http";

export const runtime = "nodejs";

/**
 * Client-safe funnel events only.
 * Verified purchases (`purchase_verified`) can NEVER be submitted from the browser.
 */
const CLIENT_EVENTS = ["assessment_started", "assessment_completed", "free_report_viewed", "full_report_accessed"] as const;

const eventBody = z.object({
  name: z.enum(CLIENT_EVENTS),
  country: z.string().max(40).optional(),
  email: z.string().email().max(160).optional(),
  meta: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});

export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "analytics"), 60)) {
    return json({ ok: false }, 429);
  }
  const parsed = eventBody.safeParse(await readJson(req));
  if (!parsed.success) return json({ ok: false }, 400);

  await recordAnalyticsEvent({
    name: parsed.data.name,
    country: parsed.data.country,
    email: parsed.data.email,
    meta: parsed.data.meta,
  }).catch(() => {});

  return json({ ok: true });
}
