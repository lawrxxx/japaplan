import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "japaplan_admin";
const SESSION_TTL_SEC = 12 * 3600;

function adminPassword(): string {
  return (process.env.ADMIN_PASSWORD ?? "").trim();
}

function signingSecret(): string {
  return (process.env.APP_SECRET || process.env.ADMIN_PASSWORD || process.env.BACHS_WEBHOOK_SECRET || "").trim();
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function isAdminConfigured(): boolean {
  return adminPassword().length >= 8;
}

export function verifyAdminPassword(candidate: string): boolean {
  const expected = adminPassword();
  if (expected.length < 8) return false;
  return safeEqual(candidate.trim(), expected);
}

export function createAdminSessionToken(nowSec = Math.floor(Date.now() / 1000)): string {
  const secret = signingSecret();
  const exp = nowSec + SESSION_TTL_SEC;
  const payload = `admin.${exp}`;
  const sig = createHmac("sha256", secret).update(payload, "utf8").digest("hex");
  return `${payload}.${sig}`;
}

export function verifyAdminSessionToken(token: string | undefined, nowSec = Math.floor(Date.now() / 1000)): boolean {
  const secret = signingSecret();
  if (!token || !secret || !isAdminConfigured()) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "admin") return false;
  const exp = Number.parseInt(parts[1], 10);
  if (!Number.isSafeInteger(exp) || exp < nowSec) return false;
  const expectedSig = createHmac("sha256", secret).update(`admin.${exp}`, "utf8").digest("hex");
  return safeEqual(expectedSig, parts[2]);
}

export async function isAdminRequest(): Promise<boolean> {
  const jar = await cookies();
  const token = jar.get(ADMIN_COOKIE)?.value;
  return verifyAdminSessionToken(token);
}
