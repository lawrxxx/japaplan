import { isAdminRequest } from "@/lib/server/admin-auth";
import { json } from "@/lib/server/http";
import {
  getCryptoSystemSettings,
  listCryptoAuditLogs,
  listCryptoNetworkConfigs,
  listCryptoOrders,
  listCryptoTokenRegistry,
  listCryptoTransactions,
} from "@/lib/server/crypto-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminRequest())) {
    return json({ error: "Unauthorized" }, 401);
  }

  const [settings, networks, tokens, orders, transactions, auditLogs] = await Promise.all([
    getCryptoSystemSettings(),
    listCryptoNetworkConfigs(),
    listCryptoTokenRegistry(),
    listCryptoOrders(80),
    listCryptoTransactions(80),
    listCryptoAuditLogs(50),
  ]);

  const manualReviewCount = orders.filter(
    (o) => o.paymentStatus === "manual_review" || o.paymentStatus === "overpaid" || o.paymentStatus === "underpaid",
  ).length;
  const verifiedCount = orders.filter((o) => o.paymentStatus === "verified").length;

  return json({
    settings,
    networks,
    tokens,
    orders,
    transactions,
    auditLogs,
    summary: {
      totalOrders: orders.length,
      verifiedCount,
      manualReviewCount,
      activeNetworksCount: networks.filter((n) => n.enabled && n.hasValidReceivingAddress).length,
      enabledTokensCount: tokens.filter((t) => t.enabled).length,
    },
  });
}
