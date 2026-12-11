/**
 * Regression tests for the crypto payment ownership incident.
 *
 * Incident: a finalized payment to JapaPlan's shared receiving wallet is public on-chain, so anyone
 * could paste another customer's transaction hash into their own order and have it credited first.
 *
 * Fix under test: every order quotes its own unique amount (e.g. 2.500137 USDC). A transfer is only
 * auto-unlocked when it can be tied to the order: it pays that exact amount (or, for Solana, carries
 * the order's reference key or memo), or it pays slightly more while no other open order could have
 * sent it. No owner review is needed. A pasted hash for someone else's payment never unlocks, and is
 * not bound to the wrong order, so the real payer can still claim it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Keypair } from "@solana/web3.js";
import { SOLANA_MEMO_PROGRAM_ID, SOLANA_TOKEN_PROGRAM_ID, getOfficialTokenSpec } from "@/data/crypto-registry";
import { ERC20_TRANSFER_TOPIC } from "@/lib/server/crypto-evm";
import { evaluateSolanaTransaction } from "@/lib/server/crypto-solana";
import {
  createCryptoOrderRecord,
  listCryptoTransactions,
  resetCryptoMemoryStoreForTests,
  updateCryptoGlobalEnabled,
  updateCryptoNetworkConfig,
  updateCryptoTokenEnabled,
} from "@/lib/server/crypto-store";
import { reconcileOpenCryptoOrders, resolveCryptoOrderManually, submitTxHashForOrder } from "@/lib/server/crypto-verifier";

/** Amount (atomic USDC) that the mocked on-chain transfer pays. Set per test. */
let rpcAmount = BigInt(2500000);
import { clearVerificationCacheForTests, entitlementsFor } from "@/lib/server/entitlements";

const RECEIVER = "0x1111111111111111111111111111111111111111";
const VICTIM_WALLET = "0x2222222222222222222222222222222222222222";

const padTopic = (addr: string) => `0x${addr.toLowerCase().replace(/^0x/, "").padStart(64, "0")}`;
const uint256 = (v: bigint) => `0x${v.toString(16).padStart(64, "0")}`;

/** Mocks Base mainnet JSON-RPC so every receipt is a valid, fully confirmed transfer of `rpcAmount` USDC to RECEIVER. */
function mockBaseRpcWithValidTransfer() {
  const usdc = getOfficialTokenSpec("base", "USDC");
  const nowSec = Math.floor(Date.now() / 1000);
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as { method: string; params?: unknown[] };
    const reply = (result: unknown) => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }));
    switch (body.method) {
      case "eth_chainId":
        return reply("0x2105");
      case "eth_getTransactionReceipt":
        return reply({
          transactionHash: String(body.params?.[0] ?? ""),
          blockNumber: "0x1000",
          status: "0x1",
          from: VICTIM_WALLET,
          to: usdc.contractOrMint,
          logs: [
            {
              address: usdc.contractOrMint,
              topics: [ERC20_TRANSFER_TOPIC, padTopic(VICTIM_WALLET), padTopic(RECEIVER)],
              data: uint256(rpcAmount),
            },
          ],
        });
      case "eth_blockNumber":
        return reply("0x1020");
      case "eth_getBlockByNumber":
        return reply({ number: "0x1000", timestamp: `0x${nowSec.toString(16)}` });
      case "eth_getLogs":
        return reply([
          {
            address: usdc.contractOrMint,
            topics: [ERC20_TRANSFER_TOPIC, padTopic(VICTIM_WALLET), padTopic(RECEIVER)],
            data: uint256(rpcAmount),
            transactionHash: `0x${"f6".repeat(32)}`,
            blockNumber: "0x1000",
          },
        ]);
      default:
        return reply(null);
    }
  });
}

async function grantsFor(reference: string) {
  return (await entitlementsFor([reference])).grants;
}

