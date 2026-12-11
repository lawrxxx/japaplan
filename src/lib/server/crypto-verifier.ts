import "server-only";

import {
  CRYPTO_NETWORKS,
  buildPaymentQrUri,
  explorerTxUrl,
  isValidTxHashForNetwork,
} from "@/data/crypto-registry";
import {
  appendCryptoAuditLog,
  countOpenOrdersForCorridor,
  findTransactionOwnerOrderId,
  getCryptoOrderByReference,
  listOpenCryptoOrders,
  updateCryptoOrderState,
  upsertCryptoTransactionRecord,
  type CryptoPaymentOrderRecord,
} from "./crypto-store";
import { scanRecentEvmTransfers, verifyEvmTransactionOnChain } from "./crypto-evm";
import { findSolanaSignaturesByReference, verifySolanaTransactionOnChain } from "./crypto-solana";
import { CryptoRpcUnavailableError } from "./crypto-rpc";
import { recordVerifiedPurchase } from "./store";
import { sendFullReportDeliveryEmail } from "./followups";

export function publicCryptoOrderPayload(order: CryptoPaymentOrderRecord) {
  const net = CRYPTO_NETWORKS[order.network];
  return {
    id: order.id,
    uniqueReference: order.uniqueReference,
    network: order.network,
    networkName: net.name,
    chainIdOrCluster: order.chainIdOrCluster,
    evmChainId: net.evmChainId ?? null,
    evmChainIdHex: net.evmChainIdHex ?? null,
    nativeGasSymbol: net.nativeGasSymbol,
    tokenSymbol: order.tokenSymbol,
    tokenContractOrMint: order.tokenContractOrMint,
    tokenDecimals: order.tokenDecimals,
    expectedAmountDisplay: order.expectedAmountDisplay,
    expectedAmountAtomic: order.expectedAmountAtomic,
    expectedCurrency: order.expectedCurrency,
    receivingAddress: order.receivingAddress,
    solanaReferencePubkey: order.solanaReferencePubkey,
    quoteExpiresAt: order.quoteExpiresAt,
    paymentStatus: order.paymentStatus,
    confirmationStatus: order.confirmationStatus,
    confirmations: order.confirmations,
    requiredConfirmations: order.requiredConfirmations,
    transactionHash: order.transactionHash,
    explorerUrl: order.transactionHash ? explorerTxUrl(order.network, order.transactionHash) : null,
    explorerName: net.explorerName,
    statusReason: order.statusReason,
    reportToken: order.reportToken,
    verifiedAt: order.verifiedAt,
    createdAt: order.createdAt,
    qrUri: buildPaymentQrUri({
      network: order.network,
      receivingAddress: order.receivingAddress,
      tokenContractOrMint: order.tokenContractOrMint,
      amountAtomic: order.expectedAmountAtomic,
      amountDisplay: order.expectedAmountDisplay,
      uniqueReference: order.uniqueReference,
      solanaReferencePubkey: order.solanaReferencePubkey,
    }),
  };
}

/**
 * Unlocks the shared Full Migration Report purchase & sends confirmation email
 * ONLY after independent server verification or an explicitly audited owner approval.
 */
