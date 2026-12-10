import { chargeTransaction, initializeTransaction } from "@/lib/server/paystack";
import { checkoutBody, preparePurchase } from "@/lib/server/checkout";
import { inAppTransfer, ussdBanks } from "@/lib/server/payment-methods";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";

export const runtime = "nodejs";

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : undefined);

/**
 * In-app payment for bank transfer and USSD. Returns the account details or USSD code exactly as
 * Paystack sent them. If Paystack doesn't return them (e.g. the feature isn't enabled on the
 * account), we fall back to Paystack's hosted checkout for the same method — nothing is made up.
 */
export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "init"), 10)) return json({ error: "Too many attempts. Please wait a minute and try again." }, 429);
  const parsed = checkoutBody.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: "Something was wrong with this request. Please refresh the page and try again." }, 400);
  const { method: methodId, ussdType } = parsed.data;
  if (methodId !== "bank_transfer" && methodId !== "ussd") return json({ error: "Use the standard checkout for this method." }, 400);
  if (methodId === "ussd" && (!ussdType || !ussdBanks().some((b) => b.type === ussdType))) {
    return json({ error: "Choose your bank for USSD." }, 400);
  }
  try {
    const p = await preparePurchase(parsed.data);
    if (!p.ok) return json(p.body, p.status);

    const inApp = methodId === "ussd" || inAppTransfer();
    if (inApp) {
      const res = await chargeTransaction({
        email: p.email,
        amountKobo: p.finalNgn * 100,
        reference: p.reference,
        metadata: p.metadata,
        bankTransfer: methodId === "bank_transfer",
        ussdType: methodId === "ussd" ? ussdType : undefined,
      });
      const d = res.ok ? res.body.data ?? {} : {};
      const reference = str(d.reference) ?? p.reference;
      if (methodId === "bank_transfer") {
        const bank = (d.bank ?? {}) as Record<string, unknown>;
        const accountNumber = str(d.account_number);
        const bankName = str(bank.name);
        if (accountNumber && bankName) {
          return json({
            mode: "transfer",
            reference,
            amountNgn: p.finalNgn,
            accountNumber,
            accountName: str(d.account_name),
            bankName,
            expiresAt: str(d.account_expires_at),
            displayText: str(d.display_text),
            receipts: p.provenReceipts,
          });
        }
      } else {
        const ussdCode = str(d.ussd_code);
        if (ussdCode) {
          return json({ mode: "ussd", reference, amountNgn: p.finalNgn, ussdCode, displayText: str(d.display_text), receipts: p.provenReceipts });
        }
      }
    }

    // Fallback: Paystack's hosted checkout for the same method, with a fresh reference.
    const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || new URL(req.url).origin;
    const fallbackRef = `${p.reference}_h`;
    const init = await initializeTransaction({
      email: p.email,
      amountKobo: p.finalNgn * 100,
      reference: fallbackRef,
      callbackUrl: `${origin}/payment/callback`,
      channels: [p.method.channel],
      metadata: p.metadata,
    });
    if (!init.ok || !init.body.data) return json({ error: init.body.message || "We couldn't start the payment. Please try again." }, 502);
    return json({ mode: "redirect", reference: init.body.data.reference, authorizationUrl: init.body.data.authorization_url, amountNgn: p.finalNgn, receipts: p.provenReceipts });
  } catch (err) {
    return handleError(err);
  }
}
