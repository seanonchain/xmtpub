import { cn } from "@/lib/utils";
import type { HTMLAttributes } from "react";

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "secondary";
}

export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
        variant === "default"
          ? "bg-primary/20 text-primary border border-primary/50"
          : "bg-muted text-muted-foreground border border-white/10",
        className,
      )}
      {...props}
    />
  );
}
