import "server-only";

import crypto from "node:crypto";
import zlib from "node:zlib";
import { emptyProfile } from "@/lib/storage/schema";
import type { MigrationProfile } from "@/lib/types";

/** Matches both legacy store-only tokens (`rpt_<hex>`) and stateless signed tokens (`rpt_s_<payload>.<sig>`). */
export const REPORT_TOKEN_RE = /^(?:rpt_[a-f0-9]{16,64}|rpt_s_[A-Za-z0-9_-]{20,2400}\.[A-Za-z0-9_-]{20,80})$/;

export function isValidReportToken(token: unknown): token is string {
  return typeof token === "string" && REPORT_TOKEN_RE.test(token);
}

function primarySigningSecret(): string {
  return (
    process.env.APP_SECRET ||
    process.env.BACHS_WEBHOOK_SECRET ||
    process.env.BACHS_API_KEY ||
    "japaplan-local-dev-secret"
  ).trim();
}

function verifySecrets(): string[] {
  const candidates = [
    process.env.APP_SECRET?.trim(),
    process.env.BACHS_WEBHOOK_SECRET?.trim(),
    process.env.BACHS_API_KEY?.trim(),
  ].filter((v): v is string => Boolean(v));
  if (candidates.length === 0) candidates.push("japaplan-local-dev-secret");
  return [...new Set(candidates)];
}

function signWith(payload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(`rpt_s:${payload}`).digest("base64url").slice(0, 32);
}

export interface StatelessReportPayload {
  firstName: string;
  email: string;
  pathwaySlug: string;
  createdAt: string;
  profile: MigrationProfile;
}

interface WirePayload {
  v: 1;
  fn: string;
  em: string;
  pw: string;
  at: string;
  p: Partial<MigrationProfile>;
}

/**
 * Strips empty/default fields before compression so the resulting signed report URL stays short
 * and reliable in every email client and browser bar, while preserving all assessment answers.
 */
function compactProfile(profile: MigrationProfile): Partial<MigrationProfile> {
  const base = emptyProfile() as unknown as Record<string, unknown>;
  const src = profile as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(src)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v) && v.length === 0) continue;
    if (JSON.stringify(v) === JSON.stringify(base[k])) continue;
    out[k] = v;
  }
  return out as Partial<MigrationProfile>;
}

/**
 * Creates a tamper-proof, stateless report token (`rpt_s_<deflated>.<hmac>`) containing ONLY
 * the user's own assessment answers, first name and email (never premium report content).
 * Allows `/report/[token]` links emailed to users to work across devices and Vercel cold starts
 * without requiring a database.
 */
export function createStatelessReportToken(input: StatelessReportPayload): string {
  const wire: WirePayload = {
    v: 1,
    fn: input.firstName.trim().slice(0, 80),
    em: input.email.trim().toLowerCase().slice(0, 160),
    pw: input.pathwaySlug.trim().slice(0, 80),
    at: input.createdAt,
    p: compactProfile(input.profile),
  };
  const compressed = zlib.deflateRawSync(Buffer.from(JSON.stringify(wire), "utf8")).toString("base64url");
  const sig = signWith(compressed, primarySigningSecret());
  return `rpt_s_${compressed}.${sig}`;
}

export function verifyStatelessReportToken(token: string): StatelessReportPayload | null {
  if (!token.startsWith("rpt_s_")) return null;
  const rest = token.slice("rpt_s_".length);
  const dot = rest.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = rest.slice(0, dot);
  const sig = rest.slice(dot + 1);
  if (!body || !sig) return null;

  const a = Buffer.from(sig);
  const matches = verifySecrets().some((secret) => {
    const b = Buffer.from(signWith(body, secret));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
  if (!matches) return null;

  try {
    const json = zlib.inflateRawSync(Buffer.from(body, "base64url")).toString("utf8");
    const wire = JSON.parse(json) as WirePayload;
    if (wire.v !== 1 || typeof wire.em !== "string" || !wire.em.includes("@")) return null;
    const base = emptyProfile();
    const profile: MigrationProfile = {
      ...base,
      ...(wire.p ?? {}),
      updatedAt: wire.p?.updatedAt || wire.at || new Date().toISOString(),
    };
    return {
      firstName: typeof wire.fn === "string" && wire.fn ? wire.fn : "there",
      email: wire.em.toLowerCase(),
      pathwaySlug: typeof wire.pw === "string" ? wire.pw : "",
      createdAt: typeof wire.at === "string" && wire.at ? wire.at : new Date().toISOString(),
      profile,
    };
  } catch {
    return null;
  }
}
