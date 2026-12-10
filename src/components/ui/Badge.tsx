import type { ReactNode } from "react";

type BadgeVariant = "success" | "danger" | "warning" | "primary" | "neutral";

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  size?: "sm" | "md";
  className?: string;
}

const variantStyles: Record<BadgeVariant, string> = {
  success: "border-success/20 bg-success/10 text-success",
  danger: "border-danger/20 bg-danger/10 text-danger",
  warning: "border-warning/20 bg-warning/10 text-warning",
  primary: "border-primary/25 bg-primary/10 text-primary",
  neutral: "border-border bg-surface-muted text-secondary",
};

export default function Badge({
  children,
  variant = "neutral",
  size = "sm",
  className = "",
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-md border font-semibold tracking-[0.01em] ${
        variantStyles[variant]
      } ${size === "sm" ? "px-2 py-1 text-[10px]" : "px-2.5 py-1.5 text-xs"} ${className}`}
    >
      {children}
    </span>
  );
}
