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
/** Payments arriving up to a day after the quote expires are still matched to their order. */
export const LATE_PAYMENT_GRACE_SEC = 24 * 60 * 60;
export const LATE_PAYMENT_REASON =
  "This payment arrived more than a day after checkout expired, so we could not match it automatically. Contact JapaPlan support with your payment reference and we will sort it out.";

export const UNMATCHED_PAYMENT_REASON =
  "We found this payment, but it was not the exact amount shown for this checkout, so we cannot confirm it is yours. Your report has not been unlocked. Contact JapaPlan support with your payment reference.";

export const ERC20_TRANSFER_TOPIC =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

interface EvmLog {
  address: string;
  topics: string[];
  data: string;
  transactionHash?: string;
  blockNumber?: string;
  logIndex?: string;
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

  // Paying the quoted amount or slightly more is accepted; whether the payment belongs to this
  // order is decided by the caller from the order's unique amount.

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
    // Late payments are still accepted for a day after the quote expires (the amount tag stays
    // reserved for this order). Anything later can no longer be matched automatically.
    if (blockTimestampSec > expiresSec + LATE_PAYMENT_GRACE_SEC) {
      return {
        status: "manual_review",
        confirmations,
        requiredConfirmations: confirmationThreshold,
        senderAddress,
        receivedAmountAtomic: matchedTotal.toString(),
        blockNumber: txBlock,
        reason: LATE_PAYMENT_REASON,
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
  /** Scan the blocks produced in this time window (the order's payment window) instead of only the latest blocks. */
  window?: { fromIso: string; toIso: string };
  /** Scan the newest blocks first, so a long window still covers the most recent payments within the chunk cap. */
  newestFirst?: boolean;
}): Promise<DetectedEvmTransferLog[]> {
  if (!isValidEvmAddress(input.tokenContract) || !isValidEvmAddress(input.recipientAddress)) {
    return [];
  }

  const latestHex = await callJsonRpc<string>(input.network, "eth_blockNumber", []);
  const latest = parseHexInt(latestHex);
  // Keep block range bounded so public and commercial RPC providers accept eth_getLogs cleanly.
  const defaultLookback = input.network === "ethereum" ? 120 : input.network === "base" ? 600 : 400;
  const lookback = Math.min(input.lookbackBlocks ?? defaultLookback, 1000);
  let fromBlock = Math.max(0, latest - lookback);
  let toBlock = latest;

  if (input.window) {
    const range = await estimateBlockRangeForWindow(input.network, latest, input.window);
    if (range) {
      fromBlock = range.fromBlock;
      toBlock = range.toBlock;
    }
  }

  const CHUNK = 1000;
  const MAX_CHUNKS = 10;
  const logs: EvmLog[] = [];
  const chunkStarts: number[] = [];
  for (let start = fromBlock; start <= toBlock; start += CHUNK) chunkStarts.push(start);
  if (input.newestFirst) chunkStarts.reverse();
  for (const start of chunkStarts.slice(0, MAX_CHUNKS)) {
    const end = Math.min(toBlock, start + CHUNK - 1);
    const chunk = await callJsonRpc<EvmLog[]>(input.network, "eth_getLogs", [
      {
        fromBlock: `0x${start.toString(16)}`,
        toBlock: end === latest ? "latest" : `0x${end.toString(16)}`,
        address: input.tokenContract,
        topics: [ERC20_TRANSFER_TOPIC, null, padAddressTopic(input.recipientAddress)],
      },
    ]);
    if (Array.isArray(chunk)) logs.push(...chunk);
  }

  const byTx = new Map<string, DetectedEvmTransferLog>();
  const seenLogs = new Set<string>();
  for (const log of logs ?? []) {
    if (!log.transactionHash) continue;
    const hash = log.transactionHash.toLowerCase();
    // Never count the same log twice (e.g. a provider repeating a log across chunk boundaries).
    const logKey = `${hash}:${log.logIndex ?? log.data}`;
    if (seenLogs.has(logKey)) continue;
    seenLogs.add(logKey);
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

/**
 * Estimates the block range covering a time window from the chain's measured recent block time,
 * with a safety margin either side. Returns null if block timestamps are unavailable.
 */
async function estimateBlockRangeForWindow(
  network: Exclude<CryptoNetworkId, "solana">,
  latest: number,
  window: { fromIso: string; toIso: string },
): Promise<{ fromBlock: number; toBlock: number } | null> {
  const sample = Math.min(1000, latest);
  if (sample <= 0) return null;
  const [latestBlock, olderBlock] = await Promise.all([
    callJsonRpc<EvmBlock | null>(network, "eth_getBlockByNumber", [`0x${latest.toString(16)}`, false]).catch(() => null),
    callJsonRpc<EvmBlock | null>(network, "eth_getBlockByNumber", [`0x${(latest - sample).toString(16)}`, false]).catch(
      () => null,
    ),
  ]);
  if (!latestBlock?.timestamp || !olderBlock?.timestamp) return null;
  const latestTs = parseHexInt(latestBlock.timestamp);
  const olderTs = parseHexInt(olderBlock.timestamp);
  const secPerBlock = Math.max(0.1, (latestTs - olderTs) / sample);
  const fromSec = Math.floor(new Date(window.fromIso).getTime() / 1000);
  const toSec = Math.floor(new Date(window.toIso).getTime() / 1000);
  if (!Number.isFinite(fromSec) || !Number.isFinite(toSec)) return null;
  // 20% margin on block-time drift plus 50 blocks either side.
  const blocksBackFrom = Math.ceil(((latestTs - fromSec) / secPerBlock) * 1.2) + 50;
  const blocksBackTo = Math.floor(((latestTs - toSec) / secPerBlock) * 0.8) - 50;
  const fromBlock = Math.max(0, latest - blocksBackFrom);
  const toBlock = Math.min(latest, Math.max(fromBlock, latest - Math.max(0, blocksBackTo)));
  return { fromBlock, toBlock };
}
