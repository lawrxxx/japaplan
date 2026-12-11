/**
 * Central site, operator and customer support configuration.
 * Reads real values from environment variables without inventing legal registrations
 * or unconfigured email addresses.
 */

export const SITE_BRAND = {
  name: "JapaPlan",
  domain: "japaplan.xyz",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || "https://japaplan.xyz",
  operatorName: process.env.NEXT_PUBLIC_OPERATOR_NAME?.trim() || "JapaPlan",
  operatorLocation: process.env.NEXT_PUBLIC_OPERATOR_LOCATION?.trim() || "Nigeria",
  operatorRegistration: process.env.NEXT_PUBLIC_OPERATOR_REGISTRATION?.trim() || "",
  supportResponseWindow: "We aim to reply to support and payment enquiries within 1 to 2 business days.",
} as const;

/** Public support email if explicitly configured by the site owner. */
export function publicSupportEmail(): string | null {
  const raw = (process.env.NEXT_PUBLIC_SUPPORT_EMAIL || process.env.NEXT_PUBLIC_CONTACT_EMAIL || "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw) ? raw : null;
}

/** Server-side support inbox destination for contact form submissions. */
export function serverSupportInbox(): string | null {
  const raw = (
    process.env.SUPPORT_EMAIL ||
    process.env.NEXT_PUBLIC_SUPPORT_EMAIL ||
    process.env.NEXT_PUBLIC_CONTACT_EMAIL ||
    process.env.EMAIL_REPLY_TO ||
    ""
  ).trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw) ? raw : null;
}
