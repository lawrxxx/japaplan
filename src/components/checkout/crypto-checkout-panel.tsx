"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  ExternalLink,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import type { CryptoNetworkId, CryptoPaymentStatus, CryptoTokenSymbol } from "@/data/crypto-registry";
import {
  detectWalletSupport,
  sendEvmTokenPayment,
  sendSolanaTokenPayment,
} from "@/lib/crypto-wallet-client";
import { verifyPayment } from "@/lib/payments-client";
import { cn } from "@/lib/utils";

export interface PublicCryptoNetworkOption {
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
    standard: string;
    decimals: 6 | 18;
    contractOrMint: string;
    isBridged: boolean;
  }>;
}

export interface CryptoOrderPayload {
  id: string;
  uniqueReference: string;
  network: CryptoNetworkId;
  networkName: string;
  chainIdOrCluster: string;
  evmChainId: number | null;
  evmChainIdHex: string | null;
  nativeGasSymbol: string;
  tokenSymbol: CryptoTokenSymbol;
  tokenContractOrMint: string;
  tokenDecimals: 6 | 18;
  expectedAmountDisplay: string;
  expectedAmountAtomic: string;
  expectedCurrency: string;
  receivingAddress: string;
  solanaReferencePubkey: string | null;
  quoteExpiresAt: string;
  paymentStatus: CryptoPaymentStatus;
  confirmationStatus: string;
  confirmations: number;
  requiredConfirmations: number;
  transactionHash: string | null;
  explorerUrl: string | null;
  explorerName: string;
  statusReason: string | null;
  reportToken: string | null;
  verifiedAt: string | null;
  createdAt: string;
  qrUri: string;
}

const ACTIVE_ORDER_KEY = "japaplan_active_crypto_order_ref";

/** Outcomes where nothing was unlocked and the customer needs to act (new payment or support). */
const FAILED_STATUSES = new Set<CryptoPaymentStatus>(["failed", "underpaid", "overpaid", "manual_review", "refunded"]);

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function statusMeta(status: CryptoPaymentStatus): { label: string; variant: "brand" | "warn" | "danger" | "outline" } {
  switch (status) {
    case "verified":
      return { label: "Verified on-chain", variant: "brand" };
    case "confirming":
      return { label: "Confirming on-chain", variant: "warn" };
    case "detecting":
      return { label: "Checking transaction", variant: "warn" };
    case "awaiting_payment":
    case "created":
      return { label: "Awaiting transfer", variant: "outline" };
    case "manual_review":
    case "overpaid":
      return { label: "Payment not matched", variant: "danger" };
    case "expired":
      return { label: "Quote expired", variant: "danger" };
    case "underpaid":
      return { label: "Underpaid", variant: "danger" };
    case "failed":
      return { label: "Failed", variant: "danger" };
    case "refunded":
      return { label: "Refunded", variant: "outline" };
  }
}

