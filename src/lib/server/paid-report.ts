import "server-only";

import type { CalculatorState, MigrationProfile, ProductId, PurchaseReceipt } from "@/lib/types";
import { entitlementsFor, verifyReference } from "./entitlements";
import { verifyStatelessReportToken } from "./report-token";
import { getLeadByEmail, getReportTokenForPurchase, getStoredReport, type StoredReport } from "./store";

export type PaidReportResolution =
  | {
      ok: true;
      receipts: PurchaseReceipt[];
      grants: ProductId[];
      token: string;
      stored: StoredReport | null;
      profile: MigrationProfile;
      pathwaySlug: string;
      calculator: CalculatorState | null;
    }
  | { ok: false; status: 402 | 403; error: string };

/**
 * Finds the saved report that the given verified payments actually unlock, so the full report is
 * always built from that report's own saved answers. Answers sent by the browser are never used:
 * a paid reference must not work as a key for generating full reports for anyone else.
 */
export async function resolvePaidReport(references: string[], reportToken?: string): Promise<PaidReportResolution> {
  const { receipts, grants } = await entitlementsFor(references);
  if (!grants.length || !receipts.length) {
    return { ok: false, status: 402, error: "No verified purchase found for these references." };
  }
  const verifiedRefs = new Set(receipts.map((r) => r.reference));
  const buyerEmails = new Set(receipts.map((r) => r.email?.trim().toLowerCase()).filter((e): e is string => Boolean(e)));

  // Where a candidate report link came from decides how much it is trusted:
  //  - "request": sent by the browser; only accepted if that report is already unlocked by these payments.
  //  - "purchase": the report our purchase ledger bound this payment to.
  //  - "provider": the report link stored with the payment at checkout; accepted for the buyer's own email.
  //  - "legacy": only for payments made before reports were bound to payments (nothing above found);
  //    accepted only for a report saved under the buyer's own email.
  const candidates: Array<{ token: string; source: "request" | "purchase" | "provider" | "legacy" }> = [];
  if (reportToken) candidates.push({ token: reportToken, source: "request" });
  for (const receipt of receipts) {
    const bound = await getReportTokenForPurchase(receipt.reference).catch(() => null);
    if (bound) candidates.push({ token: bound, source: "purchase" });
    const verified = await verifyReference(receipt.reference).catch(() => null);
    if (verified?.ok && verified.reportToken) candidates.push({ token: verified.reportToken, source: "provider" });
  }
  if (!candidates.some((c) => c.source !== "request")) {
    if (reportToken) candidates.push({ token: reportToken, source: "legacy" });
    for (const email of buyerEmails) {
      const lead = await getLeadByEmail(email).catch(() => null);
      if (lead?.freeReportToken) candidates.push({ token: lead.freeReportToken, source: "legacy" });
    }
  }

  for (const { token, source } of candidates) {
    const stored = await getStoredReport(token).catch(() => null);
    if (stored) {
      const unlockedByThese = Boolean(stored.unlockedReference && verifiedRefs.has(stored.unlockedReference));
      const buyersOwnReport = (source === "provider" || source === "legacy") && buyerEmails.has(stored.email.trim().toLowerCase());
      if (unlockedByThese || source === "purchase" || buyersOwnReport) {
        return {
          ok: true,
          receipts,
          grants,
          token,
          stored,
          profile: stored.profile,
          pathwaySlug: stored.pathwaySlug,
          calculator: stored.calculator ?? null,
        };
      }
      continue;
    }
    // Database-free signed links carry their own answers; accept them only for the buyer's own email.
    const stateless = source === "request" ? null : verifyStatelessReportToken(token);
    if (stateless && buyerEmails.has(stateless.email)) {
      return {
        ok: true,
        receipts,
        grants,
        token,
        stored: null,
        profile: stateless.profile,
        pathwaySlug: stateless.pathwaySlug,
        calculator: null,
      };
    }
  }

  return {
    ok: false,
    status: 403,
    error: "We could not match this payment to a saved report. Open your report from the link in your email.",
  };
}
