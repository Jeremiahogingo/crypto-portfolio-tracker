// Dashboard — server component.

import PageHeader from "@/components/ui/PageHeader";
import { getAllTransactions, getDefaultPortfolio, getHoldings } from "@/lib/portfolio/queries";
import PortfolioSnapshot from "@/components/dashboard/PortfolioSnapshot";
import HoldingsPreview from "@/components/dashboard/HoldingsPreview";
import AllocationWidget from "@/components/dashboard/AllocationWidget";
import InvestmentTimelineChart from "@/components/charts/InvestmentTimelineChart";
import TopMovers from "@/components/dashboard/TopMovers";
import MarketNews from "@/components/dashboard/MarketNews";
import Card from "@/components/ui/Card";
import { computeInvestmentTimeline } from "@/lib/analytics/calc";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const portfolio = await getDefaultPortfolio();

  const [holdings, transactions] = portfolio
    ? await Promise.all([
        getHoldings(portfolio.id),
        getAllTransactions(portfolio.id),
      ])
    : [[], []];

  const investmentPoints = computeInvestmentTimeline(transactions);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Overview"
        title="Dashboard"
        description="A clear view of your portfolio, investment activity and the wider crypto market."
      />

      <PortfolioSnapshot rawHoldings={holdings} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 text-sm font-semibold text-text">
            Investment timeline
          </h2>
          <InvestmentTimelineChart points={investmentPoints} height={280} />
        </Card>
        <AllocationWidget rawHoldings={holdings} />
      </div>

      <HoldingsPreview rawHoldings={holdings} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <TopMovers />
        <MarketNews />
      </div>
    </div>
  );
}
