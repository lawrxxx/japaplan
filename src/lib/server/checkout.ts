import "server-only";

import { z } from "zod";
import { INDIVIDUAL_PRODUCTS, isPurchasableProductId, priceFor, products } from "@/data/products";
import {
  PAYMENT_METHOD_IDS,
  PAYMENT_PROVIDER_IDS,
  calculateProviderFee,
  type FeeBreakdown,
  type PaymentProvider,
} from "@/data/payment-methods";
import type { ProductId, PurchaseReceipt } from "@/lib/types";
import { emailSchema, profileSchema, referenceList } from "@/lib/validation";
import { APP_TAG, entitlementsFor } from "./entitlements";
import { enabledMethod, type EnabledMethod } from "./payment-methods";
import { REPORT_TOKEN_RE } from "./report-token";
import { reportTokenBelongsToEmail } from "./store";
import { randomId } from "@/lib/utils";

export const checkoutBody = z.object({
  productId: z.string(),
  email: emailSchema,
  clientId: z.string().regex(/^jp_[a-f0-9]{24}$/),
  ownedReferences: referenceList.optional().default([]),
  /** Payment provider: Paystack or Bachs. Defaults to "bachs" when only a Bachs method is passed for backwards compatibility. */
  provider: z.enum(PAYMENT_PROVIDER_IDS).optional(),
  /** Required when provider is "bachs". Optional when provider is "paystack". */
  method: z.enum(PAYMENT_METHOD_IDS).optional(),
  /** The total (product price + applicable fee) shown to the buyer before redirect. */
  expectedTotalNgn: z.number().positive().max(1e9).optional(),
  /** Optional saved free report token to unlock once payment is verified. */
  reportToken: z.string().regex(REPORT_TOKEN_RE).optional(),
  /** Optional client attempt ID reused across timeout retries so duplicate sessions are prevented. */
  attemptId: z.string().regex(/^(?:jp_att_[a-f0-9]{16,32}|jp-ps-[a-z0-9-]{12,64})$/).optional(),
  snapshot: z.object({ profile: profileSchema, pathwaySlug: z.string().max(80) }).nullable().optional().default(null),
});
export type CheckoutBody = z.infer<typeof checkoutBody>;

export type Prepared =
  | { ok: false; status: number; body: Record<string, unknown> }
  | {
      ok: true;
      provider: PaymentProvider;
      productId: ProductId;
      productName: string;
      email: string;
      method: EnabledMethod | null;
      finalNgn: number;
      fee: FeeBreakdown;
      reference: string;
      idempotencyKey: string;
      reportToken?: string;
      metadata: Record<string, unknown>;
      provenReceipts: PurchaseReceipt[];
    };

/**
 * Shared checkout preparation for both Paystack and Bachs.
 * The price always comes from the server catalogue; the browser never sets the charge amount.
 * - Paystack: charges exact report price in kobo (`finalNgn * 100`, 0 added customer fee).
 * - Bachs: sends `finalNgn` with `customer_bears_fee: true` so Bachs adds its published NGN fee once.
 */
