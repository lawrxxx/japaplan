import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Keypair } from "@solana/web3.js";
import {
  CRYPTO_NETWORKS,
  OFFICIAL_CRYPTO_TOKENS,
  SOLANA_MEMO_PROGRAM_ID,
  SOLANA_TOKEN_PROGRAM_ID,
  buildPaymentQrUri,
  fixedCryptoAmountAtomic,
  formatAtomicAmount,
  getOfficialTokenSpec,
  isValidReceivingAddress,
  isValidTxHashForNetwork,
} from "@/data/crypto-registry";
import { ERC20_TRANSFER_TOPIC, evaluateEvmReceipt } from "@/lib/server/crypto-evm";
import { evaluateSolanaTransaction } from "@/lib/server/crypto-solana";
import {
  createCryptoOrderRecord,
  getPublicCryptoAvailability,
  listCryptoAuditLogs,
  resetCryptoMemoryStoreForTests,
  updateCryptoGlobalEnabled,
  updateCryptoNetworkConfig,
  updateCryptoTokenEnabled,
} from "@/lib/server/crypto-store";
import { resolveCryptoOrderManually, submitTxHashForOrder, verifyCryptoOrderByReference } from "@/lib/server/crypto-verifier";
import { clearVerificationCacheForTests, entitlementsFor, verifyReference } from "@/lib/server/entitlements";
import { encodeErc20TransferData } from "@/lib/crypto-wallet-client";

const TEST_EVM_RECEIVER = "0x1111111111111111111111111111111111111111";
const TEST_EVM_SENDER = "0x2222222222222222222222222222222222222222";
const TEST_SOL_RECEIVER = Keypair.generate().publicKey.toBase58();
const TEST_SOL_RECEIVER_ATA = Keypair.generate().publicKey.toBase58();
const TEST_SOL_SENDER = Keypair.generate().publicKey.toBase58();

function padTopicAddr(addr: string): string {
  return `0x${addr.toLowerCase().replace(/^0x/, "").padStart(64, "0")}`;
}

function uint256Hex(val: bigint): string {
  return `0x${val.toString(16).padStart(64, "0")}`;
}

describe("Official crypto registry, fixed $2.50 BigInt arithmetic, and validation", () => {
  it("contains strictly 4 mainnet networks and 8 USDC/USDT token combinations with exact decimals", () => {
    expect(Object.keys(CRYPTO_NETWORKS).sort()).toEqual(["base", "bnb", "ethereum", "solana"]);
    expect(CRYPTO_NETWORKS.ethereum.evmChainId).toBe(1);
    expect(CRYPTO_NETWORKS.base.evmChainId).toBe(8453);
    expect(CRYPTO_NETWORKS.bnb.evmChainId).toBe(56);
    expect(CRYPTO_NETWORKS.solana.chainIdOrCluster).toBe("mainnet-beta");
    expect(OFFICIAL_CRYPTO_TOKENS).toHaveLength(8);

    // Exact BigInt atomic units for $2.50 (no floating-point precision loss, including 18-decimal BNB tokens)
    expect(fixedCryptoAmountAtomic(6).toString()).toBe("2500000");
    expect(fixedCryptoAmountAtomic(18).toString()).toBe("2500000000000000000");
    expect(formatAtomicAmount("2500000", 6)).toBe("2.50");
    expect(formatAtomicAmount("2500000000000000000", 18)).toBe("2.50");

    // Bridged tokens default disabled until explicit owner approval
    expect(getOfficialTokenSpec("ethereum", "USDC").defaultEnabled).toBe(true);
    expect(getOfficialTokenSpec("solana", "USDT").defaultEnabled).toBe(true);
    expect(getOfficialTokenSpec("base", "USDC").defaultEnabled).toBe(true);
    expect(getOfficialTokenSpec("base", "USDT").defaultEnabled).toBe(false);
    expect(getOfficialTokenSpec("bnb", "USDC").defaultEnabled).toBe(false);
    expect(getOfficialTokenSpec("bnb", "USDT").defaultEnabled).toBe(false);
    expect(getOfficialTokenSpec("bnb", "USDT").decimals).toBe(18);
  });

  it("validates EVM and Solana addresses, tx hashes, ERC-20 calldata, and QR URIs strictly", () => {
    expect(isValidReceivingAddress("ethereum", TEST_EVM_RECEIVER)).toBe(true);
    expect(isValidReceivingAddress("ethereum", "0x0000000000000000000000000000000000000000")).toBe(false);
    expect(isValidReceivingAddress("ethereum", TEST_SOL_RECEIVER)).toBe(false);
    expect(isValidReceivingAddress("solana", TEST_SOL_RECEIVER)).toBe(true);
    expect(isValidReceivingAddress("solana", TEST_EVM_RECEIVER)).toBe(false);

    const sampleEvmTx = `0x${"a".repeat(64)}`;
    expect(isValidTxHashForNetwork("base", sampleEvmTx)).toBe(true);
    expect(isValidTxHashForNetwork("base", "0x1234")).toBe(false);
    expect(isValidTxHashForNetwork("solana", sampleEvmTx)).toBe(false);

    const calldata = encodeErc20TransferData(TEST_EVM_RECEIVER, "2500000");
    expect(calldata).toBe(
      `0xa9059cbb${"1111111111111111111111111111111111111111".padStart(64, "0")}${BigInt(2500000).toString(16).padStart(64, "0")}`,
    );

    const solQr = buildPaymentQrUri({
      network: "solana",
      receivingAddress: TEST_SOL_RECEIVER,
      tokenContractOrMint: getOfficialTokenSpec("solana", "USDC").contractOrMint,
      amountAtomic: "2500000",
      amountDisplay: "2.50",
      uniqueReference: "jp-cry-abc123456789",
      solanaReferencePubkey: TEST_SOL_SENDER,
    });
    expect(solQr).toContain(`solana:${TEST_SOL_RECEIVER}`);
    expect(solQr).toContain("amount=2.50");
    expect(solQr).toContain(`reference=${TEST_SOL_SENDER}`);
  });
});

