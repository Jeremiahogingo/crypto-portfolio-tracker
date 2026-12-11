// src/components/portfolio/EditHoldingModal.tsx

"use client";

import { useActionState } from "react";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import { updateHolding, type HoldingsActionResult } from "@/lib/actions/holdings";
import type { HoldingWithPrice } from "@/types/portfolio";

interface EditHoldingModalProps {
  isOpen: boolean;
  holding: HoldingWithPrice | null;
  onClose: () => void;
}

export default function EditHoldingModal({
  isOpen,
  holding,
  onClose,
}: EditHoldingModalProps) {
  const [state, formAction, isPending] = useActionState<
    HoldingsActionResult | null,
    FormData
  >(async (_prev, formData) => {
    const result = await updateHolding(formData);

    if ("success" in result) onClose();

    return result;
  }, null);

  if (!holding) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Edit Holding">
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="holdingId" value={holding.id} />

        <div className="flex items-center gap-3 rounded-lg border border-border bg-surface-muted p-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-text">{holding.symbol}</p>
            <p className="truncate text-xs text-secondary">{holding.coinId}</p>
          </div>
        </div>

        <div>
          <label className="mb-2 block text-xs font-medium text-secondary">
            Quantity
          </label>
          <input
            type="number"
            name="quantity"
            step="any"
            min="0"
            required
            defaultValue={holding.quantity}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-2 block text-xs font-medium text-secondary">
            Cost basis (price per unit, USD)
          </label>
          <input
            type="number"
            name="costBasis"
            step="any"
            min="0"
            required
            defaultValue={holding.costBasis}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
          />
        </div>

        <div className="rounded-lg border border-warning/20 bg-warning/5 px-3 py-2 text-xs text-secondary">
          Saving records a position adjustment in your transaction history.
          Previous buys and sells are preserved. Set quantity to zero to close
          this position while keeping its history.
        </div>

        {state && "error" in state && (
          <div className="rounded-lg border border-danger/20 bg-danger/10 px-3 py-2 text-xs text-danger">
            {state.error}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={isPending}
          >
            Cancel
          </Button>

          <Button type="submit" variant="primary" disabled={isPending}>
            {isPending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
