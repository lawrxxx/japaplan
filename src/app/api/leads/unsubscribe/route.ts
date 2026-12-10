import { z } from "zod";
import { verifyUnsubscribeToken } from "@/lib/server/email";
import { unsubscribeLead } from "@/lib/server/store";
import { handleError, json, readJson } from "@/lib/server/http";

export const runtime = "nodejs";

const bodySchema = z.object({
  token: z.string().min(10).max(500),
});

async function handleToken(token: string) {
  const verified = verifyUnsubscribeToken(token.trim());
  if (!verified) {
    return json({ ok: false, error: "This unsubscribe link is invalid or expired." }, 400);
  }
  await unsubscribeLead({ email: verified.email, channel: verified.channel });
  return json({
    ok: true,
    channel: verified.channel,
    message:
      verified.channel === "whatsapp"
        ? "You have been removed from JapaPlan WhatsApp updates."
        : "You have been unsubscribed from JapaPlan marketing emails. You will only receive essential emails if you request a report or make a payment.",
  });
}

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  try {
    return await handleToken(token);
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await readJson(req));
  if (!parsed.success) return json({ ok: false, error: "Missing unsubscribe token." }, 400);
  try {
    return await handleToken(parsed.data.token);
  } catch (err) {
    return handleError(err);
  }
}
