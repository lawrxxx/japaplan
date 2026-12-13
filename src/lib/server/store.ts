import "server-only";

import { promises as fs } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { isNeonConfigured } from "./db";
import {
  neonAttachFullReportToToken,
  neonGetAnalyticsSummary,
  neonGetDeliveries,
  neonGetLeadByEmail,
  neonGetStoredReport,
  neonGetReportTokenForPurchase,
  neonIncrementReportResendCount,
  neonListLeads,
  neonListPurchases,
  neonMarkFollowupSent,
  neonMarkFreeReportViewed,
  neonRecordAnalyticsEvent,
  neonRecordInitiatedPurchase,
  neonRecordVerifiedPurchase,
  neonSaveStoredReport,
  neonUnsubscribeLead,
  neonUpdateDeliveryStatusByProviderId,
  neonUpdatePurchaseStatus,
  neonUpdateReportEmail,
  neonUpsertLead,
} from "./neon-store";
import { isValidReportToken, verifyStatelessReportToken } from "./report-token";
import type { CalculatorState, CountrySlug, MigrationProfile, ProductId } from "@/lib/types";
import type { FreeReport, PremiumReport } from "@/lib/report-types";

export type DeliveryStatus =
  | "queued"
  | "accepted"
  | "sent"
  | "delivered"
  | "bounced"
  | "failed"
  | "simulated"
  | "unconfigured";

export type PurchaseStatus =
  | "initiated"
  | "pending"
  | "verified"
  | "failed"
  | "expired"
  | "cancelled"
  | "underpaid"
  | "refunded";

export interface PurchaseRecord {
  id: string;
  contactId?: string;
  reportId?: string;
  reportToken?: string;
  provider: string;
  reference: string;
  productId: ProductId;
  email?: string;
  amountNgn: number;
  currency: string;
  status: PurchaseStatus;
  idempotencyKey?: string;
  providerMetadata?: Record<string, unknown>;
  verifiedAt: string | null;
  createdAt: string;
}

export interface FollowupLog {
  immediate?: string;
  fullReportEmail?: string;
  day1?: string;
  day3?: string;
  day5?: string;
  day7?: string;
  whatsappDay2?: string;
  whatsappDay6?: string;
  incompleteReminder?: string;
}

