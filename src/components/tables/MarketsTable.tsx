// Market leaderboard with server-backed sorting/pagination and full-catalogue search.
// Search results preserve CoinGecko relevance; market quotes are fetched by ID in
// batches of at most 50 and remain separate from the catalogue metadata.

"use client";

import { useMemo, useState } from "react";

import SearchInput from "@/components/ui/SearchInput";
import Badge from "@/components/ui/Badge";
import Skeleton from "@/components/ui/Skeleton";
import CoinLogo from "@/components/ui/CoinLogo";
import DataSourceBadge from "@/components/ui/DataSourceBadge";
import { useCoinSearch } from "@/hooks/useCoinSearch";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useMarkets } from "@/hooks/useMarkets";
import type { CoinSearchCoin, MarketCoin, MarketOrder } from "@/types/market";

import {
  formatPrice,
  formatPercent,
  formatCompactCurrency,
} from "@/utils/format";

interface MarketsTableProps {
  coins: MarketCoin[];
  isLoading: boolean;
  isFetching: boolean;
  isPlaceholderData: boolean;
  error: unknown;
  page: number;
  perPage: number;
  order: MarketOrder;
  hasNextPage: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onOrderChange: (order: MarketOrder) => void;
  onRetry: () => void;
}

interface MarketRow {
  id: string;
  name: string;
  symbol: string;
  logoUrl: string;
  rank: number | null;
  price: number | null;
  change24h: number | null;
  marketCap: number | null;
  volume24h: number | null;
}

const PAGE_SIZES = [10, 25, 50, 100] as const;
const MAX_SEARCH_QUOTE_IDS_PER_REQUEST = 50;

const ORDER_OPTIONS: Array<{ value: MarketOrder; label: string }> = [
  { value: "market_cap_desc", label: "Market cap: highest first" },
  { value: "market_cap_asc", label: "Market cap: lowest first" },
  { value: "volume_desc", label: "24h volume: highest first" },
  { value: "volume_asc", label: "24h volume: lowest first" },
  { value: "id_asc", label: "Coin ID: A–Z" },
  { value: "id_desc", label: "Coin ID: Z–A" },
];

function normalMarketRow(coin: MarketCoin): MarketRow {
  return {
    id: coin.id,
    name: coin.name,
    symbol: coin.symbol,
    logoUrl: coin.logoUrl,
    rank: coin.rank > 0 ? coin.rank : null,
    price: coin.price,
    change24h: coin.change24h,
    marketCap: coin.marketCap,
    volume24h: coin.volume24h,
  };
}

