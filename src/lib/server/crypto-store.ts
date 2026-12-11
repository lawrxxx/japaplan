import "server-only";

import crypto from "node:crypto";
import { Keypair } from "@solana/web3.js";
import {
  CRYPTO_NETWORKS,
  CRYPTO_NETWORK_IDS,
  CRYPTO_PRICE_DISPLAY,
  CRYPTO_AMOUNT_TAG_MAX,
  CRYPTO_QUOTE_TTL_MS,
  OFFICIAL_CRYPTO_TOKENS,
  formatAtomicAmount,
  getOfficialTokenSpec,
  isValidReceivingAddress,
  uniqueCryptoAmountAtomic,
  type CryptoIssuerStatus,
  type CryptoNetworkId,
  type CryptoPaymentStatus,
  type CryptoTokenStandard,
  type CryptoTokenSymbol,
} from "@/data/crypto-registry";
import { getSql, isNeonConfigured } from "./db";
import { rpcUrlsForNetwork } from "./crypto-rpc";

export interface CryptoSystemSettings {
  globalEnabled: boolean;
  ownerComplianceConfirmed: boolean;
  ownerComplianceNote: string;
  updatedBy: string;
  updatedAt: string;
}

export interface CryptoNetworkConfigRecord {
  network: CryptoNetworkId;
  chainIdOrCluster: string;
  receivingAddress: string;
  rpcConfigurationReference: string;
  enabled: boolean;
  confirmationThreshold: number;
  hasValidReceivingAddress: boolean;
  hasCustomRpc: boolean;
  updatedAt: string;
}

export interface CryptoTokenRegistryRecord {
  network: CryptoNetworkId;
  tokenSymbol: CryptoTokenSymbol;
  tokenContractOrMint: string;
  decimals: 6 | 18;
  tokenStandard: CryptoTokenStandard;
  issuerStatus: CryptoIssuerStatus;
  isBridged: boolean;
  verificationSource: string;
  enabled: boolean;
  updatedAt: string;
}

export interface CryptoPaymentOrderRecord {
  id: string;
  customerId: string | null;
  assessmentId: string | null;
  reportId: string | null;
  reportToken: string | null;
  buyerEmail: string;
  provider: "crypto";
  network: CryptoNetworkId;
  chainIdOrCluster: string;
  tokenSymbol: CryptoTokenSymbol;
  tokenContractOrMint: string;
  tokenDecimals: 6 | 18;
  expectedAmountAtomic: string;
  expectedAmountDisplay: string;
  expectedCurrency: "USD";
  receivingAddress: string;
  uniqueReference: string;
  solanaReferencePubkey: string | null;
  quoteExpiresAt: string;
  transactionHash: string | null;
  senderAddress: string | null;
  receivedAmountAtomic: string | null;
  paymentStatus: CryptoPaymentStatus;
  confirmationStatus: string;
  confirmations: number;
  requiredConfirmations: number;
  statusReason: string | null;
  createdAt: string;
  updatedAt: string;
  verifiedAt: string | null;
}

