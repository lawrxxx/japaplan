import "server-only";

import crypto from "node:crypto";
import { getSql } from "./db";
import { isValidReportToken } from "./report-token";
import type { CalculatorState, CountrySlug, MigrationProfile, ProductId } from "@/lib/types";
import type { FreeReport, PremiumReport } from "@/lib/report-types";
import type {
  AnalyticsEventName,
  AnalyticsSummary,
  DeliveryRecord,
  DeliveryStatus,
  FollowupLog,
  LeadRecord,
  PurchaseRecord,
  PurchaseStatus,
  StoredReport,
} from "./store";

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(16).toString("hex")}`;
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

interface JoinedLeadRow {
  contact_id: string;
  client_id: string | null;
  first_name: string;
  email: string;
  whatsapp_number: string;
  contact_created_at: unknown;
  contact_updated_at: unknown;
  assessment_id: string | null;
  answers: MigrationProfile | null;
  selected_countries: CountrySlug[] | null;
  pathway_slug: string | null;
  calculator: CalculatorState | null;
  completed_at: unknown;
  email_marketing_consent: boolean | null;
  whatsapp_marketing_consent: boolean | null;
  consent_timestamp: unknown;
  unsubscribed_email_at: unknown;
  unsubscribed_whatsapp_at: unknown;
  report_token: string | null;
  report_created_at: unknown;
  report_viewed_at: unknown;
  purchase_ref: string | null;
  purchase_amount: number | null;
  purchase_verified_at: unknown;
  email_status: DeliveryStatus | null;
  email_error: string | null;
  email_provider_id: string | null;
  email_updated_at: unknown;
}

const LEAD_SELECT_BASE = `
  SELECT
    c.id AS contact_id,
    c.client_id,
    c.first_name,
    c.email,
    c.whatsapp_number,
    c.created_at AS contact_created_at,
    c.updated_at AS contact_updated_at,
    a.id AS assessment_id,
    a.answers,
    a.selected_countries,
    a.pathway_slug,
    a.calculator,
    a.completed_at,
    mc.email_marketing_consent,
    mc.whatsapp_marketing_consent,
    mc.consent_timestamp,
    mc.unsubscribed_email_at,
    mc.unsubscribed_whatsapp_at,
    r.access_token AS report_token,
    r.created_at AS report_created_at,
    r.viewed_at AS report_viewed_at,
    p.payment_reference AS purchase_ref,
    p.amount_ngn AS purchase_amount,
    p.verified_at AS purchase_verified_at,
    ed.delivery_status AS email_status,
    ed.last_error AS email_error,
    ed.resend_email_id AS email_provider_id,
    ed.updated_at AS email_updated_at
  FROM contacts c
  LEFT JOIN LATERAL (
    SELECT id, answers, selected_countries, pathway_slug, calculator, completed_at
    FROM assessments
    WHERE contact_id = c.id
    ORDER BY updated_at DESC
    LIMIT 1
  ) a ON TRUE
  LEFT JOIN marketing_consents mc ON mc.contact_id = c.id
  LEFT JOIN LATERAL (
    SELECT access_token, created_at, viewed_at
    FROM reports
    WHERE contact_id = c.id
    ORDER BY updated_at DESC
    LIMIT 1
  ) r ON TRUE
  LEFT JOIN LATERAL (
    SELECT payment_reference, amount_ngn, verified_at
    FROM purchases
    WHERE (contact_id = c.id OR LOWER(buyer_email) = c.email) AND payment_status = 'verified'
    ORDER BY verified_at DESC NULLS LAST, created_at DESC
    LIMIT 1
  ) p ON TRUE
  LEFT JOIN LATERAL (
    SELECT delivery_status, last_error, resend_email_id, updated_at
    FROM email_deliveries
    WHERE contact_id = c.id AND channel = 'email' AND email_type IN ('immediate', 'fullReportEmail')
    ORDER BY created_at DESC
    LIMIT 1
  ) ed ON TRUE
