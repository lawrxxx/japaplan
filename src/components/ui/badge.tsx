import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium [&_svg]:size-3",
  {
    variants: {
      variant: {
        default: "border-transparent bg-surface-2 text-navy-800",
        brand: "border-transparent bg-brand-50 text-brand-700",
        warn: "border-warn-200 bg-warn-50 text-warn-700",
        info: "border-transparent bg-info-50 text-info-700",
        danger: "border-transparent bg-danger-50 text-danger-600",
        outline: "bg-white text-navy-700",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