describe("Crypto payment ownership: EVM pasted-hash incident (Base USDC)", () => {
  const prevEnv = { ...process.env };
  let storeFile = "";

  beforeEach(async () => {
    clearVerificationCacheForTests();
    rpcAmount = BigInt(2500000);
    resetCryptoMemoryStoreForTests();
    storeFile = path.join(os.tmpdir(), `japaplan-ownership-${Date.now()}-${Math.random().toString(16).slice(2)}.json`);
    process.env.JAPAPLAN_STORE_FILE = storeFile;
    for (const k of ["DATABASE_URL", "NEON_DATABASE_URL", "POSTGRES_URL", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]) {
      delete process.env[k];
    }
    await updateCryptoNetworkConfig({ network: "base", receivingAddress: RECEIVER, enabled: true });
    await updateCryptoGlobalEnabled(true, "Ownership regression test activation");
    mockBaseRpcWithValidTransfer();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...prevEnv };
    if (storeFile && fs.existsSync(storeFile)) fs.unlinkSync(storeFile);
  });

  it("gives every open order in a corridor its own exact amount", async () => {
    const amounts = new Set<string>();
    for (let i = 0; i < 25; i += 1) {
      const o = await createCryptoOrderRecord({ buyerEmail: `buyer${i}@example.com`, network: "base", tokenSymbol: "USDC" });
      expect(o.expectedAmountDisplay).toMatch(/^2\.50\d{1,4}$/);
      amounts.add(o.expectedAmountAtomic);
    }
    expect(amounts.size).toBe(25);
  });

  it("does not unlock an attacker's order when they paste another customer's hash, and the real payer can still claim it", async () => {
    const victim = await createCryptoOrderRecord({ buyerEmail: "victim@example.com", network: "base", tokenSymbol: "USDC" });
    const attacker = await createCryptoOrderRecord({ buyerEmail: "attacker@example.com", network: "base", tokenSymbol: "USDC" });
    const victimTx = `0x${"a1".repeat(32)}`;
    rpcAmount = BigInt(victim.expectedAmountAtomic);

    // The attacker races the victim and submits the victim's public on-chain hash first.
    const res = await submitTxHashForOrder({ uniqueReference: attacker.uniqueReference, txHash: victimTx });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.order.paymentStatus).not.toBe("verified");
    expect(res.order.verifiedAt ?? null).toBeNull();
    expect(res.order.transactionHash).toBeNull();
    expect(res.order.statusReason).not.toMatch(/owner review/i);
    expect(await grantsFor(attacker.uniqueReference)).toEqual([]);
    expect(await grantsFor(victim.uniqueReference)).toEqual([]);

    // The hash was not bound to the attacker's order, so the victim is not blocked.
    const mine = await submitTxHashForOrder({ uniqueReference: victim.uniqueReference, txHash: victimTx });
    expect(mine.ok && mine.order.paymentStatus).toBe("verified");
    expect(await grantsFor(victim.uniqueReference)).toContain("bundle");
    expect(await grantsFor(attacker.uniqueReference)).toEqual([]);
  });

  it("auto-unlocks the exact amount even while other orders are open, with no owner review", async () => {
    await createCryptoOrderRecord({ buyerEmail: "other@example.com", network: "base", tokenSymbol: "USDC" });
    const mine = await createCryptoOrderRecord({ buyerEmail: "mine@example.com", network: "base", tokenSymbol: "USDC" });
    rpcAmount = BigInt(mine.expectedAmountAtomic);
    const res = await submitTxHashForOrder({ uniqueReference: mine.uniqueReference, txHash: `0x${"b2".repeat(32)}` });
    expect(res.ok && res.order.paymentStatus).toBe("verified");
    expect(await grantsFor(mine.uniqueReference)).toContain("bundle");
  });

  it("accepts a slightly larger payment when no other open order could have sent it", async () => {
    const solo = await createCryptoOrderRecord({ buyerEmail: "solo@example.com", network: "base", tokenSymbol: "USDC" });
    rpcAmount = BigInt(2510000); // customer rounded up to 2.51
    const res = await submitTxHashForOrder({ uniqueReference: solo.uniqueReference, txHash: `0x${"b3".repeat(32)}` });
    expect(res.ok && res.order.paymentStatus).toBe("verified");
    expect(await grantsFor(solo.uniqueReference)).toContain("bundle");
  });

  it("does not unlock a rounded-up payment that another open order could have sent, and explains why", async () => {
    await createCryptoOrderRecord({ buyerEmail: "other@example.com", network: "base", tokenSymbol: "USDC" });
    const mine = await createCryptoOrderRecord({ buyerEmail: "mine@example.com", network: "base", tokenSymbol: "USDC" });
    rpcAmount = BigInt(2510000);
    const res = await submitTxHashForOrder({ uniqueReference: mine.uniqueReference, txHash: `0x${"b4".repeat(32)}` });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.order.paymentStatus).not.toBe("verified");
    expect(res.order.statusReason).toMatch(/exact amount/i);
    expect(res.order.statusReason).not.toMatch(/owner review/i);
    expect(await grantsFor(mine.uniqueReference)).toEqual([]);
  });

  it("only counts orders in the same network and token, so other corridors do not block auto-unlock", async () => {
    await updateCryptoTokenEnabled({ network: "base", tokenSymbol: "USDT", enabled: true, note: "Enable Base USDT for corridor test" });
    await createCryptoOrderRecord({ buyerEmail: "usdt@example.com", network: "base", tokenSymbol: "USDT" });
    const usdcOrder = await createCryptoOrderRecord({ buyerEmail: "usdc@example.com", network: "base", tokenSymbol: "USDC" });
    rpcAmount = BigInt(2510000);

    const res = await submitTxHashForOrder({ uniqueReference: usdcOrder.uniqueReference, txHash: `0x${"c3".repeat(32)}` });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.order.paymentStatus).toBe("verified");
  });

  it("blocks reusing a hash already credited to a verified order and leaves the original unlocked", async () => {
    const first = await createCryptoOrderRecord({ buyerEmail: "first@example.com", network: "base", tokenSymbol: "USDC" });
    rpcAmount = BigInt(first.expectedAmountAtomic);
    const txHash = `0x${"d4".repeat(32)}`;
    const ok = await submitTxHashForOrder({ uniqueReference: first.uniqueReference, txHash });
    expect(ok.ok && ok.order.paymentStatus).toBe("verified");

    const second = await createCryptoOrderRecord({ buyerEmail: "second@example.com", network: "base", tokenSymbol: "USDC" });
    // Same hash, different case: EVM hashes are case-insensitive and must still be caught.
    const replay = await submitTxHashForOrder({ uniqueReference: second.uniqueReference, txHash: txHash.toUpperCase().replace("0X", "0x") });
    expect(replay.ok).toBe(false);
    if (!replay.ok) expect(replay.status).toBe(409);
    expect(await grantsFor(second.uniqueReference)).toEqual([]);
    expect(await grantsFor(first.uniqueReference)).toContain("bundle");
  });

  it("background monitoring finds and unlocks a QR payment after the customer left, only once", async () => {
    await createCryptoOrderRecord({ buyerEmail: "other@example.com", network: "base", tokenSymbol: "USDC" });
    const left = await createCryptoOrderRecord({ buyerEmail: "left@example.com", network: "base", tokenSymbol: "USDC" });
    rpcAmount = BigInt(left.expectedAmountAtomic);

    const first = await reconcileOpenCryptoOrders();
    expect(first.verified).toBe(1);
    expect(await grantsFor(left.uniqueReference)).toContain("bundle");

    const second = await reconcileOpenCryptoOrders();
    expect(second.verified).toBe(0);
    const credited = (await listCryptoTransactions(10)).filter((t) => t.transactionHashOrSignature === `0x${"f6".repeat(32)}`);
    expect(credited).toHaveLength(1);
  });

  it("still lets the owner unlock an unmatched payment from Admin, with an audit note", async () => {
    await createCryptoOrderRecord({ buyerEmail: "other@example.com", network: "base", tokenSymbol: "USDC" });
    const held = await createCryptoOrderRecord({ buyerEmail: "held@example.com", network: "base", tokenSymbol: "USDC" });
    rpcAmount = BigInt(2510000);
    const txHash = `0x${"e5".repeat(32)}`;
    const res = await submitTxHashForOrder({ uniqueReference: held.uniqueReference, txHash });
    expect(res.ok && res.order.paymentStatus).toBe("manual_review");
    expect(await grantsFor(held.uniqueReference)).toEqual([]);

    const resolved = await resolveCryptoOrderManually({
      uniqueReference: held.uniqueReference,
      action: "approve_and_unlock",
      note: "Confirmed sender wallet with the customer by email",
      transactionHash: txHash,
    });
    expect(resolved.paymentStatus).toBe("verified");
    expect(await grantsFor(held.uniqueReference)).toContain("bundle");
  });
});

