"use client";

import { useActionState, useState } from "react";

import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import CoinLogo from "@/components/ui/CoinLogo";
import CoinSearchSelect from "@/components/ui/CoinSearchSelect";
import DataSourceBadge from "@/components/ui/DataSourceBadge";
import {
  createAlert,
  type AlertActionResult,
} from "@/lib/actions/alerts";
import { useMarkets } from "@/hooks/useMarkets";
import { formatPrice } from "@/utils/format";
import type { CoinSearchCoin } from "@/types/market";

interface CreateAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function CreateAlertModal({
  isOpen,
  onClose,
}: CreateAlertModalProps) {
  const [selectedCoin, setSelectedCoin] = useState<CoinSearchCoin | null>(null);
  const [condition, setCondition] = useState<"above" | "below">("above");
  const [targetPriceOverride, setTargetPriceOverride] = useState<string | null>(null);

  // Search metadata does not include a trustworthy current price.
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

  const selectedLivePrice =
    quoteMeta?.source === "live" &&
    selectedMarketCoin?.price !== null &&
    selectedMarketCoin?.price !== undefined &&
    selectedMarketCoin.price > 0
      ? selectedMarketCoin.price
      : null;

  const suggestedTargetPrice =
    selectedLivePrice === null
      ? ""
      : (
          selectedLivePrice *
          (condition === "above" ? 1.2 : 0.8)
        ).toFixed(2);

  const targetPrice = targetPriceOverride ?? suggestedTargetPrice;

  const resetForm = () => {
    setSelectedCoin(null);
    setCondition("above");
    setTargetPriceOverride(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSelectCoin = (coin: CoinSearchCoin | null) => {
    setSelectedCoin(coin);
    setTargetPriceOverride(null);
  };

  const handleConditionChange = (nextCondition: "above" | "below") => {
    setCondition(nextCondition);
    setTargetPriceOverride(null);
  };

  const [state, formAction, isPending] = useActionState<
    AlertActionResult | null,
    FormData
  >(async (_previous, formData) => {
    const result = await createAlert(formData);
    if ("success" in result) {
      resetForm();
      onClose();
    }
    return result;
  }, null);

  const priceDescription = (() => {
    if (!selectedCoin) return null;
    if (isLoadingQuote) return "Loading selected asset quote...";
    if (!selectedMarketCoin || selectedMarketCoin.price === null) {
      return "Current market price unavailable.";
    }
    if (quoteMeta?.source === "live") {
      return `Current live price: ${formatPrice(selectedMarketCoin.price)}`;
    }
    if (quoteMeta?.source === "cached") {
      return `Cached quote: ${formatPrice(selectedMarketCoin.price)} (may be stale)`;
    }
    return `Sample estimate: ${formatPrice(selectedMarketCoin.price)} (not live)`;
  })();

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Create alert">
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="coinId" value={selectedCoin?.id ?? ""} />
        <input type="hidden" name="symbol" value={selectedCoin?.symbol ?? ""} />
        <input type="hidden" name="condition" value={condition} />

        <CoinSearchSelect
          selectedCoin={selectedCoin}
          onSelect={handleSelectCoin}
          disabled={isPending}
        />

        {selectedCoin && (
          <div className="flex items-center gap-3 rounded-lg border border-border bg-surface-muted p-3">
            <CoinLogo src={selectedCoin.logoUrl} alt={selectedCoin.name} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-text">
                {selectedCoin.name}
              </p>
              <p className="text-xs text-secondary">{priceDescription}</p>
            </div>
            {quoteMeta && (
              <DataSourceBadge
                source={quoteMeta.source}
                fetchedAt={quoteMeta.fetchedAt}
              />
            )}
            {isFetchingQuote && !isLoadingQuote && (
              <span className="text-xs text-secondary">Refreshing</span>
            )}
          </div>
        )}

        {selectedCoin && selectedLivePrice === null && (
          <p className="rounded-lg border border-warning/20 bg-warning/10 px-3 py-2 text-xs text-warning">
            A verified live quote is not available. Enter a target manually;
            cached and sample data are not used to suggest an alert price.
          </p>
        )}

        <div>
          <p className="mb-2 block text-xs font-medium text-secondary">Condition</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleConditionChange("above")}
              aria-pressed={condition === "above"}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                condition === "above"
                  ? "bg-primary text-white"
                  : "border border-border bg-surface text-secondary"
              }`}
            >
              Price above
            </button>
            <button
              type="button"
              onClick={() => handleConditionChange("below")}
              aria-pressed={condition === "below"}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                condition === "below"
                  ? "bg-primary text-white"
                  : "border border-border bg-surface text-secondary"
              }`}
            >
              Price below
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="alert-target-price" className="mb-2 block text-xs font-medium text-secondary">
            Target price (USD)
          </label>
          <input
            id="alert-target-price"
            type="number"
            name="targetPrice"
            step="any"
            min="0"
            required
            value={targetPrice}
            onChange={(event) => setTargetPriceOverride(event.target.value)}
            placeholder="Enter target"
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder-secondary focus:border-primary focus:outline-none"
          />
          <p className="mt-1 text-xs text-secondary">
            An in-app notification and email are queued when a verified live quote crosses this target.
          </p>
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
          <Button type="submit" variant="primary" disabled={isPending || !selectedCoin}>
            {isPending ? "Creating…" : "Create alert"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
