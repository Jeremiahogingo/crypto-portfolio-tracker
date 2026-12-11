// Portfolio client orchestrator. Ledger and valuation semantics are preserved.

"use client";

import { useState } from "react";
import { Activity, Landmark, Plus, ReceiptText, TrendingUp, Wallet } from "lucide-react";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import PageHeader from "@/components/ui/PageHeader";
import HoldingsTable from "@/components/tables/HoldingsTable";
import TransactionHistory from "@/components/tables/TransactionHistory";
import AddHoldingModal from "./AddHoldingModal";
import AddTransactionModal from "./AddTransactionModal";
import EditTransactionModal from "./EditTransactionModal";
import EditHoldingModal from "./EditHoldingModal";
import DeleteHoldingModal from "./DeleteHoldingModal";
import DeleteTransactionModal from "./DeleteTransactionModal";
import { useHoldingsWithPrices } from "@/hooks/useHoldingsWithPrices";
import {
  formatPrice,
  formatSignedCurrency,
  formatPercent,
} from "@/utils/format";
import type { Holding, Transaction } from "@/db/schema";
import type { HoldingWithPrice } from "@/types/portfolio";

interface PortfolioViewProps {
  initialHoldings: Holding[];
  initialTransactions: Transaction[];
  transactionPage: {
    page: number;
    totalPages: number;
    totalItems: number;
  };
  portfolioName: string;
}