async function finaliseVerifiedCryptoOrder(
  order: CryptoPaymentOrderRecord,
  opts: {
    txHash: string | null;
    senderAddress: string | null;
    receivedAmountAtomic: string;
    confirmationStatus: string;
    confirmations: number;
    metadata?: Record<string, unknown>;
    origin?: string;
  },
): Promise<CryptoPaymentOrderRecord> {
  const verifiedAt = order.verifiedAt ?? new Date().toISOString();

  if (opts.txHash) {
    const txWrite = await upsertCryptoTransactionRecord({
      orderId: order.id,
      network: order.network,
      txHash: opts.txHash,
      tokenContractOrMint: order.tokenContractOrMint,
      senderAddress: opts.senderAddress,
      recipientAddress: order.receivingAddress,
      amountAtomic: opts.receivedAmountAtomic,
      confirmationStatus: opts.confirmationStatus,
      verificationResult: "verified",
      metadata: opts.metadata,
    });
    if (!txWrite.ok) {
      throw new Error("This transaction has already been credited to another payment order.");
    }
  }

  const updated = (await updateCryptoOrderState(order.uniqueReference, {
    paymentStatus: "verified",
    transactionHash: opts.txHash ?? order.transactionHash,
    senderAddress: opts.senderAddress ?? order.senderAddress,
    receivedAmountAtomic: opts.receivedAmountAtomic,
    confirmationStatus: opts.confirmationStatus,
    confirmations: opts.confirmations,
    statusReason: null,
    verifiedAt,
  }))!;

  // Plug directly into JapaPlan's shared purchase + report-unlocking ledger.
  const recorded = await recordVerifiedPurchase({
    reference: updated.uniqueReference,
    provider: "crypto",
    email: updated.buyerEmail,
    productId: "bundle",
    amountNgn: 0,
    paidAt: verifiedAt,
    reportToken: updated.reportToken ?? undefined,
    providerMetadata: {
      provider: "crypto",
      orderId: updated.id,
      network: updated.network,
      chainIdOrCluster: updated.chainIdOrCluster,
      tokenSymbol: updated.tokenSymbol,
      tokenContractOrMint: updated.tokenContractOrMint,
      tokenDecimals: updated.tokenDecimals,
      expectedAmountDisplay: updated.expectedAmountDisplay,
      expectedCurrency: updated.expectedCurrency,
      expectedAmountAtomic: updated.expectedAmountAtomic,
      receivedAmountAtomic: updated.receivedAmountAtomic,
      transactionHash: updated.transactionHash,
      senderAddress: updated.senderAddress,
      receivingAddress: updated.receivingAddress,
      ...(opts.metadata ?? {}),
    },
  }).catch((err) => {
    console.error("[crypto-verifier] Failed to persist shared verified purchase", err);
    return { duplicate: false, reportToken: updated.reportToken ?? undefined };
  });

  if (!recorded.duplicate && opts.origin) {
    await sendFullReportDeliveryEmail({
      email: updated.buyerEmail,
      reportToken: recorded.reportToken ?? updated.reportToken ?? undefined,
      reference: updated.uniqueReference,
      origin: opts.origin,
    }).catch((err) => console.error("[crypto-verifier] Full report email error", err));
  }

  return updated;
}

/**
 * Attaches a customer-submitted or wallet-broadcast transaction hash/signature to an order
 * after checking format and global replay uniqueness, then immediately triggers independent
 * server-side RPC verification. Submitting a hash NEVER unlocks anything by itself.
 */
export async function submitTxHashForOrder(input: {
  uniqueReference: string;
  txHash: string;
  origin?: string;
}): Promise<{ ok: true; order: CryptoPaymentOrderRecord } | { ok: false; status: number; error: string }> {
  const order = await getCryptoOrderByReference(input.uniqueReference);
  if (!order) {
    return { ok: false, status: 404, error: "Crypto payment order not found." };
  }

  if (order.paymentStatus === "verified") {
    return { ok: true, order };
  }
  if (order.paymentStatus === "refunded") {
    return { ok: false, status: 409, error: "This payment order has been marked refunded." };
  }

  const txHash = input.txHash.trim();
  if (!isValidTxHashForNetwork(order.network, txHash)) {
    return {
      ok: false,
      status: 400,
      error:
        order.network === "solana"
          ? "Enter a valid Solana transaction signature (Base58)."
          : `Enter a valid ${CRYPTO_NETWORKS[order.network].name} transaction hash starting with 0x.`,
    };
  }

  // Global replay protection: block reusing a tx hash that already belongs to another order.
  const ownerOrderId = await findTransactionOwnerOrderId(order.network, txHash);
  if (ownerOrderId && ownerOrderId !== order.id) {
    return {
      ok: false,
      status: 409,
      error: "This transaction hash has already been used for another payment order.",
    };
  }

  await updateCryptoOrderState(order.uniqueReference, {
    transactionHash: txHash,
    paymentStatus: "detecting",
    confirmationStatus: "detecting",
    statusReason: "Transaction hash received. Verifying independently on-chain.",
  });

  const verified = await verifyCryptoOrderByReference(order.uniqueReference, { origin: input.origin });
  return { ok: true, order: verified.order };
}

