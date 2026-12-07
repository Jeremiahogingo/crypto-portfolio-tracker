/** Resend retains idempotency keys for 24 hours; stop retries at 23h. */
export const RESEND_IDEMPOTENCY_RETRY_WINDOW_MS = 23 * 60 * 60 * 1_000;
export const MAX_ALERT_EMAIL_ATTEMPTS = 6;

export function createAlertEmailIdempotencyKey(
  alertId: string,
  triggerSequence: number
): string {
  if (!alertId.trim() || !Number.isSafeInteger(triggerSequence) || triggerSequence < 1) {
    throw new Error("A valid alert ID and positive trigger sequence are required.");
  }
  const key = `alert/${alertId}/${triggerSequence}`;
  if (key.length > 256) throw new Error("Alert email idempotency key is too long.");
  return key;
}

export function isRetryableResendFailure(status: number, errorName?: string): boolean {
  return status === 429 || status >= 500 ||
    (status === 409 && errorName === "concurrent_idempotent_requests");
}

export function getAlertEmailRetryDelayMs(attempt: number): number {
  if (!Number.isSafeInteger(attempt) || attempt < 1) {
    throw new RangeError("Attempt must be a positive integer.");
  }
  return Math.min(60 * 60 * 1_000, 30_000 * 2 ** (attempt - 1));
}

export function isInsideResendIdempotencyWindow(
  firstAttemptAt: Date | null,
  now: Date
): boolean {
  if (!firstAttemptAt || !Number.isFinite(firstAttemptAt.getTime())) return false;
  const age = now.getTime() - firstAttemptAt.getTime();
  return age >= 0 && age < RESEND_IDEMPOTENCY_RETRY_WINDOW_MS;
}
