"use client";

import { useActionState, useState } from "react";

import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import CoinSearchSelect from "@/components/ui/CoinSearchSelect";
import {
  addToWatchlist,
  type WatchlistActionResult,
} from "@/lib/actions/watchlist";
import type { CoinSearchCoin } from "@/types/market";

interface AddWatchlistCoinModalProps {
  isOpen: boolean;
  /** Coin IDs already tracked by the user. */
  existingCoinIds: string[];
  onClose: () => void;
}

export default function AddWatchlistCoinModal({
  isOpen,
  existingCoinIds,
  onClose,
}: AddWatchlistCoinModalProps) {
  const [selectedCoin, setSelectedCoin] = useState<CoinSearchCoin | null>(null);

  const resetForm = () => setSelectedCoin(null);
  const handleClose = () => {
    resetForm();
    onClose();
  };

  const [state, formAction, isPending] = useActionState<
    WatchlistActionResult | null,
    FormData
  >(async (_previous, formData) => {
    const result = await addToWatchlist(formData);
    if ("success" in result) handleClose();
    return result;
  }, null);

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Add to watchlist">
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="coinId" value={selectedCoin?.id ?? ""} />
        <input type="hidden" name="symbol" value={selectedCoin?.symbol ?? ""} />

        <CoinSearchSelect
          selectedCoin={selectedCoin}
          onSelect={setSelectedCoin}
          excludedCoinIds={existingCoinIds}
          disabled={isPending}
          label="Search assets to watch"
          placeholder="Search the full coin catalogue..."
        />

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
            {isPending ? "Adding…" : "Add to watchlist"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
