# JapaPlan Mainnet Crypto Payment Architecture & Activation Guide

## 1. Scope & Business Confirmation

- **Product:** JapaPlan Full Migration Report (single shared report and PDF entitlement across Paystack, Bachs, and Crypto).
- **Fixed Crypto Price:** `$2.50` exact stablecoin units (`2.50 USDC` or `2.50 USDT`) across all approved networks. Local Naira pricing (`₦3,000` on Paystack, `₦3,000` + processing fee on Bachs) is unchanged.
- **Approved Mainnet Networks (4):**
  1. Ethereum Mainnet (`chainId: 1`)
  2. Solana Mainnet-Beta (`cluster: mainnet-beta`)
  3. Base Mainnet (`chainId: 8453`)
  4. BNB Smart Chain Mainnet (`chainId: 56`)
- **Custody Model:** Self-custody only. The owner controls all receiving wallets in Phantom. JapaPlan stores **public receiving addresses only** and never collects, stores, or accesses private keys, seed phrases, wallet passwords, or backup files.
- **Compliance Confirmation Record:** The owner stated that the necessary business and regulatory approvals have been obtained prior to mainnet activation. The engineering agent has not independently verified those approvals.

## 2. Official Mainnet Token Registry (Verified Primary Sources)

Every token is matched strictly by `(network, exact contract/mint address)` and pinned decimals. Symbols alone are never trusted. All arithmetic uses `BigInt` integer atomic units (`250n * 10n ** BigInt(decimals - 2)`).

| Network | Chain / Cluster | Token | Official Contract / Mint | Decimals | Exact `$2.50` Atomic | Standard | Issuer Verification Status | Default Enabled |
| --- | --- | --- | --- | ---: | --- | --- | --- | --- |
| Ethereum | `1` | USDC | `0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48` | 6 | `2500000` | ERC-20 | Native Circle (`developers.circle.com`) | Yes |
| Ethereum | `1` | USDT | `0xdAC17F958D2ee523a2206206994597C13D831ec7` | 6 | `2500000` | ERC-20 | Native Tether (`tether.to`) | Yes |
| Solana | `mainnet-beta` | USDC | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` | 6 | `2500000` | SPL | Native Circle (`developers.circle.com`) | Yes |
| Solana | `mainnet-beta` | USDT | `Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB` | 6 | `2500000` | SPL | Native Tether (`tether.to`) | Yes |
| Base | `8453` | USDC | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` | 6 | `2500000` | ERC-20 | Native Circle (`docs.base.org`, `developers.circle.com`) | Yes |
| Base | `8453` | USDT | `0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2` | 6 | `2500000` | ERC-20 | Canonical Base Bridged USDT (not native Tether) | **No** (owner must explicitly approve in Admin) |
| BNB Chain | `56` | USDC | `0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d` | 18 | `2500000000000000000` | BEP-20 | Binance-Peg USD Coin (not native Circle) | **No** (owner must explicitly approve in Admin) |
| BNB Chain | `56` | USDT | `0x55d398326f99059fF775485246999027B3197955` | 18 | `2500000000000000000` | BEP-20 | Binance-Peg BSC-USD (Tether lists XAUT on BSC) | **No** (owner must explicitly approve in Admin) |

## 3. Phantom Wallet Compatibility Matrix

- **Solana (`mainnet-beta`):** Full native connect, sign, and SPL `transferChecked` + Memo + Solana Pay Reference key via `window.phantom.solana`, plus Solana Pay QR code fallback.
- **Ethereum (`0x1`):** Full EIP-1193 connect, chain switch, and ERC-20 `transfer(address,uint256)` signing via `window.phantom.ethereum` (plus MetaMask / standard EIP-1193 wallets), plus EIP-681 QR and manual transfer fallback.
- **Base (`0x2105`):** Full EIP-1193 connect, chain switch / add-chain, and ERC-20 `transfer` signing via `window.phantom.ethereum` (and standard EVM wallets), plus QR/manual fallback.
- **BNB Chain (`0x38`):** Supported in Phantom Consumer Extension/Mobile when turned on under **Settings -> Active Networks -> BNB Chain**, plus MetaMask / Trust Wallet and full QR / manual transfer fallback. Note: Phantom's developer MCP/CLI server tools do not support BSC signing, but Phantom's browser/mobile EIP-1193 provider does when enabled in Active Networks.

