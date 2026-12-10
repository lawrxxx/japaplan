#!/usr/bin/env node
/**
 * Applies SQL migrations from db/migrations/*.sql against Neon PostgreSQL (DATABASE_URL).
 * Safe to run repeatedly: tracks applied versions in `schema_migrations`.
 */
import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

const databaseUrl = (process.env.DATABASE_URL || "").trim();
if (!databaseUrl) {
  console.error("Error: DATABASE_URL is not set.");
  process.exit(1);
}

const sql = neon(databaseUrl);
const migrationsDir = path.join(process.cwd(), "db", "migrations");

function splitStatements(raw) {
  return raw
    .replace(/--[^\n]*\n/g, "\n")
    .split(/;\s*\n/)
    .map((s) => s.trim().replace(/;$/, "").trim())
    .filter(Boolean);
}

async function run() {
  await sql`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  const appliedRows = await sql`SELECT version FROM schema_migrations`;
  const applied = new Set(appliedRows.map((r) => r.version));

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    if (applied.has(file)) {
      console.log(`SKIP  ${file} (already applied)`);
      continue;
    }
    const raw = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    const statements = splitStatements(raw);
    for (const stmt of statements) {
      await sql.query(stmt);
    }
    await sql`INSERT INTO schema_migrations (version) VALUES (${file}) ON CONFLICT (version) DO NOTHING`;
    console.log(`APPLY ${file} (${statements.length} statements)`);
  }
  console.log("Migrations complete.");
}

run().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
