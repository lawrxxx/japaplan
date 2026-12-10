import { cn } from "@/lib/utils";
import { SectionEyebrow, type SectionAccent } from "./brand-visuals";

export function PageHeader({
  eyebrow,
  eyebrowAccent = "dot",
  eyebrowTone = "accent",
  title,
  description,
  children,
  className,
}: {
  eyebrow?: string;
  eyebrowAccent?: SectionAccent;
  eyebrowTone?: "accent" | "brand" | "light";
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("border-b bg-surface/80", className)}>
      <div className="mx-auto max-w-6xl px-4 py-11 sm:px-6 sm:py-16">
        {eyebrow && (
          <SectionEyebrow tone={eyebrowTone} accent={eyebrowAccent} className="mb-3">
            {eyebrow}
          </SectionEyebrow>
        )}
        <h1 className="font-display text-[30px] font-semibold leading-[1.12] tracking-tight text-navy-950 sm:text-[42px]">{title}</h1>
        {description && <div className="mt-3.5 max-w-2xl text-[15px] leading-relaxed text-muted sm:text-[17px]">{description}</div>}
        {children && <div className="mt-6">{children}</div>}
      </div>
    </div>
  );
}

export function Section({ className, children }: { className?: string; children: React.ReactNode }) {
  return <section className={cn("mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14", className)}>{children}</section>;
}
