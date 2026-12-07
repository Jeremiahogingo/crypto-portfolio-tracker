"use client";

import Badge from "./Badge";
import { formatRelativeTime } from "@/utils/format";
import type { MarketDataSource } from "@/types/market";

interface DataSourceBadgeProps {
  source?: MarketDataSource;
  fetchedAt?: string;
}

const sourceCopy: Record<MarketDataSource, { label: string; description: string; variant: "success" | "neutral" | "warning"; hint: string }> = {
  live: {
    label: "Live",
    description: "Successfully fetched from CoinGecko for this response.",
    variant: "success",
    hint: "Provider response",
  },
  cached: {
    label: "Cached",
    description: "A previously successful CoinGecko response is being reused. It may be stale.",
    variant: "neutral",
    hint: "May be stale",
  },
  fallback: {
    label: "Sample data",
    description: "Bundled sample data is being shown because a usable provider response was unavailable. It is not a current market quote.",
    variant: "warning",
    hint: "Not live",
  },
};

export default function DataSourceBadge({
  source,
  fetchedAt,
}: DataSourceBadgeProps) {
  if (!source) return null;

  const copy = sourceCopy[source];

  return (
    <div
      className="flex items-center gap-2"
      title={copy.description}
      aria-label={copy.description}
    >
      <Badge variant={copy.variant}>{copy.label}</Badge>
      {source !== "live" && (
        <span className="text-xs text-secondary">{copy.hint}</span>
      )}
      {(source === "live" || source === "cached") && fetchedAt && (
        <span className="text-xs text-secondary" title={copy.description}>
          {formatRelativeTime(fetchedAt)}
        </span>
      )}
    </div>
  );
}