describe("Crypto payment ownership: Solana reference/memo requirement", () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const createdIso = new Date((nowSec - 60) * 1000).toISOString();
  const expiresIso = new Date((nowSec + 840) * 1000).toISOString();
  const usdc = getOfficialTokenSpec("solana", "USDC");
  const receiver = Keypair.generate().publicKey.toBase58();
  const receiverAta = Keypair.generate().publicKey.toBase58();
  const sender = Keypair.generate().publicKey.toBase58();
  const orderRefKey = Keypair.generate().publicKey.toBase58();
  const orderMemo = "jp-cry-ownertest001";

  /** A valid, finalized 2.50 USDC transfer to `receiver`, optionally carrying a reference key and/or memo. */
  function solTx(opts: { referenceKey?: string; memo?: string; amount?: bigint }) {
    const amount = opts.amount ?? BigInt(2500137);
    const balance = (amount: string) => ({
      accountIndex: 1,
      mint: usdc.contractOrMint,
      owner: receiver,
      programId: SOLANA_TOKEN_PROGRAM_ID,
      uiTokenAmount: { amount, decimals: 6 },
    });
    const instructions: Array<Record<string, unknown>> = [
      {
        program: "spl-token",
        programId: SOLANA_TOKEN_PROGRAM_ID,
        parsed: {
          type: "transferChecked",
          info: { mint: usdc.contractOrMint, authority: sender, destination: receiverAta, tokenAmount: { amount: amount.toString(), decimals: 6 } },
        },
      },
    ];
    if (opts.memo) instructions.push({ program: "spl-memo", programId: SOLANA_MEMO_PROGRAM_ID, parsed: opts.memo });
    return {
      slot: 300_000_000,
      blockTime: nowSec,
      meta: { err: null, preTokenBalances: [balance("1000000")], postTokenBalances: [balance((BigInt(1000000) + amount).toString())] },
      transaction: {
        message: {
          accountKeys: [sender, receiverAta, ...(opts.referenceKey ? [opts.referenceKey] : [])],
          instructions,
        },
      },
    };
  }

  function evaluate(tx: ReturnType<typeof solTx>, expect_: { ref?: string | null; memo?: string | null }) {
    return evaluateSolanaTransaction({
      tx,
      confirmationStatus: "finalized",
      expectedMint: usdc.contractOrMint,
      expectedRecipientWallet: receiver,
      expectedAmountAtomic: "2500137",
      decimals: 6,
      expectedReferencePubkey: expect_.ref ?? null,
      expectedMemoReference: expect_.memo ?? null,
      quoteCreatedAtIso: createdIso,
      quoteExpiresAtIso: expiresIso,
    } as Parameters<typeof evaluateSolanaTransaction>[0]);
  }

  it("does not verify a pasted signature from someone else's payment (other reference, other amount)", () => {
    const otherCustomersTx = solTx({ referenceKey: Keypair.generate().publicKey.toBase58(), memo: "jp-cry-someoneelse01", amount: BigInt(2500842) });
    const res = evaluate(otherCustomersTx, { ref: orderRefKey, memo: orderMemo });
    expect(res.status).toBe("manual_review");
    expect((res as { referenceMatched?: boolean }).referenceMatched).toBe(false);
    expect((res as { metadata?: unknown }).metadata).toMatchObject({ ownershipUnproven: true });
  });

  it("does not verify a transfer with no reference or memo that is not this order's exact amount", () => {
    const res = evaluate(solTx({ amount: BigInt(2510000) }), { ref: orderRefKey, memo: orderMemo });
    expect(res.status).toBe("manual_review");
    expect((res as { reason?: string }).reason).not.toMatch(/owner review/i);
  });

  it("verifies a manual transfer with no reference when it pays this order's exact unique amount", () => {
    const res = evaluate(solTx({}), { ref: orderRefKey, memo: orderMemo });
    expect(res.status).toBe("verified");
    expect((res as { referenceMatched?: boolean }).referenceMatched).toBe(false);
  });

  it("verifies when the transaction carries this order's reference key", () => {
    const res = evaluate(solTx({ referenceKey: orderRefKey }), { ref: orderRefKey, memo: orderMemo });
    expect(res.status).toBe("verified");
    expect((res as { referenceMatched?: boolean }).referenceMatched).toBe(true);
  });

  it("verifies when the transaction carries this order's memo", () => {
    const res = evaluate(solTx({ memo: orderMemo }), { ref: orderRefKey, memo: orderMemo });
    expect(res.status).toBe("verified");
  });

  it("does not hold orders that expected neither a reference key nor a memo", () => {
    const res = evaluate(solTx({}), { ref: null, memo: null });
    expect(res.status).toBe("verified");
  });
});
