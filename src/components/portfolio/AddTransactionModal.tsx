"use client";

import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";

import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import CoinLogo from "@/components/ui/CoinLogo";
import CoinSearchSelect from "@/components/ui/CoinSearchSelect";
import DataSourceBadge from "@/components/ui/DataSourceBadge";
import {
  addTransaction,
  type TransactionActionResult,
} from "@/lib/actions/transactions";
import { useMarkets } from "@/hooks/useMarkets";
import { formatPrice, formatQuantity } from "@/utils/format";
import type { HoldingWithPrice } from "@/types/portfolio";
import type { CoinSearchCoin } from "@/types/market";

function normalizeLocalExecutionDate(event: FormEvent<HTMLFormElement>): void {
  const form = event.currentTarget;
  const localInput = form.elements.namedItem("executedAtLocal");
  const utcInput = form.elements.namedItem("executedAt");

  if (
    !(localInput instanceof HTMLInputElement) ||
    !(utcInput instanceof HTMLInputElement) ||
    !localInput.value
  ) {
    return;
  }

  // datetime-local carries no timezone. Convert it in the browser so the
  // server receives an unambiguous UTC instant.
  const instant = new Date(localInput.value);

  if (!Number.isFinite(instant.getTime())) {
    event.preventDefault();
    return;
  }

  utcInput.value = instant.toISOString();
}

interface AddTransactionModalProps {
  isOpen: boolean;
  holdings: HoldingWithPrice[];
  onClose: () => void;
}