export async function preparePurchase(input: CheckoutBody): Promise<Prepared> {
  if (!isPurchasableProductId(input.productId)) {
    return {
      ok: false,
      status: 400,
      body: {
        error: "Individual reports are no longer sold separately. Everything is now included in the Full Migration Report (₦3,000).",
        code: "product_discontinued",
        retryable: false,
      },
    };
  }
  const productId = input.productId as ProductId;
  const provider: PaymentProvider = input.provider ?? "bachs";

  let method: EnabledMethod | null = null;
  if (provider === "bachs") {
    if (!input.method) {
      return {
        ok: false,
        status: 400,
        body: { error: "Choose a Bachs payment method to continue.", code: "unsupported_method", retryable: true },
      };
    }
    const found = await enabledMethod(input.method);
    if (!found) {
      return {
        ok: false,
        status: 400,
        body: { error: "That payment method is not available right now. Please choose another one or try Paystack.", code: "unsupported_method", retryable: true },
      };
    }
    method = found;
  }

  const { email, clientId, ownedReferences, expectedTotalNgn, reportToken, attemptId, snapshot } = input;

  // 0. Ensure the customer has an assessment or saved report before accepting payment for a personalised Full Report.
  const hasSnapshotProfile = Boolean(
    snapshot &&
      (snapshot.profile.updatedAt ||
        snapshot.profile.age != null ||
        snapshot.profile.education ||
        snapshot.profile.occupation ||
        snapshot.pathwaySlug),
  );
  if (!reportToken && !hasSnapshotProfile) {
    return {
      ok: false,
      status: 400,
      body: {
        code: "report_required",
        error: "Complete your free 3-minute migration assessment first so we can generate and unlock your personalised Full Migration Report.",
        retryable: false,
      },
    };
  }

  // 0b. A payment only unlocks a report that belongs to the paying email. A browser can hold
  // someone else's report link (shared links, shared phones), so a mismatched link is refused
  // rather than letting this payment unlock another person's report.
  if (reportToken && !(await reportTokenBelongsToEmail(reportToken, email))) {
    return {
      ok: false,
      status: 409,
      body: {
        code: "report_email_mismatch",
        error:
          "This report was created with a different email address. Enter the email you used for your assessment, or take the free assessment with your own email first.",
        retryable: false,
      },
    };
  }

  // 1. Verify purchases this browser can prove with either provider.
  const proven = await entitlementsFor(ownedReferences);
  const provenProducts = proven.receipts.map((r) => r.productId);
  if (priceFor(productId, provenProducts) === 0) {
    return {
      ok: false,
      status: 409,
      body: { alreadyOwned: true, receipts: proven.receipts, message: "You already own the Full Migration Report, so there is nothing to pay." },
    };
  }

  // 2. Upgrade credit applies only to proven earlier individual purchases made with the same buyer email.
  const credited =
    productId === "bundle"
      ? proven.receipts.filter((r) => INDIVIDUAL_PRODUCTS.includes(r.productId) && r.email?.toLowerCase() === email).map((r) => r.reference)
      : [];
  const creditedProducts = proven.receipts.filter((r) => credited.includes(r.reference)).map((r) => r.productId);
  const finalNgn = priceFor(productId, productId === "bundle" ? creditedProducts : []);
  const fee = calculateProviderFee(finalNgn, provider, method?.id);

  // 3. Guard against stale totals (e.g. upgrade credit changed or price/provider mismatch on screen).
  if (expectedTotalNgn !== undefined && Math.round(expectedTotalNgn * 100) !== fee.totalKobo) {
    return {
      ok: false,
      status: 409,
      body: {
        code: "total_changed",
        error: "The total changed since you opened this page. Review the updated breakdown and try again.",
        priceNgn: fee.priceNgn,
        feeNgn: fee.feeNgn,
        totalNgn: fee.totalNgn,
        receipts: proven.receipts,
      },
    };
  }

  // Paystack allows only alphanumeric, '-', '.', and '=' in reference; Bachs accepts underscores.
  const reference =
    provider === "paystack"
      ? attemptId && attemptId.startsWith("jp-ps-")
        ? attemptId
        : `jp-ps-${Date.now().toString(36)}-${randomId().slice(0, 14)}`
      : attemptId && attemptId.startsWith("jp_att_")
        ? attemptId
        : `jp_${Date.now().toString(36)}_${randomId().slice(0, 16)}`;

  const planSnapshot = snapshot ? JSON.stringify(snapshot) : "";
  const metadata: Record<string, unknown> = {
    app: APP_TAG,
    provider,
    product_id: productId,
    client_id: clientId,
    ...(method ? { payment_method: method.id, corridor: method.corridor } : {}),
    ...(reportToken ? { report_token: reportToken } : {}),
    ...(credited.length ? { credited_references: JSON.stringify(credited) } : {}),
    // Lets the buyer rebuild their report on another device with their payment reference.
    ...(planSnapshot && planSnapshot.length <= 4000 ? { plan_snapshot: planSnapshot } : {}),
  };

  return {
    ok: true,
    provider,
    productId,
    productName: products[productId].name,
    email,
    method,
    finalNgn,
    fee,
    reference,
    idempotencyKey: attemptId || reference,
    reportToken,
    metadata,
    provenReceipts: proven.receipts,
  };
}
