import { NextResponse } from "next/server";
import { z } from "zod";
import { ADMIN_COOKIE, createAdminSessionToken, isAdminConfigured, verifyAdminPassword } from "@/lib/server/admin-auth";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { json, readJson } from "@/lib/server/http";

export const runtime = "nodejs";

const loginBody = z.object({ password: z.string().min(1).max(200) });

export async function POST(req: Request) {
  if (!rateLimit(clientKey(req, "admin-login"), 10)) {
    return json({ error: "Too many login attempts. Please wait a minute." }, 429);
  }
  if (!isAdminConfigured()) {
    return json({ error: "Admin dashboard password is not configured yet. Set ADMIN_PASSWORD in your environment variables." }, 503);
  }
  const parsed = loginBody.safeParse(await readJson(req));
  if (!parsed.success || !verifyAdminPassword(parsed.data.password)) {
    return json({ error: "Incorrect password." }, 401);
  }

  const token = createAdminSessionToken();
  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  res.cookies.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 12 * 3600,
  });
  return res;
}
