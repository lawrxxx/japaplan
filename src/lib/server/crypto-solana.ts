import "server-only";

import {
  SOLANA_MEMO_PROGRAM_ID,
  SOLANA_TOKEN_PROGRAM_ID,
  formatAtomicAmount,
  isValidSolanaAddress,
  isValidTxHashForNetwork,
} from "@/data/crypto-registry";
import { callJsonRpc } from "./crypto-rpc";

interface SolanaTokenAmount {
  amount: string;
  decimals: number;
  uiAmountString?: string;
}

interface SolanaTokenBalance {
  accountIndex: number;
  mint: string;
  owner?: string;
  programId?: string;
  uiTokenAmount: SolanaTokenAmount;
}

interface SolanaParsedInstruction {
  program?: string;
  programId?: string;
  parsed?:
    | string
    | {
        type?: string;
        info?: {
          amount?: string;
          tokenAmount?: { amount?: string; decimals?: number };
          authority?: string;
          destination?: string;
          mint?: string;
          source?: string;
        };
      };
}

interface SolanaTransactionResponse {
  slot: number;
  blockTime?: number | null;
  meta: {
    err: unknown;
    preTokenBalances?: SolanaTokenBalance[];
    postTokenBalances?: SolanaTokenBalance[];
    innerInstructions?: Array<{ index: number; instructions: SolanaParsedInstruction[] }>;
  } | null;
  transaction: {
    message: {
      accountKeys: Array<string | { pubkey: string; signer?: boolean; writable?: boolean }>;
      instructions: SolanaParsedInstruction[];
    };
  };
}

interface SolanaSignatureStatus {
  slot: number;
  confirmations: number | null;
  err: unknown;
  confirmationStatus?: "processed" | "confirmed" | "finalized" | null;
}

interface SolanaSignatureInfo {
  signature: string;
  slot: number;
  err: unknown;
  memo?: string | null;
  blockTime?: number | null;
  confirmationStatus?: "processed" | "confirmed" | "finalized" | null;
}

export type SolanaVerificationOutcome =
  | {
      status: "detecting";
      confirmationStatus: string;
      reason: string;
    }
  | {
      status: "confirming";
      confirmationStatus: string;
      senderAddress: string | null;
      receivedAmountAtomic: string;
      referenceMatched: boolean;
      reason: string;
    }
  | {
      status: "verified";
      confirmationStatus: "finalized";
      senderAddress: string | null;
      receivedAmountAtomic: string;
      recipientTokenAccount: string | null;
      referenceMatched: boolean;
      blockTimeIso: string | null;
      metadata: Record<string, unknown>;
    }
  | {
      status: "failed" | "underpaid" | "overpaid" | "manual_review";
      confirmationStatus: string;
      senderAddress: string | null;
      receivedAmountAtomic: string;
      referenceMatched: boolean;
      reason: string;
      metadata: Record<string, unknown>;
    };

function extractAccountKey(entry: string | { pubkey: string }): string {
  return typeof entry === "string" ? entry : entry.pubkey;
}

/**
 * Pure verifier for a parsed Solana mainnet transaction against an order's official SPL mint,
 * SPL Token Program, recipient wallet owner (resolving associated token accounts), exact BigInt
 * atomic amount, confirmation finality, and Solana Pay reference / memo attribution.
 */
