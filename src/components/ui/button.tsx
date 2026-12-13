import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-all duration-150 active:scale-[0.985] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-navy-950 text-white shadow-[0_1px_2px_rgba(11,31,42,0.18)] hover:bg-navy-800",
        brand: "bg-brand-600 text-white shadow-[0_2px_8px_rgba(15,110,82,0.22)] hover:bg-brand-700",
        accent: "bg-accent-500 text-white shadow-[0_1px_2px_rgba(145,65,27,0.2),0_8px_20px_-8px_rgba(145,65,27,0.5)] hover:bg-accent-600",
        outline: "border bg-white text-navy-950 shadow-[var(--shadow-card)] hover:bg-surface",
        secondary: "bg-surface-2 text-navy-950 hover:bg-[#e1dad0]",
        ghost: "text-navy-800 hover:bg-surface",
        link: "text-brand-700 underline-offset-4 hover:underline px-0 h-auto",
        destructive: "bg-danger-600 text-white hover:bg-[#9c2c21]",
      },
      size: {
        default: "h-11 px-5",
        sm: "h-9 px-3.5 text-[13px]",
        lg: "min-h-12 whitespace-normal px-6 py-2.5 text-center text-[15px] sm:h-12 sm:whitespace-nowrap sm:py-0",
        icon: "size-10",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";
