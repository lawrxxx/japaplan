import { FIGURE_EXPLAINERS, UNCONFIRMED_TEXT, type CostTotals } from "@/lib/costs";
import { cn, formatDate, formatNaira } from "@/lib/utils";

type FigureTotals = Pick<CostTotals, "spend" | "held" | "overlap" | "target" | "unconfirmedCount">;

/**
 * The three headline money figures, shown the same way everywhere:
 * 1. Estimated expenses (money spent)
 * 2. Required proof of funds (money held, not spent)
 * 3. Total financial preparation target (counted without double-counting arrival costs)
 */
export function CostFigures({
  totals,
  householdLabel,
  ratesDate,
  fundsStatus,
  compact = false,
  dark = false,
  className,
}: {
  totals: FigureTotals;
  /** e.g. "you, your partner and 2 children" */
  householdLabel?: string;
  ratesDate?: string;
  /** "none" when the route has no proof-of-funds rule, "unconfirmed" when one applies but is not confirmed. */
  fundsStatus?: "known" | "none" | "unconfirmed";
  compact?: boolean;
  dark?: boolean;
  className?: string;
}) {
  const status = fundsStatus ?? (totals.held > 0 ? "known" : "none");
  const muted = dark ? "text-white/70" : "text-muted";
  const strong = dark ? "text-white" : "text-navy-950";
  const rows: { key: string; n: string; label: string; value: string; help: string }[] = [
    {
      key: "expenses",
      n: "1",
      label: "Estimated expenses",
      value: formatNaira(totals.spend),
      help: FIGURE_EXPLAINERS.expenses,
    },
    {
      key: "funds",
      n: "2",
      label: "Required proof of funds",
      value: status === "known" ? formatNaira(totals.held) : status === "unconfirmed" ? UNCONFIRMED_TEXT : "Not required for this route",
      help: status === "none" ? "This route has no fixed savings amount to show. Your expenses still apply." : FIGURE_EXPLAINERS.funds,
    },
    {
      key: "target",
      n: "3",
      label: "Total financial preparation target",
      value: formatNaira(totals.target),
      help:
        totals.overlap > 0
          ? `${formatNaira(totals.spend)} + ${formatNaira(totals.held)} − ${formatNaira(totals.overlap)} of arrival costs already covered by the money you show. ${FIGURE_EXPLAINERS.target}`
          : "Your expenses plus the money you must show.",
    },
  ];
  return (
    <div className={cn("space-y-2.5", className)} data-testid="cost-figures">
      {rows.map((r) => (
        <div
          key={r.key}
          className={cn(
            "flex items-start justify-between gap-3",
            r.key === "target" && (dark ? "border-t border-white/20 pt-2.5" : "border-t pt-2.5"),
          )}
        >
          <div className="min-w-0">
            <p className={cn("text-sm", r.key === "target" ? cn("font-semibold", strong) : strong)}>
              <span className={cn("mr-1.5 text-xs", muted)}>{r.n}.</span>
              {r.label}
            </p>
            {!compact && <p className={cn("mt-0.5 text-xs leading-relaxed", muted)}>{r.help}</p>}
          </div>
          <span className={cn("shrink-0 text-right font-mono tabular-nums", r.key === "target" ? cn("font-semibold", strong) : strong)}>
            {r.value}
          </span>
        </div>
      ))}
      {(totals.unconfirmedCount > 0 || householdLabel || ratesDate) && (
        <p className={cn("text-xs leading-relaxed", muted)}>
          {householdLabel ? `Worked out for ${householdLabel}. ` : ""}
          {totals.unconfirmedCount > 0
            ? `${totals.unconfirmedCount} item${totals.unconfirmedCount > 1 ? "s" : ""} still need${totals.unconfirmedCount > 1 ? "" : "s"} confirming and ${totals.unconfirmedCount > 1 ? "are" : "is"} not in these totals yet. `
            : ""}
          {ratesDate ? `Exchange rates dated ${formatDate(ratesDate)}.` : ""}
        </p>
      )}
    </div>
  );
}
