// src/components/cards/CoinCard.tsx
//
// Coin card for the Watchlist grid.
// Missing market values are displayed as unavailable, never as zero.

"use client";

import { X } from "lucide-react";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import CoinLogo from "@/components/ui/CoinLogo";
import Sparkline from "@/components/charts/Sparkline";
import type { MarketCoin, MarketDataSource } from "@/types/market";
import {
  formatPrice,
  formatPercent,
  formatCompactCurrency,
} from "@/utils/format";

interface CoinCardProps {
  coin: MarketCoin;
  marketSource?: MarketDataSource;
  onRemove: (coinId: string) => void;
}

export default function CoinCard({
  coin,
  marketSource,
  onRemove,
}: CoinCardProps) {
  const hasSparkline =
    coin.sparkline !== undefined &&
    coin.sparkline.length > 1 &&
    coin.sparkline.every((value) => Number.isFinite(value) && value >= 0);

  const trendTone =
    marketSource !== "live" || coin.change24h === null
      ? "neutral"
      : coin.change24h >= 0
        ? "positive"
        : "negative";

  const changeVariant =
    marketSource !== "live" || coin.change24h === null
      ? "neutral"
      : coin.change24h >= 0
        ? "success"
        : "danger";

  return (
    <Card
      hover
      gradientBorder
      className="flex min-h-[248px] flex-col"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <CoinLogo src={coin.logoUrl} alt={coin.name} size="lg" />

          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-text">
              {coin.name}
            </p>
            <p className="text-xs uppercase tracking-wide text-secondary">
              {coin.symbol}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onRemove(coin.id)}
          className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-border text-secondary transition-colors hover:border-danger/30 hover:bg-danger/10 hover:text-danger"
          aria-label={`Remove ${coin.name} from watchlist`}
          title="Remove from watchlist"
        >
          <X size={15} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>

      <div className="mt-4">
        <p className="text-2xl font-semibold tracking-tight text-text tabular-nums">
          {coin.price === null ? "—" : formatPrice(coin.price)}
        </p>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          {coin.change24h === null ? (
            <span className="text-xs text-secondary">
              24h change unavailable
            </span>
          ) : (
            <Badge variant={changeVariant} size="sm">
              {formatPercent(coin.change24h)}
            </Badge>
          )}

          <span className="text-xs text-secondary">
            MCap {formatCompactCurrency(coin.marketCap)}
          </span>
        </div>
      </div>

      <div className="mt-auto border-t border-border/70 pt-3 mt-4">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
            7-day trend
          </span>
          {!hasSparkline && (
            <span className="text-[10px] text-muted">
              Not available
            </span>
          )}
        </div>

        {hasSparkline && coin.sparkline ? (
          <Sparkline
            values={coin.sparkline}
            symbol={coin.symbol}
            tone={trendTone}
          />
        ) : (
          <div className="flex h-[68px] items-center justify-center text-xs text-muted">
            Price history unavailable
          </div>
        )}
      </div>
    </Card>
  );
}
