import type { ReactNode } from "react";
import { Inbox } from "lucide-react";
import Button from "./Button";

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export default function EmptyState({
  icon = <Inbox size={21} strokeWidth={1.8} aria-hidden="true" />,
  title,
  description,
  actionLabel,
  onAction,
  className = "",
}: EmptyStateProps) {
  return (
    <div className={`flex flex-col items-center justify-center px-4 py-16 text-center ${className}`}>
      <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary [&_svg]:shrink-0">
        {icon}
      </span>
      <h3 className="text-base font-semibold tracking-[-0.01em] text-text">{title}</h3>
      {description && (
        <p className="mb-6 mt-2 max-w-md text-sm leading-6 text-secondary">
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <Button variant="primary" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
