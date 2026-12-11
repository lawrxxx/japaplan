import "server-only";

import {
  CRYPTO_NETWORKS,
  formatAtomicAmount,
  isValidEvmAddress,
  isValidTxHashForNetwork,
  type CryptoNetworkId,
} from "@/data/crypto-registry";
import { callJsonRpc } from "./crypto-rpc";

/** Keccak-256 hash of ERC-20 / BEP-20 `Transfer(address,address,uint256)` event signature. */
export const ERC20_TRANSFER_TOPIC =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

interface EvmLog {
  address: string;
  topics: string[];
  data: string;
  transactionHash?: string;
  blockNumber?: string;
}

interface EvmReceipt {
  transactionHash: string;
  blockNumber: string;
  status: string;
  from?: string;
  to?: string;
  logs: EvmLog[];
}

interface EvmBlock {
  number: string;
  timestamp: string;
}

export type EvmVerificationOutcome =
  | {
      status: "detecting";
      confirmations: number;
      requiredConfirmations: number;
      reason: string;
    }
  | {
      status: "confirming";
      confirmations: number;
      requiredConfirmations: number;
      senderAddress: string | null;
      receivedAmountAtomic: string;
      blockNumber: number;
      reason: string;
    }
  | {
      status: "verified";
      confirmations: number;
      requiredConfirmations: number;
      senderAddress: string | null;
      receivedAmountAtomic: string;
      blockNumber: number;
      blockTimestampIso: string | null;
      metadata: Record<string, unknown>;
    }
  | {
      status: "failed" | "underpaid" | "overpaid" | "manual_review";
      confirmations: number;
      requiredConfirmations: number;
      senderAddress: string | null;
      receivedAmountAtomic: string;
      blockNumber: number | null;
      reason: string;
      metadata: Record<string, unknown>;
    };

function parseHexBigInt(hex: string | undefined | null): bigint {
  if (!hex || hex === "0x") return BigInt(0);
  return BigInt(hex);
}

function parseHexInt(hex: string | undefined | null): number {
  if (!hex) return 0;
  return Number(BigInt(hex));
}

function padAddressTopic(addr: string): string {
  return `0x${addr.toLowerCase().replace(/^0x/, "").padStart(64, "0")}`;
}

function decodeAddressTopic(topic: string | undefined): string | null {
  if (!topic || !/^0x[0-9a-fA-F]{64}$/.test(topic)) return null;
  return `0x${topic.slice(-40).toLowerCase()}`;
}

/**
 * Pure verifier for an EVM transaction receipt against an order's pinned token contract,
 * receiving address, exact BigInt atomic amount, confirmation threshold, and quote window.
 * Exported separately so unit tests can exhaustively verify every edge case without network calls.
 */
