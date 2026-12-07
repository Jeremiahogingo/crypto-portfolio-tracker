"use client";

import { useId, useMemo, useState } from "react";

import CoinLogo from "@/components/ui/CoinLogo";
import DataSourceBadge from "@/components/ui/DataSourceBadge";
import { useCoinSearch } from "@/hooks/useCoinSearch";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { CoinSearchCoin } from "@/types/market";

interface CoinSearchSelectProps {
  selectedCoin: CoinSearchCoin | null;
  onSelect: (coin: CoinSearchCoin | null) => void;
  disabled?: boolean;
  label?: string;
  placeholder?: string;
  excludedCoinIds?: string[];
  allowedCoinIds?: string[];
}

export default function CoinSearchSelect({
  selectedCoin,
  onSelect,
  disabled = false,
  label = "Search all cryptocurrencies",
  placeholder = "Search by coin name, symbol or ID...",
  excludedCoinIds = [],
  allowedCoinIds,
}: CoinSearchSelectProps) {
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 350);
  const listboxId = useId();
  const normalizedQuery = query.trim();
  const isDebouncing =
    normalizedQuery.toLowerCase() !== debouncedQuery.trim().toLowerCase();

  const { coins, meta, isLoading, isFetching, error, refetch } =
    useCoinSearch(debouncedQuery, {
      enabled: !disabled && !selectedCoin,
    });

  const visibleCoins = useMemo(() => {
    const excluded = new Set(excludedCoinIds);
    const allowed = allowedCoinIds ? new Set(allowedCoinIds) : null;

    return coins.filter((coin) =>
      !excluded.has(coin.id) &&
      (!allowed || allowed.has(coin.id)),
    );
  }, [coins, excludedCoinIds, allowedCoinIds]);

  if (selectedCoin) {
    return (
      <div className="space-y-2">
        <label className="block text-xs font-medium text-secondary">
          {label}
        </label>
        <div className="flex items-center gap-3 rounded-lg border border-border bg-surface-muted p-3">
          <CoinLogo src={selectedCoin.logoUrl} alt={selectedCoin.name} size="md" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-text">{selectedCoin.name}</p>
            <p className="text-xs text-secondary">
              {selectedCoin.symbol} · {selectedCoin.id}
              {selectedCoin.marketCapRank ? ` · Rank #${selectedCoin.marketCapRank}` : ""}
            </p>
          </div>
          {meta && <DataSourceBadge source={meta.source} fetchedAt={meta.fetchedAt} />}
          <button
            type="button"
            onClick={() => {
              onSelect(null);
              setQuery("");
            }}
            disabled={disabled}
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-text hover:bg-surface disabled:opacity-50"
          >
            Change
          </button>
        </div>
      </div>
    );
  }

  const hasQuery = normalizedQuery.length >= 2;
  const showResults = hasQuery && !isDebouncing && !isLoading && !error;

  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-secondary" htmlFor={listboxId}>
        {label}
      </label>
      <input
        id={listboxId}
        type="search"
        role="combobox"
        aria-autocomplete="list"
        aria-controls={`${listboxId}-results`}
        aria-expanded={showResults && visibleCoins.length > 0}
        aria-label={label}
        autoComplete="off"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder-secondary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
      />

      {!hasQuery && (
        <p className="text-xs text-secondary">
          Enter at least two characters to search the full coin catalogue.
        </p>
      )}

      {hasQuery && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span role="status" className="text-xs text-secondary">
              {isDebouncing || isLoading || isFetching
                ? "Searching CoinGecko..."
                : `${visibleCoins.length} selectable assets`}
            </span>
            {meta && <DataSourceBadge source={meta.source} fetchedAt={meta.fetchedAt} />}
          </div>

          {error && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-warning/20 bg-warning/10 px-3 py-2">
              <p role="alert" className="text-xs text-warning">Asset search could not be refreshed.</p>
              <button
                type="button"
                onClick={() => void refetch()}
                disabled={isFetching}
                className="text-xs font-semibold text-text underline disabled:opacity-50"
              >
                Retry
              </button>
            </div>
          )}

          {meta?.source === "fallback" && (
            <p className="text-xs text-warning">
              Sample catalogue only. Full CoinGecko search is temporarily unavailable.
            </p>
          )}

          {showResults && (
            <div
              id={`${listboxId}-results`}
              role="listbox"
              aria-label="Coin search results"
              className="max-h-64 overflow-y-auto rounded-lg border border-border bg-surface"
            >
              {visibleCoins.length === 0 ? (
                <p className="px-3 py-4 text-center text-sm text-secondary">
                  {coins.length > 0
                    ? "Matching assets are already selected or are not available for this transaction type."
                    : meta?.source === "fallback"
                      ? "No bundled sample assets match this query."
                      : "No matching assets found."}
                </p>
              ) : (
                visibleCoins.map((coin) => (
                  <button
                    key={coin.id}
                    type="button"
                    role="option"
                    aria-selected={false}
                    onClick={() => {
                      onSelect(coin);
                      setQuery("");
                    }}
                    disabled={disabled}
                    className="flex w-full items-center gap-3 border-b border-border px-3 py-2.5 text-left last:border-b-0 hover:bg-surface-muted focus-visible:bg-surface-muted disabled:opacity-50"
                  >
                    <CoinLogo src={coin.logoUrl} alt={coin.name} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-text">{coin.name}</span>
                      <span className="block truncate text-xs text-secondary">{coin.symbol} · {coin.id}</span>
                    </span>
                    <span className="shrink-0 text-xs text-secondary">
                      {coin.marketCapRank ? `#${coin.marketCapRank}` : "—"}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
