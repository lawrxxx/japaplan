"use client";

import Link from "next/link";
import { BookOpen } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { glossaryById } from "@/data/glossary";

/**
 * An inline technical term. Tapping it opens a short plain-language explanation.
 * Falls back to plain text if the id isn't in the glossary.
 */
export function Term({ id, children }: { id: string; children?: React.ReactNode }) {
  const g = glossaryById[id];
  const label = children ?? g?.term ?? id;
  if (!g) return <>{label}</>;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="cursor-help border-b border-dotted border-current text-inherit decoration-0 hover:text-brand-700"
          aria-label={`${typeof label === "string" ? label : g.term}: what does this mean?`}
        >
          {label}
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{g.term}</DialogTitle>
        <DialogDescription className="text-base text-navy-900">{g.short}</DialogDescription>
        {g.long && <p className="text-sm text-muted">{g.long}</p>}
        <p className="text-xs text-muted">A general explanation, not a legal definition. Check the official guidance for exact rules.</p>
        <Link href={`/glossary#${g.id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline">
          <BookOpen className="size-4" /> See all terms explained
        </Link>
      </DialogContent>
    </Dialog>
  );
}
