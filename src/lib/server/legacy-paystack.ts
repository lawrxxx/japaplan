import "server-only";

/**
 * READ-ONLY check for purchases made before JapaPlan moved to Bachs.
 *
 * JapaPlan no longer takes payments through Paystack: there is no Paystack checkout, initialisation,
 * webhook or callback. This file exists only so a buyer who paid earlier (reference starting jp_)
 * keeps their access. It is OFF unless PAYSTACK_SECRET_KEY is still set; without it, old references
 * can't be re-checked and the buyer is asked to contact us. Delete this file and the variable once
 * you have confirmed in the Paystack dashboard that there are no successful JapaPlan payments to honour.
 */

const VERIFY_URL = "https://api.paystack.co/transaction/verify/";
export const LEGACY_REFERENCE_RE = /^jp_[a-z0-9_]{8,80}$/;

export interface LegacyTransaction {
  status?: string;
  reference?: string;
  amount?: number;
  currency?: string;
  paid_at?: string | null;
  customer?: { email?: string };
  metadata?: unknown;
}

export function legacyEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return /^sk_live_[A-Za-z0-9]{10,}$/.test((env.PAYSTACK_SECRET_KEY ?? "").trim());
}

export function legacyMetadata(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object") return raw as Record<string, unknown>;
  if (typeof raw === "string") {
    try {
      const v = JSON.parse(raw);
      return v && typeof v === "object" ? v : {};
    } catch {
      return {};
    }
  }
  return {};
}

/** Fetch an old transaction. Returns null when legacy checks are off or the payment isn't found. */
export async function fetchLegacyTransaction(reference: string): Promise<LegacyTransaction | null> {
  if (!legacyEnabled() || !LEGACY_REFERENCE_RE.test(reference)) return null;
  try {
    const res = await fetch(VERIFY_URL + encodeURIComponent(reference), {
      headers: { Authorization: `Bearer ${(process.env.PAYSTACK_SECRET_KEY ?? "").trim()}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: LegacyTransaction };
    return body.data ?? null;
  } catch {
    console.error("[legacy] could not reach the old payment provider to re-check a jp_ reference");
    return null;
  }
}
