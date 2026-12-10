import { cn } from "@/lib/utils";

export function PageHeader({
  eyebrow,
  title,
  description,
  children,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("border-b bg-surface", className)}>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        {eyebrow && <p className="text-sm font-medium text-brand-700">{eyebrow}</p>}
        <h1 className="mt-1 text-[28px] font-semibold leading-tight tracking-tight text-navy-950 sm:text-4xl">{title}</h1>
        {description && <div className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted sm:text-base">{description}</div>}
        {children && <div className="mt-6">{children}</div>}
      </div>
    </div>
  );
}

export function Section({ className, children }: { className?: string; children: React.ReactNode }) {
  return <section className={cn("mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14", className)}>{children}</section>;
}