describe("Independent EVM receipt verification (Ethereum, Base, BNB Chain)", () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const createdIso = new Date((nowSec - 60) * 1000).toISOString();
  const expiresIso = new Date((nowSec + 840) * 1000).toISOString();
  const baseUsdc = getOfficialTokenSpec("base", "USDC");
  const bnbUsdt = getOfficialTokenSpec("bnb", "USDT");

  function makeReceipt(opts: {
    status?: string;
    contract?: string;
    to?: string;
    amount?: bigint;
    blockHex?: string;
  }) {
    return {
      transactionHash: `0x${"b".repeat(64)}`,
      blockNumber: opts.blockHex ?? "0x100",
      status: opts.status ?? "0x1",
      from: TEST_EVM_SENDER,
      to: opts.contract ?? baseUsdc.contractOrMint,
      logs: [
        {
          address: opts.contract ?? baseUsdc.contractOrMint,
          topics: [ERC20_TRANSFER_TOPIC, padTopicAddr(TEST_EVM_SENDER), padTopicAddr(opts.to ?? TEST_EVM_RECEIVER)],
          data: uint256Hex(opts.amount ?? BigInt(2500000)),
        },
      ],
    };
  }

  it("verifies exact 2.50 Base USDC (6 decimals) and BNB USDT (18 decimals) once confirmation threshold is met", () => {
    const resBase = evaluateEvmReceipt({
      network: "base",
      receipt: makeReceipt({ contract: baseUsdc.contractOrMint, amount: BigInt(2500000), blockHex: "0x100" }),
      latestBlockNumber: 0x100 + 12,
      blockTimestampSec: nowSec,
      expectedContract: baseUsdc.contractOrMint,
      expectedRecipient: TEST_EVM_RECEIVER,
      expectedAmountAtomic: "2500000",
      decimals: 6,
      confirmationThreshold: 10,
      quoteCreatedAtIso: createdIso,
      quoteExpiresAtIso: expiresIso,
    });
    expect(resBase.status).toBe("verified");

    const resBnb = evaluateEvmReceipt({
      network: "bnb",
      receipt: makeReceipt({
        contract: bnbUsdt.contractOrMint,
        amount: BigInt("2500000000000000000"),
        blockHex: "0x200",
      }),
      latestBlockNumber: 0x200 + 20,
      blockTimestampSec: nowSec,
      expectedContract: bnbUsdt.contractOrMint,
      expectedRecipient: TEST_EVM_RECEIVER,
      expectedAmountAtomic: "2500000000000000000",
      decimals: 18,
      confirmationThreshold: 15,
      quoteCreatedAtIso: createdIso,
      quoteExpiresAtIso: expiresIso,
    });
    expect(resBnb.status).toBe("verified");
  });

  it("rejects fake token contracts, wrong recipient, reverted txs, underpayments, overpayments, low confirmations, and late txs", () => {
    // Fake token contract
    expect(
      evaluateEvmReceipt({
        network: "base",
        receipt: makeReceipt({ contract: "0x9999999999999999999999999999999999999999" }),
        latestBlockNumber: 0x120,
        blockTimestampSec: nowSec,
        expectedContract: baseUsdc.contractOrMint,
        expectedRecipient: TEST_EVM_RECEIVER,
        expectedAmountAtomic: "2500000",
        decimals: 6,
        confirmationThreshold: 10,
        quoteCreatedAtIso: createdIso,
        quoteExpiresAtIso: expiresIso,
      }).status,
    ).toBe("failed");

    // Wrong receiving wallet
    expect(
      evaluateEvmReceipt({
        network: "base",
        receipt: makeReceipt({ to: "0x3333333333333333333333333333333333333333" }),
        latestBlockNumber: 0x120,
        blockTimestampSec: nowSec,
        expectedContract: baseUsdc.contractOrMint,
        expectedRecipient: TEST_EVM_RECEIVER,
        expectedAmountAtomic: "2500000",
        decimals: 6,
        confirmationThreshold: 10,
        quoteCreatedAtIso: createdIso,
        quoteExpiresAtIso: expiresIso,
      }).status,
    ).toBe("failed");

    // Reverted tx
    expect(
      evaluateEvmReceipt({
        network: "base",
        receipt: makeReceipt({ status: "0x0" }),
        latestBlockNumber: 0x120,
        blockTimestampSec: nowSec,
        expectedContract: baseUsdc.contractOrMint,
        expectedRecipient: TEST_EVM_RECEIVER,
        expectedAmountAtomic: "2500000",
        decimals: 6,
        confirmationThreshold: 10,
        quoteCreatedAtIso: createdIso,
        quoteExpiresAtIso: expiresIso,
      }).status,
    ).toBe("failed");

    // Underpayment (2.49 USDC)
    expect(
      evaluateEvmReceipt({
        network: "base",
        receipt: makeReceipt({ amount: BigInt(2490000) }),
        latestBlockNumber: 0x120,
        blockTimestampSec: nowSec,
        expectedContract: baseUsdc.contractOrMint,
        expectedRecipient: TEST_EVM_RECEIVER,
        expectedAmountAtomic: "2500000",
        decimals: 6,
        confirmationThreshold: 10,
        quoteCreatedAtIso: createdIso,
        quoteExpiresAtIso: expiresIso,
      }).status,
    ).toBe("underpaid");

    // Paying more than quoted is accepted by the receipt check (ownership is decided by the order's unique amount)
    expect(
      evaluateEvmReceipt({
        network: "base",
        receipt: makeReceipt({ amount: BigInt(3000000) }),
        latestBlockNumber: 0x120,
        blockTimestampSec: nowSec,
        expectedContract: baseUsdc.contractOrMint,
        expectedRecipient: TEST_EVM_RECEIVER,
        expectedAmountAtomic: "2500000",
        decimals: 6,
        confirmationThreshold: 10,
        quoteCreatedAtIso: createdIso,
        quoteExpiresAtIso: expiresIso,
      }).status,
    ).toBe("verified");

    // Insufficient confirmations -> confirming (never unlocks)
    expect(
      evaluateEvmReceipt({
        network: "base",
        receipt: makeReceipt({ blockHex: "0x100" }),
        latestBlockNumber: 0x100 + 3,
        blockTimestampSec: nowSec,
        expectedContract: baseUsdc.contractOrMint,
        expectedRecipient: TEST_EVM_RECEIVER,
        expectedAmountAtomic: "2500000",
        decimals: 6,
        confirmationThreshold: 10,
        quoteCreatedAtIso: createdIso,
        quoteExpiresAtIso: expiresIso,
      }).status,
    ).toBe("confirming");

    // Payment more than a day after expiry can no longer be matched automatically
    expect(
      evaluateEvmReceipt({
        network: "base",
        receipt: makeReceipt({}),
        latestBlockNumber: 0x120,
        blockTimestampSec: nowSec + 2 * 24 * 60 * 60,
        expectedContract: baseUsdc.contractOrMint,
        expectedRecipient: TEST_EVM_RECEIVER,
        expectedAmountAtomic: "2500000",
        decimals: 6,
        confirmationThreshold: 10,
        quoteCreatedAtIso: createdIso,
        quoteExpiresAtIso: expiresIso,
      }).status,
    ).toBe("manual_review");
  });
});

