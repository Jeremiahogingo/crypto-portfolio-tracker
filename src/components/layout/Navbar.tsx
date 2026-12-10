"use client";

import { Bell, Menu, Search } from "lucide-react";
import Link from "next/link";
import ThemeToggle from "@/components/ui/ThemeToggle";
import Skeleton from "@/components/ui/Skeleton";
import { useMarkets } from "@/hooks/useMarkets";
import { formatPercent } from "@/utils/format";
import type { ShellUser } from "./DashboardShell";

interface NavbarProps {
  user: ShellUser;
  unreadCount: number;
  onMenuToggle: () => void;
}

const TICKER_IDS = ["bitcoin", "ethereum"];

export default function Navbar({ user, unreadCount, onMenuToggle }: NavbarProps) {
  const { coins, meta, isLoading } = useMarkets({
    ids: TICKER_IDS,
    per_page: TICKER_IDS.length,
  });

  const isLive = meta?.source === "live";
  const isCached = meta?.source === "cached";
  const isFallback = meta?.source === "fallback";
  const isIndicative = isCached || isFallback;
  const feedLabel = isLive
    ? "Live market feed"
    : isCached
      ? "Cached quotes"
      : isFallback
        ? "Sample data"
        : "Checking feed";

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur-xl">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-4">
          <button
            type="button"
            onClick={onMenuToggle}
            className="rounded-lg p-2 text-secondary transition-colors hover:bg-surface-muted hover:text-text lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu size={20} />
          </button>
          <Link
            href="/markets"
            className="hidden items-center gap-2 rounded-lg border border-border bg-surface-muted px-3 py-2 text-xs font-medium text-secondary transition-colors hover:border-primary/40 hover:text-text sm:inline-flex"
          >
            <Search size={14} />
            Explore markets
          </Link>
          <div className="hidden items-center gap-2 md:flex">
            {isLoading && [0, 1].map((index) => (
              <Skeleton key={index} className="h-8 w-24 rounded-lg" />
            ))}
            {!isLoading && coins.map((coin) => (
              <div
                key={coin.id}
                title={
                  isLive
                    ? "Verified live market movement"
                    : isCached
                      ? "Previously fetched market data; it may be stale"
                      : isFallback
                        ? "Indicative sample data; not a current market quote"
                        : "Market data source unavailable"
                }
                className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-1.5"
              >
                <span className="text-[11px] font-semibold tracking-wide text-secondary">{coin.symbol}</span>
                <span className={`text-xs font-semibold tabular-nums ${
                  coin.change24h === null || !isLive
                    ? "text-secondary"
                    : coin.change24h >= 0
                      ? "text-success"
                      : "text-danger"
                }`}>
                  {coin.change24h === null
                    ? "—"
                    : `${isIndicative ? "≈ " : ""}${formatPercent(coin.change24h)}`}
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <span
            className="hidden items-center gap-2 text-[11px] text-secondary xl:inline-flex"
            title="Market quote provenance"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${
              isLive ? "bg-success" : isFallback ? "bg-warning" : "bg-muted"
            }`} />
            {feedLabel}
          </span>
          <ThemeToggle />
          <Link
            href="/notifications"
            className="relative rounded-lg p-2 text-secondary transition-colors hover:bg-surface-muted hover:text-text"
            aria-label={`Notifications, ${unreadCount} unread`}
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[9px] font-semibold text-white">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </Link>
          <div
            className="flex h-8 w-8 items-center justify-center rounded-full border border-primary/25 bg-primary/12 text-[11px] font-semibold text-primary"
            title={user.displayName}
            aria-label={user.displayName}
          >
            {user.initials}
          </div>
        </div>
      </div>
    </header>
  );
}
