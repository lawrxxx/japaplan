/**
 * Official mainnet-only crypto payment network & stablecoin registry for JapaPlan.
 *
 * Approved scope (strictly 4 mainnet networks, 8 token combinations, fixed $2.50 price):
 *  - Ethereum Mainnet (chainId 1): USDC, USDT
 *  - Solana Mainnet-Beta (cluster mainnet-beta): USDC, USDT
 *  - Base Mainnet (chainId 8453): USDC, USDT
 *  - BNB Smart Chain Mainnet (chainId 56): USDC, USDT
 *
 * Security rules:
 *  - Never identify a token by symbol alone; always match exact contract address or SPL mint.
 *  - All token arithmetic uses BigInt atomic units (never JS floats).
 *  - Bridged deployments (Base USDT, BNB Chain USDC, BNB Chain USDT) are explicitly flagged
 *    and disabled by default until the owner explicitly approves and enables them in Admin.
 */

export type CryptoNetworkId = "ethereum" | "solana" | "base" | "bnb";
export type CryptoTokenSymbol = "USDC" | "USDT";
export type CryptoTokenStandard = "ERC-20" | "SPL" | "BEP-20";
export type CryptoIssuerStatus = "native_issuer_verified" | "bridged_requires_owner_approval";

export type CryptoPaymentStatus =
  | "created"
  | "awaiting_payment"
  | "detecting"
  | "confirming"
  | "verified"
  | "expired"
  | "underpaid"
  | "overpaid"
  | "failed"
  | "manual_review"
  | "refunded";

export const CRYPTO_PRICE_CENTS = BigInt(250); // Fixed $2.50 across all 8 combinations
export const CRYPTO_PRICE_DISPLAY = "2.50";
export const CRYPTO_QUOTE_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const SOLANA_TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const SOLANA_ASSOCIATED_TOKEN_PROGRAM_ID = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
export const SOLANA_MEMO_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

export const CRYPTO_NETWORK_IDS: readonly CryptoNetworkId[] = ["solana", "base", "bnb", "ethereum"] as const;
export const CRYPTO_TOKEN_SYMBOLS: readonly CryptoTokenSymbol[] = ["USDC", "USDT"] as const;

export interface CryptoNetworkSpec {
  id: CryptoNetworkId;
  name: string;
  shortName: string;
  kind: "evm" | "solana";
  chainIdOrCluster: string;
  evmChainId?: number;
  evmChainIdHex?: string;
  nativeGasSymbol: string;
  defaultConfirmationThreshold: number;
  rpcEnvVar: string;
  defaultPublicRpcs: string[];
  explorerName: string;
  explorerTxBaseUrl: string;
  explorerAddressBaseUrl: string;
  phantomWalletNote: string;
  feeHint: string;
}

export const CRYPTO_NETWORKS: Record<CryptoNetworkId, CryptoNetworkSpec> = {
  solana: {
    id: "solana",
    name: "Solana",
    shortName: "Solana",
    kind: "solana",
    chainIdOrCluster: "mainnet-beta",
    nativeGasSymbol: "SOL",
    defaultConfirmationThreshold: 1,
    rpcEnvVar: "CRYPTO_RPC_SOLANA_URLS",
    defaultPublicRpcs: ["https://api.mainnet-beta.solana.com"],
    explorerName: "Solscan",
    explorerTxBaseUrl: "https://solscan.io/tx/",
    explorerAddressBaseUrl: "https://solscan.io/account/",
    phantomWalletNote: "Connect Phantom directly on desktop or inside the Phantom mobile browser, or scan the Solana Pay QR code.",
    feeHint: "Fast finality and low network fees (paid in SOL).",
  },
  base: {
    id: "base",
    name: "Base",
    shortName: "Base",
    kind: "evm",
    chainIdOrCluster: "8453",
    evmChainId: 8453,
    evmChainIdHex: "0x2105",
    nativeGasSymbol: "ETH",
    defaultConfirmationThreshold: 10,
    rpcEnvVar: "CRYPTO_RPC_BASE_URLS",
    defaultPublicRpcs: ["https://mainnet.base.org", "https://base.llamarpc.com"],
    explorerName: "BaseScan",
    explorerTxBaseUrl: "https://basescan.org/tx/",
    explorerAddressBaseUrl: "https://basescan.org/address/",
    phantomWalletNote: "Supported directly in Phantom EVM, MetaMask, and Coinbase Wallet on Base Mainnet (Chain ID 8453).",
    feeHint: "Low L2 network fees (paid in ETH on Base).",
  },
  bnb: {
    id: "bnb",
    name: "BNB Chain",
    shortName: "BNB Chain",
    kind: "evm",
    chainIdOrCluster: "56",
    evmChainId: 56,
    evmChainIdHex: "0x38",
    nativeGasSymbol: "BNB",
    defaultConfirmationThreshold: 15,
    rpcEnvVar: "CRYPTO_RPC_BNB_URLS",
    defaultPublicRpcs: ["https://bsc-dataseed.bnbchain.org", "https://bsc-dataseed1.defibit.io"],
    explorerName: "BscScan",
    explorerTxBaseUrl: "https://bscscan.com/tx/",
    explorerAddressBaseUrl: "https://bscscan.com/address/",
    phantomWalletNote: "Supported in Phantom (turn on BNB Chain in Settings > Active Networks) and MetaMask, or transfer manually via QR.",
    feeHint: "Low network fees (paid in BNB on BNB Smart Chain).",
  },
  ethereum: {
    id: "ethereum",
    name: "Ethereum",
    shortName: "Ethereum",
    kind: "evm",
    chainIdOrCluster: "1",
    evmChainId: 1,
    evmChainIdHex: "0x1",
    nativeGasSymbol: "ETH",
    defaultConfirmationThreshold: 12,
    rpcEnvVar: "CRYPTO_RPC_ETHEREUM_URLS",
    defaultPublicRpcs: ["https://ethereum-rpc.publicnode.com", "https://eth.llamarpc.com"],
    explorerName: "Etherscan",
    explorerTxBaseUrl: "https://etherscan.io/tx/",
    explorerAddressBaseUrl: "https://etherscan.io/address/",
    phantomWalletNote: "Supported directly in Phantom EVM and MetaMask on Ethereum Mainnet (Chain ID 1).",
    feeHint: "Standard Ethereum L1 gas fees apply (paid in ETH).",
  },
};

