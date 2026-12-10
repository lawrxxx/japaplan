import { AlertTriangle, BadgeCheck, ExternalLink } from "lucide-react";
import type { InfoStatus, SourceLink } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";
import { DATASET_COMPILED_ON } from "@/data/meta";

export function InfoStatusBadge({ status, verifiedOn }: { status: InfoStatus; verifiedOn?: string | null }) {
  if (status === "verified" && verifiedOn) {
    return (
      <Badge variant="brand">
        <BadgeCheck /> Verified {formatDate(verifiedOn)}
      </Badge>
    );
  }
  return (
    <Badge variant="warn" title="Check this on the official website before relying on it">
      <AlertTriangle /> Requires verification
    </Badge>
  );
}

export function VerificationNote({ status, verifiedOn }: { status: InfoStatus; verifiedOn?: string | null }) {
  return (
    <p className="text-xs text-muted">
      {status === "verified" && verifiedOn
        ? `Last verified against official sources on ${formatDate(verifiedOn)}.`
        : `Not yet verified. Compiled ${formatDate(DATASET_COMPILED_ON)} from last-known official figures — confirm on the official site.`}
    </p>
  );
}

export function SourceList({ sources, className }: { sources: SourceLink[]; className?: string }) {
  return (
    <ul className={className ?? "space-y-1.5"}>
      {sources.map((s) => (
        <li key={s.url}>
          <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1.5 text-sm text-brand-700 hover:underline">
            <ExternalLink className="mt-0.5 size-3.5 shrink-0" />
            <span>{s.label}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
