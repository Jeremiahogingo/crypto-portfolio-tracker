// src/hooks/useCoinSearch.ts
//
// Cached client query for CoinGecko's full catalogue search.
// Catalogue metadata is not a market quote; fetch prices separately by ID.

"use client";

import { useQuery } from "@tanstack/react-query";

import { getJson } from "@/lib/api/client";
import { queryKeys } from "@/lib/query/keys";
import type { ApiResponse, CoinSearchCoin } from "@/types/market";

interface UseCoinSearchOptions {
  enabled?: boolean;
}

export function useCoinSearch(
  query: string,
  options: UseCoinSearchOptions = {},
) {
  const normalizedQuery = query.trim().toLowerCase();
  const enabled =
    (options.enabled ?? true) && normalizedQuery.length >= 2;

  const search = useQuery<ApiResponse<CoinSearchCoin[]>>({
    queryKey: queryKeys.coinSearch(normalizedQuery),
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ query: normalizedQuery });
      return getJson<CoinSearchCoin[]>(
        `/api/crypto/search?${params.toString()}`,
        signal,
      );
    },
    enabled,
    staleTime: 5 * 60 * 1_000,
    gcTime: 15 * 60 * 1_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  return {
    coins: search.data?.data ?? [],
    meta: search.data?.meta,
    isLoading: search.isLoading,
    isFetching: search.isFetching,
    error: search.error,
    refetch: search.refetch,
  };
}
