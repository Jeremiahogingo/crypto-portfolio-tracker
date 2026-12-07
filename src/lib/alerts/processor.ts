import "server-only";

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { alerts, notifications } from "@/db/schema";
import { serverEnv } from "@/lib/env/server";
import { getMarkets } from "@/lib/api/coingecko";
import { normalizeCoin } from "@/lib/api/normalize";
import {
  evaluateAlert,
  isTrustedLiveMarketSource,
  isUsableAlertPrice,
} from "@/lib/alerts/evaluation";
import {
  createAlertEmailIdempotencyKey,
  getAlertEmailRetryDelayMs,
  isInsideResendIdempotencyWindow,
  MAX_ALERT_EMAIL_ATTEMPTS,
  RESEND_IDEMPOTENCY_RETRY_WINDOW_MS,
} from "@/lib/alerts/delivery-policy";
import { ResendDeliveryError, sendAlertEmail } from "@/lib/alerts/email";

const MAX_ALERTS_PER_RUN = 100;
const MAX_EMAILS_PER_RUN = 20;
const EMAIL_DELIVERY_CONCURRENCY = 5;
const EMAIL_LOCK_LEASE_MS = 5 * 60 * 1_000;

type EvaluationOutcome = "triggered" | "evaluated" | "skipped" | "missing";

export interface EvaluateEnabledAlertsOptions {
  /**
   * Optional alert scope for isolated database integration tests.
   * Production cron calls omit this and process the normal fair batch.
   */
  alertIds?: readonly string[];
  /** Injectable upstream client for deterministic integration tests. */
  marketFetcher?: typeof getMarkets;
  /** Test-only configuration seam; production uses validated server env. */
  emailConfiguration?: {
    apiKeyConfigured: boolean;
    fromEmail: string | null;
  };
}

export interface DeliverPendingAlertEmailsOptions {
  /**
   * Optional notification scope for isolated database integration tests.
   * Production cron calls omit this and drain the normal eligible queue.
   */
  notificationIds?: readonly string[];
  /** Injectable sender for testing queue behavior without calling Resend. */
  emailSender?: typeof sendAlertEmail;
}

