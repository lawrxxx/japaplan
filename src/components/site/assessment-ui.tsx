import { Check, CircleHelp, Minus, X } from "lucide-react";
import type { CheckOutcome, MatchLevel } from "@/lib/types";

export const LEVEL_STYLE: Record<MatchLevel, string> = {
  strong: "bg-brand-50 text-brand-700",
  possible: "bg-info-50 text-info-700",
  "needs-work": "bg-warn-50 text-warn-700",
  "not-yet": "bg-surface-2 text-navy-700",
};

export function OutcomeIcon({ outcome }: { outcome: CheckOutcome }) {
  const map = {
    met: <Check className="size-3.5 text-brand-600" />,
    partial: <Minus className="size-3.5 text-warn-700" />,
    "not-met": <X className="size-3.5 text-danger-600" />,
    unknown: <CircleHelp className="size-3.5 text-muted" />,
  } as const;
  return <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-surface">{map[outcome]}</span>;
}

