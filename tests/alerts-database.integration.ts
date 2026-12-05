import { loadEnvConfig } from "@next/env";
import { createHash, randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import postgres from "postgres";

loadEnvConfig(process.cwd());

const databaseUrl = process.env.DATABASE_URL;
const userA = process.env.M3_TEST_USER_A_ID;
const userB = process.env.M3_TEST_USER_B_ID;
if (!databaseUrl) throw new Error("DATABASE_URL is required.");
if (!userA || !userB || userA === userB) {
  throw new Error("Set M3_TEST_USER_A_ID and M3_TEST_USER_B_ID to two distinct existing auth.users UUIDs.");
}
for (const [name, value] of [["M3_TEST_USER_A_ID", userA], ["M3_TEST_USER_B_ID", userB]] as const) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new Error(`${name} must be a UUID.`);
  }
}

const testUserAId = userA as string;
const testUserBId = userB as string;

const client = postgres(databaseUrl, { max: 8, connect_timeout: 10 });
const fixture = randomUUID();
const coinId = `m3-integration-${fixture}`;
const alertIds: string[] = [];
const notificationIds: string[] = [];

async function createAlert(input: {
  userId?: string; enabled?: boolean; targetPrice?: string; condition?: "above" | "below";
} = {}): Promise<string> {
  const id = randomUUID();
  await client`
    INSERT INTO public.alerts
      (id, user_id, coin_id, symbol, condition, target_price, enabled, is_armed)
    VALUES
      (${id}, ${input.userId ?? testUserAId}, ${coinId}, 'M3T',
       ${input.condition ?? "above"}, ${input.targetPrice ?? "100"},
       ${input.enabled ?? true}, true)
  `;
  alertIds.push(id);
  return id;
}

async function createNotification(input: {
  userId?: string; alertId?: string | null;
  status?: "pending" | "processing" | "sent" | "failed";
  attempts?: number; lockedAt?: Date | null; nextAttemptAt?: Date;
} = {}): Promise<string> {
  const id = randomUUID();
  await client`
    INSERT INTO public.notifications (
      id, user_id, alert_id, alert_trigger_sequence, coin_id, symbol,
      condition, target_price, observed_price, title, message, email_status,
      email_attempts, email_next_attempt_at, email_recipient, email_sender,
      email_locked_at, email_idempotency_key
    ) VALUES (
      ${id}, ${input.userId ?? testUserAId}, ${input.alertId ?? null}, 1, ${coinId}, 'M3T',
      'above', 100, 101, 'M3 integration test', 'Test delivery payload',
      ${input.status ?? "pending"}, ${input.attempts ?? 0},
      ${input.nextAttemptAt ?? new Date(Date.now() - 1_000)},
      'm3-integration@example.invalid', 'M3 Test <alerts@example.invalid>',
      ${input.lockedAt ?? null}, ${`m3-test/${fixture}/${id}`}
    )
  `;
  notificationIds.push(id);
  return id;
}

async function readNotification(id: string) {
  const [row] = await client`
    SELECT email_status, email_attempts, email_locked_at, email_sent_at,
           resend_email_id, email_last_error
    FROM public.notifications WHERE id = ${id}
  `;
  assert.ok(row, `Notification ${id} should exist.`);
  return row;
}