export function evaluateSolanaTransaction(input: {
  tx: SolanaTransactionResponse;
  confirmationStatus: "processed" | "confirmed" | "finalized" | null;
  expectedMint: string;
  expectedRecipientWallet: string;
  expectedAmountAtomic: string;
  decimals: number;
  expectedReferencePubkey?: string | null;
  expectedMemoReference?: string | null;
  quoteCreatedAtIso: string;
  quoteExpiresAtIso: string;
}): SolanaVerificationOutcome {
  const {
    tx,
    confirmationStatus,
    expectedMint,
    expectedRecipientWallet,
    expectedAmountAtomic,
    decimals,
    expectedReferencePubkey,
    expectedMemoReference,
    quoteCreatedAtIso,
    quoteExpiresAtIso,
  } = input;

  if (!tx.meta) {
    return {
      status: "failed",
      confirmationStatus: confirmationStatus ?? "unknown",
      senderAddress: null,
      receivedAmountAtomic: "0",
      referenceMatched: false,
      reason: "Transaction metadata is unavailable on Solana.",
      metadata: { slot: tx.slot },
    };
  }

  if (tx.meta.err !== null) {
    return {
      status: "failed",
      confirmationStatus: confirmationStatus ?? "failed",
      senderAddress: null,
      receivedAmountAtomic: "0",
      referenceMatched: false,
      reason: "Solana transaction failed on-chain.",
      metadata: { slot: tx.slot, err: tx.meta.err },
    };
  }

  const accountKeys = (tx.transaction?.message?.accountKeys ?? []).map(extractAccountKey);
  const allInstructions: SolanaParsedInstruction[] = [
    ...(tx.transaction?.message?.instructions ?? []),
    ...(tx.meta.innerInstructions ?? []).flatMap((group) => group.instructions ?? []),
  ];

  // Check whether the Solana Pay reference public key or SPL Memo matches this order.
  const hasReferenceKey = Boolean(expectedReferencePubkey && accountKeys.includes(expectedReferencePubkey));
  const hasMemoMatch = Boolean(
    expectedMemoReference &&
      allInstructions.some((ix) => {
        const isMemo = ix.program === "spl-memo" || ix.programId === SOLANA_MEMO_PROGRAM_ID;
        if (!isMemo) return false;
        const memoText = typeof ix.parsed === "string" ? ix.parsed : JSON.stringify(ix.parsed ?? "");
        return memoText.includes(expectedMemoReference);
      }),
  );
  const referenceMatched = hasReferenceKey || hasMemoMatch;

  // Compute exact net SPL token balance change for token accounts owned by expectedRecipientWallet
  // with the exact official mint and official SPL Token Program.
  const preByIdx = new Map<number, SolanaTokenBalance>();
  for (const bal of tx.meta.preTokenBalances ?? []) {
    preByIdx.set(bal.accountIndex, bal);
  }

  let totalReceived = BigInt(0);
  let recipientTokenAccount: string | null = null;
  let matchedRecipientAccounts = 0;

  for (const post of tx.meta.postTokenBalances ?? []) {
    if (post.mint !== expectedMint) continue;
    if (post.owner !== expectedRecipientWallet) continue;
    // If programId is populated by RPC, enforce standard SPL Token Program strictly.
    if (post.programId && post.programId !== SOLANA_TOKEN_PROGRAM_ID) continue;

    const pre = preByIdx.get(post.accountIndex);
    const postAmt = BigInt(post.uiTokenAmount?.amount || "0");
    const preAmt = BigInt(pre?.uiTokenAmount?.amount || "0");
    const delta = postAmt - preAmt;
    if (delta > BigInt(0)) {
      totalReceived += delta;
      matchedRecipientAccounts += 1;
      recipientTokenAccount = accountKeys[post.accountIndex] ?? null;
    }
  }

  // Also confirm at least one actual SPL token transfer / transferChecked instruction targeted
  // the recipient token account under the official SPL Token Program.
  let senderAddress: string | null = null;
  let foundValidTransferIx = false;

  for (const ix of allInstructions) {
    const isSplToken = ix.program === "spl-token" || ix.programId === SOLANA_TOKEN_PROGRAM_ID;
    if (!isSplToken || !ix.parsed || typeof ix.parsed !== "object") continue;
    const type = ix.parsed.type;
    if (type !== "transfer" && type !== "transferChecked") continue;
    const info = ix.parsed.info;
    if (!info) continue;
    if (type === "transferChecked" && info.mint && info.mint !== expectedMint) continue;
    if (recipientTokenAccount && info.destination === recipientTokenAccount) {
      foundValidTransferIx = true;
      senderAddress = info.authority ?? info.source ?? senderAddress;
    }
  }

  if (!senderAddress && accountKeys.length > 0) {
    senderAddress = accountKeys[0];
  }

  if (matchedRecipientAccounts === 0 || totalReceived <= BigInt(0) || !foundValidTransferIx) {
    return {
      status: "failed",
      confirmationStatus: confirmationStatus ?? "unknown",
      senderAddress,
      receivedAmountAtomic: "0",
      referenceMatched,
      reason:
        "No valid SPL token transfer of the official mint to JapaPlan's Solana receiving wallet was found in this transaction.",
      metadata: {
        slot: tx.slot,
        expectedMint,
        expectedRecipientWallet,
        matchedRecipientAccounts,
        foundValidTransferIx,
      },
    };
  }

  // Require Solana finalized commitment before unlocking the paid report.
  if (confirmationStatus !== "finalized") {
    return {
      status: "confirming",
      confirmationStatus: confirmationStatus ?? "confirmed",
      senderAddress,
      receivedAmountAtomic: totalReceived.toString(),
      referenceMatched,
      reason: `Solana transaction detected (${confirmationStatus ?? "confirmed"}). Waiting for finalized confirmation.`,
    };
  }

  const expected = BigInt(expectedAmountAtomic);
  if (totalReceived < expected) {
    return {
      status: "underpaid",
      confirmationStatus: "finalized",
      senderAddress,
      receivedAmountAtomic: totalReceived.toString(),
      referenceMatched,
      reason: `Received ${formatAtomicAmount(totalReceived, decimals)} instead of the required ${formatAtomicAmount(expected, decimals)}. Underpayments do not unlock the report.`,
      metadata: { slot: tx.slot, expectedAmountAtomic, receivedAmountAtomic: totalReceived.toString() },
    };
  }

  if (totalReceived > expected) {
    return {
      status: "overpaid",
      confirmationStatus: "finalized",
      senderAddress,
      receivedAmountAtomic: totalReceived.toString(),
      referenceMatched,
      reason: `Received ${formatAtomicAmount(totalReceived, decimals)} instead of ${formatAtomicAmount(expected, decimals)}. Overpayments are queued for owner review.`,
      metadata: { slot: tx.slot, expectedAmountAtomic, receivedAmountAtomic: totalReceived.toString() },
    };
  }

  const createdSec = Math.floor(new Date(quoteCreatedAtIso).getTime() / 1000);
  const expiresSec = Math.floor(new Date(quoteExpiresAtIso).getTime() / 1000);
  const blockTime = typeof tx.blockTime === "number" ? tx.blockTime : null;
  const blockTimeIso = blockTime ? new Date(blockTime * 1000).toISOString() : null;

  if (blockTime !== null) {
    if (blockTime < createdSec - 120) {
      return {
        status: "failed",
        confirmationStatus: "finalized",
        senderAddress,
        receivedAmountAtomic: totalReceived.toString(),
        referenceMatched,
        reason: "This Solana transaction occurred before this payment order was created.",
        metadata: { slot: tx.slot, blockTime, createdSec },
      };
    }
    if (blockTime > expiresSec + 120) {
      return {
        status: "manual_review",
        confirmationStatus: "finalized",
        senderAddress,
        receivedAmountAtomic: totalReceived.toString(),
        referenceMatched,
        reason: "Exact payment arrived after the 15-minute quote expired and has been queued for owner review.",
        metadata: { slot: tx.slot, blockTime, expiresSec, recipientTokenAccount },
      };
    }
  }

  // Ownership: a finalized transfer to JapaPlan's wallet is public on-chain, so anyone could paste
  // someone else's signature into their own order. Only auto-unlock when the transaction carries
  // this order's Solana Pay reference key or memo; otherwise hold it for owner review.
  if ((expectedReferencePubkey || expectedMemoReference) && !referenceMatched) {
    return {
      status: "manual_review",
      confirmationStatus: "finalized",
      senderAddress,
      receivedAmountAtomic: totalReceived.toString(),
      referenceMatched,
      reason:
        "This payment does not carry this order's payment reference, so we cannot confirm it belongs to this order. It has been queued for owner review.",
      metadata: { slot: tx.slot, recipientTokenAccount, ownershipUnproven: true },
    };
  }

  return {
    status: "verified",
    confirmationStatus: "finalized",
    senderAddress,
    receivedAmountAtomic: totalReceived.toString(),
    recipientTokenAccount,
    referenceMatched,
    blockTimeIso,
    metadata: {
      network: "solana",
      cluster: "mainnet-beta",
      slot: tx.slot,
      mint: expectedMint,
      recipientWallet: expectedRecipientWallet,
      recipientTokenAccount,
      senderAddress,
      receivedAmountAtomic: totalReceived.toString(),
      referenceMatched,
      blockTimeIso,
    },
  };
}