export function evaluateEvmReceipt(input: {
  network: Exclude<CryptoNetworkId, "solana">;
  receipt: EvmReceipt;
  latestBlockNumber: number;
  blockTimestampSec: number | null;
  expectedContract: string;
  expectedRecipient: string;
  expectedAmountAtomic: string;
  decimals: number;
  confirmationThreshold: number;
  quoteCreatedAtIso: string;
  quoteExpiresAtIso: string;
}): EvmVerificationOutcome {
  const {
    network,
    receipt,
    latestBlockNumber,
    blockTimestampSec,
    expectedContract,
    expectedRecipient,
    expectedAmountAtomic,
    decimals,
    confirmationThreshold,
    quoteCreatedAtIso,
    quoteExpiresAtIso,
  } = input;

  const txBlock = parseHexInt(receipt.blockNumber);
  const confirmations = latestBlockNumber >= txBlock && txBlock > 0 ? latestBlockNumber - txBlock + 1 : 0;

  if (receipt.status !== "0x1") {
    return {
      status: "failed",
      confirmations,
      requiredConfirmations: confirmationThreshold,
      senderAddress: receipt.from?.toLowerCase() ?? null,
      receivedAmountAtomic: "0",
      blockNumber: txBlock || null,
      reason: "Transaction reverted or failed on-chain.",
      metadata: { network, receiptStatus: receipt.status, blockNumber: txBlock },
    };
  }

  const targetContract = expectedContract.toLowerCase();
  const targetRecipient = expectedRecipient.toLowerCase();

  let matchedTotal = BigInt(0);
  let senderAddress: string | null = receipt.from?.toLowerCase() ?? null;
  let matchingLogCount = 0;

  for (const log of receipt.logs ?? []) {
    if ((log.address ?? "").toLowerCase() !== targetContract) continue;
    if (!Array.isArray(log.topics) || log.topics.length < 3) continue;
    if ((log.topics[0] ?? "").toLowerCase() !== ERC20_TRANSFER_TOPIC) continue;
    const to = decodeAddressTopic(log.topics[2]);
    if (to !== targetRecipient) continue;

    const from = decodeAddressTopic(log.topics[1]);
    if (from) senderAddress = from;
    matchedTotal += parseHexBigInt(log.data);
    matchingLogCount += 1;
  }

  const expected = BigInt(expectedAmountAtomic);

  if (matchingLogCount === 0 || matchedTotal === BigInt(0)) {
    return {
      status: "failed",
      confirmations,
      requiredConfirmations: confirmationThreshold,
      senderAddress,
      receivedAmountAtomic: "0",
      blockNumber: txBlock || null,
      reason:
        "No matching transfer of the official token contract to the configured JapaPlan receiving address was found in this transaction.",
      metadata: {
        network,
        expectedContract: targetContract,
        expectedRecipient: targetRecipient,
        logCount: receipt.logs?.length ?? 0,
      },
    };
  }

  // Wait for confirmation threshold BEFORE finalising a match (protects against chain reorgs).
  if (confirmations < confirmationThreshold) {
    return {
      status: "confirming",
      confirmations,
      requiredConfirmations: confirmationThreshold,
      senderAddress,
      receivedAmountAtomic: matchedTotal.toString(),
      blockNumber: txBlock,
      reason: `Detected on ${CRYPTO_NETWORKS[network].name} (${confirmations}/${confirmationThreshold} confirmations).`,
    };
  }

  // Check exact atomic amount using BigInt (never floats).
  if (matchedTotal < expected) {
    return {
      status: "underpaid",
      confirmations,
      requiredConfirmations: confirmationThreshold,
      senderAddress,
      receivedAmountAtomic: matchedTotal.toString(),
      blockNumber: txBlock,
      reason: `Received ${formatAtomicAmount(matchedTotal, decimals)} instead of the required ${formatAtomicAmount(expected, decimals)}. Underpayments do not unlock the report.`,
      metadata: {
        network,
        expectedAmountAtomic,
        receivedAmountAtomic: matchedTotal.toString(),
        blockNumber: txBlock,
        confirmations,
      },
    };
  }

  if (matchedTotal > expected) {
    return {
      status: "overpaid",
      confirmations,
      requiredConfirmations: confirmationThreshold,
      senderAddress,
      receivedAmountAtomic: matchedTotal.toString(),
      blockNumber: txBlock,
      reason: `Received ${formatAtomicAmount(matchedTotal, decimals)} instead of ${formatAtomicAmount(expected, decimals)}. Overpayments are queued for owner review.`,
      metadata: {
        network,
        expectedAmountAtomic,
        receivedAmountAtomic: matchedTotal.toString(),
        blockNumber: txBlock,
        confirmations,
      },
    };
  }

  // Verify transaction timestamp relative to order window (prevent crediting old pre-order txs or expired quotes).
  const createdSec = Math.floor(new Date(quoteCreatedAtIso).getTime() / 1000);
  const expiresSec = Math.floor(new Date(quoteExpiresAtIso).getTime() / 1000);
  const blockTimestampIso = blockTimestampSec ? new Date(blockTimestampSec * 1000).toISOString() : null;

  if (blockTimestampSec !== null) {
    if (blockTimestampSec < createdSec - 120) {
      return {
        status: "failed",
        confirmations,
        requiredConfirmations: confirmationThreshold,
        senderAddress,
        receivedAmountAtomic: matchedTotal.toString(),
        blockNumber: txBlock,
        reason: "This transaction occurred before this payment order was created.",
        metadata: { network, blockTimestampSec, createdSec, blockNumber: txBlock },
      };
    }
    // Allow 120s block inclusion grace past quote expiry; anything later goes to manual review.
    if (blockTimestampSec > expiresSec + 120) {
      return {
        status: "manual_review",
        confirmations,
        requiredConfirmations: confirmationThreshold,
        senderAddress,
        receivedAmountAtomic: matchedTotal.toString(),
        blockNumber: txBlock,
        reason: "Exact payment arrived after the 15-minute quote expired and has been queued for owner review.",
        metadata: { network, blockTimestampSec, expiresSec, blockNumber: txBlock, confirmations },
      };
    }
  }

  return {
    status: "verified",
    confirmations,
    requiredConfirmations: confirmationThreshold,
    senderAddress,
    receivedAmountAtomic: matchedTotal.toString(),
    blockNumber: txBlock,
    blockTimestampIso,
    metadata: {
      network,
      chainId: CRYPTO_NETWORKS[network].evmChainId,
      contract: targetContract,
      recipient: targetRecipient,
      sender: senderAddress,
      receivedAmountAtomic: matchedTotal.toString(),
      blockNumber: txBlock,
      confirmations,
      blockTimestampIso,
    },
  };
}

