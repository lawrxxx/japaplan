import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { unsubscribeLead } from "@/lib/server/store";
import { json } from "@/lib/server/http";

export const runtime = "nodejs";

const STOP_WORDS = new Set(["stop", "unsubscribe", "optout", "opt-out", "cancel", "end", "quit"]);

function validMetaSignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!header || !secret) return false;
  const trimmed = header.trim();
  if (!trimmed.startsWith("sha256=")) return false;
  const providedHex = trimmed.slice("sha256=".length).toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(providedHex)) return false;
  const expectedHex = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  return crypto.timingSafeEqual(Buffer.from(providedHex, "utf8"), Buffer.from(expectedHex, "utf8"));
}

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
 * Requires valid Meta X-Hub-Signature-256 verification using WHATSAPP_APP_SECRET.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 100_000) return json({ error: "Too large" }, 413);

  const appSecret = (process.env.WHATSAPP_APP_SECRET ?? "").trim();
  if (!appSecret) {
    if (process.env.VERCEL_ENV === "production") {
      return json({ error: "WhatsApp webhook secret is not configured." }, 503);
    }
    return json({ error: "WHATSAPP_APP_SECRET is required to accept webhook events." }, 401);
  }
  if (!validMetaSignature(raw, req.headers.get("x-hub-signature-256"), appSecret)) {
    return json({ error: "Invalid signature" }, 400);
  }

  let payload: WhatsAppWebhookPayload;
  try {
    payload = JSON.parse(raw) as WhatsAppWebhookPayload;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const msg of change.value?.messages ?? []) {
        const from = msg.from?.trim();
        const text = (msg.text?.body ?? "").trim().toLowerCase().replace(/[^a-z-]/g, "");
        if (from && STOP_WORDS.has(text)) {
          await unsubscribeLead({ whatsappNumber: from, channel: "whatsapp" }).catch(() => false);
        }
      }
    }
  }
  return json({ received: true });
}
