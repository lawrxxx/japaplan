import "server-only";

import { CRYPTO_NETWORKS, type CryptoNetworkId } from "@/data/crypto-registry";

export class CryptoRpcUnavailableError extends Error {
  constructor(
    public readonly network: CryptoNetworkId,
    message: string,
  ) {
    super(message);
    this.name = "CryptoRpcUnavailableError";
  }
}

/**
 * Resolves ordered server-only RPC URLs for a mainnet network.
 * Custom provider URLs (comma-separated in server env vars) are always tried first,
 * followed by public mainnet fallbacks so single-endpoint downtime never stalls verification.
 */
export function rpcUrlsForNetwork(
  network: CryptoNetworkId,
  env: Record<string, string | undefined> = process.env,
): { urls: string[]; hasCustomRpc: boolean } {
  const spec = CRYPTO_NETWORKS[network];
  const raw = (env[spec.rpcEnvVar] ?? "").trim();
  const custom = raw
    .split(/[,\n]+/)
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\//i.test(u));

  const combined = [...new Set([...custom, ...spec.defaultPublicRpcs])];
  return { urls: combined, hasCustomRpc: custom.length > 0 };
}

function redactUrl(url: string): string {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.host}`;
  } catch {
    return "rpc-endpoint";
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface JsonRpcResponse<T> {
  jsonrpc?: string;
  id?: number | string | null;
  result?: T;
  error?: { code?: number; message?: string; data?: unknown };
}

/**
 * Executes a JSON-RPC 2.0 call with multi-endpoint failover, timeout, and exponential backoff.
 * Never logs credentials or secret API keys embedded in RPC URLs.
 */
export async function callJsonRpc<T>(
  network: CryptoNetworkId,
  method: string,
  params: unknown[],
  opts: { timeoutMs?: number; retriesPerEndpoint?: number } = {},
): Promise<T> {
  const { urls } = rpcUrlsForNetwork(network);
  const timeoutMs = opts.timeoutMs ?? 8_000;
  const retries = opts.retriesPerEndpoint ?? 2;
  const errors: string[] = [];

  for (const url of urls) {
    const safeHost = redactUrl(url);
    for (let attempt = 0; attempt < retries; attempt++) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
          signal: AbortSignal.timeout(timeoutMs),
          cache: "no-store",
        });

        if (res.status === 429 || res.status >= 500) {
          errors.push(`${safeHost} HTTP ${res.status}`);
          if (attempt + 1 < retries) {
            await sleep(250 * (attempt + 1));
            continue;
          }
          break;
        }

        if (!res.ok) {
          errors.push(`${safeHost} HTTP ${res.status}`);
          break;
        }

        const payload = (await res.json()) as JsonRpcResponse<T>;
        if (payload.error) {
          const msg = payload.error.message || `RPC error ${payload.error.code ?? ""}`;
          errors.push(`${safeHost}: ${msg}`);
          // Retry transient RPC errors; otherwise fall through to next endpoint
          if (attempt + 1 < retries && /rate|limit|timeout|busy|temporar/i.test(msg)) {
            await sleep(250 * (attempt + 1));
            continue;
          }
          break;
        }

        return payload.result as T;
      } catch (err) {
        const detail = err instanceof Error ? err.message : "network error";
        errors.push(`${safeHost}: ${detail}`);
        if (attempt + 1 < retries) {
          await sleep(250 * (attempt + 1));
        }
      }
    }
  }

  throw new CryptoRpcUnavailableError(
    network,
    `All ${network} RPC endpoints failed for ${method}: ${errors.slice(0, 3).join("; ")}`,
  );
}