export interface VerifyOrderResult {
  order: CryptoPaymentOrderRecord;
  rpcUnavailable?: boolean;
}

/**
 * Independently verifies a crypto payment order on-chain:
 *  - Already verified orders remain verified (temporary RPC outages never revoke access).
 *  - If no txHash is attached yet, scans Solana Pay reference pubkey or unambiguous EVM Transfer logs.
 *  - Verifies chain ID, tx success, confirmations/finality, exact official contract/mint,
 *    exact receiving wallet, exact BigInt $2.50 amount, quote window, and global replay uniqueness.
 */
export async function verifyCryptoOrderByReference(
  uniqueReference: string,
  opts: { origin?: string } = {},
): Promise<VerifyOrderResult> {
  let order = await getCryptoOrderByReference(uniqueReference);
  if (!order) {
    throw new Error("Crypto payment order not found.");
  }

  // Verified purchases are immutable; never revoke access if RPC is temporarily unreachable.
  if (order.paymentStatus === "verified" || order.paymentStatus === "refunded") {
    return { order };
  }

  const nowMs = Date.now();
  const expiresMs = new Date(order.quoteExpiresAt).getTime();
  const isExpired = nowMs > expiresMs;

  // If no txHash is attached yet, attempt automatic server-side discovery before expiring.
  let txHash = order.transactionHash;
  if (!txHash) {
    try {
      if (order.network === "solana" && order.solanaReferencePubkey) {
        const sigs = await findSolanaSignaturesByReference(order.solanaReferencePubkey);
        for (const sig of sigs) {
          const ownerId = await findTransactionOwnerOrderId("solana", sig);
          if (!ownerId || ownerId === order.id) {
            txHash = sig;
            order = (await updateCryptoOrderState(order.uniqueReference, {
              transactionHash: sig,
              paymentStatus: "detecting",
              confirmationStatus: "detecting",
              statusReason: "Detected Solana transaction matching your payment reference.",
            }))!;
            break;
          }
        }
      } else if (order.network !== "solana") {
        // Only auto-match EVM logs when there is a single unambiguous open order for this (network, token).
        const openCount = await countOpenOrdersForCorridor(order.network, order.tokenSymbol);
        const recent = await scanRecentEvmTransfers({
          network: order.network,
          tokenContract: order.tokenContractOrMint,
          recipientAddress: order.receivingAddress,
        });
        const candidates: typeof recent = [];
        for (const ev of recent) {
          const ownerId = await findTransactionOwnerOrderId(order.network, ev.txHash);
          if (!ownerId || ownerId === order.id) {
            candidates.push(ev);
          }
        }
        const exactCandidates = candidates.filter((c) => c.amountAtomic === order!.expectedAmountAtomic);
        if (exactCandidates.length === 1 && openCount === 1) {
          txHash = exactCandidates[0].txHash;
          order = (await updateCryptoOrderState(order.uniqueReference, {
            transactionHash: txHash,
            senderAddress: exactCandidates[0].senderAddress,
            paymentStatus: "detecting",
            confirmationStatus: "detecting",
            statusReason: `Detected incoming ${order.tokenSymbol} transfer on ${CRYPTO_NETWORKS[order.network].name}.`,
          }))!;
        } else if (exactCandidates.length > 0 && openCount > 1) {
          // Ambiguous concurrent orders: never guess which customer paid; ask for tx hash or route to manual review.
          order = (await updateCryptoOrderState(order.uniqueReference, {
            statusReason:
              "Multiple orders are active on this network. Paste your transaction hash below to match your payment immediately.",
          }))!;
        }
      }
    } catch (err) {
      if (err instanceof CryptoRpcUnavailableError) {
        return { order, rpcUnavailable: true };
      }
      console.error("[crypto-verifier] Auto-scan error", err);
    }
  }

  // No transaction detected and quote has expired -> mark expired (do not unlock).
  if (!txHash) {
    if (isExpired && order.paymentStatus !== "expired") {
      order = (await updateCryptoOrderState(order.uniqueReference, {
        paymentStatus: "expired",
        statusReason: "This 15-minute payment quote has expired. Generate a fresh quote to pay.",
      }))!;
    }
    return { order };
  }

  // Re-check replay protection before running RPC verification.
  const ownerId = await findTransactionOwnerOrderId(order.network, txHash);
  if (ownerId && ownerId !== order.id) {
    order = (await updateCryptoOrderState(order.uniqueReference, {
      paymentStatus: "failed",
      statusReason: "This transaction has already been credited to another order.",
    }))!;
    return { order };
  }

  // Run independent network-specific on-chain verification.
  try {
    if (order.network === "solana") {
      const outcome = await verifySolanaTransactionOnChain({
        signature: txHash,
        expectedMint: order.tokenContractOrMint,
        expectedRecipientWallet: order.receivingAddress,
        expectedAmountAtomic: order.expectedAmountAtomic,
        decimals: order.tokenDecimals,
        expectedReferencePubkey: order.solanaReferencePubkey,
        expectedMemoReference: order.uniqueReference,
        quoteCreatedAtIso: order.createdAt,
        quoteExpiresAtIso: order.quoteExpiresAt,
      });

      if (outcome.status === "detecting") {
        order = (await updateCryptoOrderState(order.uniqueReference, {
          paymentStatus: "detecting",
          confirmationStatus: outcome.confirmationStatus,
          statusReason: outcome.reason,
        }))!;
        return { order };
      }

      if (outcome.status === "confirming") {
        order = (await updateCryptoOrderState(order.uniqueReference, {
          paymentStatus: "confirming",
          confirmationStatus: outcome.confirmationStatus,
          senderAddress: outcome.senderAddress,
          receivedAmountAtomic: outcome.receivedAmountAtomic,
          statusReason: outcome.reason,
        }))!;
        return { order };
      }

      if (outcome.status === "verified") {
        const verifiedOrder = await finaliseVerifiedCryptoOrder(order, {
          txHash,
          senderAddress: outcome.senderAddress,
          receivedAmountAtomic: outcome.receivedAmountAtomic,
          confirmationStatus: "finalized",
          confirmations: 1,
          metadata: outcome.metadata,
          origin: opts.origin,
        });
        return { order: verifiedOrder };
      }

      // Failed / underpaid / overpaid / manual_review -> record observed tx & NEVER unlock.
      if (outcome.receivedAmountAtomic !== "0") {
        await upsertCryptoTransactionRecord({
          orderId: order.id,
          network: "solana",
          txHash,
          tokenContractOrMint: order.tokenContractOrMint,
          senderAddress: outcome.senderAddress,
          recipientAddress: order.receivingAddress,
          amountAtomic: outcome.receivedAmountAtomic,
          confirmationStatus: outcome.confirmationStatus,
          verificationResult: outcome.status,
          metadata: outcome.metadata,
        });
      }
      order = (await updateCryptoOrderState(order.uniqueReference, {
        paymentStatus: outcome.status,
        confirmationStatus: outcome.confirmationStatus,
        senderAddress: outcome.senderAddress,
        receivedAmountAtomic: outcome.receivedAmountAtomic !== "0" ? outcome.receivedAmountAtomic : null,
        statusReason: outcome.reason,
      }))!;
      return { order };
    }

    // EVM verification (Ethereum, Base, BNB Chain)
    const outcome = await verifyEvmTransactionOnChain({
      network: order.network,
      txHash,
      expectedContract: order.tokenContractOrMint,
      expectedRecipient: order.receivingAddress,
      expectedAmountAtomic: order.expectedAmountAtomic,
      decimals: order.tokenDecimals,
      confirmationThreshold: order.requiredConfirmations,
      quoteCreatedAtIso: order.createdAt,
      quoteExpiresAtIso: order.quoteExpiresAt,
    });

    if (outcome.status === "detecting") {
      order = (await updateCryptoOrderState(order.uniqueReference, {
        paymentStatus: "detecting",
        confirmationStatus: "unconfirmed",
        confirmations: 0,
        statusReason: outcome.reason,
      }))!;
      return { order };
    }

    if (outcome.status === "confirming") {
      order = (await updateCryptoOrderState(order.uniqueReference, {
        paymentStatus: "confirming",
        confirmationStatus: `${outcome.confirmations}/${outcome.requiredConfirmations}`,
        confirmations: outcome.confirmations,
        senderAddress: outcome.senderAddress,
        receivedAmountAtomic: outcome.receivedAmountAtomic,
        statusReason: outcome.reason,
      }))!;
      return { order };
    }

    if (outcome.status === "verified") {
      // Ownership: EVM ERC-20 transfers carry no order reference and every order expects the same
      // amount to the same wallet, so a pasted hash could belong to another customer's order.
      // Only auto-unlock when this is the sole open order in the corridor; otherwise hold the
      // transaction for owner review instead of crediting whoever claims it first.
      const openInCorridor = await countOpenOrdersForCorridor(order.network, order.tokenSymbol);
      if (openInCorridor > 1) {
        const confirmationStatus = `${outcome.confirmations}/${outcome.requiredConfirmations}`;
        await upsertCryptoTransactionRecord({
          orderId: order.id,
          network: order.network,
          txHash,
          tokenContractOrMint: order.tokenContractOrMint,
          senderAddress: outcome.senderAddress,
          recipientAddress: order.receivingAddress,
          amountAtomic: outcome.receivedAmountAtomic,
          confirmationStatus,
          verificationResult: "manual_review",
          metadata: { ...(outcome.metadata ?? {}), ownershipUnproven: true, openInCorridor },
        });
        order = (await updateCryptoOrderState(order.uniqueReference, {
          paymentStatus: "manual_review",
          confirmationStatus,
          confirmations: outcome.confirmations,
          senderAddress: outcome.senderAddress,
          receivedAmountAtomic: outcome.receivedAmountAtomic,
          statusReason:
            "Your payment was found on-chain, but other payments were open at the same time so we cannot yet confirm it is yours. It has been queued for owner review.",
        }))!;
        return { order };
      }
      const verifiedOrder = await finaliseVerifiedCryptoOrder(order, {
        txHash,
        senderAddress: outcome.senderAddress,
        receivedAmountAtomic: outcome.receivedAmountAtomic,
        confirmationStatus: `${outcome.confirmations}/${outcome.requiredConfirmations}`,
        confirmations: outcome.confirmations,
        metadata: outcome.metadata,
        origin: opts.origin,
      });
      return { order: verifiedOrder };
    }

    // Failed / underpaid / overpaid / manual_review -> record observed tx & NEVER unlock.
    if (outcome.receivedAmountAtomic !== "0") {
      await upsertCryptoTransactionRecord({
        orderId: order.id,
        network: order.network,
        txHash,
        tokenContractOrMint: order.tokenContractOrMint,
        senderAddress: outcome.senderAddress,
        recipientAddress: order.receivingAddress,
        amountAtomic: outcome.receivedAmountAtomic,
        confirmationStatus: `${outcome.confirmations}/${outcome.requiredConfirmations}`,
        verificationResult: outcome.status,
        metadata: outcome.metadata,
      });
    }
    order = (await updateCryptoOrderState(order.uniqueReference, {
      paymentStatus: outcome.status,
      confirmationStatus: `${outcome.confirmations}/${outcome.requiredConfirmations}`,
      confirmations: outcome.confirmations,
      senderAddress: outcome.senderAddress,
      receivedAmountAtomic: outcome.receivedAmountAtomic !== "0" ? outcome.receivedAmountAtomic : null,
      statusReason: outcome.reason,
    }))!;
    return { order };
  } catch (err) {
    if (err instanceof CryptoRpcUnavailableError) {
      return { order, rpcUnavailable: true };
    }
    throw err;
  }
}

