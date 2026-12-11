import { BarChart3, type LucideIcon } from "lucide-react";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";

interface StatCardProps {
  title: string;
  value: string;
  change?: string;
  icon?: LucideIcon;
  positive?: boolean;
  gradientBorder?: boolean;
}

export default function StatCard({
  title,
  value,
  change,
  icon: Icon = BarChart3,
  positive = true,
  gradientBorder = false,
}: StatCardProps) {
  return (
    <Card hover gradientBorder={gradientBorder} className="min-w-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-secondary">
            {title}
          </p>
          <p className="mt-2 break-words text-[25px] font-semibold leading-tight tracking-[-0.035em] text-text tabular-nums">
            {value}
          </p>
          {change && (
            <div className="mt-3">
              <Badge variant={positive ? "success" : "danger"}>{change}</Badge>
            </div>
          )}
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary">
          <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
        </span>
      </div>
    </Card>
  );
}
