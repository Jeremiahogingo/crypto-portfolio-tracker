"use client";

import { useActionState, type FormEvent } from "react";

import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import {
  updateTransaction,
  type TransactionActionResult,
} from "@/lib/actions/transactions";
import type { Transaction } from "@/db/schema";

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

interface EditTransactionModalProps {
  isOpen: boolean;
  transaction: Transaction | null;
  onClose: () => void;
}

function toLocalDateTimeInput(value: Date): string {
  const localDate = new Date(
    value.getTime() - value.getTimezoneOffset() * 60_000
  );
  return localDate.toISOString().slice(0, 16);
}

export default function EditTransactionModal({
  isOpen,
  transaction,
  onClose,
}: EditTransactionModalProps) {
  const [state, formAction, isPending] = useActionState<
    TransactionActionResult | null,
    FormData
  >(async (_previous, formData) => {
    const result = await updateTransaction(formData);
    if ("success" in result) onClose();
    return result;
  }, null);

  if (!transaction || transaction.type === "adjustment") return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Edit ${transaction.type === "buy" ? "buy" : "sell"} transaction`}
    >
      <form
        action={formAction}
        onSubmit={normalizeLocalExecutionDate}
        className="space-y-4"
      >
        <input
          type="hidden"
          name="transactionId"
          value={transaction.id}
        />
        <input type="hidden" name="executedAt" defaultValue="" />

        <div className="rounded-lg border border-border bg-surface p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-secondary">
            Asset
          </p>
          <p className="mt-1 text-sm font-semibold text-text">
            {transaction.symbol}
          </p>
          <p className="text-xs text-secondary">{transaction.coinId}</p>
          <p className="mt-2 text-xs text-secondary">
            Asset identity is fixed for this ledger entry. Use the holding
            adjustment workflow to correct the position itself.
          </p>
        </div>

        <div>
          <label
            htmlFor="edit-transaction-type"
            className="mb-2 block text-xs font-medium text-secondary"
          >
            Transaction type
          </label>
          <select
            id="edit-transaction-type"
            name="type"
            defaultValue={transaction.type}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
          >
            <option value="buy">Buy</option>
            <option value="sell">Sell</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="edit-transaction-quantity"
              className="mb-2 block text-xs font-medium text-secondary"
            >
              Quantity
            </label>
            <input
              id="edit-transaction-quantity"
              name="quantity"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              required
              defaultValue={transaction.quantity}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="edit-transaction-price"
              className="mb-2 block text-xs font-medium text-secondary"
            >
              Execution price (USD)
            </label>
            <input
              id="edit-transaction-price"
              name="pricePerUnit"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              required
              defaultValue={transaction.pricePerUnit}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <p className="text-xs text-secondary">
          Keep the actual execution price from the trade record. Current market
          prices are not a substitute for historical execution prices.
        </p>

        <div>
          <label
            htmlFor="edit-transaction-date"
            className="mb-2 block text-xs font-medium text-secondary"
          >
            Execution date and time
          </label>
          <input
            id="edit-transaction-date"
            name="executedAtLocal"
            type="datetime-local"
            required
            defaultValue={toLocalDateTimeInput(transaction.executedAt)}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="edit-transaction-notes"
            className="mb-2 block text-xs font-medium text-secondary"
          >
            Notes (optional)
          </label>
          <input
            id="edit-transaction-notes"
            name="notes"
            type="text"
            maxLength={500}
            defaultValue={transaction.notes ?? ""}
            placeholder="e.g. Corrected exchange fill"
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
          />
        </div>

        <div className="rounded-lg border border-warning/20 bg-warning/5 px-3 py-2 text-xs text-secondary">
          Saving replays the full asset ledger. The change is rejected when
          it would make a later sell exceed the available quantity. Position
          adjustments remain separate ledger events.
        </div>

        {state && "error" in state && (
          <div
            role="alert"
            className="rounded-lg border border-danger/20 bg-danger/10 px-3 py-2 text-xs text-danger"
          >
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
            {isPending ? "Saving…" : "Save transaction"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
