// Analytics summary cards. Ledger-derived values remain available even when
// provider pricing is incomplete; market valuation remains provenance-aware.

"use client";

import { Award, Landmark, TrendingUp, Wallet } from "lucide-react";
import StatCard from "@/components/dashboard/StatCard";
import {
  formatPrice,
  formatSignedCurrency,
  formatPercent,
} from "@/utils/format";
import type { AnalyticsSummary as Summary } from "@/lib/analytics/calc";

interface AnalyticsSummaryProps {
  summary: Summary;
}

export default function AnalyticsSummary({
  summary,
}: AnalyticsSummaryProps) {
  const currentValue =
    summary.currentValue !== null
      ? formatPrice(summary.currentValue)
      : summary.knownValue > 0
        ? formatPrice(summary.knownValue)
        : "Unavailable";

  const currentValueTitle =
    summary.currentValue !== null
      ? "Current Value"
      : summary.knownValue > 0
        ? "Known Value (partial)"
        : "Current Value";

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Net Invested"
          value={formatPrice(summary.totalInvested)}
          icon={Landmark}
          positive
        />

        <StatCard
          title={currentValueTitle}
          value={currentValue}
          icon={Wallet}
          positive
        />

        <StatCard
          title="Unrealised P&L"
          value={
            summary.totalPnl === null
              ? "Unavailable"
              : formatSignedCurrency(summary.totalPnl)
          }
          change={
            summary.totalPnlPercent !== null
              ? formatPercent(summary.totalPnlPercent)
              : undefined
          }
          positive={summary.totalPnl === null || summary.totalPnl >= 0}
          icon={TrendingUp}
        />

        <StatCard
          title={
            summary.bestPerformer
              ? summary.hasCompleteValuation
                ? `Best · ${summary.bestPerformer.symbol}`
                : `Best (priced) · ${summary.bestPerformer.symbol}`
              : "Best Performer"
          }
          value={
            summary.bestPerformer
              ? formatPercent(summary.bestPerformer.roiPercent)
              : "—"
          }
          icon={Award}
          positive={
            summary.bestPerformer
              ? summary.bestPerformer.roiPercent >= 0
              : true
          }
        />
      </div>

      {(summary.cachedCount > 0 ||
        summary.fallbackCount > 0 ||
        summary.unavailableCount > 0) && (
        <p className="text-xs leading-5 text-secondary">
          {summary.cachedCount > 0 && `${summary.cachedCount} cached quote(s) may be stale. `}
          {summary.fallbackCount > 0 && `${summary.fallbackCount} sample quote(s) are not live. `}
          {summary.unavailableCount > 0 && `${summary.unavailableCount} asset price(s) are unavailable. `}
          Only complete verified live pricing contributes to total value and unrealised P&amp;L.
        </p>
      )}
    </div>
  );
}
