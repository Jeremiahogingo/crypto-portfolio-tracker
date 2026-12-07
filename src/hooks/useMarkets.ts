// src/hooks/useMarkets.ts
//
// Shared market-data query for Markets, Watchlist, Portfolio,
// dashboard widgets, alerts and searchable asset selectors.
// Query parameters participate in a canonical React Query key.

"use client";

import { useQuery, keepPreviousData } from "@tanstack/react-query";

import { getJson } from "@/lib/api/client";
import {
  chunkMarketIds,
  mergeMarketBatchResponses,
} from "@/lib/api/market-batches";
import { normalizeMarketsParams, queryKeys } from "@/lib/query/keys";

import type { GetMarketsParams } from "@/lib/api/coingecko";
import type { ApiResponse, MarketCoin } from "@/types/market";

interface UseMarketsOptions {
  enabled?: boolean;
  /** Set an explicit polling interval for visible live-price surfaces. */
  refetchInterval?: number | false;
  /** Disable previous-page placeholders for ID-bound selection queries. */
  keepPreviousData?: boolean;
}

export function useMarkets(
  params: GetMarketsParams = {},
  options: UseMarketsOptions = {},
) {
  const normalizedParams = normalizeMarketsParams(params);

  const query = useQuery<ApiResponse<MarketCoin[]>>({
    queryKey: queryKeys.markets(normalizedParams),
    queryFn: async ({ signal }) => {
      const fetchPage = (ids?: string[]) => {
        const qs = new URLSearchParams();
        qs.set("vs_currency", normalizedParams.vs_currency);
        qs.set("order", normalizedParams.order);
        qs.set("page", String(normalizedParams.page));
        qs.set("per_page", String(
          ids?.length ?? normalizedParams.per_page,
        ));

        if (ids?.length) qs.set("ids", ids.join(","));
        if (normalizedParams.sparkline) qs.set("sparkline", "true");

        return getJson<MarketCoin[]>(
          `/api/crypto/markets?${qs.toString()}`,
          signal,
        );
      };

      const requestedIds = normalizedParams.ids;
      if (!requestedIds?.length) {
        return fetchPage();
      }

      const idBatches = chunkMarketIds(requestedIds);
      const responses = await Promise.all(
        idBatches.map((batch) => fetchPage(batch)),
      );

      return mergeMarketBatchResponses(responses, requestedIds);
    },
    enabled: options.enabled ?? true,
    placeholderData: options.keepPreviousData === false
      ? undefined
      : keepPreviousData,
    // React Query pauses background refetching in a hidden tab.
    refetchInterval: options.refetchInterval ?? false,
    refetchIntervalInBackground: false,
  });

  return {
    coins: query.data?.data ?? [],
    meta: query.data?.meta,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isPlaceholderData: query.isPlaceholderData,
    error: query.error,
    refetch: query.refetch,
  };
}