/** Independently verifies an EVM mainnet transaction directly via JSON-RPC. */
export async function verifyEvmTransactionOnChain(input: {
  network: Exclude<CryptoNetworkId, "solana">;
  txHash: string;
  expectedContract: string;
  expectedRecipient: string;
  expectedAmountAtomic: string;
  decimals: number;
  confirmationThreshold: number;
  quoteCreatedAtIso: string;
  quoteExpiresAtIso: string;
}): Promise<EvmVerificationOutcome> {
  if (!isValidTxHashForNetwork(input.network, input.txHash)) {
    return {
      status: "failed",
      confirmations: 0,
      requiredConfirmations: input.confirmationThreshold,
      senderAddress: null,
      receivedAmountAtomic: "0",
      blockNumber: null,
      reason: "Invalid transaction hash format.",
      metadata: { network: input.network },
    };
  }
  if (!isValidEvmAddress(input.expectedContract) || !isValidEvmAddress(input.expectedRecipient)) {
    return {
      status: "failed",
      confirmations: 0,
      requiredConfirmations: input.confirmationThreshold,
      senderAddress: null,
      receivedAmountAtomic: "0",
      blockNumber: null,
      reason: "Invalid network contract or receiving address configuration.",
      metadata: { network: input.network },
    };
  }

  // Confirm the RPC endpoint is actually serving the expected mainnet chain ID.
  const chainIdHex = await callJsonRpc<string>(input.network, "eth_chainId", []);
  const actualChainId = parseHexInt(chainIdHex);
  const expectedChainId = CRYPTO_NETWORKS[input.network].evmChainId!;
  if (actualChainId !== expectedChainId) {
    throw new Error(`RPC chain ID mismatch for ${input.network}: expected ${expectedChainId}, got ${actualChainId}`);
  }

  const receipt = await callJsonRpc<EvmReceipt | null>(input.network, "eth_getTransactionReceipt", [input.txHash.trim()]);
  if (!receipt) {
    return {
      status: "detecting",
      confirmations: 0,
      requiredConfirmations: input.confirmationThreshold,
      reason: "Transaction submitted. Waiting for it to be included in a block.",
    };
  }

  const [latestBlockHex, block] = await Promise.all([
    callJsonRpc<string>(input.network, "eth_blockNumber", []),
    receipt.blockNumber
      ? callJsonRpc<EvmBlock | null>(input.network, "eth_getBlockByNumber", [receipt.blockNumber, false]).catch(() => null)
      : Promise.resolve(null),
  ]);

  const latestBlockNumber = parseHexInt(latestBlockHex);
  const blockTimestampSec = block?.timestamp ? parseHexInt(block.timestamp) : null;

  return evaluateEvmReceipt({
    network: input.network,
    receipt,
    latestBlockNumber,
    blockTimestampSec,
    expectedContract: input.expectedContract,
    expectedRecipient: input.expectedRecipient,
    expectedAmountAtomic: input.expectedAmountAtomic,
    decimals: input.decimals,
    confirmationThreshold: input.confirmationThreshold,
    quoteCreatedAtIso: input.quoteCreatedAtIso,
    quoteExpiresAtIso: input.quoteExpiresAtIso,
  });
}

export interface DetectedEvmTransferLog {
  txHash: string;
  blockNumber: number;
  senderAddress: string | null;
  amountAtomic: string;
}

/**
 * Scans recent blocks for ERC-20/BEP-20 Transfer logs sent to the configured receiving address
 * on the exact official token contract. Used by server monitoring/reconciliation.
 */
export async function scanRecentEvmTransfers(input: {
  network: Exclude<CryptoNetworkId, "solana">;
  tokenContract: string;
  recipientAddress: string;
  lookbackBlocks?: number;
}): Promise<DetectedEvmTransferLog[]> {
  if (!isValidEvmAddress(input.tokenContract) || !isValidEvmAddress(input.recipientAddress)) {
    return [];
  }

  const latestHex = await callJsonRpc<string>(input.network, "eth_blockNumber", []);
  const latest = parseHexInt(latestHex);
  // Keep block range bounded so public and commercial RPC providers accept eth_getLogs cleanly.
  const defaultLookback = input.network === "ethereum" ? 120 : input.network === "base" ? 600 : 400;
  const lookback = Math.min(input.lookbackBlocks ?? defaultLookback, 1000);
  const fromBlock = Math.max(0, latest - lookback);

  const logs = await callJsonRpc<EvmLog[]>(input.network, "eth_getLogs", [
    {
      fromBlock: `0x${fromBlock.toString(16)}`,
      toBlock: "latest",
      address: input.tokenContract,
      topics: [ERC20_TRANSFER_TOPIC, null, padAddressTopic(input.recipientAddress)],
    },
  ]);

  const byTx = new Map<string, DetectedEvmTransferLog>();
  for (const log of logs ?? []) {
    if (!log.transactionHash) continue;
    const hash = log.transactionHash.toLowerCase();
    const amount = parseHexBigInt(log.data);
    const prev = byTx.get(hash);
    if (prev) {
      prev.amountAtomic = (BigInt(prev.amountAtomic) + amount).toString();
    } else {
      byTx.set(hash, {
        txHash: log.transactionHash,
        blockNumber: parseHexInt(log.blockNumber),
        senderAddress: decodeAddressTopic(log.topics?.[1]),
        amountAtomic: amount.toString(),
      });
    }
  }
  return [...byTx.values()];
}