async function main(): Promise<void> {
  let closeApplicationDb: (() => Promise<void>) | undefined;

  try {
    const users = await client`
    SELECT id FROM auth.users WHERE id IN (${testUserAId}::uuid, ${testUserBId}::uuid)
  `;
  assert.equal(users.length, 2, "Both test users must exist in auth.users.");

  console.log("\\n[M3 DB] Migration 0007 application record");
  const migrationSql = await readFile(
    new URL("../drizzle/0007_durable-alert-notifications.sql", import.meta.url),
    "utf8"
  );
  const journal = JSON.parse(await readFile(
    new URL("../drizzle/meta/_journal.json", import.meta.url),
    "utf8"
  )) as { entries: Array<{ tag: string; when: number }> };
  const migrationEntry = journal.entries.find(
    (entry) => entry.tag === "0007_durable-alert-notifications"
  );
  assert.ok(migrationEntry, "Migration 0007 must exist in the Drizzle journal.");

  // Drizzle hashes the raw migration-file bytes. The developer environment is
  // Windows, where core.autocrlf may have produced CRLF at migration time.
  // Accept only the same SQL content with LF or CRLF line endings.
  const normalizedSql = migrationSql.replace(/\\r\\n/g, "\\n");
  const migrationHashes = [
    createHash("sha256").update(normalizedSql).digest("hex"),
    createHash("sha256").update(normalizedSql.replace(/\\n/g, "\\r\\n")).digest("hex"),
  ];
  const migrationHistory = await client`
    SELECT hash, created_at
    FROM drizzle.__drizzle_migrations
    WHERE created_at = ${migrationEntry.when}
    ORDER BY created_at DESC
  `;
  const appliedMigration = migrationHistory.some(
    (row) => migrationHashes.includes(row.hash)
  );
  console.log(
    "[M3 DB] Expected migration 0007 SHA-256 (LF/CRLF):",
    migrationHashes
  );
  console.log(
    "[M3 DB] Drizzle ledger rows at migration 0007 timestamp:",
    migrationHistory
  );
  assert.equal(
    appliedMigration,
    true,
    "Migration 0007 must have a Drizzle ledger entry at its journal timestamp with the exact LF or CRLF SQL hash. Do not insert a hash manually."
  );
  console.log("PASS: migration 0007 is recorded in the Drizzle migration ledger.");

    const { db } = await import("../src/lib/db");
    closeApplicationDb = () => db.$client.end({ timeout: 5 });

    const { evaluateEnabledAlerts, deliverPendingAlertEmails } =
      await import("../src/lib/alerts/processor");
    const { ResendDeliveryError } = await import("../src/lib/alerts/email");

    console.log("\n[M3 DB] Concurrent alert evaluation");
    const concurrentAlertId = await createAlert();
    const marketFetcher = async () => ({
      source: "live" as const,
      fetchedAt: new Date().toISOString(),
      data: [{
        id: coinId, symbol: "m3t", name: "M3 integration asset", image: "",
        current_price: 150, market_cap: 1, market_cap_rank: 1, total_volume: 1,
        high_24h: 150, low_24h: 150, price_change_24h: 0,
        price_change_percentage_24h: 0, circulating_supply: 1, total_supply: 1,
        max_supply: 1, ath: 150, ath_change_percentage: 0, atl: 150,
        atl_change_percentage: 0, last_updated: new Date().toISOString(),
      }],
    }) as Awaited<ReturnType<typeof import("../src/lib/api/coingecko").getMarkets>>;

    const evaluationOptions = {
      alertIds: [concurrentAlertId],
      marketFetcher,
      emailConfiguration: { apiKeyConfigured: true, fromEmail: "M3 Test <alerts@example.invalid>" },
    };
    const [evaluationA, evaluationB] = await Promise.all([
      evaluateEnabledAlerts(evaluationOptions),
      evaluateEnabledAlerts(evaluationOptions),
    ]);
    assert.equal(evaluationA.triggered + evaluationB.triggered, 1);
    const [alertState] = await client`
      SELECT is_armed, trigger_count FROM public.alerts WHERE id = ${concurrentAlertId}
    `;
    assert.equal(alertState.is_armed, false);
    assert.equal(alertState.trigger_count, 1);
    const triggerRows = await client`
      SELECT id FROM public.notifications WHERE alert_id = ${concurrentAlertId}
    `;
    assert.equal(triggerRows.length, 1);
    notificationIds.push(triggerRows[0].id);
    console.log("PASS: concurrent evaluators produced exactly one trigger and notification.");

    console.log("\n[M3 DB] Disabled alerts are excluded");
    const disabledId = await createAlert({ enabled: false });
    const disabledResult = await evaluateEnabledAlerts({ alertIds: [disabledId], marketFetcher });
    assert.deepEqual(disabledResult, { evaluated: 0, triggered: 0, skipped: 0 });
    const [disabledState] = await client`
      SELECT is_armed, trigger_count, last_observed_price
      FROM public.alerts WHERE id = ${disabledId}
    `;
    assert.equal(disabledState.is_armed, true);
    assert.equal(disabledState.trigger_count, 0);
    assert.equal(disabledState.last_observed_price, null);
    console.log("PASS: disabled alerts are not evaluated or mutated.");

    console.log("\n[M3 DB] Provider failure fails closed");
    const outageId = await createAlert();
    const outage = await evaluateEnabledAlerts({
      alertIds: [outageId],
      marketFetcher: async () => { throw new Error("simulated provider outage"); },
    });
    assert.equal(outage.triggered, 0);
    assert.equal(outage.skipped, 1);
    const [outageState] = await client`
      SELECT is_armed, trigger_count, last_observed_price
      FROM public.alerts WHERE id = ${outageId}
    `;
    assert.equal(outageState.is_armed, true);
    assert.equal(outageState.trigger_count, 0);
    assert.equal(outageState.last_observed_price, null);
    console.log("PASS: provider outage did not change trigger state.");

    console.log("\n[M3 DB] Concurrent outbox claims");
    const concurrentEmailId = await createNotification();
    let sendCount = 0;
    const successSender = async () => {
      sendCount++;
      await new Promise((resolve) => setTimeout(resolve, 150));
      return { id: `resend-test-${fixture}` };
    };
    const [deliveryA, deliveryB] = await Promise.all([
      deliverPendingAlertEmails({ notificationIds: [concurrentEmailId], emailSender: successSender }),
      deliverPendingAlertEmails({ notificationIds: [concurrentEmailId], emailSender: successSender }),
    ]);
    assert.equal(sendCount, 1);
    assert.equal(deliveryA.sent + deliveryB.sent, 1);
    const sent = await readNotification(concurrentEmailId);
    assert.equal(sent.email_status, "sent");
    assert.equal(sent.email_attempts, 1);
    assert.equal(sent.resend_email_id, `resend-test-${fixture}`);
    console.log("PASS: concurrent workers claimed and sent one email exactly once.");

    console.log("\n[M3 DB] Retryable delivery failure and recovery");
    const retryId = await createNotification();
    const firstAttempt = await deliverPendingAlertEmails({
      notificationIds: [retryId],
      emailSender: async () => { throw new ResendDeliveryError("simulated 503", true, 503); },
    });
    assert.equal(firstAttempt.retried, 1);
    const retryState = await readNotification(retryId);
    assert.equal(retryState.email_status, "pending");
    assert.equal(retryState.email_attempts, 1);
    await client`
      UPDATE public.notifications SET email_next_attempt_at = now() - interval '1 second'
      WHERE id = ${retryId}
    `;
    const recovered = await deliverPendingAlertEmails({
      notificationIds: [retryId],
      emailSender: async () => ({ id: `resend-retry-${fixture}` }),
    });
    assert.equal(recovered.sent, 1);
    const recoveredState = await readNotification(retryId);
    assert.equal(recoveredState.email_status, "sent");
    assert.equal(recoveredState.email_attempts, 2);
    console.log("PASS: retry state persisted and a subsequent attempt delivered.");

    console.log("\n[M3 DB] Stale worker lease recovery");
    const staleId = await createNotification({
      status: "processing", attempts: 1, lockedAt: new Date(Date.now() - 6 * 60_000),
    });
    const stale = await deliverPendingAlertEmails({
      notificationIds: [staleId],
      emailSender: async () => ({ id: `resend-stale-${fixture}` }),
    });
    assert.equal(stale.sent, 1);
    const staleState = await readNotification(staleId);
    assert.equal(staleState.email_status, "sent");
    assert.equal(staleState.email_attempts, 2);
    console.log("PASS: stale processing lease was reclaimed.");

    console.log("\n[M3 DB] Exhausted job finalization");
    const exhaustedId = await createNotification({
      status: "processing", attempts: 6, lockedAt: new Date(Date.now() - 6 * 60_000),
    });
    let exhaustedSendCount = 0;
    const exhausted = await deliverPendingAlertEmails({
      notificationIds: [exhaustedId],
      emailSender: async () => { exhaustedSendCount++; return { id: "unexpected" }; },
    });
    assert.equal(exhausted.failed, 1);
    assert.equal(exhaustedSendCount, 0);
    const exhaustedState = await readNotification(exhaustedId);
    assert.equal(exhaustedState.email_status, "failed");
    assert.equal(exhaustedState.email_attempts, 6);
    console.log("PASS: exhausted jobs are finalized without another send.");

    console.log("\n[M3 DB] RLS tenant isolation and read-only grants");
    const ownId = await createNotification({ userId: userA, status: "failed" });
    const otherId = await createNotification({ userId: userB, status: "failed" });
    await client.begin(async (tx) => {
      await tx`SET LOCAL ROLE authenticated`;
      await tx`SELECT set_config('request.jwt.claim.sub', ${testUserAId}, true)`;
      const visible = await tx`
        SELECT id FROM public.notifications
        WHERE id IN (${ownId}::uuid, ${otherId}::uuid)
      `;
      assert.deepEqual(visible.map((row) => row.id), [ownId]);
    });

    let updateDenied = false;
    try {
      await client.begin(async (tx) => {
        await tx`SET LOCAL ROLE authenticated`;
        await tx`SELECT set_config('request.jwt.claim.sub', ${testUserAId}, true)`;
        await tx`UPDATE public.notifications SET email_status = 'sent' WHERE id = ${ownId}`;
      });
    } catch (error) {
      updateDenied = (error as { code?: string }).code === "42501";
      if (!updateDenied) throw error;
    }
    assert.equal(updateDenied, true);
    console.log("PASS: authenticated user sees only own notification and cannot update delivery state.");

    console.log("\nM3 DATABASE ACCEPTANCE TESTS PASSED.");
  } finally {
    // Cleanup may fail when migration/schema validation fails. Close both
    // pools regardless so CI exits with the original actionable error.
    try {
      await client`DELETE FROM public.notifications WHERE coin_id = ${coinId}`;
      await client`DELETE FROM public.alerts WHERE coin_id = ${coinId}`;
    } finally {
      await client.end();
      await closeApplicationDb?.();
    }
  }
}

main().catch((error: unknown) => {
  console.error("M3 DATABASE ACCEPTANCE TESTS FAILED.");
  console.error(error);
  process.exitCode = 1;
});
