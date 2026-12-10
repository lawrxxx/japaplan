import { NextResponse } from "next/server";
import { unsubscribeLead } from "@/lib/server/store";
import { json } from "@/lib/server/http";

export const runtime = "nodejs";

const STOP_WORDS = new Set(["stop", "unsubscribe", "optout", "opt-out", "cancel", "end", "quit"]);

/**
 * Official Meta WhatsApp Business Cloud API webhook verification challenge.
 * Set WHATSAPP_VERIFY_TOKEN in Vercel and in the Meta App Dashboard.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge") ?? "";
  const expected = (process.env.WHATSAPP_VERIFY_TOKEN ?? "").trim();

  if (mode === "subscribe" && expected && token === expected) {
    return new NextResponse(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return json({ error: "Verification failed" }, 403);
}

interface WhatsAppWebhookPayload {
  entry?: Array<{
    changes?: Array<{
      value?: {
        messages?: Array<{
          from?: string;
          text?: { body?: string };
        }>;
      };
    }>;
  }>;
}

/**
 * Handles inbound WhatsApp STOP / UNSUBSCRIBE messages so opted-in users can stop updates immediately.
 */
export async function POST(req: Request) {
  let payload: WhatsAppWebhookPayload;
  try {
    payload = (await req.json()) as WhatsAppWebhookPayload;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  let optedOut = 0;
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const msg of change.value?.messages ?? []) {
        const from = msg.from?.trim();
        const text = (msg.text?.body ?? "").trim().toLowerCase().replace(/[^a-z-]/g, "");
        if (from && STOP_WORDS.has(text)) {
          const matched = await unsubscribeLead({ whatsappNumber: from, channel: "whatsapp" }).catch(() => false);
          if (matched) optedOut += 1;
        }
      }
    }
  }
  return json({ received: true, optedOut });
}
