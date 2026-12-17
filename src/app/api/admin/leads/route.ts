import { isAdminRequest } from "@/lib/server/admin-auth";
import { isEmailConfigured } from "@/lib/server/email";
import { isWhatsappConfigured } from "@/lib/server/whatsapp";
import { getAnalyticsSummary, getDeliveries, listLeads, listPurchases, storeDriver } from "@/lib/server/store";
import { handleError, json } from "@/lib/server/http";
import type { CountrySlug } from "@/lib/types";

export const runtime = "nodejs";

/**
 * Protected admin endpoint returning filtered leads, conversion analytics, purchase history,
 * recent message deliveries and integration status. Customer contact details are never publicly accessible.
 */
export async function GET(req: Request) {
  if (!(await isAdminRequest())) {
    return json({ error: "Unauthorized" }, 401);
  }
  try {
    const url = new URL(req.url);
    const country = (url.searchParams.get("country") ?? "").trim() as CountrySlug | "";
    const freeReport = (url.searchParams.get("freeReport") ?? "").trim();
    const consent = (url.searchParams.get("consent") ?? "").trim();
    const purchased = (url.searchParams.get("purchased") ?? "").trim();

    let leads = await listLeads();
    if (country) {
      leads = leads.filter((l) => l.interestedCountries.includes(country) || l.profile.preferredCountry === country);
    }
    if (freeReport === "generated") {
      leads = leads.filter((l) => Boolean(l.freeReportGeneratedAt));
    } else if (freeReport === "incomplete") {
      leads = leads.filter((l) => !l.freeReportGeneratedAt);
    }
    if (consent === "email") {
      leads = leads.filter((l) => l.emailMarketingConsent && !l.unsubscribedEmailAt);
    } else if (consent === "whatsapp") {
      leads = leads.filter((l) => l.whatsappConsent && !l.unsubscribedWhatsappAt);
    } else if (consent === "none") {
      leads = leads.filter((l) => !l.emailMarketingConsent && !l.whatsappConsent);
    }
    if (purchased === "yes") {
      leads = leads.filter((l) => l.purchased);
    } else if (purchased === "no") {
      leads = leads.filter((l) => !l.purchased);
    }

    const [analytics, deliveries, purchases] = await Promise.all([
      getAnalyticsSummary(),
      getDeliveries(40),
      listPurchases(50),
    ]);
    return json({
      leads,
      analytics,
      deliveries,
      purchases,
      status: {
        storeDriver: storeDriver(),
        emailConfigured: isEmailConfigured(),
        whatsappConfigured: isWhatsappConfigured(),
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
