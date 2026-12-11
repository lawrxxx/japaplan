"use client";

import { useCallback, useEffect, useState } from "react";
import { CreditCard, Loader2, Lock, LogOut, Mail, RefreshCw, Send, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { countries, countryName } from "@/data/countries";
import { EDUCATION_LABEL, hasRegulatedProfession, professionalFieldDisplay, registrationSummary } from "@/lib/qualifications";
import { CryptoAdminPanel } from "@/components/admin/crypto-admin-panel";
import { formatDate, formatNaira } from "@/lib/utils";
import type { CountrySlug, MigrationProfile } from "@/lib/types";

type DeliveryStatus = "queued" | "accepted" | "delivered" | "bounced" | "failed" | "simulated" | "unconfigured" | "sent";
type PurchaseStatus = "initiated" | "pending" | "verified" | "failed" | "expired" | "cancelled" | "underpaid" | "overpaid" | "manual_review" | "refunded";

interface LeadRow {
  id: string;
  firstName: string;
  email: string;
  whatsappNumber: string;
  interestedCountries: CountrySlug[];
  profile?: MigrationProfile;
  assessmentCompletedAt: string | null;
  freeReportToken: string | null;
  freeReportGeneratedAt: string | null;
  emailDeliveryStatus?: DeliveryStatus | null;
  emailDeliveryError?: string | null;
  emailMarketingConsent: boolean;
  whatsappConsent: boolean;
  unsubscribedEmailAt: string | null;
  unsubscribedWhatsappAt: string | null;
  followupsSent: Record<string, string | undefined>;
  purchased: boolean;
  purchaseDate: string | null;
  purchaseReference: string | null;
  purchaseAmountNgn: number | null;
  createdAt: string;
}

interface AnalyticsSummary {
  totalAssessmentsStarted: number;
  completedAssessments: number;
  freeReportsGenerated: number;
  freeReportsViewed: number;
  totalLeads: number;
  contactCaptureRate: number;
  emailOptInCount: number;
  emailOptInRate: number;
  whatsappOptInCount: number;
  whatsappOptInRate: number;
  checkoutInitiated: number;
  verifiedPurchases: number;
  freeToPaidRate: number;
  emailToPurchaseCount: number;
  emailToPurchaseRate: number;
  followupEmailsSent: number;
  followupWhatsappSent: number;
  fullReportsAccessed: number;
  revenueNgn: number;
}

interface DeliveryRow {
  id: string;
  channel: "email" | "whatsapp";
  step: string;
  to: string;
  subject?: string;
  preview: string;
  status: DeliveryStatus;
  providerId?: string;
  error?: string;
  attemptCount?: number;
  sentAt?: string;
  deliveredAt?: string;
  createdAt: string;
}

interface PurchaseRow {
  id: string;
  provider: string;
  reference: string;
  productId: string;
  email?: string;
  amountNgn: number;
  currency: string;
  status: PurchaseStatus;
  verifiedAt: string | null;
  createdAt: string;
}

interface AdminPayload {
  leads: LeadRow[];
  analytics: AnalyticsSummary;
  deliveries: DeliveryRow[];
  purchases?: PurchaseRow[];
  status: {
    storeDriver: "neon" | "redis" | "local-file" | "memory";
    emailConfigured: boolean;
    whatsappConfigured: boolean;
  };
}

function deliveryBadgeVariant(status?: DeliveryStatus | null): "brand" | "danger" | "warn" | "outline" {
  if (status === "delivered" || status === "accepted" || status === "sent") return "brand";
  if (status === "bounced" || status === "failed" || status === "unconfigured") return "danger";
  if (status === "queued") return "warn";
  return "outline";
}

function purchaseBadgeVariant(status: PurchaseStatus): "brand" | "danger" | "warn" | "outline" {
  if (status === "verified") return "brand";
  if (status === "pending") return "warn";
  return "danger";
}

function followupSummary(l: LeadRow): string {
  if (l.purchased) return "Stopped (purchased)";
  const sent = Object.keys(l.followupsSent || {}).filter((k) => Boolean(l.followupsSent[k]));
  if (!sent.length) return "None sent yet";
  return sent.join(", ");
}

export function AdminView() {
  const [authState, setAuthState] = useState<"checking" | "locked" | "ready">("checking");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [data, setData] = useState<AdminPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [countryFilter, setCountryFilter] = useState("");
  const [freeReportFilter, setFreeReportFilter] = useState("");
  const [consentFilter, setConsentFilter] = useState("");
  const [purchasedFilter, setPurchasedFilter] = useState("");
  const [adSpendNgn, setAdSpendNgn] = useState("");
  const [runMsg, setRunMsg] = useState("");
  const [runningFollowups, setRunningFollowups] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (countryFilter) qs.set("country", countryFilter);
    if (freeReportFilter) qs.set("freeReport", freeReportFilter);
    if (consentFilter) qs.set("consent", consentFilter);
    if (purchasedFilter) qs.set("purchased", purchasedFilter);
    try {
      const res = await fetch(`/api/admin/leads?${qs.toString()}`, { cache: "no-store" });
      if (res.status === 401) {
        setAuthState("locked");
        setData(null);
        return;
      }
      if (res.ok) {
        const body = (await res.json()) as AdminPayload;
        setData(body);
        setAuthState("ready");
      }
    } finally {
      setLoading(false);
    }
  }, [countryFilter, freeReportFilter, consentFilter, purchasedFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError("");
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) {
        setLoginError(body.error || "Incorrect password.");
        return;
      }
      setPassword("");
      await loadData();
    } catch {
      setLoginError("Network error while signing in.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthState("locked");
    setData(null);
  };

  const handleRunFollowups = async () => {
    setRunningFollowups(true);
    setRunMsg("");
    try {
      const res = await fetch("/api/admin/followups/run", { method: "POST" });
      const body = (await res.json()) as { ok?: boolean; checkedLeads?: number; emailsSent?: number; whatsappSent?: number; error?: string };
      if (res.ok && body.ok) {
        setRunMsg(`Checked ${body.checkedLeads ?? 0} lead(s). Sent ${body.emailsSent ?? 0} email(s) and ${body.whatsappSent ?? 0} WhatsApp message(s).`);
        await loadData();
      } else {
        setRunMsg(body.error || "Could not run follow-ups.");
      }
    } finally {
      setRunningFollowups(false);
    }
  };

  if (authState === "checking") {
    return <div className="mx-auto h-64 max-w-md animate-pulse rounded-2xl bg-surface" aria-busy="true" />;
  }

  if (authState === "locked") {
    return (
      <Card className="mx-auto max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="size-4" /> Admin sign in
          </CardTitle>
          <CardDescription>Enter your JapaPlan admin password to view leads and analytics.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="admin-password">Admin password</Label>
              <Input
                id="admin-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            {loginError && (
              <Alert variant="danger" role="alert">
                <p>{loginError}</p>
              </Alert>
            )}
            <Button type="submit" className="w-full" disabled={loggingIn}>
              {loggingIn ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Sign in
            </Button>
          </form>
        </CardContent>
      </Card>
    );
  }

  const a = data?.analytics;
  const spendNum = Number(adSpendNgn.replace(/[^\d]/g, "")) || 0;
  const costPerPurchase = a && a.verifiedPurchases > 0 && spendNum > 0 ? Math.round(spendNum / a.verifiedPurchases) : null;

  return (
    <div className="space-y-6">
      {/* Top toolbar & integration health */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge variant={data?.status.storeDriver === "neon" || data?.status.storeDriver === "redis" ? "brand" : "outline"}>
            Storage:{" "}
            {data?.status.storeDriver === "neon"
              ? "Neon PostgreSQL"
              : data?.status.storeDriver === "redis"
                ? "Upstash Redis"
                : data?.status.storeDriver === "memory"
                  ? "Memory (ephemeral)"
                  : "Local file"}
          </Badge>
          <Badge variant={data?.status.emailConfigured ? "brand" : "danger"}>
            Email: {data?.status.emailConfigured ? "Resend live" : "Not configured"}
          </Badge>
          <Badge variant={data?.status.whatsappConfigured ? "brand" : "outline"}>
            WhatsApp: {data?.status.whatsappConfigured ? "Meta Cloud API live" : "Simulated mode"}
          </Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadData()} disabled={loading}>
            <RefreshCw className={loading ? "animate-spin" : ""} /> Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={handleRunFollowups} disabled={runningFollowups}>
            {runningFollowups ? <Loader2 className="animate-spin" /> : <Send />} Run due follow-ups
          </Button>
          <Button variant="ghost" size="sm" onClick={handleLogout}>
            <LogOut /> Sign out
          </Button>
        </div>
      </div>

      {runMsg && (
        <Alert variant="info" role="status">
          <p>{runMsg}</p>
        </Alert>
      )}

      {/* Analytics summary */}
      {a && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ["Assessments started", String(a.totalAssessmentsStarted)],
              ["Completed assessments", String(a.completedAssessments)],
              ["Free reports generated", String(a.freeReportsGenerated)],
              ["Verified purchases", String(a.verifiedPurchases)],
              ["Revenue generated", formatNaira(a.revenueNgn)],
            ].map(([label, value]) => (
              <Card key={label}>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs">{label}</CardDescription>
                  <CardTitle className="text-2xl tabular-nums">{value}</CardTitle>
                </CardHeader>
              </Card>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ["Contact capture rate", `${a.contactCaptureRate}%`],
              ["Email marketing opt-in", `${a.emailOptInRate}% (${a.emailOptInCount})`],
              ["WhatsApp opt-in", `${a.whatsappOptInRate}% (${a.whatsappOptInCount})`],
              ["Free to paid conversion", `${a.freeToPaidRate}%`],
              ["Email to purchase rate", `${a.emailToPurchaseRate}%`],
            ].map(([label, value]) => (
              <Card key={label}>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs">{label}</CardDescription>
                  <CardTitle className="text-xl tabular-nums">{value}</CardTitle>
                </CardHeader>
              </Card>
            ))}
          </div>

          <Card>
            <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex flex-wrap gap-6 text-xs text-muted">
                <span>Free reports viewed: <strong className="text-navy-950">{a.freeReportsViewed}</strong></span>
                <span>Checkouts started: <strong className="text-navy-950">{a.checkoutInitiated}</strong></span>
                <span>Full reports accessed: <strong className="text-navy-950">{a.fullReportsAccessed}</strong></span>
                <span>Follow-up emails sent: <strong className="text-navy-950">{a.followupEmailsSent}</strong></span>
                <span>WhatsApp follow-ups sent: <strong className="text-navy-950">{a.followupWhatsappSent}</strong></span>
              </div>
              <div className="flex items-end gap-3">
                <div className="w-40 space-y-1">
                  <Label htmlFor="ad-spend" className="text-xs text-muted">Ad spend (₦, optional)</Label>
                  <Input
                    id="ad-spend"
                    inputMode="numeric"
                    className="h-9"
                    value={adSpendNgn}
                    onChange={(e) => setAdSpendNgn(e.target.value)}
                    placeholder="e.g. 50000"
                  />
                </div>
                <div className="text-right text-xs">
                  <p className="text-muted">Cost per purchase</p>
                  <p className="font-semibold text-navy-950">{costPerPurchase != null ? formatNaira(costPerPurchase) : "Add spend & sales"}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters & Lead Table */}
      <Card>
        <CardHeader>
          <CardTitle>Lead management ({data?.leads.length ?? 0})</CardTitle>
          <CardDescription>Filter by country interest, report status, marketing consent or purchase status.</CardDescription>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="f-country" className="text-xs text-muted">Country interest</Label>
              <NativeSelect id="f-country" value={countryFilter} onChange={(e) => setCountryFilter(e.target.value)}>
                <option value="">All countries</option>
                {countries.map((c) => (
                  <option key={c.slug} value={c.slug}>{c.name}</option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label htmlFor="f-report" className="text-xs text-muted">Free report</Label>
              <NativeSelect id="f-report" value={freeReportFilter} onChange={(e) => setFreeReportFilter(e.target.value)}>
                <option value="">All</option>
                <option value="generated">Generated</option>
                <option value="incomplete">Incomplete</option>
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label htmlFor="f-consent" className="text-xs text-muted">Marketing consent</Label>
              <NativeSelect id="f-consent" value={consentFilter} onChange={(e) => setConsentFilter(e.target.value)}>
                <option value="">All</option>
                <option value="email">Email opted in</option>
                <option value="whatsapp">WhatsApp opted in</option>
                <option value="none">No marketing consent</option>
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label htmlFor="f-purchase" className="text-xs text-muted">Purchase status</Label>
              <NativeSelect id="f-purchase" value={purchasedFilter} onChange={(e) => setPurchasedFilter(e.target.value)}>
                <option value="">All</option>
                <option value="yes">Purchased full report</option>
                <option value="no">Not purchased yet</option>
              </NativeSelect>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          <div className="overflow-x-auto border-t">
            <table className="w-full min-w-[1060px] text-left text-sm">
              <thead className="bg-surface text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Name &amp; contact</th>
                  <th className="px-4 py-3 font-medium">Countries</th>
                  <th className="px-4 py-3 font-medium">Assessment</th>
                  <th className="px-4 py-3 font-medium">Free report</th>
                  <th className="px-4 py-3 font-medium">Email delivery</th>
                  <th className="px-4 py-3 font-medium">Consent</th>
                  <th className="px-4 py-3 font-medium">Follow-ups</th>
                  <th className="px-4 py-3 font-medium">Full report</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data?.leads.length ? (
                  data.leads.map((l) => (
                    <tr key={l.id} className="align-top">
                      <td className="px-4 py-3">
                        <p className="font-medium text-navy-950">{l.firstName}</p>
                        <p className="text-xs text-muted">{l.email}</p>
                        {l.whatsappNumber && <p className="text-xs text-muted">{l.whatsappNumber}</p>}
                      </td>
                      <td className="px-4 py-3 text-xs text-navy-800">
                        {l.interestedCountries.length ? l.interestedCountries.map((c) => countryName(c)).join(", ") : "All 5"}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted">
                        <p>{l.assessmentCompletedAt ? formatDate(l.assessmentCompletedAt) : "Incomplete"}</p>
                        {l.profile?.education && (
                          <p className="mt-1 font-medium text-navy-900">{EDUCATION_LABEL[l.profile.education]}</p>
                        )}
                        {l.profile && hasRegulatedProfession(l.profile) && (
                          <p className="mt-0.5 text-[11px] text-navy-700">
                            {professionalFieldDisplay(l.profile)} · {registrationSummary(l.profile)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {l.freeReportGeneratedAt ? (
                          <Badge variant="brand">Generated</Badge>
                        ) : (
                          <Badge variant="outline">Pending</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <Badge variant={deliveryBadgeVariant(l.emailDeliveryStatus)}>
                          {l.emailDeliveryStatus ?? "pending"}
                        </Badge>
                        {l.emailDeliveryError && (
                          <p className="mt-1 max-w-[180px] truncate text-[11px] text-danger-600" title={l.emailDeliveryError}>
                            {l.emailDeliveryError}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs space-y-1">
                        <div>
                          Email:{" "}
                          <span className="font-medium">
                            {l.unsubscribedEmailAt ? "Unsubscribed" : l.emailMarketingConsent ? "Opted in" : "No"}
                          </span>
                        </div>
                        <div>
                          WhatsApp:{" "}
                          <span className="font-medium">
                            {l.unsubscribedWhatsappAt ? "Unsubscribed" : l.whatsappConsent ? "Opted in" : "No"}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted">{followupSummary(l)}</td>
                      <td className="px-4 py-3 text-xs">
                        {l.purchased ? (
                          <div>
                            <Badge variant="brand">Purchased</Badge>
                            <p className="mt-1 text-muted">{formatDate(l.purchaseDate)}</p>
                          </div>
                        ) : (
                          <span className="text-muted">Not yet</span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-sm text-muted">
                      No leads match these filters yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Recent Bachs purchases */}
      {data && (data.purchases?.length ?? 0) > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CreditCard className="size-4" /> Recent purchases ({data.purchases?.length ?? 0})
            </CardTitle>
            <CardDescription>Server-verified Bachs checkout sessions and payment statuses.</CardDescription>
          </CardHeader>
          <CardContent className="p-0 sm:p-0">
            <div className="overflow-x-auto border-t">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="bg-surface uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium">Buyer email</th>
                    <th className="px-4 py-3 font-medium">Product</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Provider</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(data.purchases ?? []).slice(0, 20).map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-mono text-[11px] text-navy-950">{p.reference}</td>
                      <td className="px-4 py-3 text-navy-800">{p.email || "Not provided"}</td>
                      <td className="px-4 py-3 text-muted">{p.productId}</td>
                      <td className="px-4 py-3 font-medium tabular-nums text-navy-950">
                        {p.provider === "crypto" ? `$2.50 (${p.currency})` : formatNaira(p.amountNgn)}
                      </td>
                      <td className="px-4 py-3 uppercase text-muted">{p.provider}</td>
                      <td className="px-4 py-3">
                        <Badge variant={purchaseBadgeVariant(p.status)}>{p.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {p.verifiedAt ? `Verified ${formatDate(p.verifiedAt)}` : formatDate(p.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Mainnet Crypto Payment Controls, Receiving Addresses, Token Registry & Manual Review */}
      <CryptoAdminPanel />

      {/* Recent message deliveries */}
      {data && data.deliveries.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Mail className="size-4" /> Recent email and WhatsApp deliveries
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y p-0 sm:p-0">
            {data.deliveries.slice(0, 15).map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs sm:px-6">
                <div>
                  <span className="font-medium uppercase text-navy-950">{d.channel}</span> · <span className="text-navy-800">{d.step}</span> ·{" "}
                  <span className="text-muted">{d.to}</span>
                  {typeof d.attemptCount === "number" && d.attemptCount > 1 && (
                    <span className="ml-2 text-[11px] text-muted">(attempt {d.attemptCount})</span>
                  )}
                  {d.subject && <p className="text-muted">{d.subject}</p>}
                  {d.error && <p className="text-[11px] text-danger-600">{d.error}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={deliveryBadgeVariant(d.status)}>{d.status}</Badge>
                  <span className="text-muted">
                    {d.deliveredAt ? `Delivered ${formatDate(d.deliveredAt)}` : formatDate(d.createdAt)}
                  </span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