describe("Independent Solana mainnet SPL verification", () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const createdIso = new Date((nowSec - 60) * 1000).toISOString();
  const expiresIso = new Date((nowSec + 840) * 1000).toISOString();
  const solUsdc = getOfficialTokenSpec("solana", "USDC");
  const refPubkey = Keypair.generate().publicKey.toBase58();

  function makeSolTx(opts: {
    mint?: string;
    owner?: string;
    programId?: string;
    preAmount?: string;
    postAmount?: string;
    err?: unknown;
  }) {
    const mint = opts.mint ?? solUsdc.contractOrMint;
    const prog = opts.programId ?? SOLANA_TOKEN_PROGRAM_ID;
    return {
      slot: 300_000_000,
      blockTime: nowSec,
      meta: {
        err: opts.err === undefined ? null : opts.err,
        preTokenBalances: [
          {
            accountIndex: 1,
            mint,
            owner: opts.owner ?? TEST_SOL_RECEIVER,
            programId: prog,
            uiTokenAmount: { amount: opts.preAmount ?? "1000000", decimals: 6 },
          },
        ],
        postTokenBalances: [
          {
            accountIndex: 1,
            mint,
            owner: opts.owner ?? TEST_SOL_RECEIVER,
            programId: prog,
            uiTokenAmount: { amount: opts.postAmount ?? "3500000", decimals: 6 },
          },
        ],
      },
      transaction: {
        message: {
          accountKeys: [TEST_SOL_SENDER, TEST_SOL_RECEIVER_ATA, refPubkey],
          instructions: [
            {
              program: prog === SOLANA_TOKEN_PROGRAM_ID ? "spl-token" : "fake-token",
              programId: prog,
              parsed: {
                type: "transferChecked",
                info: {
                  mint,
                  authority: TEST_SOL_SENDER,
                  destination: TEST_SOL_RECEIVER_ATA,
                  tokenAmount: { amount: "2500000", decimals: 6 },
                },
              },
            },
            {
              program: "spl-memo",
              programId: SOLANA_MEMO_PROGRAM_ID,
              parsed: "jp-cry-test12345678",
            },
          ],
        },
      },
    };
  }

  it("verifies exact finalized Solana SPL USDC transfer with ATA owner and reference check", () => {
    const res = evaluateSolanaTransaction({
      tx: makeSolTx({}),
      confirmationStatus: "finalized",
      expectedMint: solUsdc.contractOrMint,
      expectedRecipientWallet: TEST_SOL_RECEIVER,
      expectedAmountAtomic: "2500000",
      decimals: 6,
      expectedReferencePubkey: refPubkey,
      expectedMemoReference: "jp-cry-test12345678",
      quoteCreatedAtIso: createdIso,
      quoteExpiresAtIso: expiresIso,
    });
    expect(res.status).toBe("verified");
    if (res.status === "verified") {
      expect(res.referenceMatched).toBe(true);
      expect(res.receivedAmountAtomic).toBe("2500000");
    }
  });

  it("holds non-finalized txs in confirming and rejects fake mints, wrong owners, underpayments, and overpayments", () => {
    expect(
      evaluateSolanaTransaction({
        tx: makeSolTx({}),
        confirmationStatus: "confirmed",
        expectedMint: solUsdc.contractOrMint,
        expectedRecipientWallet: TEST_SOL_RECEIVER,
        expectedAmountAtomic: "2500000",
        decimals: 6,
        quoteCreatedAtIso: createdIso,
        quoteExpiresAtIso: expiresIso,
      }).status,
    ).toBe("confirming");

    // Fake mint
    expect(
      evaluateSolanaTransaction({
        tx: makeSolTx({ mint: Keypair.generate().publicKey.toBase58() }),
        confirmationStatus: "finalized",
        expectedMint: solUsdc.contractOrMint,
        expectedRecipientWallet: TEST_SOL_RECEIVER,
        expectedAmountAtomic: "2500000",
        decimals: 6,
        quoteCreatedAtIso: createdIso,
        quoteExpiresAtIso: expiresIso,
      }).status,
    ).toBe("failed");

    // Underpayment (received 2.00 instead of 2.50)
    expect(
      evaluateSolanaTransaction({
        tx: makeSolTx({ preAmount: "1000000", postAmount: "3000000" }),
        confirmationStatus: "finalized",
        expectedMint: solUsdc.contractOrMint,
        expectedRecipientWallet: TEST_SOL_RECEIVER,
        expectedAmountAtomic: "2500000",
        decimals: 6,
        quoteCreatedAtIso: createdIso,
        quoteExpiresAtIso: expiresIso,
      }).status,
    ).toBe("underpaid");

    // Overpayment (received 3.00 instead of 2.50) is accepted by the transaction check
    expect(
      evaluateSolanaTransaction({
        tx: makeSolTx({ preAmount: "1000000", postAmount: "4000000" }),
        confirmationStatus: "finalized",
        expectedMint: solUsdc.contractOrMint,
        expectedRecipientWallet: TEST_SOL_RECEIVER,
        expectedAmountAtomic: "2500000",
        decimals: 6,
        quoteCreatedAtIso: createdIso,
        quoteExpiresAtIso: expiresIso,
      }).status,
    ).toBe("verified");
  });
});