export interface CryptoPaymentTransactionRecord {
  id: string;
  orderId: string | null;
  network: CryptoNetworkId;
  transactionHashOrSignature: string;
  tokenContractOrMint: string;
  senderAddress: string | null;
  recipientAddress: string;
  amountAtomic: string;
  confirmationStatus: string;
  verificationResult: string;
  rawVerificationMetadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface CryptoAuditLogRecord {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  previousValue: unknown;
  newValue: unknown;
  note: string | null;
  actor: string;
  createdAt: string;
}

function envReceivingAddressFor(network: CryptoNetworkId): string {
  const key =
    network === "ethereum"
      ? "CRYPTO_RECEIVING_ADDRESS_ETHEREUM"
      : network === "base"
        ? "CRYPTO_RECEIVING_ADDRESS_BASE"
        : network === "bnb"
          ? "CRYPTO_RECEIVING_ADDRESS_BNB"
          : "CRYPTO_RECEIVING_ADDRESS_SOLANA";
  return (process.env[key] ?? "").trim();
}

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(14).toString("hex")}`;
}

function newCryptoReference(): string {
  return `jp-cry-${crypto.randomBytes(8).toString("hex")}`;
}

function iso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "string") return v;
  return new Date().toISOString();
}

function isoOrNull(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  return iso(v);
}

// ==================== In-memory test store (used only when DATABASE_URL is absent) ====================

interface MemState {
  settings: CryptoSystemSettings;
  networks: Record<CryptoNetworkId, CryptoNetworkConfigRecord>;
  tokens: Record<string, CryptoTokenRegistryRecord>;
  orders: Map<string, CryptoPaymentOrderRecord>;
  txs: Map<string, CryptoPaymentTransactionRecord>;
  audits: CryptoAuditLogRecord[];
}

function createInitialMemState(): MemState {
  const now = new Date().toISOString();
  const networks = {} as Record<CryptoNetworkId, CryptoNetworkConfigRecord>;
  for (const id of CRYPTO_NETWORK_IDS) {
    const spec = CRYPTO_NETWORKS[id];
    const addr = envReceivingAddressFor(id);
    networks[id] = {
      network: id,
      chainIdOrCluster: spec.chainIdOrCluster,
      receivingAddress: addr,
      rpcConfigurationReference: spec.rpcEnvVar,
      enabled: false,
      confirmationThreshold: spec.defaultConfirmationThreshold,
      hasValidReceivingAddress: isValidReceivingAddress(id, addr),
      hasCustomRpc: rpcUrlsForNetwork(id).hasCustomRpc,
      updatedAt: now,
    };
  }
  const tokens: Record<string, CryptoTokenRegistryRecord> = {};
  for (const t of OFFICIAL_CRYPTO_TOKENS) {
    tokens[`${t.network}:${t.symbol}`] = {
      network: t.network,
      tokenSymbol: t.symbol,
      tokenContractOrMint: t.contractOrMint,
      decimals: t.decimals,
      tokenStandard: t.standard,
      issuerStatus: t.issuerStatus,
      isBridged: t.isBridged,
      verificationSource: t.verificationSource,
      enabled: t.defaultEnabled,
      updatedAt: now,
    };
  }
  return {
    settings: {
      globalEnabled: false,
      ownerComplianceConfirmed: true,
      ownerComplianceNote: "Owner confirmed business and regulatory approvals were obtained prior to mainnet activation.",
      updatedBy: "system",
      updatedAt: now,
    },
    networks,
    tokens,
    orders: new Map(),
    txs: new Map(),
    audits: [],
  };
}

let memState: MemState = createInitialMemState();

export function resetCryptoMemoryStoreForTests() {
  memState = createInitialMemState();
}

// ==================== Row mappers ====================

function mapNetworkRow(r: Record<string, unknown>): CryptoNetworkConfigRecord {
  const network = r.network as CryptoNetworkId;
  const dbAddr = String(r.receiving_address ?? "").trim();
  const effectiveAddr = dbAddr || envReceivingAddressFor(network);
  return {
    network,
    chainIdOrCluster: String(r.chain_id_or_cluster),
    receivingAddress: effectiveAddr,
    rpcConfigurationReference: String(r.rpc_configuration_reference),
    enabled: Boolean(r.enabled),
    confirmationThreshold: Number(r.confirmation_threshold),
    hasValidReceivingAddress: isValidReceivingAddress(network, effectiveAddr),
    hasCustomRpc: rpcUrlsForNetwork(network).hasCustomRpc,
    updatedAt: iso(r.updated_at),
  };
}

function mapTokenRow(r: Record<string, unknown>): CryptoTokenRegistryRecord {
  return {
    network: r.network as CryptoNetworkId,
    tokenSymbol: r.token_symbol as CryptoTokenSymbol,
    tokenContractOrMint: String(r.token_contract_or_mint),
    decimals: Number(r.decimals) === 18 ? 18 : 6,
    tokenStandard: String(r.token_standard) as CryptoTokenStandard,
    issuerStatus: String(r.issuer_status) as CryptoIssuerStatus,
    isBridged: Boolean(r.is_bridged),
    verificationSource: String(r.verification_source),
    enabled: Boolean(r.enabled),
    updatedAt: iso(r.updated_at),
  };
}

function mapOrderRow(r: Record<string, unknown>): CryptoPaymentOrderRecord {
  return {
    id: String(r.id),
    customerId: r.customer_id ? String(r.customer_id) : null,
    assessmentId: r.assessment_id ? String(r.assessment_id) : null,
    reportId: r.report_id ? String(r.report_id) : null,
    reportToken: r.report_token ? String(r.report_token) : null,
    buyerEmail: String(r.buyer_email),
    provider: "crypto",
    network: r.network as CryptoNetworkId,
    chainIdOrCluster: String(r.chain_id_or_cluster),
    tokenSymbol: r.token_symbol as CryptoTokenSymbol,
    tokenContractOrMint: String(r.token_contract_or_mint),
    tokenDecimals: Number(r.token_decimals) === 18 ? 18 : 6,
    expectedAmountAtomic: String(r.expected_amount_atomic),
    expectedAmountDisplay: String(r.expected_amount_display),
    expectedCurrency: "USD",
    receivingAddress: String(r.receiving_address),
    uniqueReference: String(r.unique_reference),
    solanaReferencePubkey: r.solana_reference_pubkey ? String(r.solana_reference_pubkey) : null,
    quoteExpiresAt: iso(r.quote_expires_at),
    transactionHash: r.transaction_hash ? String(r.transaction_hash) : null,
    senderAddress: r.sender_address ? String(r.sender_address) : null,
    receivedAmountAtomic: r.received_amount_atomic ? String(r.received_amount_atomic) : null,
    paymentStatus: r.payment_status as CryptoPaymentStatus,
    confirmationStatus: String(r.confirmation_status),
    confirmations: Number(r.confirmations ?? 0),
    requiredConfirmations: Number(r.required_confirmations ?? 1),
    statusReason: r.status_reason ? String(r.status_reason) : null,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
    verifiedAt: isoOrNull(r.verified_at),
  };
}

// ==================== Settings, Networks & Token Registry ====================

export async function getCryptoSystemSettings(): Promise<CryptoSystemSettings> {
  if (!isNeonConfigured()) return { ...memState.settings };
  const sql = getSql();
  const rows = await sql`
    SELECT global_enabled, owner_compliance_confirmed, owner_compliance_note, updated_by, updated_at
    FROM crypto_system_settings
    WHERE id = 'default'
    LIMIT 1
  `;
  const r = rows[0] as Record<string, unknown> | undefined;
  if (!r) {
    return {
      globalEnabled: false,
      ownerComplianceConfirmed: true,
      ownerComplianceNote: "Owner confirmed business and regulatory approvals were obtained prior to mainnet activation.",
      updatedBy: "system",
      updatedAt: new Date().toISOString(),
    };
  }
  return {
    globalEnabled: Boolean(r.global_enabled),
    ownerComplianceConfirmed: Boolean(r.owner_compliance_confirmed),
    ownerComplianceNote: String(r.owner_compliance_note),
    updatedBy: String(r.updated_by),
    updatedAt: iso(r.updated_at),
  };
}

export async function listCryptoNetworkConfigs(): Promise<CryptoNetworkConfigRecord[]> {
  if (!isNeonConfigured()) {
    return CRYPTO_NETWORK_IDS.map((id) => {
      const n = memState.networks[id];
      return {
        ...n,
        hasValidReceivingAddress: isValidReceivingAddress(id, n.receivingAddress),
        hasCustomRpc: rpcUrlsForNetwork(id).hasCustomRpc,
      };
    });
  }
  const sql = getSql();
  const rows = await sql`
    SELECT network, chain_id_or_cluster, receiving_address, rpc_configuration_reference,
           enabled, confirmation_threshold, updated_at
    FROM crypto_network_config
  `;
  const byId = new Map<CryptoNetworkId, CryptoNetworkConfigRecord>();
  for (const row of rows) {
    const mapped = mapNetworkRow(row as Record<string, unknown>);
    byId.set(mapped.network, mapped);
  }
  return CRYPTO_NETWORK_IDS.map((id) => byId.get(id)!).filter(Boolean);
}

export async function getCryptoNetworkConfig(network: CryptoNetworkId): Promise<CryptoNetworkConfigRecord | null> {
  const all = await listCryptoNetworkConfigs();
  return all.find((n) => n.network === network) ?? null;
}

export async function listCryptoTokenRegistry(): Promise<CryptoTokenRegistryRecord[]> {
  if (!isNeonConfigured()) {
    return OFFICIAL_CRYPTO_TOKENS.map((t) => ({ ...memState.tokens[`${t.network}:${t.symbol}`] }));
  }
  const sql = getSql();
  const rows = await sql`
    SELECT network, token_symbol, token_contract_or_mint, decimals, token_standard,
           issuer_status, is_bridged, verification_source, enabled, updated_at
    FROM crypto_token_registry
    ORDER BY network ASC, token_symbol ASC
  `;
  return rows.map((r) => mapTokenRow(r as Record<string, unknown>));
}

export async function getCryptoTokenEntry(
  network: CryptoNetworkId,
  symbol: CryptoTokenSymbol,
): Promise<CryptoTokenRegistryRecord | null> {
  const all = await listCryptoTokenRegistry();
  return all.find((t) => t.network === network && t.tokenSymbol === symbol) ?? null;
}

export interface PublicCryptoNetworkAvailability {
  network: CryptoNetworkId;
  name: string;
  chainIdOrCluster: string;
  kind: "evm" | "solana";
  evmChainId?: number;
  evmChainIdHex?: string;
  nativeGasSymbol: string;
  confirmationThreshold: number;
  explorerName: string;
  phantomWalletNote: string;
  feeHint: string;
  tokens: Array<{
    symbol: CryptoTokenSymbol;
    standard: CryptoTokenStandard;
    decimals: 6 | 18;
    contractOrMint: string;
    isBridged: boolean;
  }>;
}

export interface PublicCryptoAvailability {
  available: boolean;
  globalEnabled: boolean;
  reason: string | null;
  priceUsd: string;
  quoteMinutes: number;
  networks: PublicCryptoNetworkAvailability[];
}

/**
 * Returns ONLY active mainnet networks (with validated receiving addresses) and their enabled tokens.
 * Contains zero private credentials or RPC secrets. Safe for public /api/payments/methods.
 */
export async function getPublicCryptoAvailability(): Promise<PublicCryptoAvailability> {
  try {
    const [settings, networks, tokens] = await Promise.all([
      getCryptoSystemSettings(),
      listCryptoNetworkConfigs(),
      listCryptoTokenRegistry(),
    ]);

    if (!settings.globalEnabled) {
      return {
        available: false,
        globalEnabled: false,
        reason: "paused",
        priceUsd: CRYPTO_PRICE_DISPLAY,
        quoteMinutes: 15,
        networks: [],
      };
    }

    const activeNetworks: PublicCryptoNetworkAvailability[] = [];
    for (const net of networks) {
      if (!net.enabled || !net.hasValidReceivingAddress) continue;
      const spec = CRYPTO_NETWORKS[net.network];
      const netTokens = tokens
        .filter((t) => t.network === net.network && t.enabled)
        .map((t) => ({
          symbol: t.tokenSymbol,
          standard: t.tokenStandard,
          decimals: t.decimals,
          contractOrMint: t.tokenContractOrMint,
          isBridged: t.isBridged,
        }));
      if (netTokens.length === 0) continue;
      activeNetworks.push({
        network: net.network,
        name: spec.name,
        chainIdOrCluster: net.chainIdOrCluster,
        kind: spec.kind,
        evmChainId: spec.evmChainId,
        evmChainIdHex: spec.evmChainIdHex,
        nativeGasSymbol: spec.nativeGasSymbol,
        confirmationThreshold: net.confirmationThreshold,
        explorerName: spec.explorerName,
        phantomWalletNote: spec.phantomWalletNote,
        feeHint: spec.feeHint,
        tokens: netTokens,
      });
    }

    return {
      available: activeNetworks.length > 0,
      globalEnabled: true,
      reason: activeNetworks.length > 0 ? null : "no_configured_networks",
      priceUsd: CRYPTO_PRICE_DISPLAY,
      quoteMinutes: 15,
      networks: activeNetworks,
    };
  } catch (err) {
    console.error("[crypto-store] Failed to load public crypto availability", err);
    return {
      available: false,
      globalEnabled: false,
      reason: "unavailable",
      priceUsd: CRYPTO_PRICE_DISPLAY,
      quoteMinutes: 15,
      networks: [],
    };
  }
}

// ==================== Admin Config Updates + Audit Logs ====================

export async function appendCryptoAuditLog(input: {
  action: string;
  targetType: string;
  targetId: string;
  previousValue?: unknown;
  newValue?: unknown;
  note?: string;
  actor?: string;
}): Promise<void> {
  const id = newId("caud");
  const now = new Date().toISOString();
  const actor = input.actor || "admin";
  if (!isNeonConfigured()) {
    memState.audits.unshift({
      id,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      previousValue: input.previousValue ?? null,
      newValue: input.newValue ?? null,
      note: input.note ?? null,
      actor,
      createdAt: now,
    });
    return;
  }
  const sql = getSql();
  await sql`
    INSERT INTO crypto_admin_audit_logs (id, action, target_type, target_id, previous_value, new_value, note, actor)
    VALUES (
      ${id},
      ${input.action},
      ${input.targetType},
      ${input.targetId},
      ${input.previousValue !== undefined ? JSON.stringify(input.previousValue) : null}::jsonb,
      ${input.newValue !== undefined ? JSON.stringify(input.newValue) : null}::jsonb,
      ${input.note ?? null},
      ${actor}
    )
  `;
}

export async function listCryptoAuditLogs(limit = 40): Promise<CryptoAuditLogRecord[]> {
  if (!isNeonConfigured()) return memState.audits.slice(0, limit);
  const sql = getSql();
  const rows = await sql`
    SELECT id, action, target_type, target_id, previous_value, new_value, note, actor, created_at
    FROM crypto_admin_audit_logs
    ORDER BY created_at DESC
    LIMIT ${limit}
  `;
  return rows.map((r) => {
    const row = r as Record<string, unknown>;
    return {
      id: String(row.id),
      action: String(row.action),
      targetType: String(row.target_type),
      targetId: String(row.target_id),
      previousValue: row.previous_value ?? null,
      newValue: row.new_value ?? null,
      note: row.note ? String(row.note) : null,
      actor: String(row.actor),
      createdAt: iso(row.created_at),
    };
  });
}

export async function updateCryptoGlobalEnabled(enabled: boolean, note?: string): Promise<CryptoSystemSettings> {
  const prev = await getCryptoSystemSettings();
  const now = new Date().toISOString();
  if (!isNeonConfigured()) {
    memState.settings = { ...memState.settings, globalEnabled: enabled, updatedBy: "admin", updatedAt: now };
  } else {
    const sql = getSql();
    await sql`
      UPDATE crypto_system_settings
      SET global_enabled = ${enabled}, updated_by = 'admin', updated_at = NOW()
      WHERE id = 'default'
    `;
  }
  await appendCryptoAuditLog({
    action: enabled ? "global_crypto_enabled" : "global_crypto_paused",
    targetType: "system",
    targetId: "default",
    previousValue: { globalEnabled: prev.globalEnabled },
    newValue: { globalEnabled: enabled },
    note: note || (enabled ? "Owner activated mainnet crypto payments" : "Owner triggered kill switch / pause"),
  });
  return getCryptoSystemSettings();
}

export async function updateCryptoNetworkConfig(input: {
  network: CryptoNetworkId;
  receivingAddress?: string;
  enabled?: boolean;
  confirmationThreshold?: number;
  note?: string;
}): Promise<CryptoNetworkConfigRecord> {
  const prev = await getCryptoNetworkConfig(input.network);
  if (!prev) throw new Error(`Unknown network: ${input.network}`);

  const nextAddr = input.receivingAddress !== undefined ? input.receivingAddress.trim() : prev.receivingAddress;
  if (nextAddr && !isValidReceivingAddress(input.network, nextAddr)) {
    throw new Error(
      input.network === "solana"
        ? "Enter a valid Solana mainnet public address (Base58, 32-byte public key)."
        : `Enter a valid EVM 0x public receiving address for ${CRYPTO_NETWORKS[input.network].name}.`,
    );
  }

  const nextEnabled = input.enabled !== undefined ? input.enabled : prev.enabled;
  if (nextEnabled && !isValidReceivingAddress(input.network, nextAddr)) {
    throw new Error(`Configure a valid public receiving address before enabling ${CRYPTO_NETWORKS[input.network].name}.`);
  }

  const nextConfirmations =
    input.confirmationThreshold !== undefined ? Math.trunc(input.confirmationThreshold) : prev.confirmationThreshold;
  if (!Number.isInteger(nextConfirmations) || nextConfirmations < 1 || nextConfirmations > 200) {
    throw new Error("Confirmation threshold must be an integer between 1 and 200.");
  }

  const now = new Date().toISOString();
  if (!isNeonConfigured()) {
    memState.networks[input.network] = {
      ...prev,
      receivingAddress: nextAddr,
      enabled: nextEnabled,
      confirmationThreshold: nextConfirmations,
      hasValidReceivingAddress: isValidReceivingAddress(input.network, nextAddr),
      updatedAt: now,
    };
  } else {
    const sql = getSql();
    await sql`
      UPDATE crypto_network_config
      SET receiving_address = ${nextAddr},
          enabled = ${nextEnabled},
          confirmation_threshold = ${nextConfirmations},
          updated_at = NOW()
      WHERE network = ${input.network}
    `;
  }

  await appendCryptoAuditLog({
    action: "network_config_updated",
    targetType: "network",
    targetId: input.network,
    previousValue: {
      receivingAddress: prev.receivingAddress,
      enabled: prev.enabled,
      confirmationThreshold: prev.confirmationThreshold,
    },
    newValue: {
      receivingAddress: nextAddr,
      enabled: nextEnabled,
      confirmationThreshold: nextConfirmations,
    },
    note: input.note,
  });

  return (await getCryptoNetworkConfig(input.network))!;
}

export async function updateCryptoTokenEnabled(input: {
  network: CryptoNetworkId;
  tokenSymbol: CryptoTokenSymbol;
  enabled: boolean;
  note?: string;
}): Promise<CryptoTokenRegistryRecord> {
  const prev = await getCryptoTokenEntry(input.network, input.tokenSymbol);
  if (!prev) throw new Error(`Unknown token: ${input.network}/${input.tokenSymbol}`);

  const now = new Date().toISOString();
  if (!isNeonConfigured()) {
    memState.tokens[`${input.network}:${input.tokenSymbol}`] = {
      ...prev,
      enabled: input.enabled,
      updatedAt: now,
    };
  } else {
    const sql = getSql();
    await sql`
      UPDATE crypto_token_registry
      SET enabled = ${input.enabled}, updated_at = NOW()
      WHERE network = ${input.network} AND token_symbol = ${input.tokenSymbol}
    `;
  }

  await appendCryptoAuditLog({
    action: input.enabled ? "token_enabled" : "token_disabled",
    targetType: "token",
    targetId: `${input.network}:${input.tokenSymbol}`,
    previousValue: { enabled: prev.enabled, isBridged: prev.isBridged },
    newValue: { enabled: input.enabled, isBridged: prev.isBridged },
    note: input.note || (prev.isBridged && input.enabled ? "Owner explicitly approved bridged token deployment" : undefined),
  });

  return (await getCryptoTokenEntry(input.network, input.tokenSymbol))!;
}

// ==================== Orders & Replay-Protected Transactions ====================

/** How long an amount tag stays reserved for its order, so late payments still match only that order. */
export const CRYPTO_AMOUNT_TAG_RESERVE_MS = 7 * 24 * 60 * 60 * 1000;

/** Orders in the same network/token corridor created since `sinceIso` (any status). */
export async function listCorridorOrdersSince(
  network: CryptoNetworkId,
  tokenSymbol: CryptoTokenSymbol,
  sinceIso: string,
): Promise<CryptoPaymentOrderRecord[]> {
  if (!isNeonConfigured()) {
    return [...memState.orders.values()]
      .filter((o) => o.network === network && o.tokenSymbol === tokenSymbol && o.createdAt >= sinceIso)
      .map((o) => ({ ...o }));
  }
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM crypto_payment_orders
    WHERE network = ${network}
      AND token_symbol = ${tokenSymbol}
      AND created_at >= ${sinceIso}
    ORDER BY created_at DESC
    LIMIT 5000
  `;
  return rows.map((r) => mapOrderRow(r as Record<string, unknown>));
}