## 4. Independent Verification & Security Controls

1. **Multi-RPC failover & backoff:** Server RPC clients read comma-separated URLs from server-only environment variables (`CRYPTO_RPC_ETHEREUM_URLS`, `CRYPTO_RPC_BASE_URLS`, `CRYPTO_RPC_BNB_URLS`, `CRYPTO_RPC_SOLANA_URLS`), trying each endpoint with timeout and backoff. RPC secrets are never exposed to `NEXT_PUBLIC_*`.
2. **EVM verification (`Ethereum`, `Base`, `BNB Chain`):** Verifies `eth_chainId`, receipt `status === 0x1`, block confirmation threshold (`12` ETH, `10` Base, `15` BNB), exact `Transfer(address,address,uint256)` event topic from the exact official contract address, exact recipient match, exact `BigInt` amount match (`underpaid` rejected; `overpaid` routed to `manual_review`), and global replay uniqueness.
3. **Solana verification (`mainnet-beta`):** Uses Solana Pay reference public keys (`getSignaturesForAddress`) plus optional submitted signature verification. Confirms `finalized` status, `meta.err === null`, official SPL Token Program (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`), official mint (`USDC` or `USDT`), destination ATA ownership belonging to the configured Solana receiving wallet, exact `2500000n` balance delta, and global replay uniqueness.
4. **Shared Entitlements & Replay Protection:** `crypto_payment_transactions` enforces `UNIQUE (network, transaction_hash_or_signature)`. Verified crypto orders write into the shared `purchases` table (`payment_provider = 'crypto'`, `payment_reference = 'jp-cry-...'`) and unlock the exact same Full Migration Report and PDF download. Once verified, a temporary RPC outage never revokes access.
5. **Kill Switch & Audit Log:** `crypto_system_settings.global_enabled` defaults to `FALSE`. Every admin change to receiving addresses, network/token enablement, kill switch, or manual resolution is written to `crypto_admin_audit_logs`.

## 5. Required Environment Variables (Vercel Server-Only)

- `CRYPTO_RPC_ETHEREUM_URLS` (comma-separated mainnet HTTPS RPC URLs, e.g. Alchemy/Infura/QuickNode + fallback)
- `CRYPTO_RPC_BASE_URLS` (comma-separated Base mainnet HTTPS RPC URLs)
- `CRYPTO_RPC_BNB_URLS` (comma-separated BNB Smart Chain mainnet HTTPS RPC URLs)
- `CRYPTO_RPC_SOLANA_URLS` (comma-separated Solana mainnet-beta HTTPS RPC URLs, e.g. Helius/QuickNode + fallback)
- `CRON_SECRET` (Bearer secret used by Vercel Cron to run `/api/cron/crypto-reconcile`)
- Optional env fallbacks for receiving addresses (Admin UI values stored in Neon take precedence):
  - `CRYPTO_RECEIVING_ADDRESS_ETHEREUM`
  - `CRYPTO_RECEIVING_ADDRESS_BASE`
  - `CRYPTO_RECEIVING_ADDRESS_BNB`
  - `CRYPTO_RECEIVING_ADDRESS_SOLANA`

## 6. Mainnet Activation Checklist

1. Configure production RPC URLs in Vercel Production environment variables.
2. Open `/admin` -> **Crypto Payments** tab.
3. Enter and verify each public receiving address from Phantom (EVM address for Ethereum/Base/BNB, Solana address for Solana).
4. Review the 8 token entries and explicitly enable any bridged tokens you choose to accept (Base USDT, BNB USDC, BNB USDT).
5. Enable one network at a time, turn on **Global Crypto Activation**, and run an owner-approved `$2.50` mainnet test payment per enabled combination to verify detection, confirmation, report unlock, and PDF download.
6. Confirm Paystack and Bachs checkouts still load normally.