/** Independently verifies a Solana mainnet-beta transaction signature via JSON-RPC. */
export async function verifySolanaTransactionOnChain(input: {
  signature: string;
  expectedMint: string;
  expectedRecipientWallet: string;
  expectedAmountAtomic: string;
  decimals: number;
  expectedReferencePubkey?: string | null;
  expectedMemoReference?: string | null;
  quoteCreatedAtIso: string;
  quoteExpiresAtIso: string;
}): Promise<SolanaVerificationOutcome> {
  if (!isValidTxHashForNetwork("solana", input.signature)) {
    return {
      status: "failed",
      confirmationStatus: "invalid",
      senderAddress: null,
      receivedAmountAtomic: "0",
      referenceMatched: false,
      reason: "Invalid Solana transaction signature format.",
      metadata: { network: "solana" },
    };
  }
  if (!isValidSolanaAddress(input.expectedMint) || !isValidSolanaAddress(input.expectedRecipientWallet)) {
    return {
      status: "failed",
      confirmationStatus: "invalid",
      senderAddress: null,
      receivedAmountAtomic: "0",
      referenceMatched: false,
      reason: "Invalid Solana mint or receiving wallet configuration.",
      metadata: { network: "solana" },
    };
  }

  const sig = input.signature.trim();
  const statusResp = await callJsonRpc<{ value: Array<SolanaSignatureStatus | null> }>(
    "solana",
    "getSignatureStatuses",
    [[sig], { searchTransactionHistory: true }],
  );
  const sigStatus = statusResp?.value?.[0] ?? null;

  if (!sigStatus) {
    return {
      status: "detecting",
      confirmationStatus: "unconfirmed",
      reason: "Transaction signature submitted. Waiting for Solana mainnet confirmation.",
    };
  }

  if (sigStatus.err !== null) {
    return {
      status: "failed",
      confirmationStatus: sigStatus.confirmationStatus ?? "failed",
      senderAddress: null,
      receivedAmountAtomic: "0",
      referenceMatched: false,
      reason: "Solana transaction failed on-chain.",
      metadata: { err: sigStatus.err, slot: sigStatus.slot },
    };
  }

  const commitment = sigStatus.confirmationStatus === "finalized" ? "finalized" : "confirmed";
  const tx = await callJsonRpc<SolanaTransactionResponse | null>("solana", "getTransaction", [
    sig,
    {
      encoding: "jsonParsed",
      commitment,
      maxSupportedTransactionVersion: 0,
    },
  ]);

  if (!tx) {
    return {
      status: "confirming",
      confirmationStatus: sigStatus.confirmationStatus ?? "confirmed",
      senderAddress: null,
      receivedAmountAtomic: "0",
      referenceMatched: false,
      reason: "Transaction seen on Solana. Waiting for finalized details.",
    };
  }

  return evaluateSolanaTransaction({
    tx,
    confirmationStatus: sigStatus.confirmationStatus ?? null,
    expectedMint: input.expectedMint,
    expectedRecipientWallet: input.expectedRecipientWallet,
    expectedAmountAtomic: input.expectedAmountAtomic,
    decimals: input.decimals,
    expectedReferencePubkey: input.expectedReferencePubkey,
    expectedMemoReference: input.expectedMemoReference,
    quoteCreatedAtIso: input.quoteCreatedAtIso,
    quoteExpiresAtIso: input.quoteExpiresAtIso,
  });
}

/** Looks up transactions referencing a Solana Pay order reference public key. */
export async function findSolanaSignaturesByReference(referencePubkey: string): Promise<string[]> {
  if (!isValidSolanaAddress(referencePubkey)) return [];
  const list = await callJsonRpc<SolanaSignatureInfo[]>("solana", "getSignaturesForAddress", [
    referencePubkey,
    { limit: 5, commitment: "confirmed" },
  ]);
  return (list ?? []).filter((entry) => entry.err === null).map((entry) => entry.signature);
}
