import "server-only";
import { NextResponse } from "next/server";
import { PaystackConfigError } from "./paystack";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function handleError(err: unknown) {
  if (err instanceof PaystackConfigError) {
    return json({ error: "Payments are not configured on this server yet.", code: "not_configured" }, 503);
  }
  console.error("[api]", err);
  return json({ error: "Something went wrong. Please try again." }, 500);
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}