export async function evaluateEnabledAlerts(
  options: EvaluateEnabledAlertsOptions = {}
): Promise<{
  evaluated: number;
  triggered: number;
  skipped: number;
}> {
  // Always choose the least recently attempted alerts first. Updating the
  // attempt timestamp on provider failures prevents the first batch from
  // starving all remaining alerts when the provider is unavailable.
  const enabled = await db
    .select({
      id: alerts.id,
      coinId: alerts.coinId,
    })
    .from(alerts)
    .where(
      options.alertIds === undefined
        ? eq(alerts.enabled, true)
        : and(
            eq(alerts.enabled, true),
            inArray(alerts.id, [...options.alertIds])
          )
    )
    .orderBy(sql`${alerts.lastEvaluatedAt} ASC NULLS FIRST`, asc(alerts.createdAt))
    .limit(MAX_ALERTS_PER_RUN);

  if (!enabled.length) return { evaluated: 0, triggered: 0, skipped: 0 };

  const ids = [...new Set(enabled.map((alert) => alert.coinId))];
  let response: Awaited<ReturnType<typeof getMarkets>>;

  try {
    response = await (options.marketFetcher ?? getMarkets)(
      { ids, per_page: ids.length, vs_currency: "usd" },
      { requireUpstream: true }
    );
  } catch {
    // A rate limit, timeout or provider outage is not a price observation.
    // Record the attempt for fairness, but never change armed/trigger state.
    await db.update(alerts)
      .set({ lastEvaluatedAt: new Date() })
      .where(and(
        eq(alerts.enabled, true),
        inArray(alerts.id, enabled.map((alert) => alert.id))
      ));

    return { evaluated: 0, triggered: 0, skipped: enabled.length };
  }

  // Strict requests bypass all cache paths. Keep this runtime guard as a
  // defense in depth if a future client implementation changes.
  if (!isTrustedLiveMarketSource(response.source)) {
    await db.update(alerts)
      .set({ lastEvaluatedAt: new Date() })
      .where(and(
        eq(alerts.enabled, true),
        inArray(alerts.id, enabled.map((alert) => alert.id))
      ));

    return { evaluated: 0, triggered: 0, skipped: enabled.length };
  }

  const prices = new Map(response.data.map((coin) => {
    const normalized = normalizeCoin(coin);
    return [normalized.id, normalized.price] as const;
  }));

  let evaluated = 0;
  let triggered = 0;
  let skipped = 0;

  for (const alert of enabled) {
    const price = prices.get(alert.coinId);
    const now = new Date();

    const outcome = await db.transaction(async (tx): Promise<EvaluationOutcome> => {
      const locked = await tx.execute(sql`
        SELECT id, user_id, coin_id, symbol, condition, target_price,
               enabled, is_armed, trigger_count
        FROM alerts
        WHERE id = ${alert.id} AND enabled = true
        FOR UPDATE
      `);

      const row = (locked as unknown as Array<Record<string, unknown>>)[0];
      if (!row) return "missing";

      if (!isUsableAlertPrice(price)) {
        await tx.update(alerts).set({ lastEvaluatedAt: now })
          .where(eq(alerts.id, alert.id));
        return "skipped";
      }

      const state = evaluateAlert({
        condition: String(row.condition) as "above" | "below",
        targetPrice: Number(row.target_price),
        isArmed: Boolean(row.is_armed),
      }, price);

      if (state.kind !== "trigger") {
        await tx.update(alerts).set({
          isArmed: state.nextArmed,
          lastObservedPrice: String(price),
          lastEvaluatedAt: now,
        }).where(eq(alerts.id, alert.id));

        return "evaluated";
      }

      const sequence = Number(row.trigger_count) + 1;
      const userId = String(row.user_id);
      const coinId = String(row.coin_id);
      const symbol = String(row.symbol);
      const condition = String(row.condition) as "above" | "below";
      const targetPrice = String(row.target_price);
      const title = `${symbol} price alert triggered`;
      const message = `${symbol} is ${condition === "above" ? "at or above" : "at or below"} your target of $${targetPrice}. The observed live price is $${price}.`;

      const accountRows = await tx.execute(sql`
        SELECT email FROM auth.users WHERE id = ${userId} LIMIT 1
      `);
      const recipient = (accountRows as unknown as Array<{ email: string | null }>)[0]?.email ?? null;
      const sender = options.emailConfiguration?.fromEmail
        ?? serverEnv.resendFromEmail
        ?? null;
      const apiKeyConfigured = options.emailConfiguration?.apiKeyConfigured
        ?? Boolean(serverEnv.resendApiKey);
      const emailReady = Boolean(apiKeyConfigured && sender && recipient);

      // Update crossing state and create the in-app notification/outbox row
      // in the same transaction. A failed insert rolls back the disarm.
      await tx.update(alerts).set({
        isArmed: false,
        lastObservedPrice: String(price),
        lastEvaluatedAt: now,
        lastTriggeredAt: now,
        triggerCount: sequence,
      }).where(eq(alerts.id, alert.id));

      await tx.insert(notifications).values({
        userId,
        alertId: alert.id,
        alertTriggerSequence: sequence,
        coinId,
        symbol,
        condition,
        targetPrice,
        observedPrice: String(price),
        title,
        message,
        emailStatus: emailReady ? "pending" : "failed",
        emailRecipient: recipient,
        emailSender: sender,
        emailLastError: emailReady
          ? null
          : !apiKeyConfigured || !sender
            ? "Resend is not configured when this alert triggered."
            : "The account has no email address when this alert triggered.",
        emailIdempotencyKey: createAlertEmailIdempotencyKey(alert.id, sequence),
      });

      return "triggered";
    });

    if (outcome === "triggered") {
      evaluated++;
      triggered++;
    } else if (outcome === "evaluated") {
      evaluated++;
    } else if (outcome === "skipped") {
      skipped++;
    }
  }

  return { evaluated, triggered, skipped };
}

