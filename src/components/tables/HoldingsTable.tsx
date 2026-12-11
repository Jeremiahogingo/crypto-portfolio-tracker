// Live quotes can contribute to verified P&L. Cached and bundled sample
// prices are explicitly indicative. Missing prices remain unavailable.

"use client";

import { Layers3, Pencil, Trash2 } from "lucide-react";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import {
  formatPrice,
  formatQuantity,
  formatSignedCurrency,
  formatPercent,
} from "@/utils/format";
import type { HoldingWithPrice } from "@/types/portfolio";

interface HoldingsTableProps {
  holdings: HoldingWithPrice[];
  isLoadingPrices?: boolean;
  onEdit?: (holding: HoldingWithPrice) => void;
  onDelete?: (holding: HoldingWithPrice) => void;
  onAdd?: () => void;
  readOnly?: boolean;
}

function unavailableLabel(isLoading: boolean): string {
  return isLoading ? "Loading…" : "Unavailable";
}

export default function HoldingsTable({
  holdings,
  isLoadingPrices = false,
  onEdit,
  onDelete,
  onAdd,
  readOnly = false,
}: HoldingsTableProps) {
  if (holdings.length === 0) {
    return (
      <EmptyState
        icon={<Layers3 size={21} strokeWidth={1.8} aria-hidden="true" />}
        title="No holdings yet"
        description="Add your first coin to start tracking your portfolio."
        actionLabel={onAdd ? "Add holding" : undefined}
        onAction={onAdd}
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px]">
        <thead>
          <tr className="border-b border-border">
            <th className="py-3 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Coin</th>
            <th className="py-3 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Price</th>
            <th className="py-3 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Quantity</th>
            <th className="py-3 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Value</th>
            <th className="py-3 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">24H</th>
            <th className="py-3 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">P&amp;L</th>
            {!readOnly && (
              <th className="py-3 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Actions</th>
            )}
          </tr>
        </thead>
        <tbody>
          {holdings.map((holding) => {
            const isCached = holding.priceStatus === "cached";
            const isFallback = holding.priceStatus === "fallback";
            const isIndicative = isCached || isFallback;
            const hasLivePrice = holding.priceStatus === "live";

            const priceDisplay =
              holding.currentPrice === null
                ? unavailableLabel(isLoadingPrices)
                : isIndicative
                  ? `≈ ${formatPrice(holding.currentPrice)}`
                  : formatPrice(holding.currentPrice);

            const valueDisplay =
              holding.currentValue === null
                ? unavailableLabel(isLoadingPrices)
                : isIndicative
                  ? `≈ ${formatPrice(holding.currentValue)}`
                  : formatPrice(holding.currentValue);

            const pnlIsAvailable = hasLivePrice && holding.pnl !== null;

            return (
              <tr key={holding.id} className="border-b border-border/70 transition-colors last:border-0 hover:bg-surface-muted/60">
                <td className="py-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface-muted text-xs font-semibold text-secondary">
                      {holding.symbol.slice(0, 2)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-text">{holding.symbol}</p>
                      <p className="truncate text-xs text-secondary">{holding.coinId}</p>
                      {isCached && (
                        <p className="mt-0.5 text-[11px] text-secondary" title="A previous successful provider quote. It may be stale and is excluded from verified totals.">
                          Cached quote · may be stale
                        </p>
                      )}
                      {isFallback && (
                        <p className="mt-0.5 text-[11px] text-warning" title="Bundled sample data, not a current provider quote.">
                          Sample price · not live
                        </p>
                      )}
                      {holding.priceStatus === "unavailable" && (
                        <p className="mt-0.5 text-[11px] text-secondary">Price unavailable</p>
                      )}
                    </div>
                  </div>
                </td>
                <td className="py-4 text-right text-sm text-text tabular-nums">{priceDisplay}</td>
                <td className="py-4 text-right text-sm text-text tabular-nums">{formatQuantity(holding.quantity)}</td>
                <td className="py-4 text-right text-sm font-semibold text-text tabular-nums">{valueDisplay}</td>
                <td className="py-4 text-right">
                  {hasLivePrice && holding.change24h !== null ? (
                    <Badge variant={holding.change24h >= 0 ? "success" : "danger"}>
                      {formatPercent(holding.change24h)}
                    </Badge>
                  ) : <span className="text-sm text-secondary">—</span>}
                </td>
                <td className="py-4 text-right">
                  <div className="flex flex-col items-end">
                    {pnlIsAvailable ? (
                      <>
                        <span className={`text-sm font-medium tabular-nums ${holding.pnl! >= 0 ? "text-success" : "text-danger"}`}>
                          {formatSignedCurrency(holding.pnl!)}
                        </span>
                        <span className="text-xs text-secondary">
                          {holding.pnlPercent === null ? "—" : formatPercent(holding.pnlPercent)}
                        </span>
                      </>
                    ) : (
                      <span className="text-sm text-secondary" title="Unrealised P&L requires a verified live market quote.">—</span>
                    )}
                  </div>
                </td>
                {!readOnly && (
                  <td className="py-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="ghost" size="sm" onClick={() => onEdit?.(holding)} aria-label={`Edit ${holding.symbol}`} title={`Edit ${holding.symbol}`}>
                        <Pencil size={14} />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => onDelete?.(holding)} aria-label={`Delete ${holding.symbol}`} title={`Delete ${holding.symbol}`}>
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
