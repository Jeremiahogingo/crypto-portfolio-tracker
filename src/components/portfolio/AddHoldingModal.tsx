"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import CoinLogo from "@/components/ui/CoinLogo";
import CoinSearchSelect from "@/components/ui/CoinSearchSelect";
import DataSourceBadge from "@/components/ui/DataSourceBadge";
import {
  addHolding,
  type HoldingsActionResult,
} from "@/lib/actions/holdings";
import { useMarkets } from "@/hooks/useMarkets";
import { formatPrice } from "@/utils/format";
import type { CoinSearchCoin } from "@/types/market";

interface AddHoldingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function AddHoldingModal({
  isOpen,
  onClose,
}: AddHoldingModalProps) {
  const [selectedCoin, setSelectedCoin] = useState<CoinSearchCoin | null>(null);
  const [costBasis, setCostBasis] = useState("");
  const [costBasisEdited, setCostBasisEdited] = useState(false);
  const prefilledCoinId = useRef<string | null>(null);

  // A catalogue search result is not a quote. Fetch only the selected asset.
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
      !costBasisEdited &&
      prefilledCoinId.current !== selectedCoin.id
    ) {
      setCostBasis(livePrice.toString());
      prefilledCoinId.current = selectedCoin.id;
    }
  }, [livePrice, selectedCoin, costBasisEdited]);

  const resetForm = () => {
    setSelectedCoin(null);
    setCostBasis("");
    setCostBasisEdited(false);
    prefilledCoinId.current = null;
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSelectCoin = (coin: CoinSearchCoin | null) => {
    setSelectedCoin(coin);
    setCostBasis("");
    setCostBasisEdited(false);
    prefilledCoinId.current = null;
  };

  const [state, formAction, isPending] = useActionState<
    HoldingsActionResult | null,
    FormData
  >(async (_previous, formData) => {
    const result = await addHolding(formData);
    if ("success" in result) handleClose();
    return result;
  }, null);

  const priceDescription = (() => {
    if (!selectedCoin) return null;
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
    <Modal isOpen={isOpen} onClose={handleClose} title="Add Holding">
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="coinId" value={selectedCoin?.id ?? ""} />
        <input type="hidden" name="symbol" value={selectedCoin?.symbol ?? ""} />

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
              <p className="text-xs text-secondary">
                {isLoadingQuote
                  ? "Loading selected asset quote..."
                  : priceDescription}
              </p>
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

        <div>
          <label htmlFor="holding-quantity" className="mb-2 block text-xs font-medium text-secondary">
            Quantity
          </label>
          <input
            id="holding-quantity"
            type="number"
            name="quantity"
            step="any"
            min="0"
            required
            placeholder="e.g. 0.5"
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder-secondary focus:border-primary focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="holding-cost-basis" className="mb-2 block text-xs font-medium text-secondary">
            Cost basis (price per unit, USD)
          </label>
          <input
            id="holding-cost-basis"
            type="number"
            name="costBasis"
            step="any"
            min="0"
            required
            value={costBasis}
            onChange={(event) => {
              setCostBasis(event.target.value);
              setCostBasisEdited(true);
            }}
            placeholder="e.g. 65000"
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder-secondary focus:border-primary focus:outline-none"
          />
          <p className="mt-1 text-xs text-secondary">
            Enter the actual amount paid per coin.
            {livePrice !== null
              ? " A live quote was prefilled as a starting point; adjust it to your acquisition price."
              : " Only a verified live quote can prefill this field."}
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
          <Button
            type="submit"
            variant="primary"
            disabled={isPending || !selectedCoin}
          >
            {isPending ? "Adding…" : "Add holding"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
