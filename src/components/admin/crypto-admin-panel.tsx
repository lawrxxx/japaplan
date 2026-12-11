"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  ExternalLink,
  Loader2,
  Power,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import {
  CRYPTO_NETWORKS,
  explorerTxUrl,
  formatAtomicAmount,
  type CryptoNetworkId,
  type CryptoPaymentStatus,
  type CryptoTokenSymbol,
} from "@/data/crypto-registry";
import { formatDate } from "@/lib/utils";

interface AdminCryptoData {
  settings: {
    globalEnabled: boolean;
    ownerComplianceConfirmed: boolean;
    ownerComplianceNote: string;
    updatedBy: string;
    updatedAt: string;
  };
  networks: Array<{
    network: CryptoNetworkId;
    chainIdOrCluster: string;
    receivingAddress: string;
    rpcConfigurationReference: string;
    enabled: boolean;
    confirmationThreshold: number;
    hasValidReceivingAddress: boolean;
    hasCustomRpc: boolean;
    updatedAt: string;
  }>;
  tokens: Array<{
    network: CryptoNetworkId;
    tokenSymbol: CryptoTokenSymbol;
    tokenContractOrMint: string;
    decimals: 6 | 18;
    tokenStandard: string;
    issuerStatus: string;
    isBridged: boolean;
    verificationSource: string;
    enabled: boolean;
    updatedAt: string;
  }>;
  orders: Array<{
    id: string;
    uniqueReference: string;
    buyerEmail: string;
    network: CryptoNetworkId;
    tokenSymbol: CryptoTokenSymbol;
    tokenDecimals: 6 | 18;
    expectedAmountDisplay: string;
    expectedAmountAtomic: string;
    receivedAmountAtomic: string | null;
    receivingAddress: string;
    transactionHash: string | null;
    paymentStatus: CryptoPaymentStatus;
    confirmationStatus: string;
    confirmations: number;
    requiredConfirmations: number;
    statusReason: string | null;
    quoteExpiresAt: string;
    verifiedAt: string | null;
    createdAt: string;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    targetType: string;
    targetId: string;
    note: string | null;
    actor: string;
    createdAt: string;
  }>;
  summary: {
    totalOrders: number;
    verifiedCount: number;
    manualReviewCount: number;
    activeNetworksCount: number;
    enabledTokensCount: number;
  };
}

function orderBadgeVariant(status: CryptoPaymentStatus): "brand" | "warn" | "danger" | "outline" {
  if (status === "verified") return "brand";
  if (status === "manual_review" || status === "overpaid" || status === "confirming" || status === "detecting") {
    return "warn";
  }
  if (status === "failed" || status === "underpaid" || status === "expired") return "danger";
  return "outline";
}

