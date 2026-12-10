import Link from "next/link";
import { Compass } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <Link
      href="/"
      className={cn(
        "group inline-flex items-center gap-2.5 font-semibold tracking-tight",
        inverted ? "text-white" : "text-navy-950",
      )}
      aria-label="JapaPlan home"
    >
      <span
        className={cn(
          "grid size-8 place-items-center rounded-lg transition-transform duration-200 group-hover:scale-105",
          inverted ? "bg-white/12 text-accent-200 ring-1 ring-white/20" : "bg-navy-950 text-white",
        )}
      >
        <Compass className="size-4.5" strokeWidth={2} />
      </span>
      <span className="font-display text-[19px] font-semibold tracking-tight">
        Japa<span className={inverted ? "text-brand-200" : "text-brand-600"}>Plan</span>
      </span>
    </Link>
  );
}
