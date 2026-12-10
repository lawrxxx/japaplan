#!/usr/bin/env node
/**
 * Safely backs up and imports any existing local JSON store (.japaplan-data/store.json)
 * into Neon PostgreSQL without duplicating contacts, reports, or purchases.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { neon } from "@neondatabase/serverless";

const databaseUrl = (process.env.DATABASE_URL || "").trim();
if (!databaseUrl) {
  console.error("Error: DATABASE_URL is not set.");
  process.exit(1);
}

const sourceFile = process.env.JAPAPLAN_DATA_FILE || path.join(process.cwd(), ".japaplan-data", "store.json");
if (!fs.existsSync(sourceFile)) {
  console.log(`No local store file found at ${sourceFile}. Nothing to import.`);
  process.exit(0);
}

const backupFile = `${sourceFile}.backup-${Date.now()}.json`;
fs.copyFileSync(sourceFile, backupFile);
console.log(`Backup created at ${backupFile}`);

const raw = JSON.parse(fs.readFileSync(sourceFile, "utf8"));
const sql = neon(databaseUrl);

const randId = (prefix) => `${prefix}_${crypto.randomBytes(12).toString("hex")}`;

async function run() {
  const leads = Object.values(raw.leads || {});
  const reports = Object.values(raw.reports || {});
  const deliveries = raw.deliveries || [];
  const events = raw.events || [];
  const contactIdByEmail = new Map();

  for (const lead of leads) {
    const email = String(lead.email || "").trim().toLowerCase();
    if (!email) continue;
    const rows = await sql`
      INSERT INTO contacts (id, client_id, first_name, email, whatsapp_number, created_at, updated_at)
      VALUES (
        ${lead.id || randId("cnt")},
        ${lead.clientId || null},
        ${lead.firstName || "there"},
        ${email},
        ${lead.whatsappNumber || ""},
        ${lead.createdAt || new Date().toISOString()},
        ${lead.updatedAt || new Date().toISOString()}
      )
      ON CONFLICT (email) DO UPDATE SET
        first_name = COALESCE(NULLIF(EXCLUDED.first_name, ''), contacts.first_name),
        whatsapp_number = COALESCE(NULLIF(EXCLUDED.whatsapp_number, ''), contacts.whatsapp_number),
        updated_at = GREATEST(contacts.updated_at, EXCLUDED.updated_at)
      RETURNING id
    `;
    const contactId = rows[0].id;
    contactIdByEmail.set(email, contactId);

    await sql`
      INSERT INTO marketing_consents (
        id, contact_id, email_marketing_consent, whatsapp_marketing_consent,
        consent_timestamp, consent_source, unsubscribed_email_at, unsubscribed_whatsapp_at, updated_at
      ) VALUES (
        ${randId("cns")},
        ${contactId},
        ${Boolean(lead.emailMarketingConsent)},
        ${Boolean(lead.whatsappConsent)},
        ${lead.consentRecordedAt || lead.createdAt || new Date().toISOString()},
        'local_import',
        ${lead.unsubscribedEmailAt || null},
        ${lead.unsubscribedWhatsappAt || null},
        ${lead.updatedAt || new Date().toISOString()}
      )
      ON CONFLICT (contact_id) DO NOTHING
    `;

    await sql`
      INSERT INTO assessments (
        id, contact_id, answers, selected_countries, pathway_slug, calculator, status, completed_at, created_at, updated_at
      ) VALUES (
        ${randId("asm")},
        ${contactId},
        ${JSON.stringify(lead.profile || {})}::jsonb,
        ${lead.interestedCountries || []},
        ${lead.pathwaySlug || ""},
        ${lead.calculator ? JSON.stringify(lead.calculator) : null}::jsonb,
        ${lead.assessmentCompletedAt ? "completed" : "in_progress"},
        ${lead.assessmentCompletedAt || null},
        ${lead.createdAt || new Date().toISOString()},
        ${lead.updatedAt || new Date().toISOString()}
      )
      ON CONFLICT (id) DO NOTHING
    `;

    if (lead.purchased && lead.purchaseReference) {
      await sql`
        INSERT INTO purchases (
          id, contact_id, report_token, payment_provider, payment_reference, product_id,
          buyer_email, amount_ngn, currency, payment_status, verified_at, created_at, updated_at
        ) VALUES (
          ${randId("pur")},
          ${contactId},
          ${lead.freeReportToken || null},
          'bachs',
          ${lead.purchaseReference},
          'bundle',
          ${email},
          ${Number(lead.purchaseAmountNgn || 3000)},
          'NGN',
          'verified',
          ${lead.purchaseDate || new Date().toISOString()},
          ${lead.purchaseDate || new Date().toISOString()},
          ${lead.updatedAt || new Date().toISOString()}
        )
        ON CONFLICT (payment_reference) DO NOTHING
      `;
    }
  }

  for (const rpt of reports) {
    const email = String(rpt.email || "").trim().toLowerCase();
    const contactId = contactIdByEmail.get(email);
    if (!contactId || !rpt.token) continue;
    await sql`
      INSERT INTO reports (
        id, access_token, contact_id, report_type, free_report_data, full_report_data,
        generation_status, unlocked_reference, unlocked_at, resend_count, created_at, updated_at
      ) VALUES (
        ${randId("rep")},
        ${rpt.token},
        ${contactId},
        ${rpt.unlockedReference ? "full" : "free"},
        ${JSON.stringify(rpt.freeReport || {})}::jsonb,
        ${rpt.fullReport ? JSON.stringify(rpt.fullReport) : null}::jsonb,
        'generated',
        ${rpt.unlockedReference || null},
        ${rpt.unlockedAt || null},
        ${Number(rpt.emailResendCount || 0)},
        ${rpt.createdAt || new Date().toISOString()},
        ${rpt.updatedAt || new Date().toISOString()}
      )
      ON CONFLICT (access_token) DO NOTHING
    `;
  }

  for (const dlv of deliveries) {
    const email = String(dlv.to || "").trim().toLowerCase();
    const contactId = contactIdByEmail.get(email) || null;
    await sql`
      INSERT INTO email_deliveries (
        id, contact_id, channel, resend_email_id, recipient_email, email_type,
        subject, preview, delivery_status, attempt_count, last_error, sent_at, created_at, updated_at
      ) VALUES (
        ${dlv.id || randId("dlv")},
        ${contactId},
        ${dlv.channel || "email"},
        ${dlv.providerId || null},
        ${dlv.to || ""},
        ${dlv.step || "immediate"},
        ${dlv.subject || null},
        ${dlv.preview || ""},
        ${dlv.status || "failed"},
        1,
        ${dlv.error || null},
        ${dlv.createdAt || new Date().toISOString()},
        ${dlv.createdAt || new Date().toISOString()},
        ${dlv.createdAt || new Date().toISOString()}
      )
      ON CONFLICT (id) DO NOTHING
    `;
  }

  for (const ev of events) {
    const contactId = ev.email ? contactIdByEmail.get(String(ev.email).toLowerCase()) || null : null;
    await sql`
      INSERT INTO analytics_events (id, event_name, contact_id, email, country, reference, amount_ngn, meta, created_at)
      VALUES (
        ${ev.id || randId("evt")},
        ${ev.name},
        ${contactId},
        ${ev.email || null},
        ${ev.country || null},
        ${ev.reference || null},
        ${ev.amountNgn ?? null},
        ${ev.meta ? JSON.stringify(ev.meta) : null}::jsonb,
        ${ev.createdAt || new Date().toISOString()}
      )
      ON CONFLICT (id) DO NOTHING
    `;
  }

  console.log(`Import finished: ${leads.length} leads, ${reports.length} reports, ${deliveries.length} deliveries, ${events.length} events.`);
}

run().catch((err) => {
  console.error("Import failed:", err);
  process.exit(1);
});
