"use client";

import React from "react";

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  children: React.ReactNode;
  className?: string;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    "border border-primary bg-primary text-primary-ink hover:bg-primary-hover hover:border-primary-hover",
  secondary:
    "border border-border bg-surface-muted text-text hover:border-border-strong hover:bg-surface-elevated",
  danger:
    "border border-danger/25 bg-danger/10 text-danger hover:bg-danger/15",
  ghost:
    "border border-transparent bg-transparent text-secondary hover:bg-surface-muted hover:text-text",
};

const sizeStyles = {
  sm: "min-h-8 rounded-lg px-3 py-1.5 text-xs",
  md: "min-h-10 rounded-xl px-4 py-2 text-sm",
  lg: "min-h-11 rounded-xl px-5 py-2.5 text-sm",
};

export default function Button({
  variant = "primary",
  size = "md",
  children,
  className = "",
  ...props
}: ButtonProps) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