/** Picks $2.50 plus a random tag that no other recent order in this corridor is using. */
async function pickUniqueExpectedAmount(
  network: CryptoNetworkId,
  tokenSymbol: CryptoTokenSymbol,
  decimals: number,
): Promise<string> {
  const since = new Date(Date.now() - CRYPTO_AMOUNT_TAG_RESERVE_MS).toISOString();
  const used = new Set((await listCorridorOrdersSince(network, tokenSymbol, since)).map((o) => o.expectedAmountAtomic));
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const tag = crypto.randomInt(1, CRYPTO_AMOUNT_TAG_MAX + 1);
    const amount = uniqueCryptoAmountAtomic(decimals, tag).toString();
    if (!used.has(amount)) return amount;
  }
  throw new Error("Crypto checkout is busy right now. Please try again in a minute.");
}

export async function createCryptoOrderRecord(input: {
  buyerEmail: string;
  reportToken?: string | null;
  network: CryptoNetworkId;
  tokenSymbol: CryptoTokenSymbol;
}): Promise<CryptoPaymentOrderRecord> {
  const email = input.buyerEmail.trim().toLowerCase();
  const [settings, netCfg, tokenEntry] = await Promise.all([
    getCryptoSystemSettings(),
    getCryptoNetworkConfig(input.network),
    getCryptoTokenEntry(input.network, input.tokenSymbol),
  ]);

  if (!settings.globalEnabled) {
    throw new Error("Crypto payments are currently paused.");
  }
  if (!netCfg || !netCfg.enabled || !netCfg.hasValidReceivingAddress) {
    throw new Error(`${CRYPTO_NETWORKS[input.network].name} is not currently available for crypto payments.`);
  }
  if (!tokenEntry || !tokenEntry.enabled) {
    throw new Error(`${input.tokenSymbol} on ${CRYPTO_NETWORKS[input.network].name} is not currently enabled.`);
  }

  // Double-check against immutable official registry spec so database tampering can never slip in an unapproved contract.
  const official = getOfficialTokenSpec(input.network, input.tokenSymbol);
  if (
    tokenEntry.tokenContractOrMint.toLowerCase() !== official.contractOrMint.toLowerCase() ||
    tokenEntry.decimals !== official.decimals
  ) {
    throw new Error("Token contract registry integrity check failed.");
  }

  const id = newId("cord");
  const uniqueReference = newCryptoReference();
  const expectedAmountAtomic = await pickUniqueExpectedAmount(input.network, input.tokenSymbol, official.decimals);
  const expectedAmountDisplay = formatAtomicAmount(expectedAmountAtomic, official.decimals);
  const solanaReferencePubkey =
    input.network === "solana" ? Keypair.generate().publicKey.toBase58() : null;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + CRYPTO_QUOTE_TTL_MS);

  let customerId: string | null = null;
  let assessmentId: string | null = null;
  let reportId: string | null = null;

  if (isNeonConfigured()) {
    const sql = getSql();
    if (input.reportToken) {
      const repRows = await sql`
        SELECT id, contact_id, assessment_id
        FROM reports
        WHERE access_token = ${input.reportToken}
        LIMIT 1
      `;
      const rep = repRows[0] as { id?: string; contact_id?: string; assessment_id?: string } | undefined;
      if (rep) {
        reportId = rep.id ?? null;
        customerId = rep.contact_id ?? null;
        assessmentId = rep.assessment_id ?? null;
      }
    }
    if (!customerId) {
      const cRows = await sql`SELECT id FROM contacts WHERE email = ${email} LIMIT 1`;
      customerId = (cRows[0] as { id?: string } | undefined)?.id ?? null;
    }

    await sql`
      INSERT INTO crypto_payment_orders (
        id, customer_id, assessment_id, report_id, report_token, buyer_email,
        provider, network, chain_id_or_cluster, token_symbol, token_contract_or_mint,
        token_decimals, expected_amount_atomic, expected_amount_display, expected_currency,
        receiving_address, unique_reference, solana_reference_pubkey, quote_expires_at,
        payment_status, confirmation_status, confirmations, required_confirmations
      ) VALUES (
        ${id}, ${customerId}, ${assessmentId}, ${reportId}, ${input.reportToken ?? null}, ${email},
        'crypto', ${input.network}, ${netCfg.chainIdOrCluster}, ${input.tokenSymbol}, ${official.contractOrMint},
        ${official.decimals}, ${expectedAmountAtomic}, ${expectedAmountDisplay}, 'USD',
        ${netCfg.receivingAddress}, ${uniqueReference}, ${solanaReferencePubkey}, ${expiresAt.toISOString()},
        'awaiting_payment', 'unconfirmed', 0, ${netCfg.confirmationThreshold}
      )
    `;

    // Also record an initiated purchase row in the shared `purchases` table so admin sees every attempt in one ledger.
    await sql`
      INSERT INTO purchases (
        id, contact_id, report_id, report_token, payment_provider, payment_reference,
        product_id, buyer_email, amount_ngn, currency, payment_status, provider_metadata
      ) VALUES (
        ${newId("pur")}, ${customerId}, ${reportId}, ${input.reportToken ?? null}, 'crypto', ${uniqueReference},
        'bundle', ${email}, 0, ${input.tokenSymbol}, 'initiated',
        ${JSON.stringify({
          orderId: id,
          network: input.network,
          chainIdOrCluster: netCfg.chainIdOrCluster,
          tokenSymbol: input.tokenSymbol,
          tokenContractOrMint: official.contractOrMint,
          expectedAmountDisplay,
          expectedAmountAtomic,
          receivingAddress: netCfg.receivingAddress,
          quoteExpiresAt: expiresAt.toISOString(),
        })}::jsonb
      )
      ON CONFLICT (payment_reference) DO NOTHING
    `;

    return (await getCryptoOrderByReference(uniqueReference))!;
  }

  const record: CryptoPaymentOrderRecord = {
    id,
    customerId,
    assessmentId,
    reportId,
    reportToken: input.reportToken ?? null,
    buyerEmail: email,
    provider: "crypto",
    network: input.network,
    chainIdOrCluster: netCfg.chainIdOrCluster,
    tokenSymbol: input.tokenSymbol,
    tokenContractOrMint: official.contractOrMint,
    tokenDecimals: official.decimals,
    expectedAmountAtomic,
    expectedAmountDisplay,
    expectedCurrency: "USD",
    receivingAddress: netCfg.receivingAddress,
    uniqueReference,
    solanaReferencePubkey,
    quoteExpiresAt: expiresAt.toISOString(),
    transactionHash: null,
    senderAddress: null,
    receivedAmountAtomic: null,
    paymentStatus: "awaiting_payment",
    confirmationStatus: "unconfirmed",
    confirmations: 0,
    requiredConfirmations: netCfg.confirmationThreshold,
    statusReason: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    verifiedAt: null,
  };
  memState.orders.set(uniqueReference, record);
  return { ...record };
}

