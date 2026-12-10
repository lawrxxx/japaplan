import "server-only";

export interface WhatsappSendResult {
  ok: boolean;
  status: "sent" | "simulated" | "failed";
  providerId?: string;
  error?: string;
}

export function normalizeWhatsappNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 11) {
    // Common Nigerian local mobile format (080..., 081..., 090..., 070...)
    return `234${digits.slice(1)}`;
  }
  return digits;
}

export function isWhatsappConfigured(): boolean {
  const token = (process.env.WHATSAPP_ACCESS_TOKEN ?? "").trim();
  const phoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID ?? "").trim();
  const mode = (process.env.WHATSAPP_MODE ?? "").trim().toLowerCase();
  return !!token && !!phoneId && mode !== "log" && process.env.JAPAPLAN_E2E !== "1";
}

/**
 * Official Meta WhatsApp Business Cloud API client.
 * Only ever call this after confirming explicit `whatsappConsent === true` and not opted out.
 * Never uses unofficial automation.
 */
export async function sendWhatsappMessage(input: {
  to: string;
  text: string;
  templateName?: string;
  templateParams?: string[];
}): Promise<WhatsappSendResult> {
  const to = normalizeWhatsappNumber(input.to);
  if (to.length < 10) {
    return { ok: false, status: "failed", error: "Invalid WhatsApp number." };
  }
  if (!isWhatsappConfigured()) {
    return { ok: true, status: "simulated", providerId: `sim_wa_${Date.now()}` };
  }

  const version = (process.env.WHATSAPP_API_VERSION || "v21.0").trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!.trim();
  const token = process.env.WHATSAPP_ACCESS_TOKEN!.trim();
  const lang = (process.env.WHATSAPP_TEMPLATE_LANG || "en").trim();

  // Official Meta Cloud API requires approved templates for business-initiated messages.
  const payload = input.templateName
    ? {
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: input.templateName,
          language: { code: lang },
          ...(input.templateParams?.length
            ? {
                components: [
                  {
                    type: "body",
                    parameters: input.templateParams.map((t) => ({ type: "text", text: t })),
                  },
                ],
              }
            : {}),
        },
      }
    : {
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { preview_url: false, body: input.text },
      };

  try {
    const res = await fetch(`https://graph.facebook.com/${version}/${encodeURIComponent(phoneId)}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await res.json().catch(() => ({}))) as { messages?: { id?: string }[]; error?: { message?: string } };
    if (!res.ok) {
      return { ok: false, status: "failed", error: body.error?.message || `WhatsApp Cloud API returned ${res.status}` };
    }
    return { ok: true, status: "sent", providerId: body.messages?.[0]?.id };
  } catch (err) {
    return { ok: false, status: "failed", error: err instanceof Error ? err.message : "WhatsApp network error" };
  }
}
