import type { ReactNode } from "react";

interface CardProps {
  children: ReactNode;
  className?: string;
  hover?: boolean;
  gradientBorder?: boolean;
}

export default function Card({
  children,
  className = "",
  hover = false,
  gradientBorder = false,
}: CardProps) {
  return (
    <section
      className={`relative rounded-2xl border bg-surface p-5 shadow-sm transition-colors duration-150 sm:p-6 ${
        gradientBorder ? "border-primary/25" : "border-border"
      } ${hover ? "hover:border-border-strong hover:shadow-md" : ""} ${className}`}
    >
      {children}
    </section>
  );
}