export async function getCryptoOrderByReference(reference: string): Promise<CryptoPaymentOrderRecord | null> {
  const ref = reference.trim();
  if (!isNeonConfigured()) {
    const found = memState.orders.get(ref);
    return found ? { ...found } : null;
  }
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM crypto_payment_orders
    WHERE unique_reference = ${ref}
    LIMIT 1
  `;
  return rows[0] ? mapOrderRow(rows[0] as Record<string, unknown>) : null;
}

export async function listCryptoOrders(limit = 60): Promise<CryptoPaymentOrderRecord[]> {
  if (!isNeonConfigured()) {
    return [...memState.orders.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM crypto_payment_orders
    ORDER BY created_at DESC
    LIMIT ${limit}
  `;
  return rows.map((r) => mapOrderRow(r as Record<string, unknown>));
}

export async function listOpenCryptoOrders(): Promise<CryptoPaymentOrderRecord[]> {
  if (!isNeonConfigured()) {
    return [...memState.orders.values()].filter((o) =>
      o.paymentStatus === "created" ||
      o.paymentStatus === "awaiting_payment" ||
      o.paymentStatus === "detecting" ||
      o.paymentStatus === "confirming",
    );
  }
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM crypto_payment_orders
    WHERE payment_status IN ('created', 'awaiting_payment', 'detecting', 'confirming')
    ORDER BY created_at ASC
    LIMIT 100
  `;
  return rows.map((r) => mapOrderRow(r as Record<string, unknown>));
}

/** Expired orders created since `sinceIso` that never had a transaction attached (re-checked by monitoring). */
export async function listRecentlyExpiredCryptoOrders(sinceIso: string): Promise<CryptoPaymentOrderRecord[]> {
  if (!isNeonConfigured()) {
    return [...memState.orders.values()].filter(
      (o) => o.paymentStatus === "expired" && !o.transactionHash && o.createdAt >= sinceIso,
    );
  }
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM crypto_payment_orders
    WHERE payment_status = 'expired'
      AND transaction_hash IS NULL
      AND created_at >= ${sinceIso}
    ORDER BY created_at ASC
    LIMIT 100
  `;
  return rows.map((r) => mapOrderRow(r as Record<string, unknown>));
}