/**
 * Audited owner-only manual resolution for exceptional cases (overpayments, late payments,
 * unmatched transfers, refunds). Requires a documented reason and records an immutable audit log.
 */
export async function resolveCryptoOrderManually(input: {
  uniqueReference: string;
  action: "approve_and_unlock" | "mark_failed" | "mark_refunded";
  note: string;
  transactionHash?: string;
  origin?: string;
}): Promise<CryptoPaymentOrderRecord> {
  const order = await getCryptoOrderByReference(input.uniqueReference);
  if (!order) throw new Error("Crypto payment order not found.");

  const cleanNote = input.note.trim();
  if (cleanNote.length < 8) {
    throw new Error("Provide a clear documented reason (at least 8 characters) for the audit log.");
  }

  const prevSnapshot = {
    paymentStatus: order.paymentStatus,
    transactionHash: order.transactionHash,
    receivedAmountAtomic: order.receivedAmountAtomic,
  };

  if (input.action === "approve_and_unlock") {
    const txHash = input.transactionHash?.trim() || order.transactionHash;
    if (!txHash || !isValidTxHashForNetwork(order.network, txHash)) {
      throw new Error("A valid on-chain transaction hash/signature is required before manually approving an order.");
    }
    const ownerId = await findTransactionOwnerOrderId(order.network, txHash);
    if (ownerId && ownerId !== order.id) {
      throw new Error("That transaction hash is already linked to another order.");
    }

    const verified = await finaliseVerifiedCryptoOrder(order, {
      txHash,
      senderAddress: order.senderAddress,
      receivedAmountAtomic: order.receivedAmountAtomic || order.expectedAmountAtomic,
      confirmationStatus: "manual_owner_verified",
      confirmations: Math.max(order.confirmations, order.requiredConfirmations),
      metadata: { manualApproval: true, adminNote: cleanNote },
      origin: input.origin,
    });

    await appendCryptoAuditLog({
      action: "order_manual_approve_and_unlock",
      targetType: "order",
      targetId: order.uniqueReference,
      previousValue: prevSnapshot,
      newValue: { paymentStatus: verified.paymentStatus, transactionHash: verified.transactionHash },
      note: cleanNote,
    });
    return verified;
  }

  const targetStatus = input.action === "mark_refunded" ? "refunded" : "failed";
  const updated = (await updateCryptoOrderState(order.uniqueReference, {
    paymentStatus: targetStatus,
    statusReason: `Owner resolution: ${cleanNote}`,
  }))!;

  await appendCryptoAuditLog({
    action: input.action === "mark_refunded" ? "order_marked_refunded" : "order_marked_failed",
    targetType: "order",
    targetId: order.uniqueReference,
    previousValue: prevSnapshot,
    newValue: { paymentStatus: updated.paymentStatus },
    note: cleanNote,
  });

  return updated;
}

/** Scheduled server-side reconciliation for open crypto orders (runs independently of browsers). */
export async function reconcileOpenCryptoOrders(origin?: string): Promise<{
  checked: number;
  verified: number;
  expired: number;
  manualReview: number;
  rpcErrors: number;
}> {
  const openOrders = await listOpenCryptoOrders();
  let verified = 0;
  let expired = 0;
  let manualReview = 0;
  let rpcErrors = 0;

  for (const order of openOrders) {
    try {
      const res = await verifyCryptoOrderByReference(order.uniqueReference, { origin });
      if (res.rpcUnavailable) {
        rpcErrors += 1;
        continue;
      }
      if (res.order.paymentStatus === "verified") verified += 1;
      else if (res.order.paymentStatus === "expired") expired += 1;
      else if (res.order.paymentStatus === "manual_review" || res.order.paymentStatus === "overpaid") manualReview += 1;
    } catch (err) {
      rpcErrors += 1;
      console.error("[crypto-reconcile] Failed checking order", order.uniqueReference, err);
    }
  }

  return {
    checked: openOrders.length,
    verified,
    expired,
    manualReview,
    rpcErrors,
  };
}