export interface CryptoTokenSpec {
  network: CryptoNetworkId;
  symbol: CryptoTokenSymbol;
  contractOrMint: string;
  decimals: 6 | 18;
  standard: CryptoTokenStandard;
  issuerStatus: CryptoIssuerStatus;
  isBridged: boolean;
  defaultEnabled: boolean;
  label: string;
  verificationSource: string;
  verificationNote: string;
}

export const OFFICIAL_CRYPTO_TOKENS: readonly CryptoTokenSpec[] = [
  {
    network: "ethereum",
    symbol: "USDC",
    contractOrMint: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
    decimals: 6,
    standard: "ERC-20",
    issuerStatus: "native_issuer_verified",
    isBridged: false,
    defaultEnabled: true,
    label: "USDC (Circle Native, ERC-20)",
    verificationSource: "https://developers.circle.com/stablecoins/usdc-contract-addresses",
    verificationNote: "Official Circle native USDC on Ethereum Mainnet (6 decimals).",
  },
  {
    network: "ethereum",
    symbol: "USDT",
    contractOrMint: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
    decimals: 6,
    standard: "ERC-20",
    issuerStatus: "native_issuer_verified",
    isBridged: false,
    defaultEnabled: true,
    label: "USDT (Tether Native, ERC-20)",
    verificationSource: "https://tether.to/en/supported-protocols/",
    verificationNote: "Official Tether native USDT on Ethereum Mainnet (6 decimals; non-boolean transfer() handled safely via Transfer event logs).",
  },
  {
    network: "solana",
    symbol: "USDC",
    contractOrMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    decimals: 6,
    standard: "SPL",
    issuerStatus: "native_issuer_verified",
    isBridged: false,
    defaultEnabled: true,
    label: "USDC (Circle Native, SPL)",
    verificationSource: "https://developers.circle.com/stablecoins/usdc-contract-addresses",
    verificationNote: "Official Circle native USDC SPL mint on Solana Mainnet-Beta (6 decimals).",
  },
  {
    network: "solana",
    symbol: "USDT",
    contractOrMint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
    decimals: 6,
    standard: "SPL",
    issuerStatus: "native_issuer_verified",
    isBridged: false,
    defaultEnabled: true,
    label: "USDT (Tether Native, SPL)",
    verificationSource: "https://tether.to/en/supported-protocols/",
    verificationNote: "Official Tether native USDT SPL mint on Solana Mainnet-Beta (6 decimals).",
  },
  {
    network: "base",
    symbol: "USDC",
    contractOrMint: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    decimals: 6,
    standard: "ERC-20",
    issuerStatus: "native_issuer_verified",
    isBridged: false,
    defaultEnabled: true,
    label: "USDC (Circle Native, Base ERC-20)",
    verificationSource: "https://docs.base.org/base-chain/network-information/ecosystem-bridges",
    verificationNote: "Official Circle native USDC on Base Mainnet (6 decimals; never USDbC).",
  },
  {
    network: "base",
    symbol: "USDT",
    contractOrMint: "0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2",
    decimals: 6,
    standard: "ERC-20",
    issuerStatus: "bridged_requires_owner_approval",
    isBridged: true,
    defaultEnabled: false,
    label: "USDT (Canonical Bridged on Base, ERC-20)",
    verificationSource: "https://basescan.org/token/0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2",
    verificationNote: "Tether does not natively issue USDT on Base. This is the canonical Base L2 bridged USDT (6 decimals) and stays disabled until explicitly approved by the owner.",
  },
  {
    network: "bnb",
    symbol: "USDC",
    contractOrMint: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d",
    decimals: 18,
    standard: "BEP-20",
    issuerStatus: "bridged_requires_owner_approval",
    isBridged: true,
    defaultEnabled: false,
    label: "USDC (Binance-Peg USD Coin, BEP-20)",
    verificationSource: "https://bscscan.com/token/0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d",
    verificationNote: "Circle does not natively issue USDC on BNB Chain. This is Binance-Peg USD Coin (18 decimals) and stays disabled until explicitly approved by the owner.",
  },
  {
    network: "bnb",
    symbol: "USDT",
    contractOrMint: "0x55d398326f99059fF775485246999027B3197955",
    decimals: 18,
    standard: "BEP-20",
    issuerStatus: "bridged_requires_owner_approval",
    isBridged: true,
    defaultEnabled: false,
    label: "USDT (Binance-Peg BSC-USD, BEP-20)",
    verificationSource: "https://bscscan.com/address/0x55d398326f99059fF775485246999027B3197955",
    verificationNote: "Binance-Peg BSC-USD on BNB Smart Chain (18 decimals). Tether's supported-protocols page lists only XAUT on BSC, so this bridged USDT stays disabled until explicitly approved by the owner.",
  },
] as const;