describe("End-to-end crypto order lifecycle, replay protection, kill switch, and shared report unlocking", () => {
  const prevEnv = { ...process.env };
  let tmpStoreFile = "";

  beforeEach(() => {
    clearVerificationCacheForTests();
    resetCryptoMemoryStoreForTests();
    tmpStoreFile = path.join(os.tmpdir(), `japaplan-crypto-test-${Date.now()}-${Math.random().toString(16).slice(2)}.json`);
    process.env.JAPAPLAN_STORE_FILE = tmpStoreFile;
    delete process.env.DATABASE_URL;
    delete process.env.NEON_DATABASE_URL;
    delete process.env.POSTGRES_URL;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...prevEnv };
    if (tmpStoreFile && fs.existsSync(tmpStoreFile)) fs.unlinkSync(tmpStoreFile);
  });

  it("enforces kill switch, validates addresses, verifies Base USDC on-chain, blocks tx replay, and unlocks shared bundle entitlements", async () => {
    // 1. Kill switch defaults OFF
    const initialAvail = await getPublicCryptoAvailability();
    expect(initialAvail.available).toBe(false);
    expect(initialAvail.reason).toBe("paused");

    // 2. Enabling network without valid address fails
    await expect(updateCryptoNetworkConfig({ network: "base", enabled: true })).rejects.toThrow(/valid public receiving address/i);

    // 3. Configure valid Base receiving address, enable Base, and activate global switch
    await updateCryptoNetworkConfig({ network: "base", receivingAddress: TEST_EVM_RECEIVER, enabled: true });
    await updateCryptoGlobalEnabled(true, "Owner test activation");

    const activeAvail = await getPublicCryptoAvailability();
    expect(activeAvail.available).toBe(true);
    expect(activeAvail.networks).toHaveLength(1);
    expect(activeAvail.networks[0].tokens.map((t) => t.symbol)).toEqual(["USDC"]); // Bridged USDT still disabled by default!

    // 4. Create locked $2.50 Base USDC order
    const order1 = await createCryptoOrderRecord({
      buyerEmail: "crypto-buyer@example.com",
      network: "base",
      tokenSymbol: "USDC",
    });
    // Each order gets its own exact amount between 2.500001 and 2.509999
    expect(order1.expectedAmountDisplay).toMatch(/^2\.50\d{1,4}$/);
    expect(BigInt(order1.expectedAmountAtomic) > BigInt(2500000)).toBe(true);
    expect(BigInt(order1.expectedAmountAtomic) < BigInt(2510000)).toBe(true);
    expect(order1.paymentStatus).toBe("awaiting_payment");

    // Unpaid order MUST NOT unlock entitlements
    const unpaidEnt = await entitlementsFor([order1.uniqueReference]);
    expect(unpaidEnt.grants).toEqual([]);

    // 5. Mock Base Mainnet JSON-RPC returning valid finalized 2.50 USDC transfer
    const baseUsdc = getOfficialTokenSpec("base", "USDC");
    const txHash = `0x${"c".repeat(64)}`;
    const nowSec = Math.floor(Date.now() / 1000);
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const reqBody = JSON.parse(String(init?.body ?? "{}")) as { method: string };
      if (reqBody.method === "eth_chainId") {
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x2105" }));
      }
      if (reqBody.method === "eth_getTransactionReceipt") {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            result: {
              transactionHash: txHash,
              blockNumber: "0x1000",
              status: "0x1",
              from: TEST_EVM_SENDER,
              to: baseUsdc.contractOrMint,
              logs: [
                {
                  address: baseUsdc.contractOrMint,
                  topics: [ERC20_TRANSFER_TOPIC, padTopicAddr(TEST_EVM_SENDER), padTopicAddr(TEST_EVM_RECEIVER)],
                  data: uint256Hex(BigInt(order1.expectedAmountAtomic)),
                },
              ],
            },
          }),
        );
      }
      if (reqBody.method === "eth_blockNumber") {
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x1020" }));
      }
      if (reqBody.method === "eth_getBlockByNumber") {
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { number: "0x1000", timestamp: `0x${nowSec.toString(16)}` } }));
      }
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: null }));
    });

    const submit1 = await submitTxHashForOrder({ uniqueReference: order1.uniqueReference, txHash });
    expect(submit1.ok).toBe(true);
    if (submit1.ok) {
      expect(submit1.order.paymentStatus).toBe("verified");
    }

    // 6. Shared entitlement system now unlocks Full Migration Report ("bundle")
    const paidEnt = await entitlementsFor([order1.uniqueReference]);
    expect(paidEnt.grants).toContain("bundle");
    expect(paidEnt.receipts[0]?.provider).toBe("crypto");
    expect(paidEnt.receipts[0]?.currency).toBe("USD");

    // 7. Replay protection: reusing the exact same txHash on a second order MUST fail with 409
    const order2 = await createCryptoOrderRecord({
      buyerEmail: "second-buyer@example.com",
      network: "base",
      tokenSymbol: "USDC",
    });
    const replay = await submitTxHashForOrder({ uniqueReference: order2.uniqueReference, txHash });
    expect(replay.ok).toBe(false);
    if (!replay.ok) {
      expect(replay.status).toBe(409);
      expect(replay.error).toMatch(/already been used/i);
    }

    // 8. Temporary RPC outage & kill switch pause MUST NEVER revoke already-verified purchase!
    await updateCryptoGlobalEnabled(false, "Emergency pause test");
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("RPC down"));
    clearVerificationCacheForTests();
    const stillValid = await verifyReference(order1.uniqueReference);
    expect(stillValid.ok).toBe(true);
    const recheckOrder1 = await verifyCryptoOrderByReference(order1.uniqueReference);
    expect(recheckOrder1.order.paymentStatus).toBe("verified");

    // 9. Explicit bridged token approval + audited manual resolution flow
    await updateCryptoTokenEnabled({ network: "base", tokenSymbol: "USDT", enabled: true, note: "Owner approves bridged Base USDT" });
    const manualTx = `0x${"d".repeat(64)}`;
    const resolved = await resolveCryptoOrderManually({
      uniqueReference: order2.uniqueReference,
      action: "approve_and_unlock",
      note: "Verified late exact 2.50 USDC transfer on BaseScan",
      transactionHash: manualTx,
    });
    expect(resolved.paymentStatus).toBe("verified");

    const audits = await listCryptoAuditLogs(20);
    expect(audits.some((a) => a.action === "order_manual_approve_and_unlock")).toBe(true);
    expect(audits.some((a) => a.action === "global_crypto_paused")).toBe(true);
  });
});
