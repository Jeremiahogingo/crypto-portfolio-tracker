import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const journalUrl = new URL("../drizzle/meta/_journal.json", import.meta.url);
const previousSnapshotUrl = new URL("../drizzle/meta/0006_snapshot.json", import.meta.url);
const snapshotUrl = new URL("../drizzle/meta/0007_snapshot.json", import.meta.url);
const migrationUrl = new URL("../drizzle/0007_durable-alert-notifications.sql", import.meta.url);

test("Drizzle journal registers the durable alert migration at index 7", async () => {
  const journal = JSON.parse(await readFile(journalUrl, "utf8")) as {
    entries: Array<{ idx: number; tag: string }>;
  };
  const entry = journal.entries.find((item) => item.tag === "0007_durable-alert-notifications");

  assert.ok(entry, "migration must be included in the Drizzle journal");
  assert.equal(entry.idx, 7);
  assert.equal(journal.entries.at(-1)?.tag, entry.tag);
});

test("alert snapshot links to the previous snapshot and includes the current schema", async () => {
  const [previous, current] = await Promise.all([
    readFile(previousSnapshotUrl, "utf8").then((value) => JSON.parse(value) as { id: string }),
    readFile(snapshotUrl, "utf8").then((value) => JSON.parse(value) as {
      id: string;
      prevId: string;
      tables: Record<string, {
        columns: Record<string, unknown>;
        indexes: Record<string, unknown>;
        checkConstraints: Record<string, unknown>;
        policies: Record<string, unknown>;
        isRLSEnabled: boolean;
      }>;
    }),
  ]);

  assert.equal(current.prevId, previous.id);

  const alert = current.tables["public.alerts"];
  assert.ok(alert.columns.is_armed);
  assert.ok(alert.columns.last_evaluated_at);
  assert.ok(alert.columns.trigger_count);
  assert.ok(alert.indexes.alerts_evaluation_rotation_idx);
  assert.equal(alert.isRLSEnabled, true);

  const notification = current.tables["public.notifications"];
  assert.ok(notification.columns.email_recipient);
  assert.ok(notification.columns.email_sender);
  assert.ok(notification.columns.email_first_attempt_at);
  assert.ok(notification.columns.email_idempotency_key);
  assert.ok(notification.checkConstraints.notifications_target_price_check);
  assert.ok(notification.checkConstraints.notifications_observed_price_check);
  assert.ok(notification.checkConstraints.notifications_email_idempotency_key_check);
  assert.ok(notification.policies.notifications_select_own);
  assert.equal(notification.policies.notifications_update_own, undefined);
  assert.equal(notification.isRLSEnabled, true);
});

test("migration creates durable notification storage with read-only client access", async () => {
  const migration = await readFile(migrationUrl, "utf8");

  for (const expected of [
    'CREATE TABLE "notifications"',
    '"email_recipient" text',
    '"email_sender" text',
    '"email_first_attempt_at" timestamptz',
    'CHECK ("target_price" > 0)',
    'CHECK ("observed_price" > 0)',
    'CHECK (length("email_idempotency_key") BETWEEN 1 AND 256)',
    'CREATE POLICY "notifications_select_own"',
    "REVOKE ALL PRIVILEGES ON TABLE public.notifications FROM anon, authenticated",
    "GRANT SELECT ON TABLE public.notifications TO authenticated",
  ]) {
    assert.ok(migration.includes(expected), `migration must include: ${expected}`);
  }

  assert.doesNotMatch(migration, /CREATE POLICY "notifications_update_own"/);
  assert.doesNotMatch(migration, /GRANT INSERT|GRANT UPDATE|GRANT DELETE/i);
});