export async function countOpenOrdersForCorridor(
  network: CryptoNetworkId,
  tokenSymbol: CryptoTokenSymbol,
): Promise<number> {
  if (!isNeonConfigured()) {
    return [...memState.orders.values()].filter(
      (o) =>
        o.network === network &&
        o.tokenSymbol === tokenSymbol &&
        (o.paymentStatus === "awaiting_payment" || o.paymentStatus === "detecting" || o.paymentStatus === "confirming"),
    ).length;
  }
  const sql = getSql();
  const rows = await sql`
    SELECT COUNT(*)::int AS cnt
    FROM crypto_payment_orders
    WHERE network = ${network}
      AND token_symbol = ${tokenSymbol}
      AND payment_status IN ('awaiting_payment', 'detecting', 'confirming')
  `;
  return Number((rows[0] as { cnt?: number } | undefined)?.cnt ?? 0);
}

function normaliseTxHash(network: CryptoNetworkId, txHash: string): string {
  const s = txHash.trim();
  return network === "solana" ? s : s.toLowerCase();
}

/**
 * Checks whether a transaction hash/signature has already been recorded for another order
 * (global replay protection across all orders on that network).
 */
export async function findTransactionOwnerOrderId(
  network: CryptoNetworkId,
  txHash: string,
): Promise<string | null> {
  const key = normaliseTxHash(network, txHash);
  if (!isNeonConfigured()) {
    const tx = memState.txs.get(`${network}:${key}`);
    if (tx?.orderId) return tx.orderId;
    for (const o of memState.orders.values()) {
      if (o.network === network && o.transactionHash && normaliseTxHash(network, o.transactionHash) === key) {
        return o.id;
      }
    }
    return null;
  }
  const sql = getSql();
  const txRows = await sql`
    SELECT order_id FROM crypto_payment_transactions
    WHERE network = ${network} AND transaction_hash_or_signature = ${key}
    LIMIT 1
  `;
  if (txRows[0]) return (txRows[0] as { order_id?: string | null }).order_id ?? "__claimed__";
  const ordRows = await sql`
    SELECT id FROM crypto_payment_orders
    WHERE network = ${network} AND LOWER(transaction_hash) = LOWER(${key})
    LIMIT 1
  `;
  return (ordRows[0] as { id?: string } | undefined)?.id ?? null;
}

