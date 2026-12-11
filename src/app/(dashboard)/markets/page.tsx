"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  useIsFetching,
  useQueryClient,
} from "@tanstack/react-query";

import MarketOverview from "@/components/markets/MarketOverview";
import TrendingCoins from "@/components/markets/TrendingCoins";
import GainersLosers from "@/components/markets/GainersLosers";
import MarketsTable from "@/components/tables/MarketsTable";
import DataSourceBadge from "@/components/ui/DataSourceBadge";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { useMarkets } from "@/hooks/useMarkets";
import { queryKeys } from "@/lib/query/keys";
import { MARKET_INTELLIGENCE_LIMIT } from "@/lib/market-intelligence";
import type { MarketOrder } from "@/types/market";

const DEFAULT_PAGE_SIZE = 25;
const DEFAULT_ORDER: MarketOrder = "market_cap_desc";

export default function MarketsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PAGE_SIZE);
  const [order, setOrder] = useState<MarketOrder>(DEFAULT_ORDER);
  const [refreshRequested, setRefreshRequested] = useState(false);

  const {
    coins,
    meta,
    isLoading,
    isFetching,
    isPlaceholderData,
    error,
    refetch,
  } = useMarkets({ per_page: perPage, page, order }, { refetchInterval: 60_000 });

  const {
    coins: intelligenceCoins,
    meta: intelligenceMeta,
    isLoading: intelligenceIsLoading,
    isFetching: intelligenceIsFetching,
    error: intelligenceError,
    refetch: refetchIntelligence,
  } = useMarkets(
    { per_page: MARKET_INTELLIGENCE_LIMIT, page: 1, order: "market_cap_desc" },
    { refetchInterval: 60_000 },
  );

  const marketFetchCount = useIsFetching({ queryKey: queryKeys.marketsRoot() });
  const globalFetchCount = useIsFetching({ queryKey: queryKeys.global() });
  const trendingFetchCount = useIsFetching({ queryKey: queryKeys.trending() });

  const isRefreshing =
    refreshRequested ||
    marketFetchCount > 0 ||
    globalFetchCount > 0 ||
    trendingFetchCount > 0;

  const hasNextPage = !isPlaceholderData && coins.length === perPage;

  function handleOrderChange(nextOrder: MarketOrder) {
    setPage(1);
    setOrder(nextOrder);
  }

  function handlePageSizeChange(nextPageSize: number) {
    setPage(1);
    setPerPage(nextPageSize);
  }

  async function handleRefreshAll() {
    if (refreshRequested) return;
    setRefreshRequested(true);
    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.marketsRoot() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.global() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.trending() }),
      ]);
    } finally {
      setRefreshRequested(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Discover"
        title="Markets"
        description="Explore the crypto market, compare assets and follow live price movements."
        actions={
          <>
            <DataSourceBadge source={meta?.source} fetchedAt={meta?.fetchedAt} />
            {isRefreshing && <span role="status" className="text-xs text-secondary">Updating market data…</span>}
            <Button variant="secondary" size="sm" onClick={() => void handleRefreshAll()} disabled={isRefreshing}>
              <RefreshCw size={14} className={isRefreshing ? "animate-spin" : ""} />
              {isRefreshing ? "Refreshing" : "Refresh"}
            </Button>
          </>
        }
      />

      {error && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="alert" className="text-sm text-warning">
              Market data could not be refreshed. Check your connection and retry.
            </p>
            <Button variant="secondary" size="sm" onClick={() => void refetch()} disabled={isFetching}>
              Retry table
            </Button>
          </div>
        </Card>
      )}

      <MarketOverview />
      <TrendingCoins />
      <GainersLosers
        coins={intelligenceCoins}
        source={intelligenceMeta?.source}
        fetchedAt={intelligenceMeta?.fetchedAt}
        isLoading={intelligenceIsLoading}
        isFetching={intelligenceIsFetching}
        error={intelligenceError}
        onRetry={() => void refetchIntelligence()}
      />

      <Card>
        <MarketsTable
          coins={coins}
          isLoading={isLoading}
          isFetching={isFetching}
          isPlaceholderData={isPlaceholderData}
          error={error}
          page={page}
          perPage={perPage}
          order={order}
          hasNextPage={hasNextPage}
          onPageChange={setPage}
          onPageSizeChange={handlePageSizeChange}
          onOrderChange={handleOrderChange}
          onRetry={() => void refetch()}
        />
      </Card>
    </div>
  );
}
