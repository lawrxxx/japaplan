import { isAdminRequest } from "@/lib/server/admin-auth";
import { processDueFollowups } from "@/lib/server/followups";
import { handleError, json } from "@/lib/server/http";

export const runtime = "nodejs";

/** Protected manual trigger for due follow-up emails and WhatsApp messages from the admin dashboard. */
export async function POST(req: Request) {
  if (!(await isAdminRequest())) {
    return json({ error: "Unauthorized" }, 401);
  }
  try {
    const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || new URL(req.url).origin;
    const result = await processDueFollowups({ origin });
    return json({ ok: true, ...result });
  } catch (err) {
    return handleError(err);
  }
}
