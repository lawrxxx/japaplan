"use client";

import { Transaction } from "@solana/web3.js";
import { CRYPTO_NETWORKS, type CryptoNetworkId } from "@/data/crypto-registry";

interface Eip1193Provider {
  isPhantom?: boolean;
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, cb: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, cb: (...args: unknown[]) => void) => void;
}

interface PhantomSolanaProvider {
  isPhantom?: boolean;
  publicKey?: { toBase58(): string } | null;
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey: { toBase58(): string } }>;
  disconnect: () => Promise<void>;
  signAndSendTransaction: (
    tx: Transaction,
  ) => Promise<{ signature: string } | string>;
}

declare global {
  interface Window {
    phantom?: {
      solana?: PhantomSolanaProvider;
      ethereum?: Eip1193Provider;
    };
    ethereum?: Eip1193Provider;
    solana?: PhantomSolanaProvider;
  }
}

const ADD_CHAIN_PARAMS: Record<Exclude<CryptoNetworkId, "solana">, {
  chainId: string;
  chainName: string;
  nativeCurrency: { name: string; symbol: string; decimals: number };
  rpcUrls: string[];
  blockExplorerUrls: string[];
}> = {
  ethereum: {
    chainId: "0x1",
    chainName: "Ethereum Mainnet",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: ["https://ethereum-rpc.publicnode.com"],
    blockExplorerUrls: ["https://etherscan.io"],
  },
  base: {
    chainId: "0x2105",
    chainName: "Base",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: ["https://mainnet.base.org"],
    blockExplorerUrls: ["https://basescan.org"],
  },
  bnb: {
    chainId: "0x38",
    chainName: "BNB Smart Chain",
    nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
    rpcUrls: ["https://bsc-dataseed.bnbchain.org"],
    blockExplorerUrls: ["https://bscscan.com"],
  },
};

export function detectWalletSupport(network: CryptoNetworkId): {
  detected: boolean;
  walletLabel: string;
} {
  if (typeof window === "undefined") {
    return { detected: false, walletLabel: "Phantom" };
  }
  if (network === "solana") {
    const provider = window.phantom?.solana ?? (window.solana?.isPhantom ? window.solana : undefined);
    return { detected: Boolean(provider), walletLabel: "Phantom (Solana)" };
  }
  if (window.phantom?.ethereum) {
    return { detected: true, walletLabel: "Phantom (EVM)" };
  }
  if (window.ethereum) {
    return { detected: true, walletLabel: "Browser EVM Wallet" };
  }
  return { detected: false, walletLabel: "Phantom or EVM Wallet" };
}

/**
 * Encodes standard ERC-20 / BEP-20 `transfer(address to, uint256 value)` calldata
 * using BigInt (zero floating-point arithmetic).
 */
export function encodeErc20TransferData(recipientAddress: string, amountAtomic: string): string {
  const cleanAddr = recipientAddress.trim().toLowerCase().replace(/^0x/, "");
  if (!/^[0-9a-f]{40}$/.test(cleanAddr)) {
    throw new Error("Invalid EVM recipient address.");
  }
  const valueHex = BigInt(amountAtomic).toString(16);
  if (valueHex.length > 64) {
    throw new Error("Token amount exceeds uint256 range.");
  }
  return `0xa9059cbb${cleanAddr.padStart(64, "0")}${valueHex.padStart(64, "0")}`;
}

export async function sendEvmTokenPayment(params: {
  network: Exclude<CryptoNetworkId, "solana">;
  tokenContract: string;
  recipientAddress: string;
  amountAtomic: string;
}): Promise<{ txHash: string; payerAddress: string }> {
  const provider = window.phantom?.ethereum ?? window.ethereum;
  if (!provider) {
    throw new Error("No Phantom or EVM wallet was detected in this browser. Use the QR code or manual transfer below.");
  }

  const netSpec = CRYPTO_NETWORKS[params.network];
  const targetChainHex = netSpec.evmChainIdHex!;

  const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
  const from = accounts?.[0];
  if (!from) {
    throw new Error("Wallet connection was cancelled. Connect your wallet or use the QR code below.");
  }

  // Ensure the wallet is switched to the exact approved mainnet chain ID before sending.
  const currentChainHex = String(await provider.request({ method: "eth_chainId" })).toLowerCase();
  if (currentChainHex !== targetChainHex.toLowerCase()) {
    try {
      await provider.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: targetChainHex }],
      });
    } catch (switchErr) {
      const code = (switchErr as { code?: number })?.code;
      if (code === 4902) {
        try {
          await provider.request({
            method: "wallet_addEthereumChain",
            params: [ADD_CHAIN_PARAMS[params.network]],
          });
        } catch {
          throw new Error(
            params.network === "bnb"
              ? "Please turn on BNB Chain in Phantom (Settings -> Active Networks), or send manually using the QR code below."
              : `Could not add ${netSpec.name} to your wallet. Switch to ${netSpec.name} manually or use the QR code below.`,
          );
        }
      } else if (code === 4001) {
        throw new Error(`Please switch your wallet to ${netSpec.name} (Chain ID ${netSpec.evmChainId}) to continue.`);
      } else {
        throw new Error(
          params.network === "bnb"
            ? "Your wallet could not switch to BNB Chain. Turn on BNB Chain in Phantom Settings -> Active Networks, or use the QR code below."
            : `Could not switch your wallet to ${netSpec.name}. Switch networks in your wallet or use the QR code below.`,
        );
      }
    }
  }

  const data = encodeErc20TransferData(params.recipientAddress, params.amountAtomic);
  const txHash = (await provider.request({
    method: "eth_sendTransaction",
    params: [
      {
        from,
        to: params.tokenContract,
        value: "0x0",
        data,
      },
    ],
  })) as string;

  if (!txHash || !/^0x[0-9a-fA-F]{64}$/.test(txHash)) {
    throw new Error("Your wallet did not return a valid transaction hash.");
  }

  return { txHash, payerAddress: from };
}

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = window.atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function sendSolanaTokenPayment(params: {
  uniqueReference: string;
}): Promise<{ signature: string; payerAddress: string }> {
  const provider = window.phantom?.solana ?? (window.solana?.isPhantom ? window.solana : undefined);
  if (!provider) {
    throw new Error("Phantom Solana wallet was not detected in this browser. Scan the Solana Pay QR code or transfer manually below.");
  }

  const connected = await provider.connect();
  const payerAddress = connected?.publicKey?.toBase58?.() || provider.publicKey?.toBase58?.();
  if (!payerAddress) {
    throw new Error("Could not read your Solana wallet address from Phantom.");
  }

  const res = await fetch(`/api/payments/crypto/orders/${encodeURIComponent(params.uniqueReference)}/solana-tx`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ payerAddress }),
  });
  const body = (await res.json()) as { transactionBase64?: string; error?: string };
  if (!res.ok || !body.transactionBase64) {
    throw new Error(body.error || "Could not prepare the Solana transfer transaction.");
  }

  const tx = Transaction.from(base64ToUint8Array(body.transactionBase64));
  const sent = await provider.signAndSendTransaction(tx);
  const signature = typeof sent === "string" ? sent : sent?.signature;
  if (!signature) {
    throw new Error("Phantom did not return a transaction signature.");
  }

  return { signature, payerAddress };
}
