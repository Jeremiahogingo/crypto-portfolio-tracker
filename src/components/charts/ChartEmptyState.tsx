import type { LucideIcon } from "lucide-react";

interface ChartEmptyStateProps {
  icon: LucideIcon;
  message: string;
  height: number;
}

export default function ChartEmptyState({
  icon: Icon,
  message,
  height,
}: ChartEmptyStateProps) {
  return (
    <div
      role="status"
      className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/30 px-6 text-center"
      style={{ height }}
    >
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary">
        <Icon size={21} strokeWidth={1.8} aria-hidden="true" />
      </span>
      <p className="max-w-xs text-sm leading-6 text-secondary">{message}</p>
    </div>
  );
}
