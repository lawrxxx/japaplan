import { cn } from "@/lib/utils";

/** Restrained country marker using a code chip instead of flag imagery. */
export function CountryMark({ code, className }: { code: string; className?: string }) {
  return (
    <span className={cn("grid size-10 place-items-center rounded-xl border bg-surface font-mono text-xs font-semibold tracking-wider text-navy-800", className)}>
      {code}
    </span>
  );
}
