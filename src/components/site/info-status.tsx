import { ExternalLink } from "lucide-react";
import type { SourceLink } from "@/lib/types";

export function OfficialSourceNote({ className }: { className?: string }) {
  return (
    <p className={className ?? "text-xs text-muted"}>
      Government visa rules and fees can change at any time. Always confirm details on the official immigration page before applying.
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
