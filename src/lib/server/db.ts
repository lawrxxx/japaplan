import "server-only";

import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

let cachedUrl = "";
let cachedSql: NeonQueryFunction<false, false> | null = null;

/**
 * Returns true when a Neon PostgreSQL connection string (`DATABASE_URL`) is configured server-side.
 * Never exposed to the browser and never reads NEXT_PUBLIC_ variables.
 */
export function isNeonConfigured(): boolean {
  const url = (process.env.DATABASE_URL || "").trim();
  return /^postgres(?:ql)?:\/\//i.test(url);
}

/**
 * Returns a parameterised Neon serverless SQL client suitable for Vercel serverless functions.
 * Uses Neon's HTTP fetch pooler so cold starts never exhaust TCP connection limits.
 */
export function getSql(): NeonQueryFunction<false, false> {
  const url = (process.env.DATABASE_URL || "").trim();
  if (!/^postgres(?:ql)?:\/\//i.test(url)) {
    throw new Error("DATABASE_URL is not configured with a valid PostgreSQL connection string.");
  }
  if (!cachedSql || cachedUrl !== url) {
    cachedUrl = url;
    cachedSql = neon(url);
  }
  return cachedSql;
}
