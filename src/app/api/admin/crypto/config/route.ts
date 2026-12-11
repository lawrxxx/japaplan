import { z } from "zod";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { handleError, json, readJson } from "@/lib/server/http";
import {
  updateCryptoGlobalEnabled,
  updateCryptoNetworkConfig,
  updateCryptoTokenEnabled,
} from "@/lib/server/crypto-store";
import { reconcileOpenCryptoOrders } from "@/lib/server/crypto-verifier";

export const runtime = "nodejs";

const configPatchSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("global"),
    globalEnabled: z.boolean(),
    note: z.string().max(300).optional(),
  }),
  z.object({
    kind: z.literal("network"),
    network: z.enum(["ethereum", "solana", "base", "bnb"]),
    receivingAddress: z.string().max(120).optional(),
    enabled: z.boolean().optional(),
    confirmationThreshold: z.number().int().min(1).max(200).optional(),
    note: z.string().max(300).optional(),
  }),
  z.object({
    kind: z.literal("token"),
    network: z.enum(["ethereum", "solana", "base", "bnb"]),
    tokenSymbol: z.enum(["USDC", "USDT"]),
    enabled: z.boolean(),
    note: z.string().max(300).optional(),
  }),
  z.object({
    kind: z.literal("reconcile"),
  }),
]);

export async function PATCH(req: Request) {
  if (!(await isAdminRequest())) {
    return json({ error: "Unauthorized" }, 401);
  }

  const parsed = configPatchSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    return json({ error: "Invalid configuration update.", issues: parsed.error.issues.slice(0, 3) }, 400);
  }

  try {
    const data = parsed.data;
    if (data.kind === "global") {
      const settings = await updateCryptoGlobalEnabled(data.globalEnabled, data.note);
      return json({ ok: true, settings });
    }
    if (data.kind === "network") {
      const network = await updateCryptoNetworkConfig({
        network: data.network,
        receivingAddress: data.receivingAddress,
        enabled: data.enabled,
        confirmationThreshold: data.confirmationThreshold,
        note: data.note,
      });
      return json({ ok: true, network });
    }
    if (data.kind === "token") {
      const token = await updateCryptoTokenEnabled({
        network: data.network,
        tokenSymbol: data.tokenSymbol,
        enabled: data.enabled,
        note: data.note,
      });
      return json({ ok: true, token });
    }
    const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || new URL(req.url).origin;
    const summary = await reconcileOpenCryptoOrders(origin);
    return json({ ok: true, reconcile: summary });
  } catch (err) {
    if (err instanceof Error && /valid|Configure|Confirmation|Unknown/i.test(err.message)) {
      return json({ error: err.message }, 400);
    }
    return handleError(err);
  }
}
