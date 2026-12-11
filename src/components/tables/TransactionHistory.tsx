"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Pencil, ReceiptText, Trash2 } from "lucide-react";
import Badge from "@/components/ui/Badge";
import SearchInput from "@/components/ui/SearchInput";
import EmptyState from "@/components/ui/EmptyState";
import {
  formatPrice,
  formatQuantity,
  formatDateTime,
} from "@/utils/format";
import type { Transaction } from "@/db/schema";

interface TransactionHistoryProps {
  transactions: Transaction[];
  page: number;
  totalPages: number;
  totalCount: number;
  onEdit?: (transaction: Transaction) => void;
  onDelete?: (transaction: Transaction) => void;
}

type TypeFilter = "all" | Transaction["type"];

const TYPE_FILTERS: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "buy", label: "Buys" },
  { value: "sell", label: "Sells" },
  { value: "adjustment", label: "Adjustments" },
];

const TRANSACTION_LABELS: Record<Transaction["type"], string> = {
  buy: "Buy",
  sell: "Sell",
  adjustment: "Adjustment",
};

const TRANSACTION_VARIANTS: Record<Transaction["type"], "success" | "danger" | "neutral"> = {
  buy: "success",
  sell: "danger",
  adjustment: "neutral",
};

export default function TransactionHistory({
  transactions,
  page,
  totalPages,
  totalCount,
  onEdit,
  onDelete,
}: TransactionHistoryProps) {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return transactions.filter((transaction) => {
      const matchesType = typeFilter === "all" || transaction.type === typeFilter;
      const matchesSearch =
        !query ||
        transaction.symbol.toLowerCase().includes(query) ||
        transaction.coinId.toLowerCase().includes(query) ||
        (transaction.notes?.toLowerCase().includes(query) ?? false);
      return matchesType && matchesSearch;
    });
  }, [transactions, typeFilter, search]);

  if (transactions.length === 0) {
    return (
      <EmptyState
        icon={<ReceiptText size={21} strokeWidth={1.8} aria-hidden="true" />}
        title="No transactions yet"
        description="Record your first buy or sell to start building your ledger."
      />
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {TYPE_FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              onClick={() => setTypeFilter(filter.value)}
              aria-pressed={typeFilter === filter.value}
              className={`shrink-0 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                typeFilter === filter.value
                  ? "border-primary/30 bg-primary/10 text-primary"
                  : "border-border bg-surface-muted text-secondary hover:text-text"
              }`}
            >
              {filter.label}
            </button>
          ))}
          <span className="ml-2 whitespace-nowrap text-[11px] text-muted">
            {filtered.length} of {transactions.length} on this page
          </span>
        </div>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search this page by coin or note…"
          className="w-full sm:w-64"
        />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[780px]">
          <thead>
            <tr className="border-b border-border">
              {["Type", "Coin"].map((label) => (
                <th key={label} className="py-3 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                  {label}
                </th>
              ))}
              {["Quantity", "Price / basis", "Value / basis", "Date"].map((label) => (
                <th key={label} className="py-3 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                  {label}
                </th>
              ))}
              {(onEdit || onDelete) && (
                <th className="py-3 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                  <span className="sr-only">Actions</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={onEdit || onDelete ? 7 : 6} className="py-12 text-center text-sm text-secondary">
                  No transactions match your filters.
                </td>
              </tr>
            )}
            {filtered.map((transaction) => (
              <tr key={transaction.id} className="border-b border-border/70 transition-colors last:border-0 hover:bg-surface-muted/60">
                <td className="py-4">
                  <Badge variant={TRANSACTION_VARIANTS[transaction.type]}>
                    {TRANSACTION_LABELS[transaction.type]}
                  </Badge>
                </td>
                <td className="py-4">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-surface-muted text-[10px] font-semibold text-secondary">
                      {transaction.symbol.slice(0, 2)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-text">{transaction.symbol}</p>
                      <p className="truncate text-xs text-secondary">{transaction.coinId}</p>
                      {transaction.notes && (
                        <p className="max-w-48 truncate text-[11px] text-muted" title={transaction.notes}>
                          {transaction.notes}
                        </p>
                      )}
                    </div>
                  </div>
                </td>
                <td className="py-4 text-right text-sm text-text tabular-nums">
                  {formatQuantity(Number(transaction.quantity))}
                </td>
                <td className="py-4 text-right text-sm text-text tabular-nums">
                  {formatPrice(Number(transaction.pricePerUnit))}
                </td>
                <td className="py-4 text-right text-sm font-semibold text-text tabular-nums">
                  {formatPrice(Number(transaction.totalValue))}
                </td>
                <td className="whitespace-nowrap py-4 text-right text-xs text-secondary">
                  {formatDateTime(transaction.executedAt)}
                </td>
                {(onEdit || onDelete) && (
                  <td className="py-4">
                    <div className="flex items-center justify-end gap-1">
                      {onEdit && transaction.type !== "adjustment" && (
                        <button
                          type="button"
                          onClick={() => onEdit(transaction)}
                          className="rounded-lg p-2 text-secondary transition-colors hover:bg-primary/10 hover:text-primary"
                          aria-label={`Edit ${TRANSACTION_LABELS[transaction.type]} of ${transaction.symbol}`}
                          title="Edit transaction"
                        >
                          <Pencil size={14} />
                        </button>
                      )}
                      {onDelete && (
                        <button
                          type="button"
                          onClick={() => onDelete(transaction)}
                          className="rounded-lg p-2 text-secondary transition-colors hover:bg-danger/10 hover:text-danger"
                          aria-label={`Delete ${TRANSACTION_LABELS[transaction.type]} of ${transaction.symbol}`}
                          title="Delete transaction"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-secondary">
          Page {page} of {totalPages} · {totalCount} transactions total.
          Search and type filters apply to the current page.
        </p>
        {totalPages > 1 && (
          <nav aria-label="Transaction history pages" className="flex items-center justify-end gap-2">
            {page > 1 ? (
              <Link href={`/portfolio?transactionsPage=${page - 1}`} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-secondary transition-colors hover:bg-surface-muted hover:text-text">
                Previous
              </Link>
            ) : (
              <span className="rounded-lg border border-border px-3 py-2 text-xs text-muted">Previous</span>
            )}
            {page < totalPages ? (
              <Link href={`/portfolio?transactionsPage=${page + 1}`} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-secondary transition-colors hover:bg-surface-muted hover:text-text">
                Next
              </Link>
            ) : (
              <span className="rounded-lg border border-border px-3 py-2 text-xs text-muted">Next</span>
            )}
          </nav>
        )}
      </div>
    </div>
  );
}
