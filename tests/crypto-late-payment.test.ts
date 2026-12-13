/**
 * Crypto incident 1: a customer paid an expired quote, then pasted the hash into a fresh quote with a
 * different unique amount, and verification failed. These tests cover the fixes: crediting the
 * customer's own matching quote, releasing hashes that are never found, ignoring abandoned quotes when
 * deciding ownership, and scanning the late-payment window newest-first.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getOfficialTokenSpec } from "@/data/crypto-registry";
import { ERC20_TRANSFER_TOPIC } from "@/lib/server/crypto-evm";
import {
  createCryptoOrderRecord,
  getCryptoOrderByReference,
  resetCryptoMemoryStoreForTests,
  updateCryptoGlobalEnabled,
  updateCryptoNetworkConfig,
} from "@/lib/server/crypto-store";
import { submitTxHashForOrder, verifyCryptoOrderByReference } from "@/lib/server/crypto-verifier";
import { clearVerificationCacheForTests, entitlementsFor } from "@/lib/server/entitlements";

const RECEIVER = "0x1111111111111111111111111111111111111111";
const PAYER = "0x2222222222222222222222222222222222222222";
const padTopic = (a: string) => `0x${a.toLowerCase().replace(/^0x/, "").padStart(64, "0")}`;
const uint256 = (v: bigint) => `0x${v.toString(16).padStart(64, "0")}`;

let rpcAmount = BigInt(2500000);
let receiptFound = true;
let blockSec = 0;
const getLogsCalls: Array<{ fromBlock: string; toBlock: string }> = [];

function mockRpc() {
  const usdc = getOfficialTokenSpec("base", "USDC");
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as { method: string; params?: unknown[] };
    const reply = (result: unknown) => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }));
    const log = {
      address: usdc.contractOrMint,
      topics: [ERC20_TRANSFER_TOPIC, padTopic(PAYER), padTopic(RECEIVER)],
      data: uint256(rpcAmount),
    };
    switch (body.method) {
      case "eth_chainId":
        return reply("0x2105");
      case "eth_getTransactionReceipt":
        if (!receiptFound) return reply(null);
        return reply({
          transactionHash: String(body.params?.[0] ?? ""),
          blockNumber: "0x1000",
          status: "0x1",
          from: PAYER,
          to: usdc.contractOrMint,
          logs: [log],
        });
      case "eth_blockNumber":
        return reply("0x1020");
      case "eth_getBlockByNumber":
        return reply({ number: "0x1000", timestamp: `0x${blockSec.toString(16)}` });
      case "eth_getLogs": {
        const p = (body.params?.[0] ?? {}) as { fromBlock: string; toBlock: string };
        getLogsCalls.push({ fromBlock: p.fromBlock, toBlock: p.toBlock });
        return reply([]);
      }
      default:
        return reply(null);
    }
  });
}

const minutes = (n: number) => n * 60_000;

describe("Crypto late payments and pasted hashes", () => {
  const prevEnv = { ...process.env };
  let storeFile = "";
  let t0 = 0;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    t0 = Date.now();
    blockSec = Math.floor(t0 / 1000);
    rpcAmount = BigInt(2500000);
    receiptFound = true;
    getLogsCalls.length = 0;
    clearVerificationCacheForTests();
    resetCryptoMemoryStoreForTests();
    storeFile = path.join(os.tmpdir(), `japaplan-late-${Date.now()}-${Math.random().toString(16).slice(2)}.json`);
    process.env.JAPAPLAN_STORE_FILE = storeFile;
    for (const k of ["DATABASE_URL", "NEON_DATABASE_URL", "POSTGRES_URL", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]) {
      delete process.env[k];
    }
    await updateCryptoNetworkConfig({ network: "base", receivingAddress: RECEIVER, enabled: true });
    await updateCryptoGlobalEnabled(true, "Late payment test activation");
    mockRpc();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    process.env = { ...prevEnv };
    if (storeFile && fs.existsSync(storeFile)) fs.unlinkSync(storeFile);
  });

  it("credits the customer's earlier quote when they paste its payment into a fresh quote", async () => {
    const first = await createCryptoOrderRecord({ buyerEmail: "late@example.com", network: "base", tokenSymbol: "USDC" });
    rpcAmount = BigInt(first.expectedAmountAtomic); // paid the first quote's exact amount
    vi.setSystemTime(t0 + minutes(20)); // first quote has expired
    const fresh = await createCryptoOrderRecord({ buyerEmail: "Late@Example.com", network: "base", tokenSymbol: "USDC" });
    expect(fresh.expectedAmountAtomic).not.toBe(first.expectedAmountAtomic);

    const res = await submitTxHashForOrder({ uniqueReference: fresh.uniqueReference, txHash: `0x${"ab".repeat(32)}` });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.order.uniqueReference).toBe(first.uniqueReference);
    expect(res.order.paymentStatus).toBe("verified");

    const freshAfter = await getCryptoOrderByReference(fresh.uniqueReference);
    expect(freshAfter?.paymentStatus).not.toBe("verified");
    expect(freshAfter?.transactionHash ?? null).toBeNull();
    expect(freshAfter?.statusReason).toMatch(first.uniqueReference);
    expect((await entitlementsFor([first.uniqueReference])).grants).toContain("bundle");
  });

  it("never credits another customer's quote with the same amount", async () => {
    const victim = await createCryptoOrderRecord({ buyerEmail: "victim@example.com", network: "base", tokenSymbol: "USDC" });
    rpcAmount = BigInt(victim.expectedAmountAtomic);
    const attacker = await createCryptoOrderRecord({ buyerEmail: "attacker@example.com", network: "base", tokenSymbol: "USDC" });

    const res = await submitTxHashForOrder({ uniqueReference: attacker.uniqueReference, txHash: `0x${"cd".repeat(32)}` });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.order.uniqueReference).toBe(attacker.uniqueReference);
    expect(res.order.paymentStatus).not.toBe("verified");
    expect((await getCryptoOrderByReference(victim.uniqueReference))?.paymentStatus).toBe("awaiting_payment");
    expect((await entitlementsFor([victim.uniqueReference])).grants).toEqual([]);
  });

  it("releases a hash that is never found on the chosen network, with a clear reason", async () => {
    receiptFound = false;
    const order = await createCryptoOrderRecord({ buyerEmail: "wrongnet@example.com", network: "base", tokenSymbol: "USDC" });
    const txHash = `0x${"ef".repeat(32)}`;
    const res = await submitTxHashForOrder({ uniqueReference: order.uniqueReference, txHash });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.order.paymentStatus).toBe("detecting");

    vi.setSystemTime(t0 + minutes(15) + minutes(11));
    const later = await verifyCryptoOrderByReference(order.uniqueReference);
    expect(later.order.paymentStatus).toBe("expired");
    expect(later.order.transactionHash).toBeNull();
    expect(later.order.statusReason).toMatch(/could not find this transaction on Base/i);

    // The released hash can be used again once it is found.
    receiptFound = true;
    rpcAmount = BigInt(order.expectedAmountAtomic);
    blockSec = Math.floor((t0 + minutes(5)) / 1000);
    const retry = await submitTxHashForOrder({ uniqueReference: order.uniqueReference, txHash });
    expect(retry.ok).toBe(true);
    if (retry.ok) expect(retry.order.paymentStatus).toBe("verified");
  });

  it("ignores abandoned quotes when deciding who owns a slight overpayment", async () => {
    const abandoned = await createCryptoOrderRecord({ buyerEmail: "gone@example.com", network: "base", tokenSymbol: "USDC" });
    vi.setSystemTime(t0 + minutes(20));
    blockSec = Math.floor((t0 + minutes(21)) / 1000);
    const order = await createCryptoOrderRecord({ buyerEmail: "payer@example.com", network: "base", tokenSymbol: "USDC" });
    expect((await getCryptoOrderByReference(abandoned.uniqueReference))?.paymentStatus).toBe("awaiting_payment");
    // Overpay by more than both amounts so the stale quote would previously have looked like a candidate.
    const max = [abandoned, order].map((o) => BigInt(o.expectedAmountAtomic)).reduce((a, b) => (a > b ? a : b));
    rpcAmount = max + BigInt(5);
    vi.setSystemTime(t0 + minutes(22));

    const res = await submitTxHashForOrder({ uniqueReference: order.uniqueReference, txHash: `0x${"12".repeat(32)}` });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.order.uniqueReference).toBe(order.uniqueReference);
    expect(["verified", "overpaid"]).toContain(res.order.paymentStatus);
    expect(res.order.transactionHash).toBe(`0x${"12".repeat(32)}`);
  });

  it("keeps scanning past the quote window during the one-day grace period", async () => {
    const order = await createCryptoOrderRecord({ buyerEmail: "scan@example.com", network: "base", tokenSymbol: "USDC" });
    vi.setSystemTime(t0 + minutes(120));
    getLogsCalls.length = 0;
    await verifyCryptoOrderByReference(order.uniqueReference);
    // Two scans: the quote window and the late window.
    expect(getLogsCalls.length).toBeGreaterThanOrEqual(2);
  });
});
