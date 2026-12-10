import { processDueFollowups } from "@/lib/server/followups";
import { handleError, json } from "@/lib/server/http";

export const runtime = "nodejs";

/**
 * Scheduled follow-up runner invoked daily by Vercel Cron (`vercel.json`).
 * Protected with CRON_SECRET in production so only Vercel Cron or authorised tooling can run it.
 */
export async function GET(req: Request) {
  const cronSecret = (process.env.CRON_SECRET ?? "").trim();
  if (cronSecret) {
    const auth = req.headers.get("authorization") ?? "";
    if (auth !== `Bearer ${cronSecret}`) {
      return json({ error: "Unauthorized" }, 401);
    }
  } else if (process.env.VERCEL_ENV === "production") {
    return json({ error: "CRON_SECRET is not configured." }, 503);
  }

  try {
    const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || new URL(req.url).origin;
    const result = await processDueFollowups({ origin });
    return json({ ok: true, ...result });
  } catch (err) {
    return handleError(err);
  }
}
