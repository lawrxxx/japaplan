"use client";

export type ClientAnalyticsEvent =
  | "assessment_started"
  | "assessment_completed"
  | "free_report_viewed"
  | "full_report_accessed";

/**
 * Fires a non-blocking client funnel event.
 * Purchase events are NEVER sent from the browser; they are recorded server-side only after Bachs verification.
 */
export function trackEvent(
  name: ClientAnalyticsEvent,
  details?: { country?: string; email?: string; meta?: Record<string, string | number | boolean> },
) {
  try {
    void fetch("/api/analytics/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, ...details }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Ignore client network failures for analytics.
  }
}
