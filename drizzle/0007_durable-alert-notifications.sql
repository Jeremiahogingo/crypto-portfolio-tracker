ALTER TABLE "alerts"
  ADD COLUMN "is_armed" boolean NOT NULL DEFAULT true,
  ADD COLUMN "last_observed_price" numeric(20, 8),
  ADD COLUMN "last_evaluated_at" timestamptz,
  ADD COLUMN "last_triggered_at" timestamptz,
  ADD COLUMN "trigger_count" integer NOT NULL DEFAULT 0;
--> statement-breakpoint

ALTER TABLE "alerts"
  ADD CONSTRAINT "alerts_condition_check" CHECK ("condition" IN ('above', 'below')),
  ADD CONSTRAINT "alerts_target_price_check" CHECK ("target_price" > 0),
  ADD CONSTRAINT "alerts_trigger_count_check" CHECK ("trigger_count" >= 0);
--> statement-breakpoint

CREATE INDEX "alerts_evaluation_rotation_idx"
  ON "alerts" ("enabled", "last_evaluated_at", "created_at");
--> statement-breakpoint

CREATE TABLE "notifications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL,
  "alert_id" uuid,
  "alert_trigger_sequence" integer NOT NULL,
  "coin_id" text NOT NULL,
  "symbol" text NOT NULL,
  "condition" text NOT NULL,
  "target_price" numeric(20, 8) NOT NULL,
  "observed_price" numeric(20, 8) NOT NULL,
  "title" text NOT NULL,
  "message" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "read_at" timestamptz,
  "email_status" text NOT NULL DEFAULT 'pending',
  "email_attempts" integer NOT NULL DEFAULT 0,
  "email_next_attempt_at" timestamptz NOT NULL DEFAULT now(),
  "email_recipient" text,
  "email_sender" text,
  "email_first_attempt_at" timestamptz,
  "email_locked_at" timestamptz,
  "email_sent_at" timestamptz,
  "resend_email_id" text,
  "email_idempotency_key" text NOT NULL,
  "email_last_error" text,
  CONSTRAINT "notifications_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES auth.users("id")
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "notifications_alert_id_alerts_id_fk"
    FOREIGN KEY ("alert_id") REFERENCES public."alerts"("id")
    ON DELETE SET NULL ON UPDATE NO ACTION,
  CONSTRAINT "notifications_alert_sequence_check"
    CHECK ("alert_trigger_sequence" > 0),
  CONSTRAINT "notifications_condition_check"
    CHECK ("condition" IN ('above', 'below')),
  CONSTRAINT "notifications_target_price_check"
    CHECK ("target_price" > 0),
  CONSTRAINT "notifications_observed_price_check"
    CHECK ("observed_price" > 0),
  CONSTRAINT "notifications_email_status_check"
    CHECK ("email_status" IN ('pending', 'processing', 'sent', 'failed')),
  CONSTRAINT "notifications_email_attempts_check"
    CHECK ("email_attempts" >= 0),
  CONSTRAINT "notifications_email_idempotency_key_check"
    CHECK (length("email_idempotency_key") BETWEEN 1 AND 256),
  CONSTRAINT "notifications_alert_sequence_unique"
    UNIQUE ("alert_id", "alert_trigger_sequence"),
  CONSTRAINT "notifications_email_idempotency_key_unique"
    UNIQUE ("email_idempotency_key")
);
--> statement-breakpoint

CREATE INDEX "notifications_user_created_idx"
  ON "notifications" ("user_id", "created_at" DESC);
--> statement-breakpoint

CREATE INDEX "notifications_email_queue_idx"
  ON "notifications" ("email_status", "email_next_attempt_at");
--> statement-breakpoint

ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

REVOKE ALL PRIVILEGES ON TABLE public.notifications FROM anon, authenticated;
--> statement-breakpoint

GRANT SELECT ON TABLE public.notifications TO authenticated;
--> statement-breakpoint

CREATE POLICY "notifications_select_own" ON "notifications"
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