export default function AddTransactionModal({
  isOpen,
  holdings,
  onClose,
}: AddTransactionModalProps) {
  const [type, setType] = useState<"buy" | "sell">("buy");
  const [selectedCoin, setSelectedCoin] = useState<CoinSearchCoin | null>(null);
  const [price, setPrice] = useState("");
  const [priceEdited, setPriceEdited] = useState(false);
  const prefilledCoinId = useRef<string | null>(null);

  const {
    coins: quoteCoins,
    meta: quoteMeta,
    isLoading: isLoadingQuote,
    isFetching: isFetchingQuote,
  } = useMarkets(
    {
      ids: selectedCoin ? [selectedCoin.id] : undefined,
      per_page: 1,
    },
    {
      enabled: isOpen && Boolean(selectedCoin),
      refetchInterval: isOpen ? 60_000 : false,
      keepPreviousData: false,
    },
  );

  const selectedMarketCoin = selectedCoin
    ? quoteCoins.find((coin) => coin.id === selectedCoin.id)
    : undefined;

  const existingHolding = holdings.find(
    (holding) => holding.coinId === selectedCoin?.id,
  );

  const livePrice =
    quoteMeta?.source === "live" &&
    selectedMarketCoin?.price !== null &&
    selectedMarketCoin?.price !== undefined &&
    selectedMarketCoin.price > 0
      ? selectedMarketCoin.price
      : null;

  useEffect(() => {
    if (
      livePrice !== null &&
      selectedCoin &&
      !priceEdited &&
      prefilledCoinId.current !== selectedCoin.id
    ) {
      setPrice(livePrice.toString());
      prefilledCoinId.current = selectedCoin.id;
    }
  }, [livePrice, selectedCoin, priceEdited]);

  const resetForm = () => {
    setType("buy");
    setSelectedCoin(null);
    setPrice("");
    setPriceEdited(false);
    prefilledCoinId.current = null;
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSelectCoin = (coin: CoinSearchCoin | null) => {
    setSelectedCoin(coin);
    setPrice("");
    setPriceEdited(false);
    prefilledCoinId.current = null;
  };

  const handleTypeChange = (nextType: "buy" | "sell") => {
    setType(nextType);
    if (
      nextType === "sell" &&
      selectedCoin &&
      !holdings.some((holding) => holding.coinId === selectedCoin.id)
    ) {
      handleSelectCoin(null);
    }
  };

  const [state, formAction, isPending] = useActionState<
    TransactionActionResult | null,
    FormData
  >(async (_previous, formData) => {
    const result = await addTransaction(formData);
    if ("success" in result) handleClose();
    return result;
  }, null);

  const priceDescription = (() => {
    if (!selectedCoin) return null;
    if (isLoadingQuote) return "Loading selected asset quote...";
    if (!selectedMarketCoin || selectedMarketCoin.price === null) {
      return "Market price unavailable — enter the execution price manually.";
    }
    if (quoteMeta?.source === "live") {
      return `Live market quote: ${formatPrice(selectedMarketCoin.price)}`;
    }
    if (quoteMeta?.source === "cached") {
      return `Cached quote: ${formatPrice(selectedMarketCoin.price)} (may be stale)`;
    }
    return `Sample estimate: ${formatPrice(selectedMarketCoin.price)} (not live)`;
  })();

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Record transaction">
      <form
        action={formAction}
        onSubmit={normalizeLocalExecutionDate}
        className="space-y-4"
      >
        <input type="hidden" name="coinId" value={selectedCoin?.id ?? ""} />
        <input type="hidden" name="symbol" value={selectedCoin?.symbol ?? ""} />
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="executedAt" defaultValue="" />

        <div>
          <p className="mb-2 block text-xs font-medium text-secondary">Type</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleTypeChange("buy")}
              aria-pressed={type === "buy"}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                type === "buy"
                  ? "border border-success/30 bg-success/20 text-success"
                  : "border border-border bg-surface text-secondary"
              }`}
            >
              Buy
            </button>
            <button
              type="button"
              onClick={() => handleTypeChange("sell")}
              aria-pressed={type === "sell"}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                type === "sell"
                  ? "border border-danger/30 bg-danger/20 text-danger"
                  : "border border-border bg-surface text-secondary"
              }`}
            >
              Sell
            </button>
          </div>
        </div>

        <CoinSearchSelect
          selectedCoin={selectedCoin}
          onSelect={handleSelectCoin}
          allowedCoinIds={type === "sell" ? holdings.map((holding) => holding.coinId) : undefined}
          disabled={isPending}
          label={type === "sell" ? "Select an asset you hold" : "Search the coin catalogue"}
          placeholder={type === "sell" ? "Search your held assets..." : "Search any coin by name, symbol or ID..."}
        />

        {selectedCoin && (
          <div className="flex items-center gap-3 rounded-lg border border-border bg-surface-muted p-3">
            <CoinLogo src={selectedCoin.logoUrl} alt={selectedCoin.name} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-text">{selectedCoin.name}</p>
              <p className="text-xs text-secondary">
                {type === "sell" && existingHolding
                  ? `You hold ${formatQuantity(existingHolding.quantity)} ${existingHolding.symbol}. ${priceDescription}`
                  : priceDescription}
              </p>
            </div>
            {quoteMeta && (
              <DataSourceBadge source={quoteMeta.source} fetchedAt={quoteMeta.fetchedAt} />
            )}
            {isFetchingQuote && !isLoadingQuote && (
              <span className="text-xs text-secondary">Refreshing</span>
            )}
          </div>
        )}

        {type === "sell" && selectedCoin && !existingHolding && (
          <p role="alert" className="text-xs text-warning">
            A sell transaction requires an existing holding for this asset.
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="transaction-quantity" className="mb-2 block text-xs font-medium text-secondary">
              Quantity
            </label>
            <input
              id="transaction-quantity"
              type="number"
              name="quantity"
              step="any"
              min="0"
              required
              placeholder="0.5"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder-secondary focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="transaction-price" className="mb-2 block text-xs font-medium text-secondary">
              Price per unit (USD)
            </label>
            <input
              id="transaction-price"
              type="number"
              name="pricePerUnit"
              step="any"
              min="0"
              required
              value={price}
              onChange={(event) => {
                setPrice(event.target.value);
                setPriceEdited(true);
              }}
              placeholder="Enter execution price"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder-secondary focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <p className="text-xs text-secondary">
          Record the actual execution price for the trade. Only a live quote is prefilled;
          cached and sample prices are never used as an execution-price suggestion.
        </p>

        <div>
          <label htmlFor="transaction-date" className="mb-2 block text-xs font-medium text-secondary">
            When
          </label>
          <input
            id="transaction-date"
            type="datetime-local"
            name="executedAtLocal"
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
          />
          <p className="mt-1 text-xs text-secondary">
            Leave blank to use the current time. Enter a date to backfill a historical trade.
          </p>
        </div>

        <div>
          <label htmlFor="transaction-notes" className="mb-2 block text-xs font-medium text-secondary">
            Notes (optional)
          </label>
          <input
            id="transaction-notes"
            type="text"
            name="notes"
            maxLength={500}
            placeholder="e.g. DCA buy"
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder-secondary focus:border-primary focus:outline-none"
          />
        </div>

        {state && "error" in state && (
          <div role="alert" className="rounded-lg border border-danger/20 bg-danger/10 px-3 py-2 text-xs text-danger">
            {state.error}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
          <Button type="button" variant="secondary" onClick={handleClose} disabled={isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={isPending || !selectedCoin || (type === "sell" && !existingHolding)}
          >
            {isPending
              ? "Recording…"
              : type === "buy"
                ? "Record buy"
                : "Record sell"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