`;

function mapLeadRow(row: JoinedLeadRow, followups: FollowupLog): LeadRecord {
  return {
    id: row.contact_id,
    clientId: row.client_id ?? undefined,
    firstName: row.first_name,
    email: row.email,
    whatsappNumber: row.whatsapp_number ?? "",
    interestedCountries: (row.selected_countries ?? []) as CountrySlug[],
    profile: (row.answers ?? {}) as MigrationProfile,
    pathwaySlug: row.pathway_slug ?? "",
    calculator: row.calculator ?? null,
    assessmentCompletedAt: isoOrNull(row.completed_at),
    freeReportToken: row.report_token ?? null,
    freeReportGeneratedAt: isoOrNull(row.report_created_at),
    freeReportViewedAt: isoOrNull(row.report_viewed_at),
    emailMarketingConsent: Boolean(row.email_marketing_consent),
    whatsappConsent: Boolean(row.whatsapp_marketing_consent),
    consentRecordedAt: row.consent_timestamp ? iso(row.consent_timestamp) : iso(row.contact_created_at),
    unsubscribedEmailAt: isoOrNull(row.unsubscribed_email_at),
    unsubscribedWhatsappAt: isoOrNull(row.unsubscribed_whatsapp_at),
    emailDeliveryStatus: row.email_status ?? undefined,
    emailDeliveryError: row.email_error ?? undefined,
    emailProviderId: row.email_provider_id ?? undefined,
    emailDeliveryUpdatedAt: row.email_updated_at ? iso(row.email_updated_at) : undefined,
    followupsSent: followups,
    purchased: Boolean(row.purchase_ref),
    purchaseDate: isoOrNull(row.purchase_verified_at),
    purchaseReference: row.purchase_ref ?? null,
    purchaseAmountNgn: row.purchase_amount ?? null,
    createdAt: iso(row.contact_created_at),
    updatedAt: iso(row.contact_updated_at),
  };
}

const VALID_STEPS = new Set<keyof FollowupLog>([
  "immediate",
  "fullReportEmail",
  "day1",
  "day3",
  "day5",
  "day7",
  "whatsappDay2",
  "whatsappDay6",
  "incompleteReminder",
]);

async function loadFollowupsMap(contactIds: string[]): Promise<Map<string, FollowupLog>> {
  const map = new Map<string, FollowupLog>();
  if (!contactIds.length) return map;
  const sql = getSql();
  const rows = (await sql`
    SELECT contact_id, email_type, created_at
    FROM email_deliveries
    WHERE contact_id = ANY(${contactIds}::text[])
      AND delivery_status IN ('accepted', 'sent', 'delivered', 'simulated')
    ORDER BY created_at ASC
  `) as Array<{ contact_id: string; email_type: string; created_at: unknown }>;

  for (const r of rows) {
    const step = r.email_type.startsWith("immediate-resend-") ? "immediate" : r.email_type;
    if (!VALID_STEPS.has(step as keyof FollowupLog)) continue;
    const log = map.get(r.contact_id) ?? {};
    log[step as keyof FollowupLog] = iso(r.created_at);
    map.set(r.contact_id, log);
  }
  return map;
}

export async function neonUpsertLead(input: {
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
  consentSource?: string;
}): Promise<LeadRecord> {
  const sql = getSql();
  const email = input.email.trim().toLowerCase();
  const now = new Date().toISOString();
  const wa = (input.whatsappNumber ?? "").trim();

  const contactRows = (await sql`
    INSERT INTO contacts (id, client_id, first_name, email, whatsapp_number, created_at, updated_at)
    VALUES (${newId("lead")}, ${input.clientId ?? null}, ${input.firstName.trim()}, ${email}, ${wa}, ${now}, ${now})
    ON CONFLICT (email) DO UPDATE SET
      client_id = COALESCE(contacts.client_id, EXCLUDED.client_id),
      first_name = CASE
        WHEN contacts.client_id IS NULL OR EXCLUDED.client_id = contacts.client_id
        THEN COALESCE(NULLIF(EXCLUDED.first_name, ''), contacts.first_name)
        ELSE contacts.first_name
      END,
      whatsapp_number = CASE
        WHEN (contacts.client_id IS NULL OR EXCLUDED.client_id = contacts.client_id) AND EXCLUDED.whatsapp_number <> ''
        THEN EXCLUDED.whatsapp_number
        ELSE contacts.whatsapp_number
      END,
      updated_at = EXCLUDED.updated_at
    RETURNING id
  `) as Array<{ id: string }>;
  const contactId = contactRows[0].id;

  const existingAssessment = (await sql`
    SELECT id, completed_at FROM assessments WHERE contact_id = ${contactId} ORDER BY updated_at DESC LIMIT 1
  `) as Array<{ id: string; completed_at: unknown }>;

  const status = input.assessmentCompleted || existingAssessment[0]?.completed_at ? "completed" : "in_progress";
  const completedAt = existingAssessment[0]?.completed_at
    ? iso(existingAssessment[0].completed_at)
    : input.assessmentCompleted
      ? now
      : null;

  const eduLevel = input.profile.education || null;
  const profField = input.profile.professional?.field || null;
  const regStatus = input.profile.professional?.registrationStatus || null;

  if (existingAssessment[0]) {
    await sql`
      UPDATE assessments
      SET answers = ${JSON.stringify(input.profile)}::jsonb,
          selected_countries = ${input.interestedCountries}::text[],
          pathway_slug = CASE WHEN ${input.pathwaySlug} <> '' THEN ${input.pathwaySlug} ELSE pathway_slug END,
          calculator = COALESCE(${input.calculator ? JSON.stringify(input.calculator) : null}::jsonb, calculator),
          education_level = ${eduLevel},
          professional_field = ${profField},
          registration_status = ${regStatus},
          status = ${status},
          completed_at = ${completedAt},
          updated_at = ${now}
      WHERE id = ${existingAssessment[0].id}
    `;
  } else {
    await sql`
      INSERT INTO assessments (
        id, contact_id, answers, selected_countries, pathway_slug, calculator,
        education_level, professional_field, registration_status, status, completed_at, created_at, updated_at
      ) VALUES (
        ${newId("asm")}, ${contactId}, ${JSON.stringify(input.profile)}::jsonb,
        ${input.interestedCountries}::text[], ${input.pathwaySlug},
        ${input.calculator ? JSON.stringify(input.calculator) : null}::jsonb,
        ${eduLevel}, ${profField}, ${regStatus},
        ${status}, ${completedAt}, ${now}, ${now}
      )
    `;
  }

  await sql`
    INSERT INTO marketing_consents (
      id, contact_id, email_marketing_consent, whatsapp_marketing_consent,
      consent_timestamp, consent_source, updated_at
    ) VALUES (
      ${newId("cns")}, ${contactId}, ${input.emailMarketingConsent},
      ${input.whatsappConsent && Boolean(wa)},
      ${now}, ${input.consentSource ?? "assessment_form"}, ${now}
    )
    ON CONFLICT (contact_id) DO UPDATE SET
      email_marketing_consent = CASE
        WHEN marketing_consents.unsubscribed_email_at IS NOT NULL THEN FALSE
        ELSE EXCLUDED.email_marketing_consent
      END,
      whatsapp_marketing_consent = CASE
        WHEN marketing_consents.unsubscribed_whatsapp_at IS NOT NULL THEN FALSE
        ELSE EXCLUDED.whatsapp_marketing_consent
      END,
      consent_timestamp = EXCLUDED.consent_timestamp,
      consent_source = EXCLUDED.consent_source,
      updated_at = EXCLUDED.updated_at
  `;

  const lead = await neonGetLeadByEmail(email);
  if (!lead) throw new Error("Failed to read back upserted contact from Neon.");
  return lead;
}

export async function neonSaveStoredReport(input: {
  leadId: string;
  email: string;
  firstName: string;
  profile: MigrationProfile;
  pathwaySlug: string;
  calculator: CalculatorState | null;
  freeReport: FreeReport;
  existingToken?: string | null;
}): Promise<StoredReport> {
  const sql = getSql();
  const now = new Date().toISOString();
  const email = input.email.trim().toLowerCase();

  const isStateless = Boolean(input.existingToken?.startsWith("rpt_s_") && isValidReportToken(input.existingToken));
  let token = newId("rpt");

  // A saved report link is only reused for the same person. A browser can hold someone else's
  // link (shared links, shared phones); reusing it would overwrite their report and inherit
  // their paid unlock, so anything that is not this contact's own report gets a fresh token.
  if (input.existingToken && isValidReportToken(input.existingToken)) {
    const existingByToken = (await sql`SELECT access_token, contact_id FROM reports WHERE access_token = ${input.existingToken} LIMIT 1`) as Array<{
      access_token: string;
      contact_id: string;
    }>;
    if (existingByToken[0]) {
      if (existingByToken[0].contact_id === input.leadId) token = existingByToken[0].access_token;
    } else if (isStateless) {
      token = input.existingToken;
    }
  }

  const latestAssessment = (await sql`
    SELECT id FROM assessments WHERE contact_id = ${input.leadId} ORDER BY updated_at DESC LIMIT 1
  `) as Array<{ id: string }>;
  const assessmentId = latestAssessment[0]?.id ?? null;

  // A new report never inherits a purchase found by email or contact: the email typed into the
  // assessment is not verified. Paid access stays on the report the payment was bound to
  // (the ON CONFLICT below keeps it when this person regenerates their own report).
  const unlockedRef: string | null = null;
  const unlockedAt: string | null = null;
  const reportType = "free";

  await sql`
    INSERT INTO reports (
      id, access_token, contact_id, assessment_id, report_type, free_report_data,
      generation_status, unlocked_reference, unlocked_at, created_at, updated_at
    ) VALUES (
      ${newId("rep")}, ${token}, ${input.leadId}, ${assessmentId}, ${reportType},
      ${JSON.stringify(input.freeReport)}::jsonb, 'generated', ${unlockedRef}, ${unlockedAt}, ${now}, ${now}
    )
    ON CONFLICT (access_token) DO UPDATE SET
      assessment_id = COALESCE(EXCLUDED.assessment_id, reports.assessment_id),
      free_report_data = EXCLUDED.free_report_data,
      report_type = CASE WHEN reports.unlocked_reference IS NOT NULL OR EXCLUDED.unlocked_reference IS NOT NULL THEN 'full' ELSE 'free' END,
      unlocked_reference = COALESCE(reports.unlocked_reference, EXCLUDED.unlocked_reference),
      unlocked_at = COALESCE(reports.unlocked_at, EXCLUDED.unlocked_at),
      updated_at = EXCLUDED.updated_at
  `;

  return {
    token,
    leadId: input.leadId,
    email,
    firstName: input.firstName.trim(),
    profile: input.profile,
    pathwaySlug: input.pathwaySlug,
    calculator: input.calculator,
    freeReport: input.freeReport,
    unlockedReference: unlockedRef ?? undefined,
    unlockedAt: unlockedAt ?? undefined,
    createdAt: now,
    updatedAt: now,
  };
}

export async function neonGetReportTokenForPurchase(reference: string): Promise<string | null> {
  const sql = getSql();
  const rows = (await sql`
    SELECT report_token FROM purchases
    WHERE payment_reference = ${reference} AND payment_status = 'verified'
    LIMIT 1
  `) as Array<{ report_token: string | null }>;
  return rows[0]?.report_token ?? null;
}

export async function neonGetStoredReport(token: string): Promise<StoredReport | null> {
  if (!isValidReportToken(token)) return null;
  const sql = getSql();
  const rows = (await sql`
    SELECT
      r.id AS report_id,
      r.access_token,
      r.contact_id,
      r.free_report_data,
      r.full_report_data,
      r.unlocked_reference,
      r.unlocked_at,
      r.resend_count,
      r.created_at,
      r.updated_at,
      c.email,
      c.first_name,
      a.answers,
      a.pathway_slug,
      a.calculator,
      ed.delivery_status,
      ed.last_error,
      ed.resend_email_id
    FROM reports r
    JOIN contacts c ON c.id = r.contact_id
    LEFT JOIN assessments a ON a.id = r.assessment_id
    LEFT JOIN LATERAL (
      SELECT delivery_status, last_error, resend_email_id
      FROM email_deliveries
      WHERE (report_id = r.id OR contact_id = r.contact_id)
        AND channel = 'email'
        AND email_type IN ('immediate', 'fullReportEmail')
      ORDER BY created_at DESC
      LIMIT 1
    ) ed ON TRUE
    WHERE r.access_token = ${token}
    LIMIT 1
  `) as Array<{
    report_id: string;
    access_token: string;
    contact_id: string;
    free_report_data: FreeReport;
    full_report_data: PremiumReport | null;
    unlocked_reference: string | null;
    unlocked_at: unknown;
    resend_count: number;
    created_at: unknown;
    updated_at: unknown;
    email: string;
    first_name: string;
    answers: MigrationProfile | null;
    pathway_slug: string | null;
    calculator: CalculatorState | null;
    delivery_status: DeliveryStatus | null;
    last_error: string | null;
    resend_email_id: string | null;
  }>;

  const row = rows[0];
  if (!row) return null;
  return {
    token: row.access_token,
    leadId: row.contact_id,
    email: row.email,
    firstName: row.first_name,
    profile: (row.answers ?? {}) as MigrationProfile,
    pathwaySlug: row.pathway_slug ?? "",
    calculator: row.calculator ?? null,
    freeReport: row.free_report_data,
    fullReport: row.full_report_data ?? undefined,
    unlockedReference: row.unlocked_reference ?? undefined,
    unlockedAt: isoOrNull(row.unlocked_at) ?? undefined,
    emailDeliveryStatus: row.delivery_status ?? undefined,
    emailDeliveryError: row.last_error ?? undefined,
    emailProviderId: row.resend_email_id ?? undefined,
    emailResendCount: row.resend_count ?? 0,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

export async function neonMarkFreeReportViewed(token: string): Promise<void> {
  const sql = getSql();
  const now = new Date().toISOString();
  const rows = (await sql`
    UPDATE reports
    SET viewed_at = COALESCE(viewed_at, ${now}), updated_at = ${now}
    WHERE access_token = ${token}
    RETURNING contact_id
  `) as Array<{ contact_id: string }>;
  const contactId = rows[0]?.contact_id;
  if (!contactId) return;

  const info = (await sql`
    SELECT c.email, a.selected_countries
    FROM contacts c
    LEFT JOIN assessments a ON a.contact_id = c.id
    WHERE c.id = ${contactId}
    ORDER BY a.updated_at DESC NULLS LAST
    LIMIT 1
  `) as Array<{ email: string; selected_countries: string[] | null }>;

  await sql`
    INSERT INTO analytics_events (id, event_name, contact_id, email, country, created_at)
    VALUES (${newId("evt")}, 'free_report_viewed', ${contactId}, ${info[0]?.email ?? null}, ${info[0]?.selected_countries?.[0] ?? ""}, ${now})
  `;
}

export async function neonAttachFullReportToToken(
  token: string,
  reference: string,
  fullReport: PremiumReport,
): Promise<StoredReport | null> {
  const sql = getSql();
  const now = new Date().toISOString();
  const rows = (await sql`
    UPDATE reports
    SET report_type = 'full',
        full_report_data = ${JSON.stringify(fullReport)}::jsonb,
        unlocked_reference = ${reference},
        unlocked_at = COALESCE(unlocked_at, ${now}),
        updated_at = ${now}
    WHERE access_token = ${token}
    RETURNING access_token
  `) as Array<{ access_token: string }>;
  if (!rows[0]) return null;
  return neonGetStoredReport(token);
}

/**
 * Updates the email address associated with an existing saved report token without requiring
 * the user to redo their assessment. If the new email belongs to an existing contact, re-links
 * the report cleanly; otherwise updates the contact email directly while preserving purchases.
 */
export async function neonUpdateReportEmail(token: string, rawEmail: string): Promise<StoredReport | null> {
  const sql = getSql();
  const newEmail = rawEmail.trim().toLowerCase();
  const now = new Date().toISOString();

  const existing = (await sql`
    SELECT r.id, r.contact_id, r.assessment_id, c.first_name, c.email AS current_email
    FROM reports r
    JOIN contacts c ON c.id = r.contact_id
    WHERE r.access_token = ${token}
    LIMIT 1
  `) as Array<{ id: string; contact_id: string; assessment_id: string | null; first_name: string; current_email: string }>;

  const row = existing[0];
  if (!row) return null;
  if (row.current_email.toLowerCase() === newEmail) {
    return neonGetStoredReport(token);
  }

  const targetContact = (await sql`
    SELECT id FROM contacts WHERE email = ${newEmail} LIMIT 1
  `) as Array<{ id: string }>;

  if (targetContact[0]) {
    // Another contact row already uses this email: re-link the report and assessment to that contact.
    const nextContactId = targetContact[0].id;
    await sql`
      UPDATE reports
      SET contact_id = ${nextContactId}, updated_at = ${now}
      WHERE id = ${row.id}
    `;
    if (row.assessment_id) {
      await sql`
        UPDATE assessments
        SET contact_id = ${nextContactId}, updated_at = ${now}
        WHERE id = ${row.assessment_id}
      `;
    }
  } else {
    // Update the contact's email directly in place so assessments, reports and purchases stay linked.
    await sql`
      UPDATE contacts
      SET email = ${newEmail}, updated_at = ${now}
      WHERE id = ${row.contact_id}
    `;
    await sql`
      UPDATE reports
      SET updated_at = ${now}
      WHERE id = ${row.id}
    `;
  }

  return neonGetStoredReport(token);
}

export async function neonRecordAnalyticsEvent(input: {
  name: AnalyticsEventName;
  leadId?: string;
  email?: string;
  country?: string;
  reference?: string;
  amountNgn?: number;
  meta?: Record<string, string | number | boolean>;
}): Promise<void> {
  const sql = getSql();
  const email = input.email?.trim().toLowerCase() ?? null;
  await sql`
    INSERT INTO analytics_events (id, event_name, contact_id, email, country, reference, amount_ngn, meta, created_at)
    VALUES (
      ${newId("evt")},
      ${input.name},
      ${input.leadId || null},
      ${email},
      ${input.country ?? null},
      ${input.reference ?? null},
      ${input.amountNgn ?? null},
      ${input.meta ? JSON.stringify(input.meta) : null}::jsonb,
      ${new Date().toISOString()}
    )
  `;
}

export async function neonRecordInitiatedPurchase(input: {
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
  const sql = getSql();
  const now = new Date().toISOString();
  const email = input.email.trim().toLowerCase();
  const provider = input.provider ?? "bachs";
  const initialStatus = input.status ?? "initiated";

  const contact = (await sql`SELECT id FROM contacts WHERE email = ${email} LIMIT 1`) as Array<{ id: string }>;
  const report = input.reportToken
    ? ((await sql`SELECT id, contact_id FROM reports WHERE access_token = ${input.reportToken} LIMIT 1`) as Array<{
        id: string;
        contact_id: string;
      }>)
    : [];

  const contactId = contact[0]?.id ?? report[0]?.contact_id ?? null;
  const reportId = report[0]?.id ?? null;

  await sql`
    INSERT INTO purchases (
      id, contact_id, report_id, report_token, payment_provider, payment_reference,
      product_id, buyer_email, amount_ngn, currency, payment_status,
      idempotency_key, provider_metadata, created_at, updated_at
    ) VALUES (
      ${newId("pur")}, ${contactId}, ${reportId}, ${input.reportToken ?? null}, ${provider},
      ${input.reference}, ${input.productId}, ${email}, ${input.amountNgn}, 'NGN', ${initialStatus},
      ${input.idempotencyKey ?? null},
      ${input.providerMetadata ? JSON.stringify(input.providerMetadata) : null}::jsonb,
      ${now}, ${now}
    )
    ON CONFLICT (payment_reference) DO NOTHING
  `;
}

export async function neonUpdatePurchaseStatus(
  reference: string,
  status: Exclude<PurchaseStatus, "verified">,
  providerMetadata?: Record<string, unknown>,
): Promise<void> {
  const sql = getSql();
  const now = new Date().toISOString();
  if (status === "refunded") {
    await sql`
      UPDATE purchases
      SET payment_status = 'refunded',
          provider_metadata = COALESCE(${providerMetadata ? JSON.stringify(providerMetadata) : null}::jsonb, provider_metadata),
          updated_at = ${now}
      WHERE payment_reference = ${reference}
    `;
    return;
  }
  await sql`
    UPDATE purchases
    SET payment_status = ${status},
        provider_metadata = COALESCE(${providerMetadata ? JSON.stringify(providerMetadata) : null}::jsonb, provider_metadata),
        updated_at = ${now}
    WHERE payment_reference = ${reference} AND payment_status <> 'verified'
  `;
}

export async function neonRecordVerifiedPurchase(input: {
  reference: string;
  provider?: "paystack" | "bachs" | "crypto";
  email?: string;
  productId: ProductId;
  amountNgn: number;
  paidAt: string;
  reportToken?: string;
  providerMetadata?: Record<string, unknown>;
}): Promise<{ duplicate: boolean; leadId?: string; reportToken?: string }> {
  const sql = getSql();
  const now = new Date().toISOString();
  const email = input.email?.trim().toLowerCase() ?? null;
  const inferredProvider: "paystack" | "bachs" | "crypto" =
    input.provider ??
    (input.reference.startsWith("jp-cry-")
      ? "crypto"
      : input.reference.startsWith("jp-ps-") || input.reference.startsWith("jp_")
        ? "paystack"
        : "bachs");
  const currency =
    inferredProvider === "crypto"
      ? String(input.providerMetadata?.tokenSymbol || input.providerMetadata?.expectedCurrency || "USD")
      : "NGN";

  const existingPurchase = (await sql`
    SELECT id, payment_status, contact_id, report_id, report_token
    FROM purchases
    WHERE payment_reference = ${input.reference}
    LIMIT 1
  `) as Array<{
    id: string;
    payment_status: string;
    contact_id: string | null;
    report_id: string | null;
    report_token: string | null;
  }>;

  const duplicate = existingPurchase[0]?.payment_status === "verified";

  const contactByEmail = email
    ? ((await sql`SELECT id FROM contacts WHERE email = ${email} LIMIT 1`) as Array<{ id: string }>)
    : [];
  const tokenToFind = input.reportToken ?? existingPurchase[0]?.report_token ?? null;
  const reportRow = tokenToFind
    ? ((await sql`SELECT id, access_token, contact_id FROM reports WHERE access_token = ${tokenToFind} LIMIT 1`) as Array<{
        id: string;
        access_token: string;
        contact_id: string;
      }>)
    : [];

  const contactId = contactByEmail[0]?.id ?? reportRow[0]?.contact_id ?? existingPurchase[0]?.contact_id ?? null;
  // Only bind the payment to the report it names when that report belongs to the buyer.
  const boundReport = reportRow[0] && (!contactByEmail[0] || reportRow[0].contact_id === contactByEmail[0].id) ? reportRow[0] : undefined;

  let resolvedReportId = boundReport?.id ?? (boundReport || !reportRow[0] ? existingPurchase[0]?.report_id ?? null : null);
  let resolvedReportToken = boundReport?.access_token ?? (reportRow[0] ? undefined : tokenToFind ?? undefined);

  if (!resolvedReportId && contactId) {
    const latestReport = (await sql`
      SELECT id, access_token FROM reports WHERE contact_id = ${contactId} ORDER BY updated_at DESC LIMIT 1
    `) as Array<{ id: string; access_token: string }>;
    resolvedReportId = latestReport[0]?.id ?? null;
    resolvedReportToken = resolvedReportToken ?? latestReport[0]?.access_token ?? undefined;
  }

  await sql`
    INSERT INTO purchases (
      id, contact_id, report_id, report_token, payment_provider, payment_reference,
      product_id, buyer_email, amount_ngn, currency, payment_status, verified_at,
      provider_metadata, created_at, updated_at
    ) VALUES (
      ${newId("pur")}, ${contactId}, ${resolvedReportId}, ${resolvedReportToken ?? null}, ${inferredProvider},
      ${input.reference}, ${input.productId}, ${email}, ${input.amountNgn}, ${currency}, 'verified',
      ${input.paidAt || now},
      ${input.providerMetadata ? JSON.stringify(input.providerMetadata) : null}::jsonb,
      ${now}, ${now}
    )
    ON CONFLICT (payment_reference) DO UPDATE SET
      contact_id = COALESCE(EXCLUDED.contact_id, purchases.contact_id),
      report_id = COALESCE(EXCLUDED.report_id, purchases.report_id),
      report_token = COALESCE(EXCLUDED.report_token, purchases.report_token),
      payment_provider = EXCLUDED.payment_provider,
      buyer_email = COALESCE(EXCLUDED.buyer_email, purchases.buyer_email),
      amount_ngn = EXCLUDED.amount_ngn,
      currency = EXCLUDED.currency,
      payment_status = 'verified',
      verified_at = COALESCE(purchases.verified_at, EXCLUDED.verified_at),
      provider_metadata = COALESCE(EXCLUDED.provider_metadata, purchases.provider_metadata),
      updated_at = EXCLUDED.updated_at
  `;

  if (resolvedReportId) {
    await sql`
      UPDATE reports
      SET report_type = 'full',
          unlocked_reference = ${input.reference},
          unlocked_at = COALESCE(unlocked_at, ${now}),
          updated_at = ${now}
      WHERE id = ${resolvedReportId}
    `;
  }

  if (!duplicate) {
    let hadFollowupEmail = false;
    let country = "";
    if (contactId) {
      const followups = (await sql`
        SELECT 1 FROM email_deliveries
        WHERE contact_id = ${contactId}
          AND email_type IN ('day1', 'day3', 'day5', 'day7')
          AND delivery_status IN ('accepted', 'sent', 'delivered', 'simulated')
        LIMIT 1
      `) as Array<Record<string, unknown>>;
      hadFollowupEmail = followups.length > 0;

      const asm = (await sql`
        SELECT selected_countries FROM assessments WHERE contact_id = ${contactId} ORDER BY updated_at DESC LIMIT 1
      `) as Array<{ selected_countries: string[] | null }>;
      country = asm[0]?.selected_countries?.[0] ?? "";
    }

    await neonRecordAnalyticsEvent({
      name: "purchase_verified",
      leadId: contactId ?? undefined,
      email: email ?? undefined,
      country,
      reference: input.reference,
      amountNgn: input.amountNgn,
      meta: {
        provider: inferredProvider,
        productId: input.productId,
        hadFollowupEmail,
      },
    });
  }

  return { duplicate, leadId: contactId ?? undefined, reportToken: resolvedReportToken };
}

export async function neonUnsubscribeLead(input: {
  email?: string;
  whatsappNumber?: string;
  channel: "email" | "whatsapp" | "all";
}): Promise<boolean> {
  const sql = getSql();
  const now = new Date().toISOString();
  const targetEmail = input.email?.trim().toLowerCase() ?? "";
  const targetDigits = (input.whatsappNumber ?? "").replace(/\D/g, "");

  const contacts = (await sql`SELECT id, email, whatsapp_number FROM contacts`) as Array<{
    id: string;
    email: string;
    whatsapp_number: string;
  }>;

  const matchedIds: string[] = [];
  for (const c of contacts) {
    const emailHit = Boolean(targetEmail && c.email === targetEmail);
    const phoneDigits = (c.whatsapp_number ?? "").replace(/\D/g, "");
    const phoneHit =
      Boolean(targetDigits) &&
      phoneDigits.length >= 7 &&
      (phoneDigits === targetDigits || phoneDigits.endsWith(targetDigits) || targetDigits.endsWith(phoneDigits));
    if (emailHit || phoneHit) matchedIds.push(c.id);
  }

  if (!matchedIds.length) return false;

  for (const contactId of matchedIds) {
    if (input.channel === "email" || input.channel === "all") {
      await sql`
        UPDATE marketing_consents
        SET email_marketing_consent = FALSE, unsubscribed_email_at = ${now}, updated_at = ${now}
        WHERE contact_id = ${contactId}
      `;
    }
    if (input.channel === "whatsapp" || input.channel === "all") {
      await sql`
        UPDATE marketing_consents
        SET whatsapp_marketing_consent = FALSE, unsubscribed_whatsapp_at = ${now}, updated_at = ${now}
        WHERE contact_id = ${contactId}
      `;
    }
  }
  return true;
}

export async function neonMarkFollowupSent(
  leadId: string,
  step: keyof FollowupLog,
  delivery: Omit<DeliveryRecord, "id" | "createdAt">,
): Promise<void> {
  const sql = getSql();
  const now = new Date().toISOString();
  const succeeded =
    delivery.status === "accepted" ||
    delivery.status === "sent" ||
    delivery.status === "delivered" ||
    delivery.status === "simulated";

  const contactId = leadId || null;
  let reportId: string | null = null;
  if (contactId) {
    const rpt = (await sql`
      SELECT id FROM reports WHERE contact_id = ${contactId} ORDER BY updated_at DESC LIMIT 1
    `) as Array<{ id: string }>;
    reportId = rpt[0]?.id ?? null;
  }

  const prevAttempts = contactId
    ? ((await sql`
        SELECT COUNT(*)::int AS cnt FROM email_deliveries
        WHERE contact_id = ${contactId} AND email_type = ${delivery.step}
      `) as Array<{ cnt: number }>)
    : [{ cnt: 0 }];
  const attemptCount = (prevAttempts[0]?.cnt ?? 0) + 1;

  await sql`
    INSERT INTO email_deliveries (
      id, contact_id, report_id, channel, resend_email_id, recipient_email, email_type,
      subject, preview, delivery_status, attempt_count, last_error, sent_at, delivered_at, created_at, updated_at
    ) VALUES (
      ${newId("dlv")}, ${contactId}, ${reportId}, ${delivery.channel},
      ${delivery.providerId ?? null}, ${delivery.to.trim().toLowerCase()}, ${delivery.step},
      ${delivery.subject ?? null}, ${delivery.preview}, ${delivery.status}, ${attemptCount},
      ${delivery.error ?? null}, ${succeeded ? now : null},
      ${delivery.status === "delivered" ? now : null}, ${now}, ${now}
    )
  `;

  if (succeeded && step !== "immediate" && step !== "fullReportEmail") {
    await neonRecordAnalyticsEvent({
      name: delivery.channel === "email" ? "followup_email_sent" : "followup_whatsapp_sent",
      leadId: contactId ?? undefined,
      email: delivery.to,
      meta: { step },
    });
  }
}

export async function neonIncrementReportResendCount(token: string): Promise<number> {
  const sql = getSql();
  const rows = (await sql`
    UPDATE reports
    SET resend_count = resend_count + 1, updated_at = ${new Date().toISOString()}
    WHERE access_token = ${token}
    RETURNING resend_count
  `) as Array<{ resend_count: number }>;
  return rows[0]?.resend_count ?? 0;
}

export async function neonUpdateDeliveryStatusByProviderId(
  providerId: string,
  status: DeliveryStatus,
  error?: string,
): Promise<boolean> {
  const sql = getSql();
  const now = new Date().toISOString();
  const rows = (await sql`
    UPDATE email_deliveries
    SET delivery_status = ${status},
        last_error = COALESCE(${error ?? null}, last_error),
        delivered_at = CASE WHEN ${status} = 'delivered' THEN COALESCE(delivered_at, ${now}) ELSE delivered_at END,
        updated_at = ${now}
    WHERE resend_email_id = ${providerId}
    RETURNING id
  `) as Array<{ id: string }>;
  return rows.length > 0;
}

export async function neonListLeads(): Promise<LeadRecord[]> {
  const sql = getSql();
  const rows = (await sql.query(`${LEAD_SELECT_BASE} ORDER BY c.created_at DESC`)) as JoinedLeadRow[];
  const followupsMap = await loadFollowupsMap(rows.map((r) => r.contact_id));
  return rows.map((r) => mapLeadRow(r, followupsMap.get(r.contact_id) ?? {}));
}

export async function neonGetLeadByEmail(email: string): Promise<LeadRecord | null> {
  const sql = getSql();
  const normalized = email.trim().toLowerCase();
  const rows = (await sql.query(`${LEAD_SELECT_BASE} WHERE c.email = $1 LIMIT 1`, [normalized])) as JoinedLeadRow[];
  const row = rows[0];
  if (!row) return null;
  const followupsMap = await loadFollowupsMap([row.contact_id]);
  return mapLeadRow(row, followupsMap.get(row.contact_id) ?? {});
}

export async function neonGetDeliveries(limit = 50): Promise<DeliveryRecord[]> {
  const sql = getSql();
  const rows = (await sql`
    SELECT id, channel, email_type, contact_id, recipient_email, subject, preview,
           delivery_status, resend_email_id, last_error, attempt_count, sent_at, delivered_at, created_at
    FROM email_deliveries
    ORDER BY created_at DESC
    LIMIT ${limit}
  `) as Array<{
    id: string;
    channel: "email" | "whatsapp";
    email_type: string;
    contact_id: string | null;
    recipient_email: string;
    subject: string | null;
    preview: string;
    delivery_status: DeliveryStatus;
    resend_email_id: string | null;
    last_error: string | null;
    attempt_count: number;
    sent_at: unknown;
    delivered_at: unknown;
    created_at: unknown;
  }>;

  return rows.map((r) => ({
    id: r.id,
    channel: r.channel,
    step: r.email_type,
    leadId: r.contact_id ?? "",
    to: r.recipient_email,
    subject: r.subject ?? undefined,
    preview: r.preview,
    status: r.delivery_status,
    providerId: r.resend_email_id ?? undefined,
    error: r.last_error ?? undefined,
    attemptCount: r.attempt_count,
    sentAt: isoOrNull(r.sent_at) ?? undefined,
    deliveredAt: isoOrNull(r.delivered_at) ?? undefined,
    createdAt: iso(r.created_at),
  }));
}

export async function neonListPurchases(limit = 50): Promise<PurchaseRecord[]> {
  const sql = getSql();
  const rows = (await sql`
    SELECT id, contact_id, report_id, report_token, payment_provider, payment_reference,
           product_id, buyer_email, amount_ngn, currency, payment_status, verified_at, created_at
    FROM purchases
    ORDER BY created_at DESC
    LIMIT ${limit}
  `) as Array<{
    id: string;
    contact_id: string | null;
    report_id: string | null;
    report_token: string | null;
    payment_provider: string;
    payment_reference: string;
    product_id: ProductId;
    buyer_email: string | null;
    amount_ngn: number;
    currency: string;
    payment_status: PurchaseStatus;
    verified_at: unknown;
    created_at: unknown;
  }>;

  return rows.map((r) => ({
    id: r.id,
    contactId: r.contact_id ?? undefined,
    reportId: r.report_id ?? undefined,
    reportToken: r.report_token ?? undefined,
    provider: r.payment_provider,
    reference: r.payment_reference,
    productId: r.product_id,
    email: r.buyer_email ?? undefined,
    amountNgn: r.amount_ngn,
    currency: r.currency,
    status: r.payment_status,
    verifiedAt: isoOrNull(r.verified_at),
    createdAt: iso(r.created_at),
  }));
}

export async function neonGetAnalyticsSummary(): Promise<AnalyticsSummary> {
  const sql = getSql();
  const [leads, rawEventCounts, rawPurchaseStats] = await Promise.all([
    neonListLeads(),
    sql`SELECT event_name, COUNT(*)::int AS cnt FROM analytics_events GROUP BY event_name`,
    sql`
      SELECT
        COUNT(*) FILTER (WHERE payment_status = 'verified')::int AS verified_count,
        COALESCE(SUM(amount_ngn) FILTER (WHERE payment_status = 'verified'), 0)::int AS revenue_ngn
      FROM purchases
    `,
  ]);
  const eventCounts = rawEventCounts as Array<{ event_name: AnalyticsEventName; cnt: number }>;
  const purchaseStats = rawPurchaseStats as Array<{ verified_count: number; revenue_ngn: number }>;

  const countMap = new Map(eventCounts.map((r) => [r.event_name, r.cnt]));
  const countEvent = (name: AnalyticsEventName) => countMap.get(name) ?? 0;

  const totalLeads = leads.length;
  const totalAssessmentsStarted = Math.max(countEvent("assessment_started"), totalLeads);
  const completedAssessments = Math.max(
    countEvent("assessment_completed"),
    leads.filter((l) => Boolean(l.assessmentCompletedAt)).length,
  );
  const freeReportsGenerated = Math.max(
    countEvent("free_report_generated"),
    leads.filter((l) => Boolean(l.freeReportGeneratedAt)).length,
  );
  const freeReportsViewed = countEvent("free_report_viewed");
  const emailOptInCount = leads.filter((l) => l.emailMarketingConsent && !l.unsubscribedEmailAt).length;
  const whatsappOptInCount = leads.filter((l) => l.whatsappConsent && !l.unsubscribedWhatsappAt && Boolean(l.whatsappNumber)).length;
  const checkoutInitiated = countEvent("checkout_initiated");
  const verifiedPurchases = Math.max(purchaseStats[0]?.verified_count ?? 0, countEvent("purchase_verified"));
  const revenueNgn = purchaseStats[0]?.revenue_ngn ?? 0;

  const emailToPurchaseRows = (await sql`
    SELECT COUNT(*)::int AS cnt
    FROM analytics_events
    WHERE event_name = 'purchase_verified' AND (meta->>'hadFollowupEmail') = 'true'
  `) as Array<{ cnt: number }>;
  const emailToPurchaseCount = emailToPurchaseRows[0]?.cnt ?? 0;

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
