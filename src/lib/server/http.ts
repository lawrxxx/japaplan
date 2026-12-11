import "server-only";
import { NextResponse } from "next/server";
import { BachsConfigError, BachsUnavailableError } from "./bachs";
import { PaystackConfigError, PaystackUnavailableError } from "./paystack";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export const CONFIG_MESSAGE =
  "This payment option is temporarily unavailable because of a setup problem on our side, not anything you did. Please try another payment option or check back later.";

export function handleError(err: unknown) {
  if (err instanceof BachsConfigError) {
    return json({ error: CONFIG_MESSAGE, code: "not_configured", provider: "bachs", reason: err.reason, retryable: true }, 503);
  }
  if (err instanceof PaystackConfigError) {
    return json({ error: CONFIG_MESSAGE, code: "not_configured", provider: "paystack", reason: err.reason, retryable: true }, 503);
  }
  if (err instanceof BachsUnavailableError) {
    const error =
      err.kind === "outage"
        ? "We could not start your payment with Bachs right now. Please try again shortly or choose another payment option."
        : "We could not reach Bachs just now. Please check your connection, try again, or choose another payment option.";
    return json(
      {
        error,
        provider: "bachs",
        code: err.kind === "outage" ? "bachs_outage" : err.kind === "timeout" ? "bachs_timeout" : "bachs_unreachable",
        retryable: true,
      },
      503,
    );
  }
  if (err instanceof PaystackUnavailableError) {
    const error =
      err.kind === "outage"
        ? "We could not start your payment with Paystack right now. Please try again shortly or choose another payment option."
        : "We could not reach Paystack just now. Please check your connection, try again, or choose another payment option.";
    return json(
      {
        error,
        provider: "paystack",
        code: err.kind === "outage" ? "paystack_outage" : err.kind === "timeout" ? "paystack_timeout" : "paystack_unreachable",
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
  if (fields.has("provider")) return { error: "That payment provider is not supported. Please choose Paystack or Bachs.", code: "unsupported_provider", retryable: true };
  if (fields.has("method")) return { error: "That payment method is not supported. Please choose another one.", code: "unsupported_method", retryable: true };
  return { error: "Something was wrong with this request. Please refresh the page and try again.", code: "bad_request", retryable: true };
}
