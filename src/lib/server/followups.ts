import "server-only";

import type { CountrySlug } from "@/lib/types";
import { countryName } from "@/data/countries";
import { sendWhatsappMessage } from "./whatsapp";
import { listLeads, markFollowupSent, type LeadRecord } from "./store";

// JapaPlan no longer sends email (reports are delivered as PDF downloads only), so this module only
// handles consented WhatsApp follow-ups. Past email follow-up records in the store are left as they are.

const DAY_MS = 24 * 60 * 60 * 1000;

function siteOrigin(fallbackOrigin?: string): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || fallbackOrigin || "https://japaplan.xyz").replace(/\/+$/, "");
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
 * Processes due WhatsApp follow-ups across all leads. No email is sent.
 * Rules enforced strictly:
 *  - Never sends promotional messages to anyone who purchased.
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

    const canWhatsapp = lead.whatsappConsent && !lead.unsubscribedWhatsappAt && !!lead.whatsappNumber;
    if (!canWhatsapp) {
      summary.skippedNoConsent += 1;
      continue;
    }

    if (!lead.assessmentCompletedAt) continue;

    const baseTime = Date.parse(lead.freeReportGeneratedAt || lead.assessmentCompletedAt || lead.createdAt);
    const elapsedDays = (nowMs - baseTime) / DAY_MS;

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