export async function deliverPendingAlertEmails(
  options: DeliverPendingAlertEmailsOptions = {}
): Promise<{
  sent: number;
  retried: number;
  failed: number;
  skipped: number;
}> {
  if (options.notificationIds?.length === 0) {
    return { sent: 0, retried: 0, failed: 0, skipped: 0 };
  }

  const notificationIdFilter = options.notificationIds === undefined
    ? sql` `
    : sql`AND id IN (${sql.join(
        options.notificationIds.map((id) => sql`${id}::uuid`),
        sql`, `
      )})`;

  const emailSender = options.emailSender ?? sendAlertEmail;
  const now = new Date();
  const retryCutoff = new Date(
    now.getTime() - RESEND_IDEMPOTENCY_RETRY_WINDOW_MS
  );
  const staleLeaseCutoff = new Date(
    now.getTime() - EMAIL_LOCK_LEASE_MS
  );

  // Raw Drizzle SQL parameters must be strings here.
  // PostgreSQL explicitly casts them to timestamptz.
  const nowIso = now.toISOString();
  const retryCutoffIso = retryCutoff.toISOString();
  const staleLeaseCutoffIso = staleLeaseCutoff.toISOString();

  // Finalize expired/exhausted jobs only after the previous worker lease has
  // expired. An active worker must be allowed to finish its current request.
  const finalized = await db.execute(sql`
    UPDATE notifications
    SET email_status = 'failed',
        email_locked_at = NULL,
        email_last_error = CASE
          WHEN email_first_attempt_at IS NOT NULL
              AND email_first_attempt_at < ${retryCutoffIso}::timestamptz
            THEN 'Resend idempotency retry window expired; manual review is required.'
          ELSE 'Email retry attempt limit reached; manual review is required.'
        END
    WHERE email_status IN ('pending', 'processing')
      ${notificationIdFilter}
      AND (
        email_status = 'pending'
        OR email_locked_at IS NULL
        OR email_locked_at < ${staleLeaseCutoffIso}::timestamptz
      )
      AND (
        (
          email_first_attempt_at IS NOT NULL
          AND email_first_attempt_at < ${retryCutoffIso}::timestamptz
        )
        OR email_attempts >= ${MAX_ALERT_EMAIL_ATTEMPTS}
      )
    RETURNING id
  `);

  // One atomic claim operation; SKIP LOCKED allows multiple cron workers.
  const claimed = await db.execute(sql`
    WITH candidates AS (
      SELECT id FROM notifications
      WHERE email_status IN ('pending', 'processing')
        ${notificationIdFilter}
        AND email_next_attempt_at <= ${nowIso}::timestamptz
        AND email_attempts < ${MAX_ALERT_EMAIL_ATTEMPTS}
        AND (
          email_locked_at IS NULL
          OR email_locked_at < ${staleLeaseCutoffIso}::timestamptz
        )
        AND (
          email_first_attempt_at IS NULL
          OR email_first_attempt_at >= ${retryCutoffIso}::timestamptz
        )
      ORDER BY created_at
      LIMIT ${MAX_EMAILS_PER_RUN}
      FOR UPDATE SKIP LOCKED
    )
    UPDATE notifications n
    SET email_status = 'processing',
        email_locked_at = ${nowIso}::timestamptz,
        email_attempts = n.email_attempts + 1,
        email_first_attempt_at = COALESCE(
          n.email_first_attempt_at,
          ${nowIso}::timestamptz
        )
    FROM candidates c
    WHERE n.id = c.id
    RETURNING n.id, n.title, n.message, n.email_attempts,
              n.email_idempotency_key, n.email_recipient, n.email_sender,
              n.email_first_attempt_at
  `);

  const rows = claimed as unknown as Array<Record<string, unknown>>;
  let sent = 0;
  let retried = 0;
  let failed = (finalized as unknown as Array<{ id: string }>).length;
  let skipped = 0;

  async function deliverRow(row: Record<string, unknown>): Promise<"sent" | "retried" | "failed" | "skipped"> {
    const id = String(row.id);
    const attempts = Number(row.email_attempts);

    try {
      if (typeof row.email_recipient !== "string" || typeof row.email_sender !== "string") {
        throw new ResendDeliveryError("The persisted recipient or sender is missing.", false);
      }

      const result = await emailSender({
        from: row.email_sender,
        to: row.email_recipient,
        subject: String(row.title),
        text: String(row.message),
        idempotencyKey: String(row.email_idempotency_key),
      });

      const updated = await db.update(notifications).set({
        emailStatus: "sent",
        emailSentAt: new Date(),
        resendEmailId: result.id,
        emailLockedAt: null,
        emailLastError: null,
      }).where(and(
        eq(notifications.id, id),
        eq(notifications.emailStatus, "processing"),
        eq(notifications.emailAttempts, attempts),
      )).returning({ id: notifications.id });

      return updated.length ? "sent" : "skipped";
    } catch (error) {
      const retryable = error instanceof ResendDeliveryError
        ? error.retryable
        : true;
      const exhausted = attempts >= MAX_ALERT_EMAIL_ATTEMPTS;
      const firstAttempt = row.email_first_attempt_at instanceof Date
        ? row.email_first_attempt_at
        : row.email_first_attempt_at
          ? new Date(String(row.email_first_attempt_at))
          : null;
      const insideWindow = isInsideResendIdempotencyWindow(firstAttempt, new Date());
      const willRetry = retryable && !exhausted && insideWindow;
      const message = error instanceof Error
        ? error.message.slice(0, 500)
        : "Unknown email delivery error";

      try {
        const updated = await db.update(notifications).set({
          emailStatus: willRetry ? "pending" : "failed",
          emailNextAttemptAt: willRetry
            ? new Date(Date.now() + getAlertEmailRetryDelayMs(attempts))
            : new Date(),
          emailLockedAt: null,
          emailLastError: willRetry
            ? message
            : `${message} Delivery will not be retried.`,
        }).where(and(
          eq(notifications.id, id),
          eq(notifications.emailStatus, "processing"),
          eq(notifications.emailAttempts, attempts),
        )).returning({ id: notifications.id });

        if (!updated.length) return "skipped";
        return willRetry ? "retried" : "failed";
      } catch (persistError) {
        console.error("[alerts/email] failed to persist delivery outcome", {
          notificationId: id,
          message: persistError instanceof Error ? persistError.message : "Unknown database error",
        });
        return "failed";
      }
    }
  }

  // Bounded parallelism keeps a 20-email batch under the route's execution
  // budget even when provider requests approach their 10-second timeout.
  for (let offset = 0; offset < rows.length; offset += EMAIL_DELIVERY_CONCURRENCY) {
    const batch = rows.slice(offset, offset + EMAIL_DELIVERY_CONCURRENCY);
    const outcomes = await Promise.all(batch.map((row) => deliverRow(row)));

    for (const outcome of outcomes) {
      if (outcome === "sent") sent++;
      else if (outcome === "retried") retried++;
      else if (outcome === "failed") failed++;
      else skipped++;
    }
  }

  return { sent, retried, failed, skipped };
}