export function isCryptoNetworkId(v: unknown): v is CryptoNetworkId {
  return v === "ethereum" || v === "solana" || v === "base" || v === "bnb";
}

export function isCryptoTokenSymbol(v: unknown): v is CryptoTokenSymbol {
  return v === "USDC" || v === "USDT";
}

export function getOfficialTokenSpec(network: CryptoNetworkId, symbol: CryptoTokenSymbol): CryptoTokenSpec {
  const found = OFFICIAL_CRYPTO_TOKENS.find((t) => t.network === network && t.symbol === symbol);
  if (!found) {
    throw new Error(`Unsupported token combination: ${network}/${symbol}`);
  }
  return found;
}

/**
 * Computes exact atomic integer units for fixed $2.50 using BigInt (never JS floats).
 *  - 6 decimals  -> 2500000n ("2500000")
 *  - 18 decimals -> 2500000000000000000n ("2500000000000000000")
 */
export function fixedCryptoAmountAtomic(decimals: number): bigint {
  if (!Number.isInteger(decimals) || decimals < 2 || decimals > 18) {
    throw new Error(`Unsupported token decimals: ${decimals}`);
  }
  return CRYPTO_PRICE_CENTS * BigInt(10) ** BigInt(decimals - 2);
}

/** Largest per-order amount tag, in millionths of a dollar (so the most added is $0.009999). */
export const CRYPTO_AMOUNT_TAG_MAX = 9999;

/**
 * Per-order unique amount: $2.50 plus a tag of 0.000001 to 0.009999 (e.g. tag 137 -> 2.500137).
 * EVM transfers carry no order reference, so this exact amount is what proves which order a
 * payment belongs to without anyone having to review it.
 */
export function uniqueCryptoAmountAtomic(decimals: number, tag: number): bigint {
  if (!Number.isInteger(tag) || tag < 1 || tag > CRYPTO_AMOUNT_TAG_MAX) {
    throw new Error(`Invalid crypto amount tag: ${tag}`);
  }
  if (decimals < 6) throw new Error(`Unsupported token decimals: ${decimals}`);
  return fixedCryptoAmountAtomic(decimals) + BigInt(tag) * BigInt(10) ** BigInt(decimals - 6);
}

/** Formats an exact integer atomic token amount as a human-readable decimal string using BigInt. */
export function formatAtomicAmount(atomic: string | bigint, decimals: number): string {
  const value = typeof atomic === "bigint" ? atomic : BigInt(atomic);
  const negative = value < BigInt(0);
  const abs = negative ? -value : value;
  const scale = BigInt(10) ** BigInt(decimals);
  const whole = abs / scale;
  const frac = abs % scale;
  const fracPadded = frac.toString().padStart(decimals, "0");
  const trimmed = fracPadded.replace(/0+$/, "");
  const displayFrac = trimmed.length < 2 ? fracPadded.slice(0, 2) : trimmed.slice(0, 6);
  return `${negative ? "-" : ""}${whole.toString()}.${displayFrac}`;
}

