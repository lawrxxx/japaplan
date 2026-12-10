import { z } from "zod";
import { countrySlugSchema, emailSchema, profileSchema, whatsappSchema } from "@/lib/validation";
import { upsertLead } from "@/lib/server/store";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { badRequest, handleError, json, readJson } from "@/lib/server/http";
import type { CountrySlug, MigrationProfile } from "@/lib/types";

export const runtime = "nodejs";

const progressBody = z.object({
  clientId: z.string().max(64).optional(),
  firstName: z.string().trim().max(80).optional().default(""),
  email: emailSchema,
  whatsappNumber: whatsappSchema.optional().default(""),
  emailMarketingConsent: z.boolean().optional().default(false),
  whatsappConsent: z.boolean().optional().default(false),
  interestedCountries: z.array(countrySlugSchema).max(5).optional().default([]),
  profile: profileSchema,
});

/**
 * Saves incomplete assessment progress when a user provides their email early.
 * Never sends marketing messages unless the user explicitly consented.
 */
export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "lead-progress"), 20)) {
    return json({ error: "Too many attempts. Please wait a minute." }, 429);
  }
  const parsed = progressBody.safeParse(await readJson(req));
  if (!parsed.success) return json(badRequest(parsed.error.issues), 400);

  try {
    const data = parsed.data;
    const lead = await upsertLead({
      clientId: data.clientId,
      firstName: data.firstName || "there",
      email: data.email,
      whatsappNumber: data.whatsappNumber,
      interestedCountries: data.interestedCountries as CountrySlug[],
      profile: data.profile as MigrationProfile,
      pathwaySlug: "",
      calculator: null,
      assessmentCompleted: false,
      emailMarketingConsent: data.emailMarketingConsent === true,
      whatsappConsent: data.whatsappConsent === true && Boolean(data.whatsappNumber.trim()),
    });
    return json({ ok: true, leadId: lead.id });
  } catch (err) {
    return handleError(err);
  }
}
