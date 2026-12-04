import assert from "node:assert/strict";
import test from "node:test";

import {
  evaluateAlert,
  isTrustedLiveMarketSource,
  isUsableAlertPrice,
} from "../src/lib/alerts/evaluation";
import { isValidCronAuthorization } from "../src/lib/alerts/cron-auth";
import {
  createAlertEmailIdempotencyKey,
  getAlertEmailRetryDelayMs,
  isInsideResendIdempotencyWindow,
  isRetryableResendFailure,
  RESEND_IDEMPOTENCY_RETRY_WINDOW_MS,
} from "../src/lib/alerts/delivery-policy";

test("only live upstream provenance is trusted for alert evaluation", () => {
  assert.equal(isTrustedLiveMarketSource("live"), true);
  assert.equal(isTrustedLiveMarketSource("cached"), false);
  assert.equal(isTrustedLiveMarketSource("fallback"), false);
  assert.equal(isTrustedLiveMarketSource(undefined), false);
});

test("only positive finite numeric prices are eligible", () => {
  assert.equal(isUsableAlertPrice(10), true);
  for (const price of [0, -1, NaN, Infinity, -Infinity, null, undefined, "10"]) {
    assert.equal(isUsableAlertPrice(price), false);
  }
});

test("above alerts trigger once and re-arm only after moving below target", () => {
  const state = { condition: "above" as const, targetPrice: 100, isArmed: true };
  assert.deepEqual(evaluateAlert(state, 100), { kind: "trigger", nextArmed: false });
  assert.deepEqual(evaluateAlert({ ...state, isArmed: false }, 110), { kind: "none", nextArmed: false });
  assert.deepEqual(
    evaluateAlert({ ...state, isArmed: false }, 99),
    { kind: "rearm", nextArmed: true }
  );
});

test("below alerts trigger and re-arm at their correct boundaries", () => {
  assert.deepEqual(
    evaluateAlert({ condition: "below", targetPrice: 50, isArmed: true }, 50),
    { kind: "trigger", nextArmed: false }
  );
  assert.deepEqual(
    evaluateAlert({ condition: "below", targetPrice: 50, isArmed: false }, 51),
    { kind: "rearm", nextArmed: true }
  );
});

test("invalid prices and targets never change alert armed state", () => {
  assert.deepEqual(
    evaluateAlert({ condition: "above", targetPrice: 100, isArmed: true }, 0),
    { kind: "none", nextArmed: true }
  );
  assert.deepEqual(
    evaluateAlert({ condition: "above", targetPrice: 0, isArmed: true }, 120),
    { kind: "none", nextArmed: true }
  );
});

test("cron auth requires the exact Bearer authorization format", () => {
  const secret = "x".repeat(48);
  assert.equal(isValidCronAuthorization(`Bearer ${secret}`, secret), true);
  assert.equal(isValidCronAuthorization(secret, secret), false);
  assert.equal(isValidCronAuthorization(`Basic ${secret}`, secret), false);
  assert.equal(isValidCronAuthorization(`Bearer ${secret}x`, secret), false);
  assert.equal(isValidCronAuthorization(null, secret), false);
  assert.equal(isValidCronAuthorization(`Bearer ${secret}`, undefined), false);
});

test("email idempotency keys are stable and unique per trigger event", () => {
  const key = createAlertEmailIdempotencyKey("alert-123", 2);
  assert.equal(key, "alert/alert-123/2");
  assert.equal(createAlertEmailIdempotencyKey("alert-123", 2), key);
  assert.notEqual(createAlertEmailIdempotencyKey("alert-123", 3), key);
  assert.throws(() => createAlertEmailIdempotencyKey("", 1));
  assert.throws(() => createAlertEmailIdempotencyKey("alert", 0));
});

test("only transient Resend failures are retryable", () => {
  assert.equal(isRetryableResendFailure(429), true);
  assert.equal(isRetryableResendFailure(503), true);
  assert.equal(isRetryableResendFailure(409, "concurrent_idempotent_requests"), true);
  assert.equal(isRetryableResendFailure(409, "invalid_idempotent_request"), false);
  assert.equal(isRetryableResendFailure(400), false);
});

test("retry backoff is exponential and capped", () => {
  assert.equal(getAlertEmailRetryDelayMs(1), 30_000);
  assert.equal(getAlertEmailRetryDelayMs(2), 60_000);
  assert.equal(getAlertEmailRetryDelayMs(3), 120_000);
  assert.equal(getAlertEmailRetryDelayMs(20), 60 * 60 * 1_000);
  assert.throws(() => getAlertEmailRetryDelayMs(0));
});

test("retry eligibility expires before Resend's 24-hour key retention", () => {
  assert.equal(RESEND_IDEMPOTENCY_RETRY_WINDOW_MS, 23 * 60 * 60 * 1_000);
  const first = new Date("2026-12-04T00:00:00.000Z");
  assert.equal(isInsideResendIdempotencyWindow(first, new Date(first.getTime() + 1)), true);
  assert.equal(isInsideResendIdempotencyWindow(
    first,
    new Date(first.getTime() + RESEND_IDEMPOTENCY_RETRY_WINDOW_MS + 1)
  ), false);
  assert.equal(isInsideResendIdempotencyWindow(null, new Date()), false);
});