/**
 * Atomically records an observed/verified transaction with global replay protection.
 * Returns `{ inserted: false }` if the (network, txHash) is already owned by a different order.
 */
export async function upsertCryptoTransactionRecord(input: {
  orderId: string | null;
  network: CryptoNetworkId;
  txHash: string;
  tokenContractOrMint: string;
  senderAddress: string | null;
  recipientAddress: string;
  amountAtomic: string;
  confirmationStatus: string;
  verificationResult: string;
  metadata?: Record<string, unknown>;
}): Promise<{ ok: true } | { ok: false; conflictOrderId: string | null }> {
  const key = normaliseTxHash(input.network, input.txHash);
  const existingOwner = await findTransactionOwnerOrderId(input.network, key);
  if (existingOwner && existingOwner !== input.orderId) {
    return { ok: false, conflictOrderId: existingOwner };
  }

  const now = new Date().toISOString();
  if (!isNeonConfigured()) {
    memState.txs.set(`${input.network}:${key}`, {
      id: newId("ctx"),
      orderId: input.orderId,
      network: input.network,
      transactionHashOrSignature: key,
      tokenContractOrMint: input.tokenContractOrMint,
      senderAddress: input.senderAddress,
      recipientAddress: input.recipientAddress,
      amountAtomic: input.amountAtomic,
      confirmationStatus: input.confirmationStatus,
      verificationResult: input.verificationResult,
      rawVerificationMetadata: input.metadata ?? null,
      createdAt: now,
    });
    return { ok: true };
  }

  const sql = getSql();
  await sql`
    INSERT INTO crypto_payment_transactions (
      id, order_id, network, transaction_hash_or_signature, token_contract_or_mint,
      sender_address, recipient_address, amount_atomic, confirmation_status,
      verification_result, raw_verification_metadata
    ) VALUES (
      ${newId("ctx")}, ${input.orderId}, ${input.network}, ${key}, ${input.tokenContractOrMint},
      ${input.senderAddress}, ${input.recipientAddress}, ${input.amountAtomic}, ${input.confirmationStatus},
      ${input.verificationResult}, ${input.metadata ? JSON.stringify(input.metadata) : null}::jsonb
    )
    ON CONFLICT (network, transaction_hash_or_signature) DO UPDATE SET
      confirmation_status = EXCLUDED.confirmation_status,
      verification_result = EXCLUDED.verification_result,
      raw_verification_metadata = EXCLUDED.raw_verification_metadata
    WHERE crypto_payment_transactions.order_id IS NULL
       OR crypto_payment_transactions.order_id = EXCLUDED.order_id
  `;
  return { ok: true };
}

