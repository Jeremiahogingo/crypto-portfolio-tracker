export type AlertCondition = "above" | "below";

export interface AlertEvaluationState {
  condition: AlertCondition;
  targetPrice: number;
  isArmed: boolean;
}

export type AlertEvaluation =
  | { kind: "trigger"; nextArmed: false }
  | { kind: "rearm"; nextArmed: true }
  | { kind: "none"; nextArmed: boolean };

/** Only provenance emitted by an upstream HTTP response is trusted. */
export function isTrustedLiveMarketSource(source: unknown): source is "live" {
  return source === "live";
}

/** Ignore missing, non-finite, zero, negative, and non-numeric prices. */
export function isUsableAlertPrice(price: unknown): price is number {
  return typeof price === "number" && Number.isFinite(price) && price > 0;
}

export function evaluateAlert(
  state: AlertEvaluationState,
  observedPrice: number
): AlertEvaluation {
  if (!isUsableAlertPrice(observedPrice) ||
      !isUsableAlertPrice(state.targetPrice)) {
    return { kind: "none", nextArmed: state.isArmed };
  }

  const hit = state.condition === "above"
    ? observedPrice >= state.targetPrice
    : observedPrice <= state.targetPrice;

  if (state.isArmed && hit) return { kind: "trigger", nextArmed: false };
  if (!state.isArmed && !hit) return { kind: "rearm", nextArmed: true };
  return { kind: "none", nextArmed: state.isArmed };
}
