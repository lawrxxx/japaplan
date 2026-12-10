import "server-only";

import type { CountrySlug } from "@/lib/types";
import { countryName } from "@/data/countries";
import { createUnsubscribeToken, sendEmail } from "./email";
import { sendWhatsappMessage } from "./whatsapp";
import { listLeads, markFollowupSent, type FollowupLog, type LeadRecord } from "./store";

const DAY_MS = 24 * 60 * 60 * 1000;

function siteOrigin(fallbackOrigin?: string): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || fallbackOrigin || "https://japaplan.vercel.app").replace(/\/+$/, "");
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function wrapHtml(paragraphs: string[], cta?: { label: string; url: string }, unsubscribeUrl?: string): string {
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.55;color:#1f2937;">${escapeHtml(p)}</p>`).join("");
  const button = cta
    ? `<p style="margin:20px 0;"><a href="${escapeHtml(cta.url)}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600;">${escapeHtml(cta.label)}</a></p>`
    : "";
  const footer = unsubscribeUrl
    ? `<p style="margin:24px 0 0;padding-top:14px;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280;">You are receiving this email because you asked JapaPlan for migration tips and updates. <a href="${escapeHtml(unsubscribeUrl)}" style="color:#0f766e;">Unsubscribe at any time</a>.</p>`
    : `<p style="margin:24px 0 0;padding-top:14px;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280;">This is a service email delivering the JapaPlan report you requested.</p>`;
  return `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;">${body}${button}${footer}</div>`;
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

/** Transactional email sent immediately when a user requests their free report (does not require marketing consent). */
export async function sendFreeReportDeliveryEmail(lead: LeadRecord, origin?: string) {
  if (!lead.freeReportToken) return null;
  const base = siteOrigin(origin);
  const reportUrl = `${base}/report/${lead.freeReportToken}`;
  const checkoutUrl = `${base}/checkout?product=bundle&report=${lead.freeReportToken}`;
  const name = lead.firstName || "there";
  const subject = "Your JapaPlan report is ready";
  const paragraphs = [
    `Hi ${name},`,
    "Your free JapaPlan migration report is ready. You can open it at any time using the secure link below, even on another phone or computer.",
    `Your saved report link: ${reportUrl}`,
    "Inside your report, you will see your profile summary, countries worth exploring, possible visa options, broad cost estimates, documents to prepare and your next steps.",
    `When you are ready for a complete country-by-country breakdown, itemised budget in naira, tailored document checklist, step-by-step plan and downloadable PDF, you can unlock the Full Migration Report for a one-time payment of NGN 3,000 here: ${checkoutUrl}`,
    "Note: JapaPlan provides planning information and preliminary checks only. Always confirm current rules and fees on official government websites before applying.",
  ];

  const res = await sendEmail({
    to: lead.email,
    subject,
    text: paragraphs.join("\n\n"),
    html: wrapHtml(paragraphs.slice(0, 2).concat(paragraphs.slice(3)), { label: "Open my free migration report", url: reportUrl }),
  });

  await markFollowupSent(lead.id, "immediate", {
    channel: "email",
    step: "immediate",
    leadId: lead.id,
    to: lead.email,
    subject,
    preview: `Free report link sent (${reportUrl})`,
    status: res.status,
    providerId: res.providerId,
    error: res.error,
  });
  return res;
}

export function buildMarketingEmailForStep(
  lead: LeadRecord,
  step: "day1" | "day3" | "day5" | "day7" | "incompleteReminder",
  origin?: string,
): { subject: string; paragraphs: string[]; cta: { label: string; url: string }; unsubscribeUrl: string } {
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
      subject: `${tipInfo.headline} (${targetNames})`,
      paragraphs: [
        `Hi ${name},`,
        tipInfo.tip,
        "You can open your saved free report any time to review the options matched to your profile.",
      ],
      cta: { label: "View my free report", url: reportUrl },
      unsubscribeUrl,
    };
  }
  if (step === "day3") {
    return {
      subject: `Common planning mistakes to avoid for ${targetNames}`,
      paragraphs: [
        `Hi ${name},`,
        tipInfo.mistake,
        "Taking time to check official requirements before paying any exam body or third party can save you hundreds of thousands of naira.",
      ],
      cta: { label: "Review my report and checklist", url: reportUrl },
      unsubscribeUrl,
    };
  }
  if (step === "day5") {
    return {
      subject: "Want a full step-by-step relocation plan?",
      paragraphs: [
        `Hi ${name},`,
        "Your free JapaPlan report gives you a clear starting overview. If you want deeper detail before spending money on tests or applications, the Full Migration Report is available for a one-time payment of NGN 3,000 (no subscription).",
        "It gives you a country-by-country pathway breakdown across all 5 countries, requirements you may need to meet, an itemised budget in naira with a monthly savings plan, a personalised document checklist, a dated step-by-step plan and a PDF copy you can keep.",
      ],
      cta: { label: "Get my full report for ₦3,000", url: checkoutUrl },
      unsubscribeUrl,
    };
  }
  return {
    subject: "Your JapaPlan report is still saved for you",
    paragraphs: [
      `Hi ${name},`,
      "Just a quick note that your free JapaPlan report is still available whenever you need it, and you can unlock the Full Migration Report for NGN 3,000 at any time.",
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

    // Incomplete assessment reminder (24h after partial save, only if explicitly consented)
    if (!lead.assessmentCompletedAt) {
      const ageMs = nowMs - Date.parse(lead.createdAt);
      if (canEmail && !lead.followupsSent.incompleteReminder && ageMs >= DAY_MS) {
        const msg = buildMarketingEmailForStep(lead, "incompleteReminder", opts.origin);
        const res = await sendEmail({
          to: lead.email,
          subject: msg.subject,
          text: `${msg.paragraphs.join("\n\n")}\n\n${msg.cta.label}: ${msg.cta.url}\n\nUnsubscribe: ${msg.unsubscribeUrl}`,
          html: wrapHtml(msg.paragraphs, msg.cta, msg.unsubscribeUrl),
        });
        await markFollowupSent(lead.id, "incompleteReminder", {
          channel: "email",
          step: "incompleteReminder",
          leadId: lead.id,
          to: lead.email,
          subject: msg.subject,
          preview: msg.paragraphs[1],
          status: res.status,
          providerId: res.providerId,
          error: res.error,
        });
        if (res.ok) summary.emailsSent += 1;
      }
      continue;
    }

    const baseTime = Date.parse(lead.freeReportGeneratedAt || lead.assessmentCompletedAt || lead.createdAt);
    if (!Number.isFinite(baseTime)) continue;
    const elapsed = nowMs - baseTime;

    const emailSchedule: { step: keyof Pick<FollowupLog, "day1" | "day3" | "day5" | "day7">; minMs: number }[] = [
      { step: "day1", minMs: 1 * DAY_MS },
      { step: "day3", minMs: 3 * DAY_MS },
      { step: "day5", minMs: 5 * DAY_MS },
      { step: "day7", minMs: 7 * DAY_MS },
    ];

    if (canEmail) {
      // Send at most one due email per lead per run so a delayed cron never floods an inbox.
      const nextDue = emailSchedule.find((item) => elapsed >= item.minMs && !lead.followupsSent[item.step]);
      if (nextDue) {
        const msg = buildMarketingEmailForStep(lead, nextDue.step, opts.origin);
        const res = await sendEmail({
          to: lead.email,
          subject: msg.subject,
          text: `${msg.paragraphs.join("\n\n")}\n\n${msg.cta.label}: ${msg.cta.url}\n\nUnsubscribe: ${msg.unsubscribeUrl}`,
          html: wrapHtml(msg.paragraphs, msg.cta, msg.unsubscribeUrl),
        });
        await markFollowupSent(lead.id, nextDue.step, {
          channel: "email",
          step: nextDue.step,
          leadId: lead.id,
          to: lead.email,
          subject: msg.subject,
          preview: msg.paragraphs[1],
          status: res.status,
          providerId: res.providerId,
          error: res.error,
        });
        if (res.ok) summary.emailsSent += 1;
      }
    }

    if (canWhatsapp) {
      const waSchedule: { step: "whatsappDay2" | "whatsappDay6"; minMs: number }[] = [
        { step: "whatsappDay2", minMs: 2 * DAY_MS },
        { step: "whatsappDay6", minMs: 6 * DAY_MS },
      ];
      const nextWa = waSchedule.find((item) => elapsed >= item.minMs && !lead.followupsSent[item.step]);
      if (nextWa) {
        const text = buildWhatsappMessageForStep(lead, nextWa.step, opts.origin);
        const res = await sendWhatsappMessage({ to: lead.whatsappNumber, text });
        await markFollowupSent(lead.id, nextWa.step, {
          channel: "whatsapp",
          step: nextWa.step,
          leadId: lead.id,
          to: lead.whatsappNumber,
          preview: text.slice(0, 140),
          status: res.status,
          providerId: res.providerId,
          error: res.error,
        });
        if (res.ok) summary.whatsappSent += 1;
      }
    }
  }

  return summary;
}