export default function MarketsTable({
  coins,
  isLoading,
  isFetching,
  isPlaceholderData,
  error,
  page,
  perPage,
  order,
  hasNextPage,
  onPageChange,
  onPageSizeChange,
  onOrderChange,
  onRetry,
}: MarketsTableProps) {
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim(), 350);
  const searchPageKey = `${debouncedSearch.toLowerCase()}::${perPage}`;
  const [searchPageState, setSearchPageState] = useState({
    key: "",
    page: 1,
  });
  // A new query or page size always starts at page one without a state-setting
  // effect. The stored page is only reused when it belongs to the current key.
  const searchPage =
    searchPageState.key === searchPageKey ? searchPageState.page : 1;
  const searchMode = debouncedSearch.length >= 2;
  const isDebouncing =
    search.trim().toLowerCase() !== debouncedSearch.toLowerCase();

  // Search the provider's catalogue rather than filtering the loaded market page.
  const catalogue = useCoinSearch(debouncedSearch, { enabled: searchMode });

  // CoinGecko /coins/markets accepts up to 50 IDs per request. Keep search
  // order from /search and join quote data back by ID rather than relying
  // on the provider's market-cap ordering.
  const searchPageSize = perPage;
  const searchStart = (searchPage - 1) * searchPageSize;
  const pageCatalogueCoins = useMemo(
    () => catalogue.coins.slice(searchStart, searchStart + searchPageSize),
    [catalogue.coins, searchStart, searchPageSize],
  );
  const searchQuoteBatchOneIds = useMemo(
    () => pageCatalogueCoins
      .slice(0, MAX_SEARCH_QUOTE_IDS_PER_REQUEST)
      .map((coin) => coin.id),
    [pageCatalogueCoins],
  );
  const searchQuoteBatchTwoIds = useMemo(
    () => pageCatalogueCoins
      .slice(MAX_SEARCH_QUOTE_IDS_PER_REQUEST, MAX_SEARCH_QUOTE_IDS_PER_REQUEST * 2)
      .map((coin) => coin.id),
    [pageCatalogueCoins],
  );

  // CoinGecko limits IDs to 50 per /coins/markets call. A 100-row search
  // page is therefore fetched as two independent, bounded quote requests.
  const searchQuotesFirstBatch = useMarkets(
    {
      ids: searchQuoteBatchOneIds.length > 0 ? searchQuoteBatchOneIds : undefined,
      per_page: Math.max(searchQuoteBatchOneIds.length, 1),
    },
    {
      enabled: searchMode && searchQuoteBatchOneIds.length > 0,
      refetchInterval: 60_000,
      keepPreviousData: false,
    },
  );
  const searchQuotesSecondBatch = useMarkets(
    {
      ids: searchQuoteBatchTwoIds.length > 0 ? searchQuoteBatchTwoIds : undefined,
      per_page: Math.max(searchQuoteBatchTwoIds.length, 1),
    },
    {
      enabled: searchMode && searchQuoteBatchTwoIds.length > 0,
      refetchInterval: 60_000,
      keepPreviousData: false,
    },
  );

  const quotesById = useMemo(
    () => new Map([
      ...searchQuotesFirstBatch.coins,
      ...searchQuotesSecondBatch.coins,
    ].map((coin) => [coin.id, coin])),
    [searchQuotesFirstBatch.coins, searchQuotesSecondBatch.coins],
  );

  const searchRows: MarketRow[] = useMemo(
    () =>
      pageCatalogueCoins.map((coin: CoinSearchCoin) => {
        const quote = quotesById.get(coin.id);
        return {
          id: coin.id,
          name: coin.name,
          symbol: coin.symbol,
          logoUrl: quote?.logoUrl || coin.logoUrl,
          rank: quote?.rank && quote.rank > 0
            ? quote.rank
            : coin.marketCapRank,
          price: quote?.price ?? null,
          change24h: quote?.change24h ?? null,
          marketCap: quote?.marketCap ?? null,
          volume24h: quote?.volume24h ?? null,
        };
      }),
    [pageCatalogueCoins, quotesById],
  );

  const rows = searchMode
    ? searchRows
    : coins.map(normalMarketRow);

  const isTransitioning = searchMode
    ? isDebouncing ||
      catalogue.isFetching ||
      searchQuotesFirstBatch.isFetching ||
      searchQuotesSecondBatch.isFetching
    : isFetching || isPlaceholderData;

  const activeError = searchMode
    ? catalogue.error ??
      searchQuotesFirstBatch.error ??
      searchQuotesSecondBatch.error
    : error;

  const hasError = activeError !== null && activeError !== undefined;
  const hasSearchNextPage =
    searchMode &&
    searchPage * searchPageSize < catalogue.coins.length;
  const searchTotalPages = searchMode
    ? Math.max(1, Math.ceil(catalogue.coins.length / searchPageSize))
    : 1;

  const handleRetry = () => {
    if (!searchMode) {
      onRetry();
    } else if (catalogue.error) {
      void catalogue.refetch();
    } else {
      void Promise.all([
        searchQuotesFirstBatch.refetch(),
        searchQuotesSecondBatch.refetch(),
      ]);
    }
  };

  return (
    <section aria-labelledby="markets-table-heading">
      <div className="mb-4 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="markets-table-heading" className="text-sm font-semibold text-text">
              {searchMode ? "Coin catalogue search" : "All cryptocurrencies"}
            </h2>
            {!isLoading && (
              <p className="mt-1 text-xs text-secondary" aria-live="polite">
                {searchMode
                  ? `${catalogue.coins.length} catalogue matches · page ${searchPage} of ${searchTotalPages}`
                  : `${coins.length} assets on this page`}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="market-sort" className="text-xs text-secondary">
              Sort by
            </label>
            <select
              id="market-sort"
              value={order}
              onChange={(event) => onOrderChange(event.target.value as MarketOrder)}
              disabled={isTransitioning || searchMode}
              className="max-w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
            >
              {ORDER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>

            <label htmlFor="market-page-size" className="text-xs text-secondary">
              Rows
            </label>
            <select
              id="market-page-size"
              value={perPage}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
              disabled={isTransitioning}
              className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search all coins by name, symbol or ID..."
            ariaLabel="Search the full CoinGecko coin catalogue"
            className="w-full sm:max-w-md"
          />
          <p className="text-xs text-secondary">
            Search covers CoinGecko&apos;s catalogue, not just the current market page.
            Search results keep provider relevance order; market quotes are fetched separately.
          </p>
        </div>

        {searchMode && (
          <div className="flex flex-wrap items-center gap-3">
            {catalogue.meta && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-secondary">Catalogue:</span>
                <DataSourceBadge source={catalogue.meta.source} fetchedAt={catalogue.meta.fetchedAt} />
              </div>
            )}
            {searchQuotesFirstBatch.meta && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-secondary">
                  Quotes (1–{searchQuoteBatchOneIds.length}):
                </span>
                <DataSourceBadge
                  source={searchQuotesFirstBatch.meta.source}
                  fetchedAt={searchQuotesFirstBatch.meta.fetchedAt}
                />
              </div>
            )}
            {searchQuotesSecondBatch.meta && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-secondary">
                  Quotes (51–{50 + searchQuoteBatchTwoIds.length}):
                </span>
                <DataSourceBadge
                  source={searchQuotesSecondBatch.meta.source}
                  fetchedAt={searchQuotesSecondBatch.meta.fetchedAt}
                />
              </div>
            )}
          </div>
        )}

        {isTransitioning && (
          <span role="status" className="text-xs text-secondary">
            {searchMode ? "Searching catalogue and loading selected-page quotes…" : "Loading market page…"}
          </span>
        )}
      </div>

      {searchMode && catalogue.meta?.source === "fallback" && (
        <div className="mb-4 rounded-lg border border-warning/20 bg-warning/10 px-3 py-2">
          <p className="text-xs text-warning">
            CoinGecko search is unavailable. These are bundled sample matches only,
            not the full catalogue.
          </p>
        </div>
      )}

      {hasError && (
        <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/20 bg-warning/10 px-3 py-2">
          <p className="text-xs text-warning">
            {searchMode
              ? catalogue.error
                ? "Catalogue search failed."
                : "Market quotes for these search results could not be refreshed."
              : "The latest market request failed. Showing the last available results."}
          </p>
          <button
            type="button"
            onClick={handleRetry}
            disabled={isTransitioning}
            className="text-xs font-semibold text-text underline underline-offset-2 disabled:opacity-50"
          >
            Retry
          </button>
        </div>
      )}

      {!searchMode && search.trim().length === 1 && (
        <p className="mb-3 text-xs text-secondary">
          Enter one more character to search the full coin catalogue.
        </p>
      )}

      <div
        role="region"
        aria-label="Cryptocurrency market data table"
        tabIndex={0}
        className="overflow-x-auto rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
      >
        <table className="w-full min-w-[760px]">
          <caption className="sr-only">
            Cryptocurrency market data. Search uses the CoinGecko coin catalogue.
            Prices and market statistics are fetched separately for the current result page.
          </caption>
          <thead>
            <tr className="border-b border-border">
              {["Rank", "Asset", "Price", "24h change", "Market cap", "Volume (24h)"].map((heading, index) => (
                <th
                  key={heading}
                  scope="col"
                  className={`py-3 text-xs font-medium uppercase tracking-wider text-secondary ${index < 2 ? "text-left" : "text-right"}`}
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {!searchMode && isLoading && [0, 1, 2, 3, 4, 5].map((index) => (
              <tr key={index}>
                <td colSpan={6} className="py-4"><Skeleton className="h-8 w-full" /></td>
              </tr>
            ))}

            {searchMode && catalogue.isLoading && (
              [0, 1, 2, 3, 4, 5].map((index) => (
                <tr key={index}>
                  <td colSpan={6} className="py-4"><Skeleton className="h-8 w-full" /></td>
                </tr>
              ))
            )}

            {!isTransitioning && hasError && rows.length === 0 && (
              <tr>
                <td colSpan={6} className="py-12 text-center">
                  <p role="alert" className="text-sm text-secondary">
                    {searchMode ? "Search results could not be loaded." : "Market data could not be loaded."}
                  </p>
                  <button type="button" onClick={handleRetry} className="mt-3 rounded-lg border border-border px-3 py-2 text-sm font-medium text-text hover:bg-surface-muted">
                    Retry
                  </button>
                </td>
              </tr>
            )}

            {!isTransitioning && !hasError && rows.length === 0 && (
              <tr>
                <td colSpan={6} className="py-12 text-center text-sm text-secondary">
                  {searchMode
                    ? "No matching catalogue assets were returned."
                    : "No market data is available for this page."}
                </td>
              </tr>
            )}

            {rows.map((coin) => (
              <tr key={coin.id} className="border-b border-border transition-colors hover:bg-surface-muted">
                <td className="py-4 text-sm text-secondary">
                  {coin.rank && coin.rank > 0 ? coin.rank : "—"}
                </td>
                <td className="py-4">
                  <div className="flex items-center gap-2">
                    <CoinLogo src={coin.logoUrl} alt={coin.name} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-text">{coin.name}</p>
                      <p className="text-xs text-secondary">{coin.symbol}</p>
                    </div>
                  </div>
                </td>
                <td className="py-4 text-right text-sm text-text">
                  {coin.price === null ? "—" : formatPrice(coin.price)}
                </td>
                <td className="py-4 text-right">
                  {coin.change24h === null ? (
                    <span className="text-sm text-secondary">—</span>
                  ) : (
                    <Badge variant={coin.change24h >= 0 ? "success" : "danger"}>
                      {formatPercent(coin.change24h)}
                    </Badge>
                  )}
                </td>
                <td className="py-4 text-right text-sm text-text">
                  {coin.marketCap === null ? "—" : formatCompactCurrency(coin.marketCap)}
                </td>
                <td className="py-4 text-right text-sm text-text">
                  {coin.volume24h === null ? "—" : formatCompactCurrency(coin.volume24h)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p className="text-xs text-secondary">
          {searchMode
            ? `Search page ${searchPage} · ${searchRows.length} of ${catalogue.coins.length} matches shown`
            : `Page ${page} · ${coins.length} assets`}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous market page"
            onClick={() => searchMode
              ? setSearchPageState({ key: searchPageKey, page: Math.max(1, searchPage - 1) })
              : onPageChange(page - 1)}
            disabled={isTransitioning || (searchMode ? searchPage <= 1 : page <= 1)}
            className="rounded-lg border border-border px-3 py-2 text-sm font-medium text-text transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40"
          >
            Previous
          </button>
          <span aria-current="page" className="min-w-8 text-center text-sm font-medium text-text">
            {searchMode ? searchPage : page}
          </span>
          <button
            type="button"
            aria-label="Next market page"
            onClick={() => searchMode
              ? setSearchPageState({ key: searchPageKey, page: searchPage + 1 })
              : onPageChange(page + 1)}
            disabled={isTransitioning || (searchMode ? !hasSearchNextPage : !hasNextPage)}
            className="rounded-lg border border-border px-3 py-2 text-sm font-medium text-text transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
