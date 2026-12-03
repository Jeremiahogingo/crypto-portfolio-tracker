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

export function evaluateAlert(
  state: AlertEvaluationState,
  observedPrice: number
): AlertEvaluation {
  if (!Number.isFinite(observedPrice) || observedPrice <= 0 ||
      !Number.isFinite(state.targetPrice) || state.targetPrice <= 0) {
    return { kind: "none", nextArmed: state.isArmed };
  }

  const hit = state.condition === "above"
    ? observedPrice >= state.targetPrice
    : observedPrice <= state.targetPrice;

  if (state.isArmed && hit) return { kind: "trigger", nextArmed: false };
  if (!state.isArmed && !hit) return { kind: "rearm", nextArmed: true };
  return { kind: "none", nextArmed: state.isArmed };
}
