"use client";

import { useMemo } from "react";
import Card from "@/components/ui/Card";
import PageHeader from "@/components/ui/PageHeader";
import AnalyticsSummary from "@/components/analytics/AnalyticsSummary";
import InvestmentTimelineChart from "@/components/charts/InvestmentTimelineChart";
import MonthlyActivityChart from "@/components/charts/MonthlyActivityChart";
import AssetPerformanceChart from "@/components/charts/AssetPerformanceChart";
import ConcentrationChart from "@/components/charts/ConcentrationChart";
import { useHoldingsWithPrices } from "@/hooks/useHoldingsWithPrices";
import {
  computeAnalyticsSummary,
  computeInvestmentTimeline,
  computeMonthlyActivity,
  computeAssetPerformance,
  computeConcentration,
} from "@/lib/analytics/calc";
import type { Holding, Transaction } from "@/db/schema";

interface AnalyticsViewProps {
  initialHoldings: Holding[];
  initialTransactions: Transaction[];
}

export default function AnalyticsView({
  initialHoldings,
  initialTransactions,
}: AnalyticsViewProps) {
  const { holdings, isLoadingPrices } = useHoldingsWithPrices(initialHoldings);

  const summary = useMemo(
    () => computeAnalyticsSummary(holdings, initialTransactions),
    [holdings, initialTransactions],
  );
  const investmentPoints = useMemo(
    () => computeInvestmentTimeline(initialTransactions),
    [initialTransactions],
  );
  const activityPoints = useMemo(
    () => computeMonthlyActivity(initialTransactions),
    [initialTransactions],
  );
  const performanceEntries = useMemo(
    () => computeAssetPerformance(holdings),
    [holdings],
  );
  const concentrationEntries = useMemo(
    () => computeConcentration(holdings, 8),
    [holdings],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Insights"
        title="Analytics"
        description="Understand portfolio performance, investment activity and asset concentration."
        actions={isLoadingPrices ? <span role="status" className="text-xs text-secondary">Updating prices…</span> : undefined}
      />

      <AnalyticsSummary summary={summary} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 text-sm font-semibold text-text">Investment timeline</h2>
          <InvestmentTimelineChart points={investmentPoints} />
        </Card>
        <Card>
          <h2 className="mb-4 text-sm font-semibold text-text">Monthly activity</h2>
          <MonthlyActivityChart points={activityPoints} />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 text-sm font-semibold text-text">Asset performance (ROI)</h2>
          <AssetPerformanceChart entries={performanceEntries} />
        </Card>
        <Card>
          <h2 className="mb-4 text-sm font-semibold text-text">Concentration</h2>
          <ConcentrationChart entries={concentrationEntries} />
        </Card>
      </div>
    </div>
  );
}