export default function PortfolioView({
  initialHoldings,
  initialTransactions,
  transactionPage,
  portfolioName,
}: PortfolioViewProps) {
  const { holdings, summary, isLoadingPrices } =
    useHoldingsWithPrices(initialHoldings);

  const [addHoldingOpen, setAddHoldingOpen] = useState(false);
  const [addTransactionOpen, setAddTransactionOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<HoldingWithPrice | null>(null);
  const [editTransactionTarget, setEditTransactionTarget] = useState<Transaction | null>(null);
  const [deleteHoldingTarget, setDeleteHoldingTarget] = useState<HoldingWithPrice | null>(null);
  const [deleteTransactionTarget, setDeleteTransactionTarget] = useState<Transaction | null>(null);

  const hasHoldings = summary.assetCount > 0;
  const hasCompleteValuation = summary.totalValue !== null;

  const displayedPortfolioValue =
    summary.totalValue !== null
      ? formatPrice(summary.totalValue)
      : summary.knownValue > 0
        ? formatPrice(summary.knownValue)
        : !hasHoldings
          ? "$0.00"
          : isLoadingPrices
            ? "Loading…"
            : "Unavailable";

  const portfolioValueLabel =
    !hasHoldings || hasCompleteValuation
      ? "Total value"
      : summary.knownValue > 0
        ? "Verified value (partial)"
        : "Total value";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Manage"
        title="Portfolio"
        description={`${portfolioName} · Review your positions, update holdings and manage your transaction ledger.`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setAddHoldingOpen(true)}>
              <Plus size={15} /> Add holding
            </Button>
            <Button variant="primary" onClick={() => setAddTransactionOpen(true)}>
              <ReceiptText size={15} /> Record transaction
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card hover gradientBorder>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-secondary">{portfolioValueLabel}</p>
              <p className="mt-2 break-words text-2xl font-semibold tracking-tight text-text tabular-nums">{displayedPortfolioValue}</p>
              {summary.assetCount > 0 && (
                <p className="mt-1 text-xs text-secondary">
                  {summary.assetCount} {summary.assetCount === 1 ? "asset" : "assets"}
                </p>
              )}
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary">
              <Wallet size={18} strokeWidth={1.8} aria-hidden="true" />
            </span>
          </div>
          {!summary.hasCompleteValuation && hasHoldings && (
            <p className="mt-2 text-xs leading-5 text-secondary">
              {summary.pricedCount} of {summary.totalHoldings} holdings have verified live prices.
              {summary.cachedCount > 0 && ` ${summary.cachedCount} have cached quotes that may be stale.`}
              {summary.fallbackCount > 0 && ` ${summary.fallbackCount} have sample prices.`}
              {summary.unavailableCount > 0 && ` ${summary.unavailableCount} prices are unavailable.`}
            </p>
          )}
        </Card>

        <Card hover>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-secondary">Total cost</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-text tabular-nums">{formatPrice(summary.totalCost)}</p>
              <p className="mt-1 text-xs text-secondary">Remaining recorded cost basis</p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary">
              <Landmark size={18} strokeWidth={1.8} aria-hidden="true" />
            </span>
          </div>
        </Card>

        <Card hover>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-secondary">Unrealised P&amp;L</p>
              <p className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${
                summary.totalPnl === null ? "text-text" : summary.totalPnl >= 0 ? "text-success" : "text-danger"
              }`}>
                {summary.totalPnl === null ? "Unavailable" : formatSignedCurrency(summary.totalPnl)}
              </p>
              {summary.totalPnlPercent !== null && (
                <Badge variant={summary.totalPnl! >= 0 ? "success" : "danger"} className="mt-2">
                  {formatPercent(summary.totalPnlPercent)}
                </Badge>
              )}
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary">
              <TrendingUp size={18} strokeWidth={1.8} aria-hidden="true" />
            </span>
          </div>
          {summary.totalPnl === null && hasHoldings && (
            <p className="mt-2 text-xs leading-5 text-secondary">
              A complete live valuation is required to calculate total P&amp;L.
            </p>
          )}
        </Card>

        <Card hover>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-secondary">24h change</p>
              <p className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${
                summary.change24hValue === null ? "text-text" : summary.change24hValue >= 0 ? "text-success" : "text-danger"
              }`}>
                {summary.change24hValue === null ? "Unavailable" : formatSignedCurrency(summary.change24hValue)}
              </p>
              {summary.change24hPercent !== null && (
                <Badge variant={summary.change24hValue !== null && summary.change24hValue >= 0 ? "success" : "danger"} className="mt-2">
                  {formatPercent(summary.change24hPercent)}
                </Badge>
              )}
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary">
              <Activity size={18} strokeWidth={1.8} aria-hidden="true" />
            </span>
          </div>
        </Card>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-text">Holdings</h2>
            <p className="mt-1 text-xs text-secondary">Your current positions and verified market valuation.</p>
          </div>
          {isLoadingPrices && holdings.length > 0 && (
            <span role="status" className="text-xs text-secondary">Updating prices…</span>
          )}
        </div>
        <HoldingsTable
          holdings={holdings}
          isLoadingPrices={isLoadingPrices}
          onAdd={() => setAddHoldingOpen(true)}
          onEdit={setEditTarget}
          onDelete={setDeleteHoldingTarget}
        />
      </Card>

      <Card>
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-text">Transaction history</h2>
          <p className="mt-1 text-xs text-secondary">Search, review and correct recorded ledger events.</p>
        </div>
        <TransactionHistory
          transactions={initialTransactions}
          page={transactionPage.page}
          totalPages={transactionPage.totalPages}
          totalCount={transactionPage.totalItems}
          onEdit={setEditTransactionTarget}
          onDelete={setDeleteTransactionTarget}
        />
      </Card>

      <AddHoldingModal isOpen={addHoldingOpen} onClose={() => setAddHoldingOpen(false)} />
      <AddTransactionModal isOpen={addTransactionOpen} holdings={holdings} onClose={() => setAddTransactionOpen(false)} />
      <EditHoldingModal isOpen={Boolean(editTarget)} holding={editTarget} onClose={() => setEditTarget(null)} />
      <DeleteHoldingModal isOpen={Boolean(deleteHoldingTarget)} holding={deleteHoldingTarget} onClose={() => setDeleteHoldingTarget(null)} />
      <EditTransactionModal
        key={editTransactionTarget?.id ?? "no-edit-target"}
        isOpen={Boolean(editTransactionTarget)}
        transaction={editTransactionTarget}
        onClose={() => setEditTransactionTarget(null)}
      />
      <DeleteTransactionModal
        isOpen={Boolean(deleteTransactionTarget)}
        transaction={deleteTransactionTarget}
        onClose={() => setDeleteTransactionTarget(null)}
      />
    </div>
  );
}
