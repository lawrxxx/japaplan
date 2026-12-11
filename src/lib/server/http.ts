import "server-only";
import { NextResponse } from "next/server";
import { BachsConfigError, BachsUnavailableError } from "./bachs";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export const CONFIG_MESSAGE =
  "Online payment is temporarily unavailable because of a setup problem on our side, not anything you did. Nothing has been charged. Please try again later. All free planning tools still work.";

export function handleError(err: unknown) {
  if (err instanceof BachsConfigError) {
    return json({ error: CONFIG_MESSAGE, code: "not_configured", reason: err.reason, retryable: true }, 503);
  }
  if (err instanceof BachsUnavailableError) {
    const error =
      err.kind === "outage"
        ? "We could not start your payment because Bachs had a temporary problem. No payment has been confirmed. Please try again shortly."
        : "We could not reach Bachs just now. No payment has been confirmed. Please check your connection and try again.";
    return json(
      {
        error,
        code: err.kind === "outage" ? "bachs_outage" : err.kind === "timeout" ? "bachs_timeout" : "bachs_unreachable",
        retryable: true,
      },
      503,
    );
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

/** A clear message for a rejected checkout request (bad email, unknown method, stale page). */
export function badRequest(issues: { path: PropertyKey[] }[]): { error: string; code: string; retryable: boolean } {
  const fields = new Set(issues.map((i) => String(i.path[0])));
  if (fields.has("email")) return { error: "Enter a valid email address for your receipt.", code: "invalid_email", retryable: true };
  if (fields.has("method")) return { error: "That payment method isn't supported. Please choose another one.", code: "unsupported_method", retryable: true };
  return { error: "Something was wrong with this request. Please refresh the page and try again.", code: "bad_request", retryable: true };
}
