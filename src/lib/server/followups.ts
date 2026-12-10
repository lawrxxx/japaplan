import "server-only";

import { createHash } from "node:crypto";
import type { CountrySlug } from "@/lib/types";
import { countryName } from "@/data/countries";
import { createUnsubscribeToken, sendEmail, type EmailSendResult } from "./email";
import { sendWhatsappMessage } from "./whatsapp";
import {
  getLeadByEmail,
  listLeads,
  markFollowupSent,
  type FollowupLog,
  type LeadRecord,
} from "./store";

const DAY_MS = 24 * 60 * 60 * 1000;

function siteOrigin(fallbackOrigin?: string): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || fallbackOrigin || "https://japaplan.xyz").replace(/\/+$/, "");
}

function tokenHash(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex").slice(0, 32);
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Branded, mobile-friendly JapaPlan HTML email template matching the website's
 * warm ivory paper (#FAF8F4), deep forest-navy (#0B1F2A) and emerald (#0F6E52) system.
 */
function renderBrandedEmailHtml(opts: {
  eyebrow: string;
  headline: string;
  paragraphs: string[];
  cta?: { label: string; url: string };
  highlights?: string[];
  unsubscribeUrl?: string;
  serviceReason?: string;
}): string {
  const bodyHtml = opts.paragraphs
    .map((p) => `<p style="margin:0 0 15px;font-size:15px;line-height:1.65;color:#1b3b4d;">${escapeHtml(p)}</p>`)
    .join("");

  const highlightsHtml = opts.highlights?.length
    ? `<div style="margin:18px 0;padding:16px 18px;background:#f3efe8;border-radius:12px;border:1px solid #e4ded3;">
        <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#91411b;">Inside your link</p>
        <ul style="margin:0;padding-left:18px;color:#0b1f2a;font-size:14px;line-height:1.6;">
          ${opts.highlights.map((h) => `<li style="margin:4px 0;">${escapeHtml(h)}</li>`).join("")}
        </ul>
      </div>`
    : "";

  const ctaHtml = opts.cta
    ? `<div style="margin:24px 0 18px;">
        <a href="${escapeHtml(opts.cta.url)}" style="display:inline-block;background:#0f6e52;color:#ffffff;text-decoration:none;padding:13px 24px;border-radius:12px;font-size:15px;font-weight:600;">${escapeHtml(opts.cta.label)}</a>
      </div>
      <p style="margin:0 0 16px;font-size:12px;line-height:1.5;color:#586976;word-break:break-all;">
        If the button does not open, copy this secure link into your browser:<br />
        <a href="${escapeHtml(opts.cta.url)}" style="color:#0b5740;">${escapeHtml(opts.cta.url)}</a>
      </p>`
    : "";

  const footerHtml = opts.unsubscribeUrl
    ? `<p style="margin:0;font-size:12px;line-height:1.55;color:#586976;">You are receiving this email because you opted in to JapaPlan migration tips and updates. <a href="${escapeHtml(opts.unsubscribeUrl)}" style="color:#0b5740;font-weight:600;">Unsubscribe in one click</a>.</p>`
    : `<p style="margin:0;font-size:12px;line-height:1.55;color:#586976;">${escapeHtml(opts.serviceReason || "This is a service email delivering the JapaPlan report you requested. You were not added to any marketing list.")}</p>`;

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:0;background:#faf8f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="max-width:580px;margin:0 auto;padding:28px 16px;">
    <div style="background:#0b1f2a;border-radius:16px 16px 0 0;padding:24px 28px;color:#ffffff;">
      <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#eec2aa;">${escapeHtml(opts.eyebrow)}</p>
      <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:600;line-height:1.25;color:#ffffff;">${escapeHtml(opts.headline)}</p>
    </div>
    <div style="background:#ffffff;border:1px solid #e4ded3;border-top:none;border-radius:0 0 16px 16px;padding:28px;">
      ${bodyHtml}
      ${highlightsHtml}
      ${ctaHtml}
      <div style="margin-top:24px;padding-top:16px;border-top:1px solid #e4ded3;">
        ${footerHtml}
        <p style="margin:8px 0 0;font-size:11px;line-height:1.5;color:#698190;">JapaPlan provides planning information and preliminary checks only. Always confirm current rules and fees on official government websites.</p>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function countryTip(countries: CountrySlug[]): { headline: string; tip: string; mistake: string } {
  const hasAu = countries.includes("australia");
  const hasNz = countries.includes("new-zealand");
  if (hasAu && hasNz) {
    return {
      headline: "Comparing Australia and New Zealand",
      tip: "Both Australia and New Zealand look closely at your occupation list, English score and health checks. Australia's Subclass 189 visa is points-based without needing a job offer, while New Zealand's main work and Green List routes require a full-time offer from an accredited employer.",
      mistake: "Many people apply for jobs in New Zealand without checking whether the employer is on Immigration New Zealand's accredited employer list, or apply for Australia before starting their skills assessment.",
    };
  }
  const primary = countries[0] ?? "canada";
  switch (primary) {
    case "germany":
      return {
        headline: "What to check first for Germany",
        tip: "Germany gives qualified workers two main paths. If you already have a German job offer, the EU Blue Card or Skilled Worker Visa may fit. If you do not have a job offer yet, the Opportunity Card (Chancenkarte) lets you enter Germany for up to 1 year to look for skilled work if you meet the qualification or 6-point rules and have living funds in a blocked bank account.",
        mistake: "A common mistake for Germany is waiting until after getting a job offer to check whether your university degree is listed in Anabin or needs a ZAB Statement of Comparability. Checking early saves weeks.",
      };
    case "new-zealand":
      return {
        headline: "What to check first for New Zealand",
        tip: "For New Zealand, start by checking two official lists: whether your profession is on the Green List (which offers faster residence) and whether employers you contact are on the Accredited Employer list.",
        mistake: "A common mistake is applying to employers who are not accredited by Immigration New Zealand, or underestimating the time needed for occupational registration in healthcare and engineering.",
      };
    case "united-kingdom":
      return {
        headline: "What to check first for the UK",
        tip: "For UK work visas, your employer must hold an active Home Office sponsor licence. If you work in healthcare, the Health and Care Worker route has lower visa fees and does not charge the Immigration Health Surcharge.",
        mistake: "Never pay any agent or company for a Certificate of Sponsorship. Paying for sponsorship is against UK rules and is a common scam.",
      };
    case "australia":
      return {
        headline: "What to check first for Australia",
        tip: "Most skilled visas for Australia require a positive skills assessment from the assessing body for your occupation before you can be invited, alongside an approved English test.",
        mistake: "Many people assume reaching 65 points guarantees an invitation. For competitive occupations, invitations often go to higher scores or state-nominated applicants.",
      };
    default:
      return {
        headline: "What to check first for Canada",
        tip: "For Canada's Express Entry Federal Skilled Worker route, two items take the longest to prepare: your Educational Credential Assessment (ECA) for your degree and a strong English test score.",
        mistake: "A common mistake is putting off requesting university transcripts in Nigeria until the last minute, or forgetting to separate required living funds from visa and flight costs.",
      };
  }
}

/**
 * Transactional service email sent immediately after a user generates their Free Migration Report.
 * Runs regardless of marketing consent. Uses an idempotency key so retries never create duplicates.
 */
export async function sendFreeReportDeliveryEmail(
  lead: LeadRecord,
  origin?: string,
  opts?: { resendAttempt?: number; freeReport?: import("@/lib/report-types").FreeReport },
): Promise<EmailSendResult | null> {
  if (!lead.freeReportToken) return null;
  const base = siteOrigin(origin);
  const reportUrl = `${base}/report/${lead.freeReportToken}`;
  const name = lead.firstName || "there";
  const subject = "Your JapaPlan free migration report is ready";

  const fr = opts?.freeReport;
  const countriesText = fr?.countriesWorthExploring.map((c) => `${c.countryName} (${c.matchLabel})`).join(", ");
  const optionsHighlights = fr?.possibleOptions.map((o) => `${o.countryName}: ${o.pathwayName} (${o.jobOfferNeeded})`) ?? [];
  const costText = fr
    ? `NGN ${fr.costRange.lowNgn.toLocaleString("en-NG")} to NGN ${fr.costRange.highNgn.toLocaleString("en-NG")}`
    : "";

  const paragraphs = [
    `Hi ${name},`,
    "Your free JapaPlan migration report is ready to view. Keep this email so you can open your report again on any phone or computer at any time.",
    ...(countriesText ? [`Countries worth exploring first: ${countriesText}.`] : []),
    ...(costText ? [`General planning cost range: ${costText} (includes official fees and estimated living funds where applicable).`] : []),
    "Whenever you are ready for the complete 5-country comparison, requirement-by-requirement eligibility breakdown, itemised naira budget, document checklist, dated migration roadmap and downloadable PDF, you can unlock your Full Migration Report for a one-time payment of NGN 3,000 from inside your report link.",
  ];

  const highlights = fr
    ? [
        ...optionsHighlights,
        ...(fr.nextSteps.slice(0, 2).map((s) => `Next step: ${s}`)),
      ]
    : [
        "Your migration profile summary",
        "Countries worth exploring across our 5 destinations",
        "Initial visa pathway suggestions and broad cost range",
        "Saved securely so you can return on any device",
      ];

  const keyHash = tokenHash(lead.freeReportToken);
  const idempotencyKey = opts?.resendAttempt
    ? `free-report-${keyHash}-resend-${opts.resendAttempt}`
    : `free-report-${keyHash}-initial`;

  const res = await sendEmail({
    to: lead.email,
    subject,
    idempotencyKey,
    text: [...paragraphs, ...highlights.map((h) => `- ${h}`), `Open your saved report: ${reportUrl}`].join("\n\n"),
    html: renderBrandedEmailHtml({
      eyebrow: "JapaPlan · Free Migration Report",
      headline: "Your free migration report is ready",
      paragraphs,
      highlights,
      cta: { label: "Open my free report", url: reportUrl },
    }),
  });

  if (lead.id) {
    await markFollowupSent(lead.id, "immediate", {
      channel: "email",
      step: opts?.resendAttempt ? `immediate-resend-${opts.resendAttempt}` : "immediate",
      leadId: lead.id,
      to: lead.email,
      subject,
      preview: `Free report link (${reportUrl})`,
      status: res.status,
      providerId: res.providerId,
      error: res.error,
    }).catch(() => {});
  }
  return res;
}

/**
 * Transactional service email sent ONCE after a verified Bachs payment unlocks the Full Migration Report.
 * Deduplicated by checkout reference so verify + webhook never send duplicate emails.
 * Includes `?ref=<reference>` on the link so cross-device verification works via Bachs even without a database.
 */
export async function sendFullReportDeliveryEmail(input: {
  email?: string;
  firstName?: string;
  reportToken?: string;
  reference: string;
  origin?: string;
}): Promise<EmailSendResult | null> {
  const targetEmail = input.email?.trim().toLowerCase();
  if (!targetEmail) return null;
  const lead = await getLeadByEmail(targetEmail).catch(() => null);
  if (lead?.followupsSent?.fullReportEmail && !input.reference.includes("-resend-")) {
    // Already delivered for this buyer; prevent duplicate emails from verify + webhook.
    return null;
  }

  const base = siteOrigin(input.origin);
  const cleanRef = input.reference.replace(/-resend-\d+$/, "");
  const reportUrl = input.reportToken
    ? `${base}/report/${input.reportToken}?ref=${encodeURIComponent(cleanRef)}`
    : `${base}/reports`;
  const name = input.firstName || lead?.firstName || "there";
  const subject = "Your JapaPlan Full Migration Report is unlocked";
  const paragraphs = [
    `Hi ${name},`,
    "Thank you for your payment. Your Full Migration Report has been verified and unlocked.",
    `Payment reference: ${cleanRef}. Keep this reference safe in case you ever want to restore access on another device.`,
    "You can now view your complete 5-country comparison, requirement-by-requirement eligibility breakdown, itemised naira budget, document checklist, dated migration roadmap and downloadable PDF.",
  ];

  const res = await sendEmail({
    to: targetEmail,
    subject,
    idempotencyKey: `full-report-${input.reference}`,
    text: [...paragraphs, `Open your Full Migration Report: ${reportUrl}`].join("\n\n"),
    html: renderBrandedEmailHtml({
      eyebrow: "JapaPlan · Full Migration Report Unlocked",
      headline: "Your complete migration plan is ready",
      paragraphs,
      highlights: [
        "Personalised recommendations across all 5 countries",
        "Detailed eligibility breakdown (met vs still needed)",
        "Itemised relocation budget in naira and monthly savings target",
        "Personalised document checklist, dated roadmap and PDF download",
      ],
      cta: { label: "Open my Full Migration Report", url: reportUrl },
      serviceReason: "This is a receipt and delivery email for your JapaPlan Full Migration Report purchase.",
    }),
  });

  if (lead) {
    await markFollowupSent(lead.id, "fullReportEmail", {
      channel: "email",
      step: "fullReportEmail",
      leadId: lead.id,
      to: targetEmail,
      subject,
      preview: `Full Migration Report unlocked (${cleanRef})`,
      status: res.status,
      providerId: res.providerId,
      error: res.error,
    }).catch(() => {});
  }
  return res;
}

export function buildMarketingEmailForStep(
  lead: LeadRecord,
  step: "day1" | "day3" | "day5" | "day7" | "incompleteReminder",
  origin?: string,
): { eyebrow: string; headline: string; subject: string; paragraphs: string[]; cta: { label: string; url: string }; unsubscribeUrl: string } {
  const base = siteOrigin(origin);
  const name = lead.firstName || "there";
  const reportUrl = lead.freeReportToken ? `${base}/report/${lead.freeReportToken}` : `${base}/eligibility`;
  const checkoutUrl = lead.freeReportToken
    ? `${base}/checkout?product=bundle&report=${lead.freeReportToken}`
    : `${base}/checkout?product=bundle`;
  const unsubToken = createUnsubscribeToken(lead.email, "email");
  const unsubscribeUrl = `${base}/unsubscribe?token=${encodeURIComponent(unsubToken)}`;
  const targetNames = lead.interestedCountries.length
    ? lead.interestedCountries.map((c) => countryName(c)).join(", ")
    : "your target countries";
  const tipInfo = countryTip(lead.interestedCountries);

  if (step === "incompleteReminder") {
    return {
      eyebrow: "JapaPlan · Saved progress",
      headline: "Your answers are waiting",
      subject: `${name}, finish your free JapaPlan migration report`,
      paragraphs: [
        `Hi ${name},`,
        "You started checking your relocation options on JapaPlan earlier. Your answers are saved so you can pick up where you stopped in about two minutes.",
        "Once you finish, you will get your free migration report straight away.",
      ],
      cta: { label: "Continue my assessment", url: `${base}/eligibility` },
      unsubscribeUrl,
    };
  }
  if (step === "day1") {
    return {
      eyebrow: `JapaPlan · ${targetNames}`,
      headline: tipInfo.headline,
      subject: `${tipInfo.headline} (${targetNames})`,
      paragraphs: [
        `Hi ${name},`,
        tipInfo.tip,
        "You can open your saved free report any time to review your starting point.",
      ],
      cta: { label: "View my free report", url: reportUrl },
      unsubscribeUrl,
    };
  }
  if (step === "day3") {
    return {
      eyebrow: "JapaPlan · Practical guidance",
      headline: "Common mistakes to avoid",
      subject: `Common planning mistakes to avoid for ${targetNames}`,
      paragraphs: [
        `Hi ${name},`,
        tipInfo.mistake,
        "Checking official requirements before paying any exam body or third party can save you hundreds of thousands of naira.",
      ],
      cta: { label: "Review my saved report", url: reportUrl },
      unsubscribeUrl,
    };
  }
  if (step === "day5") {
    return {
      eyebrow: "JapaPlan · Full Migration Report",
      headline: "You have a starting point. Now get a plan.",
      subject: "Ready for your full step-by-step relocation plan?",
      paragraphs: [
        `Hi ${name},`,
        "Your free JapaPlan report showed where you could go. When you want the full breakdown before spending money on tests or applications, the Full Migration Report is available for a one-time payment of NGN 3,000 (no subscription).",
        "It gives you a full 5-country comparison, requirement-by-requirement eligibility breakdown, itemised naira budget with a monthly savings plan, personalised document checklist, dated migration roadmap and downloadable PDF.",
      ],
      cta: { label: "Unlock my full report for ₦3,000", url: checkoutUrl },
      unsubscribeUrl,
    };
  }
  return {
    eyebrow: "JapaPlan · Final reminder",
    headline: "Your saved report is still ready",
    subject: "Your JapaPlan report is still saved for you",
    paragraphs: [
      `Hi ${name},`,
      "Just a quick note that your free JapaPlan report is still saved whenever you need it, and you can unlock the Full Migration Report for NGN 3,000 at any time.",
      "This is our last follow-up email for this report. Good luck with your planning.",
    ],
    cta: { label: "Open my report", url: reportUrl },
    unsubscribeUrl,
  };
}

export function buildWhatsappMessageForStep(
  lead: LeadRecord,
  step: "whatsappDay2" | "whatsappDay6",
  origin?: string,
): string {
  const base = siteOrigin(origin);
  const name = lead.firstName || "there";
  const reportUrl = lead.freeReportToken ? `${base}/report/${lead.freeReportToken}` : `${base}/eligibility`;
  const checkoutUrl = lead.freeReportToken
    ? `${base}/checkout?product=bundle&report=${lead.freeReportToken}`
    : `${base}/checkout?product=bundle`;
  const tipInfo = countryTip(lead.interestedCountries);

  if (step === "whatsappDay2") {
    return `Hi ${name}, quick JapaPlan tip: ${tipInfo.tip} Open your saved free report here: ${reportUrl} (Reply STOP to opt out of WhatsApp updates.)`;
  }
  return `Hi ${name}, your JapaPlan report is still saved here: ${reportUrl}. If you want the complete country-by-country plan, naira cost breakdown, checklist and PDF, you can unlock the Full Migration Report for ₦3,000 once: ${checkoutUrl} (Reply STOP to opt out.)`;
}

export interface ProcessFollowupsResult {
  checkedLeads: number;
  emailsSent: number;
  whatsappSent: number;
  skippedPurchased: number;
  skippedNoConsent: number;
}

/**
 * Processes due follow-up emails and WhatsApp messages across all leads.
 * Rules enforced strictly:
 *  - Never sends promotional messages to anyone who purchased.
 *  - Never sends marketing email unless emailMarketingConsent === true and not unsubscribed.
 *  - Never sends WhatsApp unless whatsappConsent === true, phone present, and not unsubscribed.
 */
export async function processDueFollowups(opts: { nowMs?: number; origin?: string } = {}): Promise<ProcessFollowupsResult> {
  const nowMs = opts.nowMs ?? Date.now();
  const leads = await listLeads();
  const summary: ProcessFollowupsResult = {
    checkedLeads: leads.length,
    emailsSent: 0,
    whatsappSent: 0,
    skippedPurchased: 0,
    skippedNoConsent: 0,
  };

  for (const lead of leads) {
    if (lead.purchased) {
      summary.skippedPurchased += 1;
      continue;
    }

    const canEmail = lead.emailMarketingConsent && !lead.unsubscribedEmailAt;
    const canWhatsapp = lead.whatsappConsent && !lead.unsubscribedWhatsappAt && !!lead.whatsappNumber;
    if (!canEmail && !canWhatsapp) {
      summary.skippedNoConsent += 1;
      continue;
    }

    if (!lead.assessmentCompletedAt) {
      const ageMs = nowMs - Date.parse(lead.createdAt);
      if (canEmail && !lead.followupsSent.incompleteReminder && ageMs >= DAY_MS) {
        const msg = buildMarketingEmailForStep(lead, "incompleteReminder", opts.origin);
        const res = await sendEmail({
          to: lead.email,
          subject: msg.subject,
          idempotencyKey: `followup-${lead.id}-incompleteReminder`,
          text: `${msg.paragraphs.join("\n\n")}\n\n${msg.cta.label}: ${msg.cta.url}\n\nUnsubscribe: ${msg.unsubscribeUrl}`,
          html: renderBrandedEmailHtml(msg),
        });
        await markFollowupSent(lead.id, "incompleteReminder", {
          channel: "email",
          step: "incompleteReminder",
          leadId: lead.id,
          to: lead.email,
          subject: msg.subject,
          preview: msg.paragraphs[1] ?? msg.subject,
          status: res.status,
          providerId: res.providerId,
          error: res.error,
        });
        if (res.ok) summary.emailsSent += 1;
      }
      continue;
    }

    const baseTime = Date.parse(lead.freeReportGeneratedAt || lead.assessmentCompletedAt || lead.createdAt);
    const elapsedDays = (nowMs - baseTime) / DAY_MS;

    const emailSchedule: { step: keyof FollowupLog; minDays: number }[] = [
      { step: "day1", minDays: 1 },
      { step: "day3", minDays: 3 },
      { step: "day5", minDays: 5 },
      { step: "day7", minDays: 7 },
    ];

    if (canEmail) {
      for (const item of emailSchedule) {
        if (elapsedDays >= item.minDays && !lead.followupsSent[item.step]) {
          const msg = buildMarketingEmailForStep(lead, item.step as "day1" | "day3" | "day5" | "day7", opts.origin);
          const res = await sendEmail({
            to: lead.email,
            subject: msg.subject,
            idempotencyKey: `followup-${lead.id}-${item.step}`,
            text: `${msg.paragraphs.join("\n\n")}\n\n${msg.cta.label}: ${msg.cta.url}\n\nUnsubscribe: ${msg.unsubscribeUrl}`,
            html: renderBrandedEmailHtml(msg),
          });
          await markFollowupSent(lead.id, item.step, {
            channel: "email",
            step: item.step,
            leadId: lead.id,
            to: lead.email,
            subject: msg.subject,
            preview: msg.paragraphs[1] ?? msg.subject,
            status: res.status,
            providerId: res.providerId,
            error: res.error,
          });
          if (res.ok) summary.emailsSent += 1;
          break;
        }
      }
    }

    if (canWhatsapp) {
      const waSchedule: { step: "whatsappDay2" | "whatsappDay6"; minDays: number }[] = [
        { step: "whatsappDay2", minDays: 2 },
        { step: "whatsappDay6", minDays: 6 },
      ];
      for (const item of waSchedule) {
        if (elapsedDays >= item.minDays && !lead.followupsSent[item.step]) {
          const text = buildWhatsappMessageForStep(lead, item.step, opts.origin);
          const res = await sendWhatsappMessage({ to: lead.whatsappNumber, text });
          await markFollowupSent(lead.id, item.step, {
            channel: "whatsapp",
            step: item.step,
            leadId: lead.id,
            to: lead.whatsappNumber,
            preview: text.slice(0, 120),
            status: res.status,
            providerId: res.providerId,
            error: res.error,
          });
          if (res.ok) summary.whatsappSent += 1;
          break;
        }
      }
    }
  }

  return summary;
}
