import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]/70 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "bg-[#6741D9] text-white hover:bg-[#7752E5] shadow-glow active:scale-[0.99]",
        secondary:
          "bg-white/10 text-white border border-white/45 hover:bg-white/20 backdrop-blur-sm",
        outline:
          "border border-[var(--border-subtle)] bg-[#222840]/60 text-solar-text hover:bg-[#2B3352]",
        ghost:
          "bg-transparent text-solar-muted hover:text-solar-text hover:bg-white/5",
        amber:
          "bg-amber-500/20 text-amber-300 border border-amber-400/40 hover:bg-amber-500/30",
        danger:
          "bg-red-500/15 text-red-400 border border-red-500/35 hover:bg-red-500/25",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-10 px-4 text-sm",
        lg: "h-11 px-6 text-sm",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
);
Button.displayName = "Button";