export interface LeadRecord {
  id: string;
  clientId?: string;
  firstName: string;
  email: string;
  whatsappNumber: string;
  interestedCountries: CountrySlug[];
  profile: MigrationProfile;
  pathwaySlug: string;
  calculator: CalculatorState | null;
  assessmentCompletedAt: string | null;
  freeReportToken: string | null;
  freeReportGeneratedAt: string | null;
  freeReportViewedAt: string | null;
  emailMarketingConsent: boolean;
  whatsappConsent: boolean;
  consentRecordedAt: string;
  unsubscribedEmailAt: string | null;
  unsubscribedWhatsappAt: string | null;
  emailDeliveryStatus?: DeliveryStatus;
  emailDeliveryError?: string;
  emailProviderId?: string;
  emailDeliveryUpdatedAt?: string;
  followupsSent: FollowupLog;
  purchased: boolean;
  purchaseDate: string | null;
  purchaseReference: string | null;
  purchaseAmountNgn: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredReport {
  token: string;
  leadId: string;
  email: string;
  firstName: string;
  profile: MigrationProfile;
  pathwaySlug: string;
  calculator: CalculatorState | null;
  freeReport: FreeReport;
  fullReport?: PremiumReport;
  unlockedReference?: string;
  unlockedAt?: string;
  emailDeliveryStatus?: DeliveryStatus;
  emailDeliveryError?: string;
  emailProviderId?: string;
  emailResendCount?: number;
  createdAt: string;
  updatedAt: string;
}

export type AnalyticsEventName =
  | "assessment_started"
  | "assessment_completed"
  | "contact_submitted"
  | "free_report_generated"
  | "free_report_viewed"
  | "checkout_initiated"
  | "purchase_verified"
  | "followup_email_sent"
  | "followup_whatsapp_sent"
  | "full_report_accessed";

export interface AnalyticsEvent {
  id: string;
  name: AnalyticsEventName;
  leadId?: string;
  email?: string;
  country?: string;
  reference?: string;
  amountNgn?: number;
  meta?: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface DeliveryRecord {
  id: string;
  channel: "email" | "whatsapp";
  step: string;
  leadId: string;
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

interface StoreSnapshot {
  leads: Record<string, LeadRecord>;
  emailIndex: Record<string, string>;
  reports: Record<string, StoredReport>;
  purchases: Record<string, PurchaseRecord>;
  events: AnalyticsEvent[];
  verifiedPurchaseRefs: string[];
  deliveries: DeliveryRecord[];
}

const EMPTY_STORE: StoreSnapshot = {
  leads: {},
  emailIndex: {},
  reports: {},
  purchases: {},
  events: [],
  verifiedPurchaseRefs: [],
  deliveries: [],
};

const REDIS_KEY = "japaplan:v2:store";

function redisCredentials() {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "").trim().replace(/\/+$/, "");
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "").trim();
  return url && token ? { url, token } : null;
}

function localFilePath(): string {
  return process.env.JAPAPLAN_DATA_FILE || path.join(process.cwd(), ".japaplan-data", "store.json");
}

// In-memory fallback for read-only serverless environments when Neon or Redis is not yet configured.
let memoryStore: StoreSnapshot | null = null;

async function readStore(): Promise<StoreSnapshot> {
  const redis = redisCredentials();
  if (redis) {
    const res = await fetch(`${redis.url}/get/${encodeURIComponent(REDIS_KEY)}`, {
      headers: { Authorization: `Bearer ${redis.token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Redis read failed (${res.status})`);
    const body = (await res.json()) as { result?: string | null };
    if (!body.result) return structuredClone(EMPTY_STORE);
    try {
      return { ...structuredClone(EMPTY_STORE), ...(JSON.parse(body.result) as Partial<StoreSnapshot>) };
    } catch {
      return structuredClone(EMPTY_STORE);
    }
  }

  const file = localFilePath();
  try {
    const raw = await fs.readFile(file, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoreSnapshot>;
    return { ...structuredClone(EMPTY_STORE), ...parsed };
  } catch {
    return memoryStore ? structuredClone(memoryStore) : structuredClone(EMPTY_STORE);
  }
}

async function writeStore(data: StoreSnapshot): Promise<void> {
  // Keep bounded lists so the JSON store stays compact.
  if (data.events.length > 5000) data.events = data.events.slice(-5000);
  if (data.deliveries.length > 2000) data.deliveries = data.deliveries.slice(-2000);

  const redis = redisCredentials();
  if (redis) {
    const res = await fetch(`${redis.url}/set/${encodeURIComponent(REDIS_KEY)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redis.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(JSON.stringify(data)),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Redis write failed (${res.status})`);
    return;
  }

  memoryStore = structuredClone(data);
  const file = localFilePath();
  try {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(data, null, 2), { encoding: "utf8", mode: 0o600 });
  } catch {
    // On read-only filesystems without Neon or Redis configured yet, keep in-memory state.
  }
}

export function storeDriver(): "neon" | "redis" | "local-file" {
  if (isNeonConfigured()) return "neon";
  return redisCredentials() ? "redis" : "local-file";
}

export function newSecureToken(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(16).toString("hex")}`;
}

export async function upsertLead(input: {
  clientId?: string;
  firstName: string;
  email: string;
  whatsappNumber?: string;
  interestedCountries: CountrySlug[];
  profile: MigrationProfile;
  pathwaySlug: string;
  calculator: CalculatorState | null;
  assessmentCompleted: boolean;
  emailMarketingConsent: boolean;
  whatsappConsent: boolean;
}): Promise<LeadRecord> {
  if (isNeonConfigured()) return neonUpsertLead(input);
  const store = await readStore();
  const email = input.email.trim().toLowerCase();
  const now = new Date().toISOString();
  const existingId = store.emailIndex[email];
  const existing = existingId ? store.leads[existingId] : undefined;

  const sameClient = !existing?.clientId || !input.clientId || existing.clientId === input.clientId;
  const emailUnsubscribed = Boolean(existing?.unsubscribedEmailAt);
  const waUnsubscribed = Boolean(existing?.unsubscribedWhatsappAt);

  const id = existing?.id ?? newSecureToken("lead");
  const lead: LeadRecord = {
    id,
    clientId: existing?.clientId ?? input.clientId,
    firstName: sameClient ? input.firstName.trim() || existing?.firstName || "" : existing?.firstName || input.firstName.trim(),
    email,
    whatsappNumber: sameClient ? (input.whatsappNumber ?? "").trim() || existing?.whatsappNumber || "" : existing?.whatsappNumber || "",
    interestedCountries: input.interestedCountries.length ? input.interestedCountries : existing?.interestedCountries ?? [],
    profile: input.profile,
    pathwaySlug: input.pathwaySlug || existing?.pathwaySlug || "",
    calculator: input.calculator ?? existing?.calculator ?? null,
    assessmentCompletedAt: input.assessmentCompleted ? existing?.assessmentCompletedAt ?? now : existing?.assessmentCompletedAt ?? null,
    freeReportToken: existing?.freeReportToken ?? null,
    freeReportGeneratedAt: existing?.freeReportGeneratedAt ?? null,
    freeReportViewedAt: existing?.freeReportViewedAt ?? null,
    emailMarketingConsent: emailUnsubscribed ? false : input.emailMarketingConsent,
    whatsappConsent: waUnsubscribed ? false : input.whatsappConsent,
    consentRecordedAt: now,
    // Never clear an existing opt-out from an unauthenticated public form.
    unsubscribedEmailAt: existing?.unsubscribedEmailAt ?? null,
    unsubscribedWhatsappAt: existing?.unsubscribedWhatsappAt ?? null,
    followupsSent: existing?.followupsSent ?? {},
    purchased: existing?.purchased ?? false,
    purchaseDate: existing?.purchaseDate ?? null,
    purchaseReference: existing?.purchaseReference ?? null,
    purchaseAmountNgn: existing?.purchaseAmountNgn ?? null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  store.leads[id] = lead;
  store.emailIndex[email] = id;
  await writeStore(store);
  return lead;
}

export async function saveStoredReport(input: {
  leadId: string;
  email: string;
  firstName: string;
  profile: MigrationProfile;
  pathwaySlug: string;
  calculator: CalculatorState | null;
  freeReport: FreeReport;
  existingToken?: string | null;
}): Promise<StoredReport> {
  if (isNeonConfigured()) return neonSaveStoredReport(input);
  const store = await readStore();
  const now = new Date().toISOString();
  const isStateless = Boolean(input.existingToken?.startsWith("rpt_s_") && isValidReportToken(input.existingToken));
  const existingRecord = input.existingToken ? store.reports[input.existingToken] : undefined;
  // A saved report link is only reused for the same person. A browser can hold someone else's
  // link (shared links, shared phones); reusing it would overwrite their report and inherit
  // their paid unlock, so anything that is not this person's own report gets a fresh token.
  const ownsExisting = existingRecord
    ? existingRecord.leadId === input.leadId
    : isStateless && input.existingToken
      ? verifyStatelessReportToken(input.existingToken)?.email === input.email.trim().toLowerCase()
      : false;
  const token = input.existingToken && ownsExisting ? input.existingToken : newSecureToken("rpt");
  const prev = store.reports[token];
  const record: StoredReport = {
    token,
    leadId: input.leadId,
    email: input.email.trim().toLowerCase(),
    firstName: input.firstName.trim(),
    profile: input.profile,
    pathwaySlug: input.pathwaySlug,
    calculator: input.calculator,
    freeReport: input.freeReport,
    fullReport: prev?.fullReport,
    unlockedReference: prev?.unlockedReference,
    unlockedAt: prev?.unlockedAt,
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
  };
  store.reports[token] = record;
  const lead = store.leads[input.leadId];
  if (lead) {
    lead.freeReportToken = token;
    lead.freeReportGeneratedAt = lead.freeReportGeneratedAt ?? now;
    lead.updatedAt = now;
  }
  await writeStore(store);
  return record;
}

export async function getStoredReport(token: string): Promise<StoredReport | null> {
  if (!isValidReportToken(token)) return null;
  if (isNeonConfigured()) return neonGetStoredReport(token);
  const store = await readStore();
  return store.reports[token] ?? null;
}

/** True only when the saved report behind `token` was created for `email`. */
export async function reportTokenBelongsToEmail(token: string, email: string): Promise<boolean> {
  if (!isValidReportToken(token)) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  const stored = await getStoredReport(token).catch(() => null);
  if (stored) return stored.email.trim().toLowerCase() === normalized;
  const stateless = verifyStatelessReportToken(token);
  return Boolean(stateless && stateless.email === normalized);
}

/** The saved report a verified purchase was bound to, if any. */
export async function getReportTokenForPurchase(reference: string): Promise<string | null> {
  if (isNeonConfigured()) return neonGetReportTokenForPurchase(reference);
  const store = await readStore();
  const purchase = store.purchases[reference];
  return purchase?.status === "verified" && purchase.reportToken ? purchase.reportToken : null;
}

export async function markFreeReportViewed(token: string): Promise<void> {
  if (isNeonConfigured()) return neonMarkFreeReportViewed(token);
  const store = await readStore();
  const report = store.reports[token];
  if (!report) return;
  const lead = store.leads[report.leadId];
  const now = new Date().toISOString();
  if (lead && !lead.freeReportViewedAt) {
    lead.freeReportViewedAt = now;
    lead.updatedAt = now;
  }
  store.events.push({
    id: newSecureToken("evt"),
    name: "free_report_viewed",
    leadId: report.leadId,
    email: report.email,
    country: report.profile.preferredCountry || report.profile.interestedCountries?.[0] || "",
    createdAt: now,
  });
  await writeStore(store);
}

export async function attachFullReportToToken(token: string, reference: string, fullReport: PremiumReport): Promise<StoredReport | null> {
  if (isNeonConfigured()) return neonAttachFullReportToToken(token, reference, fullReport);
  const store = await readStore();
  const report = store.reports[token];
  if (!report) return null;
  const now = new Date().toISOString();
  report.fullReport = fullReport;
  report.unlockedReference = reference;
  report.unlockedAt = report.unlockedAt ?? now;
  report.updatedAt = now;
  await writeStore(store);
  return report;
}

export async function updateReportEmail(token: string, rawEmail: string): Promise<StoredReport | null> {
  if (isNeonConfigured()) return neonUpdateReportEmail(token, rawEmail);
  const store = await readStore();
  const report = store.reports[token];
  if (!report) return null;
  const newEmail = rawEmail.trim().toLowerCase();
  const oldEmail = report.email.trim().toLowerCase();
  if (newEmail === oldEmail) return report;

  const now = new Date().toISOString();
  report.email = newEmail;
  report.emailDeliveryStatus = undefined;
  report.emailDeliveryError = undefined;
  report.updatedAt = now;

  const existingLeadForNew = store.emailIndex[newEmail] ? store.leads[store.emailIndex[newEmail]] : undefined;
  if (existingLeadForNew) {
    report.leadId = existingLeadForNew.id;
    existingLeadForNew.freeReportToken = existingLeadForNew.freeReportToken || token;
    existingLeadForNew.updatedAt = now;
  } else if (store.leads[report.leadId]) {
    const lead = store.leads[report.leadId];
    delete store.emailIndex[oldEmail];
    lead.email = newEmail;
    lead.emailDeliveryStatus = undefined;
    lead.emailDeliveryError = undefined;
    lead.updatedAt = now;
    store.emailIndex[newEmail] = lead.id;
  }

  await writeStore(store);
  return report;
}

export async function recordAnalyticsEvent(input: {
  name: AnalyticsEventName;
  leadId?: string;
  email?: string;
  country?: string;
  reference?: string;
  amountNgn?: number;
  meta?: Record<string, string | number | boolean>;
}): Promise<void> {
  if (isNeonConfigured()) return neonRecordAnalyticsEvent(input);
  const store = await readStore();
  store.events.push({
    id: newSecureToken("evt"),
    name: input.name,
    leadId: input.leadId,
    email: input.email?.trim().toLowerCase(),
    country: input.country,
    reference: input.reference,
    amountNgn: input.amountNgn,
    meta: input.meta,
    createdAt: new Date().toISOString(),
  });
  await writeStore(store);
}

/**
 * Records a pending purchase when Bachs checkout is started. Never unlocks any report.
 */
export async function recordInitiatedPurchase(input: {
  reference: string;
  provider?: "paystack" | "bachs";
  email: string;
  productId: ProductId;
  amountNgn: number;
  reportToken?: string;
  idempotencyKey?: string;
  providerMetadata?: Record<string, unknown>;
  status?: "initiated" | "pending";
}): Promise<void> {
  if (isNeonConfigured()) return neonRecordInitiatedPurchase(input);
  const store = await readStore();
  if (store.purchases[input.reference]) return;
  const now = new Date().toISOString();
  const email = input.email.trim().toLowerCase();
  const leadId = store.emailIndex[email] ?? (input.reportToken ? store.reports[input.reportToken]?.leadId : undefined);
  store.purchases[input.reference] = {
    id: newSecureToken("pur"),
    contactId: leadId,
    reportToken: input.reportToken,
    provider: input.provider ?? "bachs",
    reference: input.reference,
    productId: input.productId,
    email,
    amountNgn: input.amountNgn,
    currency: "NGN",
    status: input.status ?? "initiated",
    idempotencyKey: input.idempotencyKey,
    providerMetadata: input.providerMetadata,
    verifiedAt: null,
    createdAt: now,
  };
  await writeStore(store);
}

/**
 * Updates a non-verified purchase to failed, expired, cancelled, underpaid or refunded.
 * Never downgrades an already verified purchase (except an explicit refund) and never unlocks any report.
 */
export async function updatePurchaseStatus(
  reference: string,
  status: Exclude<PurchaseStatus, "verified">,
  providerMetadata?: Record<string, unknown>,
): Promise<void> {
  if (isNeonConfigured()) return neonUpdatePurchaseStatus(reference, status, providerMetadata);
  const store = await readStore();
  const existing = store.purchases[reference];
  if (!existing) return;
  if (existing.status === "verified" && status !== "refunded") return;
  existing.status = status;
  if (providerMetadata) existing.providerMetadata = providerMetadata;
  await writeStore(store);
}

/**
 * Record a verified purchase (Paystack or Bachs) idempotently, deduplicated by reference.
 * Stops all promotional follow-up emails and WhatsApp messages for that buyer immediately.
 */
export async function recordVerifiedPurchase(input: {
  reference: string;
  provider?: "paystack" | "bachs" | "crypto";
  email?: string;
  productId: ProductId;
  amountNgn: number;
  paidAt: string;
  reportToken?: string;
  providerMetadata?: Record<string, unknown>;
}): Promise<{ duplicate: boolean; leadId?: string; reportToken?: string }> {
  if (isNeonConfigured()) return neonRecordVerifiedPurchase(input);
  const store = await readStore();
  const now = new Date().toISOString();
  const email = input.email?.trim().toLowerCase();
  const inferredProvider: "paystack" | "bachs" | "crypto" =
    input.provider ??
    (input.reference.startsWith("jp-cry-")
      ? "crypto"
      : input.reference.startsWith("jp-ps-") || input.reference.startsWith("jp_")
        ? "paystack"
        : "bachs");
  const leadIdByEmail = email ? store.emailIndex[email] : undefined;
  const existingPurchase = store.purchases[input.reference];
  const resolvedTokenInput = input.reportToken ?? existingPurchase?.reportToken;
  const candidateReport = resolvedTokenInput ? store.reports[resolvedTokenInput] : undefined;
  // Only bind the payment to the report it names when that report belongs to the buyer.
  const directReport =
    candidateReport && (!email || candidateReport.email.trim().toLowerCase() === email) ? candidateReport : undefined;
  const lead = (leadIdByEmail ? store.leads[leadIdByEmail] : undefined) ?? (directReport ? store.leads[directReport.leadId] : undefined);

  if (lead) {
    lead.purchased = true;
    lead.purchaseDate = lead.purchaseDate ?? input.paidAt ?? now;
    lead.purchaseReference = input.reference;
    lead.purchaseAmountNgn = input.amountNgn;
    lead.updatedAt = now;
    if (!directReport && lead.freeReportToken && store.reports[lead.freeReportToken]) {
      const rpt = store.reports[lead.freeReportToken];
      rpt.unlockedReference = input.reference;
      rpt.unlockedAt = rpt.unlockedAt ?? now;
      rpt.updatedAt = now;
    }
  }
  if (directReport) {
    directReport.unlockedReference = input.reference;
    directReport.unlockedAt = directReport.unlockedAt ?? now;
    directReport.updatedAt = now;
  }

  const resolvedReportToken = directReport?.token ?? lead?.freeReportToken ?? existingPurchase?.reportToken;
  store.purchases[input.reference] = {
    id: existingPurchase?.id ?? newSecureToken("pur"),
    contactId: lead?.id ?? existingPurchase?.contactId,
    reportToken: resolvedReportToken ?? undefined,
    provider: inferredProvider,
    reference: input.reference,
    productId: input.productId,
    email: email ?? existingPurchase?.email,
    amountNgn: input.amountNgn,
    currency: inferredProvider === "crypto" ? String(input.providerMetadata?.tokenSymbol || "USD") : "NGN",
    status: "verified",
    idempotencyKey: existingPurchase?.idempotencyKey,
    providerMetadata: input.providerMetadata ?? existingPurchase?.providerMetadata,
    verifiedAt: existingPurchase?.verifiedAt ?? input.paidAt ?? now,
    createdAt: existingPurchase?.createdAt ?? now,
  };

  const duplicate = store.verifiedPurchaseRefs.includes(input.reference);
  if (!duplicate) {
    store.verifiedPurchaseRefs.push(input.reference);
    store.events.push({
      id: newSecureToken("evt"),
      name: "purchase_verified",
      leadId: lead?.id,
      email,
      country: lead?.interestedCountries?.[0] || lead?.profile.preferredCountry || "",
      reference: input.reference,
      amountNgn: input.amountNgn,
      meta: {
        provider: inferredProvider,
        productId: input.productId,
        hadFollowupEmail: !!(lead && (lead.followupsSent.day1 || lead.followupsSent.day3 || lead.followupsSent.day5 || lead.followupsSent.day7)),
      },
      createdAt: now,
    });
  }

  await writeStore(store);
  return { duplicate, leadId: lead?.id, reportToken: resolvedReportToken ?? undefined };
}

export async function unsubscribeLead(input: { email?: string; whatsappNumber?: string; channel: "email" | "whatsapp" | "all" }): Promise<boolean> {
  if (isNeonConfigured()) return neonUnsubscribeLead(input);
  const store = await readStore();
  const now = new Date().toISOString();
  let matched = false;

  const targetEmail = input.email?.trim().toLowerCase();
  const targetDigits = (input.whatsappNumber ?? "").replace(/\D/g, "");

  for (const lead of Object.values(store.leads)) {
    const emailHit = !!targetEmail && lead.email === targetEmail;
    const phoneDigits = lead.whatsappNumber.replace(/\D/g, "");
    const phoneHit = !!targetDigits && phoneDigits.length >= 7 && (phoneDigits === targetDigits || phoneDigits.endsWith(targetDigits) || targetDigits.endsWith(phoneDigits));
    if (!emailHit && !phoneHit) continue;
    matched = true;
    if (input.channel === "email" || input.channel === "all") {
      lead.unsubscribedEmailAt = now;
      lead.emailMarketingConsent = false;
    }
    if (input.channel === "whatsapp" || input.channel === "all") {
      lead.unsubscribedWhatsappAt = now;
      lead.whatsappConsent = false;
    }
    lead.updatedAt = now;
  }

  if (matched) await writeStore(store);
  return matched;
}

export async function markFollowupSent(
  leadId: string,
  step: keyof FollowupLog,
  delivery: Omit<DeliveryRecord, "id" | "createdAt">,
): Promise<void> {
  if (isNeonConfigured()) return neonMarkFollowupSent(leadId, step, delivery);
  const store = await readStore();
  const now = new Date().toISOString();
  const lead = store.leads[leadId];
  const succeeded = delivery.status === "accepted" || delivery.status === "sent" || delivery.status === "delivered" || delivery.status === "simulated";

  if (lead) {
    if (succeeded) {
      lead.followupsSent[step] = now;
    }
    if (delivery.channel === "email" && (step === "immediate" || step === "fullReportEmail")) {
      lead.emailDeliveryStatus = delivery.status;
      lead.emailDeliveryError = delivery.error;
      if (delivery.providerId) lead.emailProviderId = delivery.providerId;
      lead.emailDeliveryUpdatedAt = now;
      if (lead.freeReportToken && store.reports[lead.freeReportToken]) {
        const rpt = store.reports[lead.freeReportToken];
        rpt.emailDeliveryStatus = delivery.status;
        rpt.emailDeliveryError = delivery.error;
        if (delivery.providerId) rpt.emailProviderId = delivery.providerId;
        rpt.updatedAt = now;
      }
    }
    lead.updatedAt = now;
  }

  const prevAttempts = store.deliveries.filter((d) => d.leadId === leadId && d.channel === delivery.channel && d.step === step).length;
  store.deliveries.push({
    ...delivery,
    id: newSecureToken("dlv"),
    attemptCount: delivery.attemptCount ?? prevAttempts + 1,
    sentAt: delivery.sentAt ?? (succeeded ? now : undefined),
    deliveredAt: delivery.deliveredAt ?? (delivery.status === "delivered" ? now : undefined),
    createdAt: now,
  });

  if (succeeded && step !== "immediate" && step !== "fullReportEmail") {
    store.events.push({
      id: newSecureToken("evt"),
      name: delivery.channel === "email" ? "followup_email_sent" : "followup_whatsapp_sent",
      leadId,
      email: lead?.email,
      meta: { step },
      createdAt: now,
    });
  }
  await writeStore(store);
}

export async function incrementReportResendCount(token: string): Promise<number> {
  if (isNeonConfigured()) return neonIncrementReportResendCount(token);
  const store = await readStore();
  const rpt = store.reports[token];
  if (!rpt) return 0;
  rpt.emailResendCount = (rpt.emailResendCount ?? 0) + 1;
  rpt.updatedAt = new Date().toISOString();
  await writeStore(store);
  return rpt.emailResendCount;
}

/** Updates delivery status from email provider webhooks (e.g. Resend email.delivered / email.bounced). */
export async function updateDeliveryStatusByProviderId(
  providerId: string,
  status: DeliveryStatus,
  error?: string,
): Promise<boolean> {
  if (isNeonConfigured()) return neonUpdateDeliveryStatusByProviderId(providerId, status, error);
  const store = await readStore();
  const now = new Date().toISOString();
  let updated = false;

  for (const dlv of store.deliveries) {
    if (dlv.providerId === providerId) {
      dlv.status = status;
      if (error) dlv.error = error;
      if (status === "delivered" && !dlv.deliveredAt) dlv.deliveredAt = now;
      updated = true;
    }
  }
  for (const lead of Object.values(store.leads)) {
    if (lead.emailProviderId === providerId) {
      lead.emailDeliveryStatus = status;
      if (error) lead.emailDeliveryError = error;
      lead.emailDeliveryUpdatedAt = now;
      updated = true;
    }
  }
  for (const rpt of Object.values(store.reports)) {
    if (rpt.emailProviderId === providerId) {
      rpt.emailDeliveryStatus = status;
      if (error) rpt.emailDeliveryError = error;
      rpt.updatedAt = now;
      updated = true;
    }
  }

  if (updated) await writeStore(store);
  return updated;
}

export async function listLeads(): Promise<LeadRecord[]> {
  if (isNeonConfigured()) return neonListLeads();
  const store = await readStore();
  return Object.values(store.leads).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getLeadByEmail(email: string): Promise<LeadRecord | null> {
  if (isNeonConfigured()) return neonGetLeadByEmail(email);
  const store = await readStore();
  const id = store.emailIndex[email.trim().toLowerCase()];
  return id ? store.leads[id] ?? null : null;
}

export async function getDeliveries(limit = 50): Promise<DeliveryRecord[]> {
  if (isNeonConfigured()) return neonGetDeliveries(limit);
  const store = await readStore();
  return store.deliveries.slice(-limit).reverse();
}

export async function listPurchases(limit = 50): Promise<PurchaseRecord[]> {
  if (isNeonConfigured()) return neonListPurchases(limit);
  const store = await readStore();
  return Object.values(store.purchases)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

export interface AnalyticsSummary {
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
  revenueNgn: number;
  followupEmailsSent: number;
  followupWhatsappSent: number;
  fullReportsAccessed: number;
}

export async function getAnalyticsSummary(): Promise<AnalyticsSummary> {
  if (isNeonConfigured()) return neonGetAnalyticsSummary();
  const store = await readStore();
  const leads = Object.values(store.leads);
  const countEvent = (name: AnalyticsEventName) => store.events.filter((e) => e.name === name).length;

  const totalAssessmentsStarted = Math.max(countEvent("assessment_started"), leads.length);
  const completedAssessments = Math.max(
    countEvent("assessment_completed"),
    leads.filter((l) => !!l.assessmentCompletedAt).length,
  );
  const freeReportsGenerated = Math.max(
    countEvent("free_report_generated"),
    leads.filter((l) => !!l.freeReportGeneratedAt).length,
  );
  const freeReportsViewed = countEvent("free_report_viewed");
  const totalLeads = leads.length;
  const emailOptInCount = leads.filter((l) => l.emailMarketingConsent && !l.unsubscribedEmailAt).length;
  const whatsappOptInCount = leads.filter((l) => l.whatsappConsent && !l.unsubscribedWhatsappAt && !!l.whatsappNumber).length;
  const checkoutInitiated = countEvent("checkout_initiated");
  const purchaseEvents = store.events.filter((e) => e.name === "purchase_verified");
  const verifiedPurchases = purchaseEvents.length;
  const revenueNgn = purchaseEvents.reduce((sum, e) => sum + (e.amountNgn ?? 0), 0);
  const emailToPurchaseCount = purchaseEvents.filter((e) => e.meta?.hadFollowupEmail === true).length;
  const followupEmailsSent = countEvent("followup_email_sent");
  const followupWhatsappSent = countEvent("followup_whatsapp_sent");
  const fullReportsAccessed = countEvent("full_report_accessed");

  const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : 0);

  return {
    totalAssessmentsStarted,
    completedAssessments,
    freeReportsGenerated,
    freeReportsViewed,
    totalLeads,
    contactCaptureRate: pct(totalLeads, Math.max(completedAssessments, totalLeads)),
    emailOptInCount,
    emailOptInRate: pct(emailOptInCount, totalLeads),
    whatsappOptInCount,
    whatsappOptInRate: pct(whatsappOptInCount, totalLeads),
    checkoutInitiated,
    verifiedPurchases,
    freeToPaidRate: pct(verifiedPurchases, freeReportsGenerated),
    emailToPurchaseCount,
    emailToPurchaseRate: pct(emailToPurchaseCount, Math.max(emailOptInCount, 1)),
    revenueNgn,
    followupEmailsSent,
    followupWhatsappSent,
    fullReportsAccessed,
  };
}