export function CryptoCheckoutPanel(props: {
  networks: PublicCryptoNetworkOption[];
  email: string;
  emailValid: boolean;
  reportToken?: string;
  onEmailInvalid: () => void;
  onUnlocked: (reference: string, reportToken: string | null) => void;
}) {
  const { networks, email, emailValid, reportToken, onEmailInvalid, onUnlocked } = props;

  const [selectedNetwork, setSelectedNetwork] = useState<CryptoNetworkId>(networks[0]?.network ?? "solana");
  const currentNet = networks.find((n) => n.network === selectedNetwork) ?? networks[0];
  const [selectedToken, setSelectedToken] = useState<CryptoTokenSymbol>(currentNet?.tokens[0]?.symbol ?? "USDC");

  const [order, setOrder] = useState<CryptoOrderPayload | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [creating, setCreating] = useState(false);
  const [walletBusy, setWalletBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [manualTx, setManualTx] = useState("");
  const [submittingTx, setSubmittingTx] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "info" | "warn" | "danger" | "success"; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string>("");
  const [remainingMs, setRemainingMs] = useState<number>(0);
  // Once the customer picks a payment method, only that method is shown until it fails or they switch.
  const [payMethod, setPayMethod] = useState<"wallet" | "manual" | null>(null);
  const [walletFailed, setWalletFailed] = useState(false);
  const unlockedNotified = useRef(false);

  // Keep selectedToken valid whenever the user switches networks.
  useEffect(() => {
    if (!currentNet) return;
    if (!currentNet.tokens.some((t) => t.symbol === selectedToken)) {
      setSelectedToken(currentNet.tokens[0]?.symbol ?? "USDC");
    }
  }, [currentNet, selectedToken]);

  // Restore any active crypto order if the customer left checkout and returned.
  useEffect(() => {
    try {
      const savedRef = window.localStorage.getItem(ACTIVE_ORDER_KEY);
      if (!savedRef) return;
      fetch(`/api/payments/crypto/orders/${encodeURIComponent(savedRef)}`, { cache: "no-store" })
        .then(async (res) => {
          if (!res.ok) {
            window.localStorage.removeItem(ACTIVE_ORDER_KEY);
            return;
          }
          const body = (await res.json()) as { order?: CryptoOrderPayload };
          if (body.order) {
            setOrder(body.order);
          }
        })
        .catch(() => {});
    } catch {
      // Storage unavailable.
    }
  }, []);

  // Generate QR code image whenever the active order changes.
  useEffect(() => {
    if (!order?.qrUri) {
      setQrDataUrl("");
      return;
    }
    let active = true;
    QRCode.toDataURL(order.qrUri, { width: 220, margin: 1, errorCorrectionLevel: "M" })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [order?.qrUri]);

  // Countdown timer for the locked 15-minute quote.
  useEffect(() => {
    if (!order) return;
    const tick = () => {
      const diff = new Date(order.quoteExpiresAt).getTime() - Date.now();
      setRemainingMs(Math.max(0, diff));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [order]);

  const handleVerifiedOrder = useCallback(
    async (verifiedOrder: CryptoOrderPayload) => {
      if (unlockedNotified.current) return;
      unlockedNotified.current = true;
      try {
        window.localStorage.removeItem(ACTIVE_ORDER_KEY);
      } catch {}
      // Sync into shared client entitlements store so dashboard, reports & PDF access update immediately.
      await verifyPayment(verifiedOrder.uniqueReference).catch(() => {});
      onUnlocked(verifiedOrder.uniqueReference, verifiedOrder.reportToken);
    },
    [onUnlocked],
  );

  const pollOrder = useCallback(
    async (reference: string, showSpinner = false) => {
      if (showSpinner) setChecking(true);
      try {
        const res = await fetch(`/api/payments/crypto/orders/${encodeURIComponent(reference)}`, {
          cache: "no-store",
        });
        const body = (await res.json()) as {
          order?: CryptoOrderPayload;
          unlocked?: boolean;
          rpcUnavailable?: boolean;
          error?: string;
        };
        if (!res.ok || !body.order) {
          if (showSpinner) setFeedback({ kind: "warn", text: body.error || "Could not refresh payment status right now." });
          return;
        }
        setOrder(body.order);
        if (body.rpcUnavailable) {
          setFeedback({
            kind: "warn",
            text: "Blockchain network check is temporarily slow. Your order is saved and we will keep checking automatically.",
          });
        } else if (body.order.paymentStatus === "verified" && body.unlocked) {
          setFeedback({ kind: "success", text: "Payment verified on-chain. Your Full Migration Report is now unlocked." });
          await handleVerifiedOrder(body.order);
        }
      } catch {
        if (showSpinner) setFeedback({ kind: "warn", text: "Connection issue while checking status. Try again in a moment." });
      } finally {
        if (showSpinner) setChecking(false);
      }
    },
    [handleVerifiedOrder],
  );

  // Poll automatically while an order is waiting or confirming.
  useEffect(() => {
    if (!order) return;
    const pollable =
      order.paymentStatus === "awaiting_payment" ||
      order.paymentStatus === "detecting" ||
      order.paymentStatus === "confirming";
    if (!pollable) return;
    const id = window.setInterval(() => {
      void pollOrder(order.uniqueReference, false);
    }, 6500);
    return () => window.clearInterval(id);
  }, [order, pollOrder]);

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(""), 2200);
    } catch {
      // Clipboard unavailable.
    }
  };

  const createQuote = async () => {
    if (!currentNet) return;
    if (!emailValid) {
      onEmailInvalid();
      return;
    }
    setCreating(true);
    setFeedback(null);
    unlockedNotified.current = false;
    try {
      const res = await fetch("/api/payments/crypto/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          network: currentNet.network,
          token: selectedToken,
          reportToken,
        }),
      });
      const body = (await res.json()) as { order?: CryptoOrderPayload; error?: string };
      if (!res.ok || !body.order) {
        setFeedback({ kind: "danger", text: body.error || "Could not create your crypto payment quote." });
        return;
      }
      setOrder(body.order);
      setManualTx("");
      setPayMethod(null);
      setWalletFailed(false);
      try {
        window.localStorage.setItem(ACTIVE_ORDER_KEY, body.order.uniqueReference);
      } catch {}
    } catch {
      setFeedback({ kind: "danger", text: "Network error while creating your payment quote. Please try again." });
    } finally {
      setCreating(false);
    }
  };

  const startFreshQuote = () => {
    try {
      window.localStorage.removeItem(ACTIVE_ORDER_KEY);
    } catch {}
    setOrder(null);
    setManualTx("");
    setFeedback(null);
    setPayMethod(null);
    setWalletFailed(false);
    unlockedNotified.current = false;
  };

  const submitTxHash = async (txHash: string) => {
    if (!order) return;
    setSubmittingTx(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/payments/crypto/orders/${encodeURIComponent(order.uniqueReference)}/submit-tx`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ txHash: txHash.trim() }),
      });
      const body = (await res.json()) as { order?: CryptoOrderPayload; unlocked?: boolean; error?: string };
      if (!res.ok || !body.order) {
        setFeedback({ kind: "danger", text: body.error || "Could not verify that transaction hash." });
        return;
      }
      setOrder(body.order);
      if (body.order.paymentStatus === "verified" && body.unlocked) {
        setFeedback({ kind: "success", text: "Payment verified on-chain. Your Full Migration Report is now unlocked." });
        await handleVerifiedOrder(body.order);
      } else if (!FAILED_STATUSES.has(body.order.paymentStatus)) {
        setFeedback({
          kind: "info",
          text: body.order.statusReason || "Transaction received. Waiting for independent on-chain confirmation.",
        });
      }
    } catch {
      setFeedback({ kind: "danger", text: "Could not submit your transaction right now. Try again shortly." });
    } finally {
      setSubmittingTx(false);
    }
  };

  const payWithConnectedWallet = async () => {
    if (!order) return;
    setWalletBusy(true);
    setFeedback(null);
    try {
      if (order.network === "solana") {
        const { signature } = await sendSolanaTokenPayment({ uniqueReference: order.uniqueReference });
        setManualTx(signature);
        await submitTxHash(signature);
      } else {
        const { txHash } = await sendEvmTokenPayment({
          network: order.network,
          tokenContract: order.tokenContractOrMint,
          recipientAddress: order.receivingAddress,
          amountAtomic: order.expectedAmountAtomic,
        });
        setManualTx(txHash);
        await submitTxHash(txHash);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Wallet payment was not completed.";
      setWalletFailed(true);
      setFeedback({ kind: "warn", text: `${msg} Nothing was charged. Try again, or pay by QR code or manual transfer instead.` });
    } finally {
      setWalletBusy(false);
    }
  };

  if (!networks.length) {
    return (
      <Alert variant="warn">
        <p>Crypto payments are temporarily paused. Choose Paystack or Bachs above to unlock your report now.</p>
      </Alert>
    );
  }

  // ==================== STEP 1: SELECT NETWORK & TOKEN ====================
  if (!order) {
    const selectedTokenSpec = currentNet?.tokens.find((t) => t.symbol === selectedToken) ?? currentNet?.tokens[0];
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-200 bg-brand-50/60 p-3.5 text-sm">
          <div>
            <p className="font-semibold text-navy-950">Crypto price: $2.50</p>
            <p className="text-xs text-muted">
              Paid in USDC or USDT. Your checkout gets its own exact amount (for example 2.500137) so we can match your payment automatically.
            </p>
          </div>
          <Badge variant="brand">$2.50</Badge>
        </div>

        {/* Network selection */}
        <fieldset className="space-y-2.5">
          <legend className="text-sm font-medium text-navy-900">1. Choose mainnet network</legend>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {networks.map((net) => {
              const active = net.network === currentNet?.network;
              return (
                <button
                  key={net.network}
                  type="button"
                  onClick={() => {
                    setSelectedNetwork(net.network);
                    setFeedback(null);
                  }}
                  className={cn(
                    "rounded-xl border p-3.5 text-left transition-colors",
                    active ? "border-navy-950 bg-surface ring-1 ring-navy-950" : "hover:bg-surface/60",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-navy-950">{net.name}</span>
                    <span className="font-mono text-xs text-muted">
                      {net.kind === "solana" ? "Mainnet" : `Chain ${net.evmChainId}`}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted">{net.feeHint}</p>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Token selection */}
        {currentNet && (
          <fieldset className="space-y-2.5">
            <legend className="text-sm font-medium text-navy-900">2. Choose stablecoin</legend>
            <div className="grid grid-cols-2 gap-2.5">
              {currentNet.tokens.map((tok) => {
                const active = tok.symbol === selectedToken;
                return (
                  <button
                    key={tok.symbol}
                    type="button"
                    onClick={() => {
                      setSelectedToken(tok.symbol);
                      setFeedback(null);
                    }}
                    className={cn(
                      "rounded-xl border p-3.5 text-left transition-colors",
                      active ? "border-navy-950 bg-surface ring-1 ring-navy-950" : "hover:bg-surface/60",
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-semibold text-navy-950">2.50 {tok.symbol}</span>
                      <Badge variant="outline" className="text-xs">{tok.standard}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {tok.isBridged ? `Canonical bridged ${tok.symbol} on ${currentNet.name}` : `Official ${tok.symbol} on ${currentNet.name}`}
                    </p>
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        {currentNet && selectedTokenSpec && (
          <div className="rounded-xl border bg-surface/70 p-3.5 text-xs text-navy-800 space-y-1">
            <p className="font-medium text-navy-950">Exact transfer details</p>
            <p>
              Amount: <strong>about 2.50 {selectedTokenSpec.symbol}</strong> on <strong>{currentNet.name} Mainnet</strong>. Your exact amount is shown on the next step and stays valid for 15 minutes.
            </p>
            <p className="text-muted">{currentNet.phantomWalletNote}</p>
          </div>
        )}

        {feedback && (
          <Alert variant={feedback.kind}>
            <p>{feedback.text}</p>
          </Alert>
        )}

        <Button
          type="button"
          variant="brand"
          size="lg"
          className="w-full"
          disabled={creating || !currentNet}
          onClick={createQuote}
        >
          {creating ? <Loader2 className="animate-spin" /> : <Coins />}
          {creating ? "Creating $2.50 quote..." : `Continue with 2.50 ${selectedToken} on ${currentNet?.name ?? ""}`}
        </Button>
      </div>
    );
  }

  // ==================== STEP 2: ACTIVE PAYMENT ORDER ====================
  const meta = statusMeta(order.paymentStatus);
  const isVerified = order.paymentStatus === "verified";
  const isExpired = order.paymentStatus === "expired" || (remainingMs === 0 && !order.transactionHash && !isVerified);
  const wallet = detectWalletSupport(order.network);
  const isFailed = FAILED_STATUSES.has(order.paymentStatus);
  const txPasteBox = (
    <div className="rounded-xl border bg-white p-4 space-y-2.5">
      <Label htmlFor="crypto-tx-hash" className="text-xs font-medium text-navy-900">
        Already sent? Paste your {order.network === "solana" ? "Solana signature" : "transaction hash"} to confirm faster
      </Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="crypto-tx-hash"
          value={manualTx}
          onChange={(e) => setManualTx(e.target.value)}
          placeholder={order.network === "solana" ? "Solana Base58 signature..." : "0x..."}
          className="font-mono text-xs"
        />
        <Button
          type="button"
          variant="outline"
          disabled={submittingTx || !manualTx.trim()}
          onClick={() => submitTxHash(manualTx)}
          className="shrink-0"
        >
          {submittingTx ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
          {submittingTx ? "Verifying..." : "Verify hash"}
        </Button>
      </div>
      <p className="text-[11px] text-muted">
        You can also close this page. We keep checking in the background and unlock your report once the payment is confirmed. Open your saved report link to download the PDF.
      </p>
    </div>
  );
  // A transaction is already attached and being checked: show progress only, not payment methods.
  const isChecking =
    !isVerified && !isFailed && Boolean(order.transactionHash) &&
    (order.paymentStatus === "detecting" || order.paymentStatus === "confirming");

  return (
    <div className="space-y-4">
      {/* Order summary header */}
      <div className="rounded-xl border bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted">
              {order.networkName} Mainnet · {order.tokenSymbol}
            </p>
            <p className="mt-0.5 text-xl font-semibold text-navy-950">
              {order.expectedAmountDisplay} {order.tokenSymbol}{" "}
              <span className="text-sm font-normal text-muted">($2.50)</span>
            </p>
          </div>
          <Badge variant={meta.variant}>{meta.label}</Badge>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-xs text-muted">
          <span>
            Reference: <strong className="font-mono text-navy-900">{order.uniqueReference}</strong>
          </span>
          {!isVerified && (
            <span className="inline-flex items-center gap-1 font-mono">
              <Clock className="size-3.5" />
              {isExpired ? "Quote expired" : `Expires in ${formatCountdown(remainingMs)}`}
            </span>
          )}
        </div>

        {order.paymentStatus === "confirming" && (
          <p className="text-xs font-medium text-warn-700">
            Confirmations: {order.confirmations} / {order.requiredConfirmations} ({order.confirmationStatus})
          </p>
        )}

        {order.statusReason && !isVerified && !isFailed && (
          <p className="text-xs text-navy-800">{order.statusReason}</p>
        )}

        {order.explorerUrl && (
          <a
            href={order.explorerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
          >
            <ExternalLink className="size-3.5" /> View transaction on {order.explorerName}
          </a>
        )}
      </div>

      {feedback && (
        <Alert variant={feedback.kind}>
          <p>{feedback.text}</p>
        </Alert>
      )}

      {/* Unlocked success panel */}
      {isVerified ? (
        <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-brand-700" />
            <div className="text-sm">
              <p className="font-semibold text-navy-950">Payment confirmed on {order.networkName}</p>
              <p className="mt-0.5 text-xs text-navy-800">
                Your Full Migration Report and PDF download are now unlocked. Keep reference{" "}
                <span className="font-mono font-semibold">{order.uniqueReference}</span> if you ever need to restore on another device.
              </p>
            </div>
          </div>
          <Button asChild variant="brand" className="w-full">
            <Link
              href={
                order.reportToken
                  ? `/report/${encodeURIComponent(order.reportToken)}?ref=${encodeURIComponent(order.uniqueReference)}`
                  : "/dashboard"
              }
            >
              Open my Full Migration Report
            </Link>
          </Button>
        </div>
      ) : isExpired ? (
        <div className="space-y-3 rounded-xl border border-warn-200 bg-warn-50 p-4 text-sm">
          <p className="font-medium text-navy-950">This 15-minute payment quote has expired.</p>
          <p className="text-xs text-navy-800">
            Do not send funds to an expired quote. If you already sent the exact amount, paste your transaction below, or do nothing: we keep checking for a day and unlock your report.
          </p>
          {order.statusReason && <p className="text-xs text-navy-800">{order.statusReason}</p>}
          {txPasteBox}
          <Button type="button" variant="brand" className="w-full" onClick={startFreshQuote}>
            Generate a fresh $2.50 quote
          </Button>
        </div>
      ) : isFailed ? (
        <div className="space-y-3 rounded-xl border border-danger-200 bg-danger-50 p-4 text-sm" role="alert">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-danger-600" />
            <div>
              <p className="font-semibold text-navy-950">
                {order.paymentStatus === "underpaid" ? "Payment was less than the amount due" : "Payment not accepted"}
              </p>
              <p className="mt-0.5 text-xs text-navy-800">
                {order.statusReason || "This payment could not be verified."} Your report has not been unlocked.
              </p>
              <p className="mt-1 text-xs text-navy-800">
                Payment reference: <span className="font-mono font-semibold">{order.uniqueReference}</span>
              </p>
            </div>
          </div>
          {txPasteBox}
          <Button type="button" variant="brand" className="w-full" onClick={startFreshQuote}>
            Start a new payment
          </Button>
        </div>
      ) : isChecking ? (
        <div className="flex items-start gap-2.5 rounded-xl border bg-surface p-4 text-sm">
          <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-brand-700" />
          <div>
            <p className="font-medium text-navy-950">Checking your payment on {order.networkName}</p>
            <p className="mt-0.5 text-xs text-navy-800">
              This usually takes under a minute. You can keep this page open or close it: your report unlocks automatically and you can download it as a PDF.
            </p>
          </div>
        </div>
      ) : payMethod === null ? (
        <fieldset className="space-y-2.5">
          <legend className="text-sm font-medium text-navy-900">How would you like to pay?</legend>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setPayMethod("wallet");
                setFeedback(null);
              }}
              className="rounded-xl border p-3.5 text-left transition-colors hover:bg-surface/60"
            >
              <span className="flex items-center gap-2 font-medium text-navy-950">
                <Wallet className="size-4 text-brand-700" /> Connected wallet
              </span>
              <span className="mt-1 block text-xs text-muted">Approve the exact amount in {wallet.walletLabel}.</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPayMethod("manual");
                setFeedback(null);
              }}
              className="rounded-xl border p-3.5 text-left transition-colors hover:bg-surface/60"
            >
              <span className="flex items-center gap-2 font-medium text-navy-950">
                <QrCode className="size-4 text-brand-700" /> QR code or manual transfer
              </span>
              <span className="mt-1 block text-xs text-muted">Scan or copy the address and exact amount.</span>
            </button>
          </div>
        </fieldset>
      ) : payMethod === "wallet" ? (
        <>
          {/* Method A: Connect Wallet */}
          <div className="rounded-xl border bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wallet className="size-4 text-brand-700" />
                <p className="text-sm font-semibold text-navy-950">Pay with connected wallet</p>
              </div>
              <Badge variant="outline" className="text-xs">{wallet.walletLabel}</Badge>
            </div>
            <p className="text-xs text-muted">
              Connect Phantom (or a compatible {order.networkName} wallet) to sign the exact{" "}
              <strong>{order.expectedAmountDisplay} {order.tokenSymbol}</strong> transfer. JapaPlan never asks for your seed phrase or private key.
            </p>
            <Button
              type="button"
              variant="brand"
              className="w-full"
              disabled={walletBusy || submittingTx}
              onClick={payWithConnectedWallet}
            >
              {walletBusy ? <Loader2 className="animate-spin" /> : <Wallet />}
              {walletBusy
                ? "Waiting for wallet approval..."
                : `Connect ${wallet.walletLabel} & pay ${order.expectedAmountDisplay} ${order.tokenSymbol}`}
            </Button>
          </div>

          {walletFailed && (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => {
                setPayMethod("manual");
                setWalletFailed(false);
                setFeedback(null);
              }}
            >
              <QrCode /> Pay by QR code or manual transfer instead
            </Button>
          )}
        </>
      ) : (
        <>
          {/* Method B: QR Code / Manual Transfer */}
          <div className="rounded-xl border bg-white p-4 space-y-3">
            <div className="flex items-center gap-2">
              <QrCode className="size-4 text-brand-700" />
              <p className="text-sm font-semibold text-navy-950">QR code or manual transfer</p>
            </div>

            {qrDataUrl && (
              <div className="flex flex-col items-center gap-2 rounded-xl border bg-surface/60 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt={`QR code to pay ${order.expectedAmountDisplay} ${order.tokenSymbol} on ${order.networkName}`}
                  width={200}
                  height={200}
                  className="rounded-lg bg-white p-2"
                />
                <p className="text-center text-xs text-muted">
                  Scan with Phantom or a compatible {order.networkName} wallet
                </p>
              </div>
            )}

            <div className="space-y-2 text-xs">
              <div className="rounded-lg border bg-surface/50 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Receiving address ({order.networkName} mainnet)</span>
                  <button
                    type="button"
                    onClick={() => copyValue("address", order.receivingAddress)}
                    className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline"
                  >
                    {copiedKey === "address" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {copiedKey === "address" ? "Copied" : "Copy address"}
                  </button>
                </div>
                <p className="mt-1 break-all font-mono text-xs text-navy-950">{order.receivingAddress}</p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border bg-surface/50 p-2.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-muted">Exact amount</span>
                    <button
                      type="button"
                      onClick={() => copyValue("amount", order.expectedAmountDisplay)}
                      className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline"
                    >
                      {copiedKey === "amount" ? <Check className="size-3" /> : <Copy className="size-3" />}
                      {copiedKey === "amount" ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <p className="mt-1 font-mono font-semibold text-navy-950">
                    {order.expectedAmountDisplay} {order.tokenSymbol}
                  </p>
                </div>

                <div className="rounded-lg border bg-surface/50 p-2.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-muted">Payment reference</span>
                    <button
                      type="button"
                      onClick={() => copyValue("ref", order.uniqueReference)}
                      className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline"
                    >
                      {copiedKey === "ref" ? <Check className="size-3" /> : <Copy className="size-3" />}
                      {copiedKey === "ref" ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <p className="mt-1 truncate font-mono text-xs font-semibold text-navy-950">{order.uniqueReference}</p>
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-warn-200 bg-warn-50 p-2.5 text-xs text-navy-800">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn-700" />
              <p>
                Send <strong>exact {order.expectedAmountDisplay} {order.tokenSymbol}</strong> on{" "}
                <strong>{order.networkName} Mainnet</strong> only. Do not send native {order.nativeGasSymbol} or tokens on another network.
                Exchanges often deduct a withdrawal fee: add it on top so exactly {order.expectedAmountDisplay} {order.tokenSymbol} arrives.
              </p>
            </div>
          </div>
          {txPasteBox}
        </>
      )}

      {!isVerified && !isFailed && !isExpired && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={checking}
            onClick={() => pollOrder(order.uniqueReference, true)}
          >
            {checking ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            Check payment status
          </Button>
          {payMethod !== null && !isChecking && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setPayMethod(payMethod === "wallet" ? "manual" : "wallet");
                setWalletFailed(false);
                setFeedback(null);
              }}
            >
              {payMethod === "wallet" ? "Pay by QR code instead" : "Pay with connected wallet instead"}
            </Button>
          )}
          <Button type="button" variant="ghost" size="sm" onClick={startFreshQuote}>
            Change network or token
          </Button>
        </div>
      )}
    </div>
  );
}
