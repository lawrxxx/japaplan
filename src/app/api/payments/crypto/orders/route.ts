import { z } from "zod";
import { emailSchema } from "@/lib/validation";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";
import { isValidReportToken } from "@/lib/server/report-token";
import type { CryptoNetworkId, CryptoTokenSymbol } from "@/data/crypto-registry";
import { createCryptoOrderRecord } from "@/lib/server/crypto-store";
import { reportTokenBelongsToEmail } from "@/lib/server/store";
import { publicCryptoOrderPayload } from "@/lib/server/crypto-verifier";

export const runtime = "nodejs";

const createOrderSchema = z.object({
  email: emailSchema,
  network: z.enum(["ethereum", "solana", "base", "bnb"]),
  token: z.enum(["USDC", "USDT"]),
  reportToken: z.string().max(1800).optional(),
});

export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "crypto-order"), 12)) {
    return json({ error: "Too many payment attempts. Please wait a minute and try again." }, 429);
  }
  const parsed = createOrderSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    return json({ error: "Please choose a valid network, token, and email address." }, 400);
  }

  const reportToken = parsed.data.reportToken?.trim();
  if (!reportToken) {
    return json(
      {
        code: "report_required",
        error: "Complete your free 3-minute migration assessment first so we can attach your Full Migration Report to this crypto payment.",
      },
      400,
    );
  }
  if (!isValidReportToken(reportToken)) {
    return json({ error: "Invalid report link." }, 400);
  }

  if (!(await reportTokenBelongsToEmail(reportToken, parsed.data.email).catch(() => false))) {
    return json(
      {
        code: "report_email_mismatch",
        error:
          "This report was created with a different email address. Enter the email you used for your assessment, or take the free assessment with your own email first.",
      },
      409,
    );
  }

  try {
    const order = await createCryptoOrderRecord({
      buyerEmail: parsed.data.email,
      reportToken: reportToken || null,
      network: parsed.data.network as CryptoNetworkId,
      tokenSymbol: parsed.data.token as CryptoTokenSymbol,
    });
    return json({ order: publicCryptoOrderPayload(order) }, 201);
  } catch (err) {
    if (err instanceof Error && /paused|not currently|registry integrity/i.test(err.message)) {
      return json({ error: err.message }, 409);
    }
    return handleError(err);
  }
}
