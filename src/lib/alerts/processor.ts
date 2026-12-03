import "server-only";

import { and, eq, inArray, isNotNull, lte, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { alerts, notifications } from "@/db/schema";
import { getMarkets } from "@/lib/api/coingecko";
import { normalizeCoin } from "@/lib/api/normalize";
import { evaluateAlert } from "@/lib/alerts/evaluation";
import { sendAlertEmail } from "@/lib/alerts/email";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const MAX_ALERTS_PER_RUN = 200;
const MAX_EMAIL_ATTEMPTS = 6;

export async function evaluateEnabledAlerts(): Promise<{ evaluated: number; triggered: number; skipped: number }> {
  const enabled = await db.select({
    id: alerts.id, coinId: alerts.coinId, symbol: alerts.symbol,
    condition: alerts.condition, targetPrice: alerts.targetPrice,
    isArmed: alerts.isArmed,
  }).from(alerts).where(eq(alerts.enabled, true)).limit(MAX_ALERTS_PER_RUN);

  if (!enabled.length) return { evaluated: 0, triggered: 0, skipped: 0 };

  const ids = [...new Set(enabled.map((a) => a.coinId))];
  const response = await getMarkets({ ids, per_page: ids.length, vs_currency: "usd" });

  // Only a direct, successful upstream response is eligible to trigger.
  if (response.source !== "live") {
    return { evaluated: 0, triggered: 0, skipped: enabled.length };
  }

  const prices = new Map(response.data.map((coin) => {
    const normalized = normalizeCoin(coin);
    return [normalized.id, normalized.price] as const;
  }));

  let triggered = 0;
  let evaluated = 0;

  for (const alert of enabled) {
    const price = prices.get(alert.coinId);
    if (price === null || price === undefined || !Number.isFinite(price) || price <= 0) continue;
    const result = evaluateAlert({
      condition: alert.condition as "above" | "below",
      targetPrice: Number(alert.targetPrice),
      isArmed: alert.isArmed,
    }, price);

    if (result.kind === "none") continue;

    const inserted = await db.transaction(async (tx) => {
      // Lock the current row; a concurrent worker must re-read its armed state.
      const locked = await tx.execute(sql`SELECT id, user_id, coin_id, symbol, condition, target_price, enabled, is_armed, trigger_count FROM alerts WHERE id = ${alert.id} AND enabled = true FOR UPDATE`);
      const row = (locked as unknown as { rows?: Array<Record<string, unknown>> }).rows?.[0];
      if (!row) return false;

      const currentArmed = Boolean(row.is_armed);
      const current = evaluateAlert({
        condition: String(row.condition) as "above" | "below",
        targetPrice: Number(row.target_price),
        isArmed: currentArmed,
      }, price);
      if (current.kind === "none") return false;

      if (current.kind === "rearm") {
        await tx.update(alerts).set({
          isArmed: true, lastObservedPrice: String(price),
          lastEvaluatedAt: new Date(),
        }).where(eq(alerts.id, alert.id));
        return false;
      }

      const sequence = Number(row.trigger_count) + 1;
      const userId = String(row.user_id);
      const coinId = String(row.coin_id);
      const symbol = String(row.symbol);
      const condition = String(row.condition) as "above" | "below";
      const targetPrice = String(row.target_price);
      const title = `${symbol} price alert triggered`;
      const message = `${symbol} is ${condition === "above" ? "at or above" : "at or below"} your target of $${targetPrice}. The observed live price is $${price}.`;

      await tx.update(alerts).set({
        isArmed: false,
        lastObservedPrice: String(price),
        lastEvaluatedAt: new Date(),
        lastTriggeredAt: new Date(),
        triggerCount: sequence,
      }).where(eq(alerts.id, alert.id));

      await tx.insert(notifications).values({
        userId, alertId: alert.id, alertTriggerSequence: sequence,
        coinId, symbol, condition, targetPrice, observedPrice: String(price),
        title, message, emailIdempotencyKey: `alert-${alert.id}-${sequence}`,
      });
      return true;
    });

    evaluated++;
    if (inserted) triggered++;
  }

  return { evaluated, triggered, skipped: 0 };
}

export async function deliverPendingAlertEmails(): Promise<{ sent: number; retried: number; skipped: number }> {
  const now = new Date();
  const claimed = await db.execute(sql`
    WITH candidates AS (
      SELECT id FROM notifications
      WHERE email_status IN ('pending', 'processing')
        AND email_next_attempt_at <= ${now}
        AND email_attempts < ${MAX_EMAIL_ATTEMPTS}
        AND (email_locked_at IS NULL OR email_locked_at < ${new Date(now.getTime() - 5 * 60_000)})
      ORDER BY created_at
      LIMIT 50
      FOR UPDATE SKIP LOCKED
    )
    UPDATE notifications n
    SET email_status = 'processing', email_locked_at = ${now},
        email_attempts = n.email_attempts + 1
    FROM candidates c WHERE n.id = c.id
    RETURNING n.id, n.user_id, n.title, n.message, n.email_attempts, n.email_idempotency_key
  `);

  const rows = (claimed as unknown as { rows?: Array<Record<string, unknown>> }).rows ?? [];
  let sent = 0, retried = 0, skipped = 0;
  const admin = createSupabaseAdminClient();

  for (const row of rows) {
    const id = String(row.id);
    const attempts = Number(row.email_attempts);
    try {
      const { data, error } = await admin.auth.admin.getUserById(String(row.user_id));
      if (error || !data.user?.email) throw new Error("Notification recipient has no verified account email.");
      const result = await sendAlertEmail({
        to: data.user.email,
        subject: String(row.title),
        text: String(row.message),
        idempotencyKey: String(row.email_idempotency_key),
      });
      await db.update(notifications).set({
        emailStatus: "sent", emailSentAt: new Date(),
        resendEmailId: result.id, emailLockedAt: null, emailLastError: null,
      }).where(eq(notifications.id, id));
      sent++;
    } catch (error) {
      const exhausted = attempts >= MAX_EMAIL_ATTEMPTS;
      const delayMs = Math.min(60 * 60_000, 30_000 * 2 ** Math.max(0, attempts - 1));
      await db.update(notifications).set({
        emailStatus: exhausted ? "failed" : "pending",
        emailNextAttemptAt: new Date(Date.now() + delayMs),
        emailLockedAt: null,
        emailLastError: error instanceof Error ? error.message.slice(0, 500) : "Unknown delivery error",
      }).where(eq(notifications.id, id));
      retried++;
    }
  }

  return { sent, retried, skipped };
}
