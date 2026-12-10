import { z } from "zod";

export const countrySlugSchema = z.enum(["canada", "united-kingdom", "australia", "new-zealand", "germany"]);

export const profileSchema = z.object({
  fullName: z.string().max(80).optional().default(""),
  age: z.number().int().min(0).max(120).nullable(),
  nationality: z.string().max(60),
  residence: z.string().max(60),
  education: z.enum([
    "secondary",
    "ond",
    "nce",
    "hnd",
    "bachelors",
    "mbbs",
    "bds",
    "pgd",
    "masters",
    "doctorate",
    "diploma",
    "bachelors_or_hnd_legacy",
    "",
  ]),
  qualificationDetails: z
    .object({
      exactTitle: z.string().trim().max(120).optional().default(""),
      fieldOfStudy: z.string().trim().max(120).optional().default(""),
      awardingInstitution: z.string().trim().max(160).optional().default(""),
      countryObtained: z.string().trim().max(80).optional().default(""),
      yearCompleted: z.number().int().min(1950).max(2035).nullable().optional().default(null),
    })
    .optional(),
  professional: z
    .object({
      field: z.enum([
        "medicine",
        "dentistry",
        "nursing",
        "physiotherapy",
        "pharmacy",
        "medical-laboratory-science",
        "radiography",
        "engineering",
        "teaching",
        "accounting",
        "law",
        "other",
        "none",
        "",
      ]),
      otherField: z.string().trim().max(100).optional().default(""),
      hasRegistration: z.enum(["yes", "no", ""]).optional().default(""),
      registrationBody: z.string().trim().max(120).optional().default(""),
      registrationCountry: z.string().trim().max(80).optional().default(""),
      registrationStatus: z.enum(["active", "inactive", "in-progress", "not-registered", ""]).optional().default(""),
      relevantExperienceYears: z.number().min(0).max(60).nullable().optional().default(null),
    })
    .optional(),
  occupation: z.enum([
    "nursing-midwifery",
    "medical-doctor",
    "allied-health",
    "technology",
    "engineering",
    "finance-business",
    "education",
    "skilled-trades",
    "student",
    "other",
    "",
  ]),
  occupationTitle: z.string().max(80).optional().default(""),
  experienceYears: z.number().min(0).max(60).nullable(),
  maritalStatus: z.enum(["single", "married", "partner", "divorced", "widowed", ""]),
  dependants: z.number().int().min(0).max(10),
  languageTest: z.enum(["ielts", "pte", "toefl", "celpip", "oet", "other", "none", ""]),
  languageBand: z.union([z.literal(0), z.literal(4.5), z.literal(5.5), z.literal(6), z.literal(7), z.literal(8)]),
  germanLevel: z.enum(["none", "a1", "a2", "b1", "b2", ""]).optional().default(""),
  budgetNgn: z.number().min(0).max(1e12).nullable(),
  preferredCountry: z.enum(["canada", "united-kingdom", "australia", "new-zealand", "germany", ""]),
  interestedCountries: z.array(countrySlugSchema).max(5).optional().default([]),
  objective: z.enum(["study", "work", "permanent-residence", "healthcare-career", "family", ""]),
  hasJobOffer: z.enum(["yes", "no", ""]),
  hasAdmission: z.enum(["yes", "no", ""]),
  targetMonths: z.number().int().min(1).max(60),
  updatedAt: z.string().max(40),
  rcip: z
    .object({
      employerDesignated: z.enum(["yes", "no", "unsure", ""]),
      community: z.string().max(60),
      recommendation: z.enum(["yes", "applied", "no", ""]),
      recentExperience: z.enum(["yes", "no", "unsure", ""]),
      educationAssessed: z.enum(["yes", "no", "unsure", ""]),
      settlementFundsNgn: z.number().min(0).max(1e12).nullable(),
    })
    .optional(),
});

const rates = z.object({
  CAD: z.number().positive().max(1e6),
  GBP: z.number().positive().max(1e6),
  AUD: z.number().positive().max(1e6),
  NZD: z.number().positive().max(1e6).optional().default(920),
  EUR: z.number().positive().max(1e6).optional().default(1700),
  updatedAt: z.string().max(40),
});

export const calculatorSchema = z.object({
  pathwaySlug: z.string().max(80),
  applicants: z.number().int().min(1).max(10),
  visaYears: z.number().int().min(1).max(10),
  rates,
  overrides: z.record(z.string().max(60), z.number().min(0).max(1e12)),
  includeProofOfFunds: z.boolean(),
  updatedAt: z.string().max(40),
});

export const referenceList = z.array(z.string().max(100)).max(12);
export const emailSchema = z.string().trim().toLowerCase().email().max(120);
export const whatsappSchema = z
  .string()
  .trim()
  .max(30)
  .refine((v) => v === "" || /^\+?[0-9\s()-]{7,20}$/.test(v), "Enter a valid WhatsApp number with country code, for example +2348012345678.");