export function CryptoAdminPanel() {
  const [data, setData] = useState<AdminCryptoData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState("");
  const [msg, setMsg] = useState<{ kind: "success" | "danger" | "warn" | "info"; text: string } | null>(null);
  const [addressDrafts, setAddressDrafts] = useState<Record<string, string>>({});
  const [confirmDrafts, setConfirmDrafts] = useState<Record<string, string>>({});
  const [orderFilter, setOrderFilter] = useState<"all" | "review" | "verified" | "open">("all");
  const [resolvingRef, setResolvingRef] = useState<string | null>(null);
  const [resolveNote, setResolveNote] = useState("");
  const [resolveTxHash, setResolveTxHash] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/crypto", { cache: "no-store" });
      const body = (await res.json()) as AdminCryptoData & { error?: string };
      if (!res.ok) {
        setMsg({ kind: "danger", text: body.error || "Could not load crypto settings." });
        return;
      }
      setData(body);
      const nextAddrs: Record<string, string> = {};
      const nextConfs: Record<string, string> = {};
      for (const n of body.networks) {
        nextAddrs[n.network] = n.receivingAddress;
        nextConfs[n.network] = String(n.confirmationThreshold);
      }
      setAddressDrafts(nextAddrs);
      setConfirmDrafts(nextConfs);
    } catch {
      setMsg({ kind: "danger", text: "Network error loading crypto admin panel." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const patchConfig = async (key: string, payload: Record<string, unknown>, successText: string) => {
    setBusyKey(key);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/crypto/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string; reconcile?: { checked: number; verified: number; expired: number } };
      if (!res.ok) {
        setMsg({ kind: "danger", text: body.error || "Could not save configuration." });
        return;
      }
      if (body.reconcile) {
        setMsg({
          kind: "info",
          text: `Reconciliation checked ${body.reconcile.checked} open order(s): ${body.reconcile.verified} verified, ${body.reconcile.expired} expired.`,
        });
      } else {
        setMsg({ kind: "success", text: successText });
      }
      await load();
    } catch {
      setMsg({ kind: "danger", text: "Network error saving configuration." });
    } finally {
      setBusyKey("");
    }
  };

  const submitManualResolution = async (reference: string, action: "approve_and_unlock" | "mark_failed" | "mark_refunded") => {
    setBusyKey(`resolve:${reference}`);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/crypto/orders/${encodeURIComponent(reference)}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          note: resolveNote.trim(),
          transactionHash: resolveTxHash.trim() || undefined,
        }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setMsg({ kind: "danger", text: body.error || "Could not resolve order." });
        return;
      }
      setResolvingRef(null);
      setResolveNote("");
      setResolveTxHash("");
      setMsg({ kind: "success", text: `Recorded manual resolution (${action}) for ${reference}.` });
      await load();
    } catch {
      setMsg({ kind: "danger", text: "Network error resolving order." });
    } finally {
      setBusyKey("");
    }
  };

  if (loading && !data) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-muted">
        <Loader2 className="size-4 animate-spin" /> Loading mainnet crypto controls...
      </div>
    );
  }

  if (!data) {
    return (
      <Alert variant="danger">
        <p>{msg?.text || "Could not load crypto administration data."}</p>
      </Alert>
    );
  }

  const filteredOrders = data.orders.filter((o) => {
    if (orderFilter === "review") {
      return o.paymentStatus === "manual_review" || o.paymentStatus === "overpaid" || o.paymentStatus === "underpaid";
    }
    if (orderFilter === "verified") return o.paymentStatus === "verified";
    if (orderFilter === "open") {
      return o.paymentStatus === "awaiting_payment" || o.paymentStatus === "detecting" || o.paymentStatus === "confirming";
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {msg && (
        <Alert variant={msg.kind}>
          <p>{msg.text}</p>
        </Alert>
      )}

      {/* Global Activation & Emergency Kill Switch */}
      <Card className={data.settings.globalEnabled ? "border-brand-300" : "border-warn-200"}>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Coins className="size-5 text-brand-700" /> Mainnet Crypto Payments ($2.50 fixed)
              </CardTitle>
              <Badge variant={data.settings.globalEnabled ? "brand" : "warn"}>
                {data.settings.globalEnabled ? "Active on checkout" : "Paused (Kill switch off)"}
              </Badge>
            </div>
            <CardDescription className="mt-1">
              Self-custody receiving wallets only. Turning off the kill switch stops new crypto orders without affecting any already verified purchases.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={busyKey === "reconcile"}
              onClick={() => patchConfig("reconcile", { kind: "reconcile" }, "Reconciliation complete.")}
            >
              {busyKey === "reconcile" ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              Reconcile open orders
            </Button>
            <Button
              variant={data.settings.globalEnabled ? "outline" : "brand"}
              size="sm"
              disabled={busyKey === "global"}
              onClick={() =>
                patchConfig(
                  "global",
                  { kind: "global", globalEnabled: !data.settings.globalEnabled },
                  data.settings.globalEnabled
                    ? "Crypto payments paused via kill switch."
                    : "Mainnet crypto payments activated on checkout.",
                )
              }
            >
              {busyKey === "global" ? <Loader2 className="animate-spin" /> : <Power />}
              {data.settings.globalEnabled ? "Pause crypto (Kill switch)" : "Activate crypto checkout"}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 text-xs sm:grid-cols-4">
          <div className="rounded-xl border bg-surface/60 p-3">
            <p className="text-muted">Active mainnet networks</p>
            <p className="mt-1 text-lg font-semibold text-navy-950">{data.summary.activeNetworksCount} / 4</p>
          </div>
          <div className="rounded-xl border bg-surface/60 p-3">
            <p className="text-muted">Enabled tokens</p>
            <p className="mt-1 text-lg font-semibold text-navy-950">{data.summary.enabledTokensCount} / 8</p>
          </div>
          <div className="rounded-xl border bg-surface/60 p-3">
            <p className="text-muted">Verified crypto orders</p>
            <p className="mt-1 text-lg font-semibold text-brand-700">{data.summary.verifiedCount}</p>
          </div>
          <div className="rounded-xl border bg-surface/60 p-3">
            <p className="text-muted">Needs manual review</p>
            <p className="mt-1 text-lg font-semibold text-warn-700">{data.summary.manualReviewCount}</p>
          </div>
          <p className="sm:col-span-4 text-[11px] text-muted">
            Compliance record: {data.settings.ownerComplianceNote}
          </p>
        </CardContent>
      </Card>

      {/* Network Receiving Addresses & Confirmations */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Mainnet Receiving Addresses & Network Controls</CardTitle>
          <CardDescription>
            Enter your public Phantom receiving addresses only. Ethereum, Base, and BNB Chain may share your EVM 0x address; Solana requires your Base58 Solana public address. Never enter private keys or recovery phrases.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {data.networks.map((net) => {
            const spec = CRYPTO_NETWORKS[net.network];
            const saving = busyKey === `net:${net.network}`;
            return (
              <div key={net.network} className="rounded-xl border p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-navy-950">{spec.name} Mainnet</span>
                    <span className="font-mono text-xs text-muted">
                      {spec.kind === "solana" ? spec.chainIdOrCluster : `Chain ID ${spec.evmChainId}`}
                    </span>
                    <Badge variant={net.enabled ? "brand" : "outline"}>{net.enabled ? "Enabled" : "Disabled"}</Badge>
                    <Badge variant={net.hasValidReceivingAddress ? "brand" : "warn"}>
                      {net.hasValidReceivingAddress ? "Valid address" : "Address needed"}
                    </Badge>
                    <Badge variant={net.hasCustomRpc ? "brand" : "outline"}>
                      {net.hasCustomRpc ? "Dedicated RPC set" : `Using fallback RPC (${net.rpcConfigurationReference})`}
                    </Badge>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={net.enabled ? "outline" : "brand"}
                    disabled={saving}
                    onClick={() =>
                      patchConfig(
                        `net:${net.network}`,
                        {
                          kind: "network",
                          network: net.network,
                          receivingAddress: addressDrafts[net.network] ?? net.receivingAddress,
                          confirmationThreshold: Number(confirmDrafts[net.network] ?? net.confirmationThreshold),
                          enabled: !net.enabled,
                        },
                        `${spec.name} ${net.enabled ? "disabled" : "enabled"}.`,
                      )
                    }
                  >
                    {net.enabled ? "Disable network" : "Enable network"}
                  </Button>
                </div>

                <div className="grid gap-3 sm:grid-cols-[1fr_140px_auto] sm:items-end">
                  <div>
                    <Label htmlFor={`addr-${net.network}`} className="text-xs">
                      Public receiving address ({spec.kind === "solana" ? "Solana Base58" : "EVM 0x..."})
                    </Label>
                    <Input
                      id={`addr-${net.network}`}
                      value={addressDrafts[net.network] ?? ""}
                      onChange={(e) => setAddressDrafts((prev) => ({ ...prev, [net.network]: e.target.value }))}
                      placeholder={spec.kind === "solana" ? "Solana public address..." : "0x..."}
                      className="mt-1 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <Label htmlFor={`conf-${net.network}`} className="text-xs">
                      Confirmations
                    </Label>
                    <Input
                      id={`conf-${net.network}`}
                      type="number"
                      min={1}
                      max={200}
                      value={confirmDrafts[net.network] ?? String(net.confirmationThreshold)}
                      onChange={(e) => setConfirmDrafts((prev) => ({ ...prev, [net.network]: e.target.value }))}
                      className="mt-1 font-mono text-xs"
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={saving}
                    onClick={() =>
                      patchConfig(
                        `net:${net.network}`,
                        {
                          kind: "network",
                          network: net.network,
                          receivingAddress: addressDrafts[net.network] ?? "",
                          confirmationThreshold: Number(confirmDrafts[net.network] ?? net.confirmationThreshold),
                        },
                        `Saved ${spec.name} receiving address and confirmation threshold.`,
                      )
                    }
                  >
                    {saving ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Save
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Official Token Registry (8 combinations) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Official Mainnet Token Registry (8 Combinations)</CardTitle>
          <CardDescription>
            Contracts and decimals are pinned from primary sources. Bridged tokens (Base USDT, BNB Chain USDC, BNB Chain USDT) stay disabled until you explicitly approve and enable them.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b text-muted">
                  <th className="py-2 pr-3">Network</th>
                  <th className="py-2 pr-3">Token</th>
                  <th className="py-2 pr-3">Contract / Mint</th>
                  <th className="py-2 pr-3">Dec</th>
                  <th className="py-2 pr-3">Issuer Status</th>
                  <th className="py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.tokens.map((t) => {
                  const key = `tok:${t.network}:${t.tokenSymbol}`;
                  return (
                    <tr key={key}>
                      <td className="py-2.5 pr-3 font-medium text-navy-950">{CRYPTO_NETWORKS[t.network].name}</td>
                      <td className="py-2.5 pr-3 font-semibold">{t.tokenSymbol} ({t.tokenStandard})</td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-muted">{t.tokenContractOrMint}</td>
                      <td className="py-2.5 pr-3 font-mono">{t.decimals}</td>
                      <td className="py-2.5 pr-3">
                        <Badge variant={t.isBridged ? "warn" : "brand"}>
                          {t.isBridged ? "Bridged (Owner approval)" : "Native issuer verified"}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant={t.enabled ? "outline" : "brand"}
                          disabled={busyKey === key}
                          onClick={() =>
                            patchConfig(
                              key,
                              {
                                kind: "token",
                                network: t.network,
                                tokenSymbol: t.tokenSymbol,
                                enabled: !t.enabled,
                              },
                              `${t.tokenSymbol} on ${CRYPTO_NETWORKS[t.network].name} ${t.enabled ? "disabled" : "enabled"}.`,
                            )
                          }
                        >
                          {t.enabled ? "Disable" : t.isBridged ? "Approve & Enable" : "Enable"}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Crypto Orders & Manual Review Queue */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Crypto Payment Orders & Manual Review</CardTitle>
            <CardDescription>
              Inspect transaction hashes, verification results, underpayments, overpayments, and late transfers.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(["all", "review", "verified", "open"] as const).map((tab) => (
              <Button
                key={tab}
                size="sm"
                variant={orderFilter === tab ? "brand" : "outline"}
                onClick={() => setOrderFilter(tab)}
              >
                {tab === "all"
                  ? "All"
                  : tab === "review"
                    ? `Review (${data.summary.manualReviewCount})`
                    : tab === "verified"
                      ? "Verified"
                      : "Open"}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {filteredOrders.length === 0 ? (
            <p className="text-xs text-muted">No crypto payment orders match this filter yet.</p>
          ) : (
            filteredOrders.map((o) => {
              const isOpenResolve = resolvingRef === o.uniqueReference;
              return (
                <div key={o.id} className="rounded-xl border p-3.5 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-navy-950">{o.uniqueReference}</span>
                      <Badge variant={orderBadgeVariant(o.paymentStatus)}>{o.paymentStatus}</Badge>
                      <span className="text-muted">
                        {CRYPTO_NETWORKS[o.network].name} · {o.expectedAmountDisplay} {o.tokenSymbol}
                      </span>
                    </div>
                    <span className="text-muted">{formatDate(o.createdAt)}</span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-muted">
                    <span>Buyer: {o.buyerEmail}</span>
                    {o.receivedAmountAtomic && (
                      <span>
                        Received: <strong>{formatAtomicAmount(o.receivedAmountAtomic, o.tokenDecimals)} {o.tokenSymbol}</strong>
                      </span>
                    )}
                    <span>
                      Confirmations: {o.confirmations}/{o.requiredConfirmations} ({o.confirmationStatus})
                    </span>
                  </div>

                  {o.transactionHash && (
                    <div className="flex items-center gap-2">
                      <a
                        href={explorerTxUrl(o.network, o.transactionHash)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[11px] text-brand-700 hover:underline break-all"
                      >
                        <ExternalLink className="size-3 shrink-0" /> {o.transactionHash}
                      </a>
                    </div>
                  )}

                  {o.statusReason && (
                    <p className="text-navy-800">{o.statusReason}</p>
                  )}

                  {o.paymentStatus !== "verified" && o.paymentStatus !== "refunded" && (
                    <div className="pt-1">
                      {!isOpenResolve ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setResolvingRef(o.uniqueReference);
                            setResolveTxHash(o.transactionHash || "");
                            setResolveNote("");
                          }}
                        >
                          <ShieldAlert className="size-3.5" /> Manual resolution
                        </Button>
                      ) : (
                        <div className="mt-2 rounded-lg border bg-surface p-3 space-y-2.5">
                          <p className="font-medium text-navy-950">Audited manual resolution for {o.uniqueReference}</p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            <div>
                              <Label className="text-[11px]">Verified on-chain tx hash (required to approve)</Label>
                              <Input
                                value={resolveTxHash}
                                onChange={(e) => setResolveTxHash(e.target.value)}
                                placeholder={o.network === "solana" ? "Solana signature..." : "0x..."}
                                className="mt-1 font-mono text-xs"
                              />
                            </div>
                            <div>
                              <Label className="text-[11px]">Documented reason (recorded in audit log)</Label>
                              <Input
                                value={resolveNote}
                                onChange={(e) => setResolveNote(e.target.value)}
                                placeholder="e.g. Verified late exact transfer on explorer"
                                className="mt-1 text-xs"
                              />
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              variant="brand"
                              disabled={busyKey === `resolve:${o.uniqueReference}`}
                              onClick={() => submitManualResolution(o.uniqueReference, "approve_and_unlock")}
                            >
                              <ShieldCheck /> Approve & unlock report
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyKey === `resolve:${o.uniqueReference}`}
                              onClick={() => submitManualResolution(o.uniqueReference, "mark_failed")}
                            >
                              Mark failed
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyKey === `resolve:${o.uniqueReference}`}
                              onClick={() => submitManualResolution(o.uniqueReference, "mark_refunded")}
                            >
                              <AlertTriangle /> Mark refunded
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setResolvingRef(null)}>
                              Cancel
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Admin Audit Log */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Crypto Admin Audit Log</CardTitle>
          <CardDescription>Immutable log of receiving address changes, kill switch actions, token approvals, and manual resolutions.</CardDescription>
        </CardHeader>
        <CardContent>
          {data.auditLogs.length === 0 ? (
            <p className="text-xs text-muted">No crypto admin changes recorded yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {data.auditLogs.slice(0, 20).map((log) => (
                <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                  <div>
                    <span className="font-mono font-medium text-navy-950">{log.action}</span>{" "}
                    <span className="text-muted">({log.targetType}: {log.targetId})</span>
                    {log.note && <p className="text-muted">{log.note}</p>}
                  </div>
                  <span className="text-muted">{formatDate(log.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