export function explorerTxUrl(network: CryptoNetworkId, txHash: string): string {
  return `${CRYPTO_NETWORKS[network].explorerTxBaseUrl}${encodeURIComponent(txHash.trim())}`;
}

export function explorerAddressUrl(network: CryptoNetworkId, address: string): string {
  return `${CRYPTO_NETWORKS[network].explorerAddressBaseUrl}${encodeURIComponent(address.trim())}`;
}

const EVM_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const EVM_TX_HASH_RE = /^0x[0-9a-fA-F]{64}$/;
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]+$/;
const CRYPTO_REF_RE = /^jp-cry-[a-z0-9]{10,48}$/;

export function isCryptoReference(ref: unknown): ref is string {
  return typeof ref === "string" && CRYPTO_REF_RE.test(ref.trim());
}

/** Validates an EVM 20-byte hex address (rejects zero address). */
export function isValidEvmAddress(addr: unknown): addr is string {
  if (typeof addr !== "string") return false;
  const s = addr.trim();
  if (!EVM_ADDRESS_RE.test(s)) return false;
  return s.toLowerCase() !== "0x0000000000000000000000000000000000000000";
}

/** Validates a Solana Base58 public key (32 bytes decoded, 32-44 base58 chars). */
export function isValidSolanaAddress(addr: unknown): addr is string {
  if (typeof addr !== "string") return false;
  const s = addr.trim();
  if (s.length < 32 || s.length > 44 || !BASE58_RE.test(s)) return false;
  const bytes = decodeBase58(s);
  return bytes !== null && bytes.length === 32;
}

export function isValidReceivingAddress(network: CryptoNetworkId, addr: unknown): addr is string {
  return network === "solana" ? isValidSolanaAddress(addr) : isValidEvmAddress(addr);
}

/** Validates an EVM tx hash (0x + 64 hex) or Solana tx signature (64-byte base58, 86-90 chars). */
export function isValidTxHashForNetwork(network: CryptoNetworkId, hash: unknown): hash is string {
  if (typeof hash !== "string") return false;
  const s = hash.trim();
  if (network === "solana") {
    if (s.length < 80 || s.length > 96 || !BASE58_RE.test(s)) return false;
    const bytes = decodeBase58(s);
    return bytes !== null && bytes.length === 64;
  }
  return EVM_TX_HASH_RE.test(s);
}

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const BASE58_MAP: Record<string, number> = Object.fromEntries(
  BASE58_ALPHABET.split("").map((ch, idx) => [ch, idx]),
);

/** Pure JS Base58 decoder (safe on both browser and Node.js without extra deps). */
export function decodeBase58(input: string): Uint8Array | null {
  if (!input || !BASE58_RE.test(input)) return null;
  const bytes = [0];
  for (let i = 0; i < input.length; i++) {
    const val = BASE58_MAP[input[i]];
    if (val === undefined) return null;
    let carry = val;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  let leadingZeros = 0;
  for (let i = 0; i < input.length && input[i] === "1"; i++) leadingZeros++;
  const out = new Uint8Array(leadingZeros + bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[leadingZeros + i] = bytes[bytes.length - 1 - i];
  }
  // Remove artificial initial zero if input had non-'1' digits and bytes ended with 0
  if (bytes.length === 1 && bytes[0] === 0 && leadingZeros > 0) {
    return new Uint8Array(leadingZeros);
  }
  return out;
}

/** Builds a Solana Pay or EIP-681 QR payment URI for manual/mobile wallet scanning. */
export function buildPaymentQrUri(params: {
  network: CryptoNetworkId;
  receivingAddress: string;
  tokenContractOrMint: string;
  amountAtomic: string;
  amountDisplay: string;
  uniqueReference: string;
  solanaReferencePubkey?: string | null;
}): string {
  if (params.network === "solana") {
    const qs = new URLSearchParams({
      amount: params.amountDisplay,
      "spl-token": params.tokenContractOrMint,
      label: "JapaPlan",
      message: `Full Migration Report (${params.uniqueReference})`,
      memo: params.uniqueReference,
    });
    if (params.solanaReferencePubkey) {
      qs.set("reference", params.solanaReferencePubkey);
    }
    return `solana:${params.receivingAddress}?${qs.toString()}`;
  }
  const chainId = CRYPTO_NETWORKS[params.network].evmChainId!;
  return `ethereum:${params.tokenContractOrMint}@${chainId}/transfer?address=${params.receivingAddress}&uint256=${params.amountAtomic}`;
}