export async function listCryptoTransactions(limit = 60): Promise<CryptoPaymentTransactionRecord[]> {
  if (!isNeonConfigured()) {
    return [...memState.txs.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM crypto_payment_transactions
    ORDER BY created_at DESC
    LIMIT ${limit}
  `;
  return rows.map((r) => {
    const row = r as Record<string, unknown>;
    return {
      id: String(row.id),
      orderId: row.order_id ? String(row.order_id) : null,
      network: row.network as CryptoNetworkId,
      transactionHashOrSignature: String(row.transaction_hash_or_signature),
      tokenContractOrMint: String(row.token_contract_or_mint),
      senderAddress: row.sender_address ? String(row.sender_address) : null,
      recipientAddress: String(row.recipient_address),
      amountAtomic: String(row.amount_atomic),
      confirmationStatus: String(row.confirmation_status),
      verificationResult: String(row.verification_result),
      rawVerificationMetadata: (row.raw_verification_metadata as Record<string, unknown> | null) ?? null,
      createdAt: iso(row.created_at),
    };
  });
}

export async function updateCryptoOrderState(
  uniqueReference: string,
  patch: {
    paymentStatus?: CryptoPaymentStatus;
    transactionHash?: string | null;
    senderAddress?: string | null;
    receivedAmountAtomic?: string | null;
    confirmationStatus?: string;
    confirmations?: number;
    statusReason?: string | null;
    verifiedAt?: string | null;
  },
): Promise<CryptoPaymentOrderRecord | null> {
  const existing = await getCryptoOrderByReference(uniqueReference);
  if (!existing) return null;

  const nextStatus = patch.paymentStatus ?? existing.paymentStatus;
  const nextTx =
    patch.transactionHash !== undefined
      ? patch.transactionHash
        ? normaliseTxHash(existing.network, patch.transactionHash)
        : null
      : existing.transactionHash;
  const nextSender = patch.senderAddress !== undefined ? patch.senderAddress : existing.senderAddress;
  const nextReceived =
    patch.receivedAmountAtomic !== undefined ? patch.receivedAmountAtomic : existing.receivedAmountAtomic;
  const nextConfStatus = patch.confirmationStatus ?? existing.confirmationStatus;
  const nextConfs = patch.confirmations ?? existing.confirmations;
  const nextReason = patch.statusReason !== undefined ? patch.statusReason : existing.statusReason;
  const nextVerifiedAt = patch.verifiedAt !== undefined ? patch.verifiedAt : existing.verifiedAt;
  const now = new Date().toISOString();

  if (!isNeonConfigured()) {
    const updated: CryptoPaymentOrderRecord = {
      ...existing,
      paymentStatus: nextStatus,
      transactionHash: nextTx,
      senderAddress: nextSender,
      receivedAmountAtomic: nextReceived,
      confirmationStatus: nextConfStatus,
      confirmations: nextConfs,
      statusReason: nextReason,
      verifiedAt: nextVerifiedAt,
      updatedAt: now,
    };
    memState.orders.set(uniqueReference, updated);
    return { ...updated };
  }

  const sql = getSql();
  await sql`
    UPDATE crypto_payment_orders
    SET payment_status = ${nextStatus},
        transaction_hash = ${nextTx},
        sender_address = ${nextSender},
        received_amount_atomic = ${nextReceived},
        confirmation_status = ${nextConfStatus},
        confirmations = ${nextConfs},
        status_reason = ${nextReason},
        verified_at = ${nextVerifiedAt},
        updated_at = NOW()
    WHERE unique_reference = ${uniqueReference}
  `;

  // Sync non-verified statuses to shared `purchases` table (verified uses recordVerifiedPurchase).
  const sharedStatusMap: Partial<Record<CryptoPaymentStatus, string>> = {
    awaiting_payment: "initiated",
    detecting: "pending",
    confirming: "pending",
    expired: "expired",
    underpaid: "underpaid",
    overpaid: "overpaid",
    failed: "failed",
    manual_review: "manual_review",
    refunded: "refunded",
  };
  const sharedStatus = sharedStatusMap[nextStatus];
  if (sharedStatus) {
    await sql`
      UPDATE purchases
      SET payment_status = ${sharedStatus}, updated_at = NOW()
      WHERE payment_reference = ${uniqueReference} AND payment_status <> 'verified'
    `;
  }

  return getCryptoOrderByReference(uniqueReference);
}
