import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: "emerald" | "sky" | "amber" | "red" | "slate";
}

const TONES: Record<NonNullable<BadgeProps["tone"]>, string> = {
  emerald: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  sky: "bg-sky-500/15 text-sky-400 border-sky-500/30",
  amber: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  red: "bg-red-500/15 text-red-400 border-red-500/30",
  slate: "bg-slate-500/15 text-solar-muted border-slate-500/25",
};

export const Badge: React.FC<BadgeProps> = ({
  className,
  tone = "slate",
  ...props
}) => (
  <span
    className={cn(
      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
      TONES[tone],
      className
    )}
    {...props}
  />
);

export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div
    className={cn(
      "animate-pulse rounded-xl bg-slate-500/15",
      className
    )}
  />
);

export const Switch: React.FC<{
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
}> = ({ checked, onCheckedChange, disabled, id }) => (
  <button
    id={id}
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onCheckedChange(!checked)}
    className={cn(
      "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 disabled:opacity-50",
      checked
        ? "bg-emerald-500 border-emerald-400"
        : "bg-slate-700/60 border-slate-600"
    )}
  >
    <span
      className={cn(
        "pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform",
        checked ? "translate-x-5" : "translate-x-1"
      )}
    />
  </button>
);
