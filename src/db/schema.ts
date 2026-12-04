
import { relations, sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  text,
  timestamp,
  numeric,
  boolean,
  integer,
  pgPolicy,
  index,
  serial,
  check,
  unique,
  foreignKey,
} from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";

// --------------------------------------------------
// Profiles
// --------------------------------------------------

export const profiles = pgTable(
  "profiles",
  {
    id: uuid("id")
      .primaryKey()
      .references(() => authUsers.id, { onDelete: "cascade" }),

    displayName: text("display_name"),
    avatarUrl: text("avatar_url"),
    currency: text("currency").notNull().default("USD"),

    /**
     * Set when the user finishes first-run onboarding.
     * Null means the account exists but hasn't been configured.
     */
    onboardedAt: timestamp("onboarded_at", { withTimezone: true }),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [
    pgPolicy("profiles_select_own", {
      for: "select",
      to: "authenticated",
      using: sql`auth.uid() = id`,
    }),

    pgPolicy("profiles_update_own", {
      for: "update",
      to: "authenticated",
      using: sql`auth.uid() = id`,
      withCheck: sql`auth.uid() = id`,
    }),
  ]
);

// --------------------------------------------------
// Portfolios
// --------------------------------------------------

export const portfolios = pgTable(
  "portfolios",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),

    name: text("name").notNull(),
    description: text("description"),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),

    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("portfolios_user_id_idx").on(table.userId),

    // PostgreSQL needs a unique constraint covering both referenced columns.
    // The primary key on id alone cannot serve as the target of the
    // composite foreign keys defined by holdings and transactions.
    unique("portfolios_id_user_id_unique").on(
      table.id,
      table.userId
    ),

    pgPolicy("portfolios_select_own", {
      for: "select",
      to: "authenticated",
      using: sql`auth.uid() = user_id`,
    }),

    pgPolicy("portfolios_insert_own", {
      for: "insert",
      to: "authenticated",
      withCheck: sql`auth.uid() = user_id`,
    }),

    pgPolicy("portfolios_update_own", {
      for: "update",
      to: "authenticated",
      using: sql`auth.uid() = user_id`,
      withCheck: sql`auth.uid() = user_id`,
    }),

    pgPolicy("portfolios_delete_own", {
      for: "delete",
      to: "authenticated",
      using: sql`auth.uid() = user_id`,
    }),
  ]
);

// --------------------------------------------------
// Holdings
// --------------------------------------------------

export const holdings = pgTable(
  "holdings",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    // Ownership is enforced through the composite foreign key below.
    portfolioId: uuid("portfolio_id").notNull(),

    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),

    coinId: text("coin_id").notNull(),
    symbol: text("symbol").notNull(),

    // Numeric precision preserves large crypto quantities and small prices.
    quantity: numeric("quantity", {
      precision: 28,
      scale: 8,
    }).notNull(),

    costBasis: numeric("cost_basis", {
      precision: 20,
      scale: 8,
    }).notNull(),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),

    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("holdings_portfolio_id_idx").on(table.portfolioId),
    index("holdings_user_id_idx").on(table.userId),
// The ledger can contain multiple transactions for a coin, but its
    // current position must have exactly one row per portfolio and coin.
    // PostgreSQL enforces this even when concurrent requests race to insert.
    unique("holdings_portfolio_coin_unique").on(
      table.portfolioId,
      table.coinId
    ),

    // A holding must reference a portfolio owned by the same user.
    // This remains enforced even when application-level authorization
    // or database RLS is bypassed.
    foreignKey({
      columns: [table.portfolioId, table.userId],
      foreignColumns: [portfolios.id, portfolios.userId],
      name: "holdings_portfolio_user_fk",
    }).onDelete("cascade"),

    pgPolicy("holdings_select_own", {
      for: "select",
      to: "authenticated",
      using: sql`auth.uid() = user_id`,
    }),

    pgPolicy("holdings_insert_own", {
      for: "insert",
      to: "authenticated",
      withCheck: sql`auth.uid() = user_id`,
    }),

    pgPolicy("holdings_update_own", {
      for: "update",
      to: "authenticated",
      using: sql`auth.uid() = user_id`,
      withCheck: sql`auth.uid() = user_id`,
    }),

    pgPolicy("holdings_delete_own", {
      for: "delete",
      to: "authenticated",
      using: sql`auth.uid() = user_id`,
    }),
  ]
);

// --------------------------------------------------
// Transactions
// --------------------------------------------------

export type TransactionType = "buy" | "sell" | "adjustment";

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    // Database-generated insertion order, used to break executedAt ties.
    ledgerSequence: serial("ledger_sequence").notNull(),

    // Ownership is enforced through the composite foreign key below.
    portfolioId: uuid("portfolio_id").notNull(),

    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),

    coinId: text("coin_id").notNull(),
    symbol: text("symbol").notNull(),

    type: text("type").$type<TransactionType>().notNull(),

    quantity: numeric("quantity", {
      precision: 28,
      scale: 8,
    }).notNull(),

    pricePerUnit: numeric("price_per_unit", {
      precision: 20,
      scale: 8,
    }).notNull(),

    // A scale-8 quantity multiplied by a scale-8 price can require scale 16.
    totalValue: numeric("total_value", {
      precision: 48,
      scale: 16,
    }).notNull(),

    executedAt: timestamp("executed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),

    notes: text("notes"),
  },
  (table) => [
    index("transactions_portfolio_id_idx").on(table.portfolioId),
    index("transactions_user_id_idx").on(table.userId),
    index("transactions_executed_at_idx").on(table.executedAt),

    // Supports chronological per-coin ledger reconstruction.
    index("transactions_ledger_replay_idx").on(
      table.portfolioId,
      table.coinId,
      table.userId,
      table.executedAt,
      table.ledgerSequence
    ),

    // Keeps the database-generated insertion sequence unique.
    unique("transactions_ledger_sequence_unique").on(
      table.ledgerSequence
    ),

    check(
      "transactions_type_check",
      sql`${table.type} IN ('buy', 'sell', 'adjustment')`
    ),

    // BUY and SELL require positive quantities. An adjustment may be zero.
    check(
      "transactions_quantity_check",
      sql`${table.quantity} > 0 OR (${table.type} = 'adjustment' AND ${table.quantity} = 0)`
    ),

    check(
      "transactions_nonnegative_values_check",
      sql`${table.pricePerUnit} >= 0 AND ${table.totalValue} >= 0`
    ),

    // A transaction must reference a portfolio owned by the same user.
    foreignKey({
      columns: [table.portfolioId, table.userId],
      foreignColumns: [portfolios.id, portfolios.userId],
      name: "transactions_portfolio_user_fk",
    }).onDelete("cascade"),

    pgPolicy("transactions_select_own", {
      for: "select",
      to: "authenticated",
      using: sql`auth.uid() = user_id`,
    }),

    pgPolicy("transactions_insert_own", {
      for: "insert",
      to: "authenticated",
      withCheck: sql`auth.uid() = user_id`,
    }),

    pgPolicy("transactions_update_own", {
      for: "update",
      to: "authenticated",
      using: sql`auth.uid() = user_id`,
      withCheck: sql`auth.uid() = user_id`,
    }),

    pgPolicy("transactions_delete_own", {
      for: "delete",
      to: "authenticated",
      using: sql`auth.uid() = user_id`,
    }),
  ]
);

// --------------------------------------------------
// Watchlist
// --------------------------------------------------

export const watchlistItems = pgTable(
  "watchlist_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),

    coinId: text("coin_id").notNull(),
    symbol: text("symbol").notNull(),

    addedAt: timestamp("added_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("watchlist_user_id_idx").on(table.userId),
// A user may have each coin only once in their watchlist.
    // This database constraint makes concurrent additions safe.
    unique("watchlist_user_coin_unique").on(
      table.userId,
      table.coinId
    ),

    pgPolicy("watchlist_select_own", {
      for: "select",
      to: "authenticated",
      using: sql`auth.uid() = user_id`,
    }),

    pgPolicy("watchlist_insert_own", {
      for: "insert",
      to: "authenticated",
      withCheck: sql`auth.uid() = user_id`,
    }),

    pgPolicy("watchlist_delete_own", {
      for: "delete",
      to: "authenticated",
      using: sql`auth.uid() = user_id`,
    }),
  ]
);

// --------------------------------------------------
// Alerts
// --------------------------------------------------

export const alerts = pgTable(
  "alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),

    coinId: text("coin_id").notNull(),
    symbol: text("symbol").notNull(),

    condition: text("condition").notNull(), // "above" | "below"

    targetPrice: numeric("target_price", {
      precision: 20,
      scale: 8,
    }).notNull(),

    enabled: boolean("enabled").notNull().default(true),

    // Evaluation state is updated transactionally with notification creation.
    // isArmed prevents repeated notifications while price remains beyond target.
    isArmed: boolean("is_armed").notNull().default(true),
    lastObservedPrice: numeric("last_observed_price", {
      precision: 20,
      scale: 8,
    }),
    lastEvaluatedAt: timestamp("last_evaluated_at", { withTimezone: true }),
    lastTriggeredAt: timestamp("last_triggered_at", { withTimezone: true }),
    triggerCount: integer("trigger_count").notNull().default(0),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("alerts_user_id_idx").on(table.userId),
    index("alerts_enabled_idx").on(table.enabled),
    index("alerts_evaluation_rotation_idx").on(
      table.enabled,
      table.lastEvaluatedAt,
      table.createdAt
    ),

    check(
      "alerts_condition_check",
      sql`${table.condition} IN ('above', 'below')`
    ),
    check(
      "alerts_target_price_check",
      sql`${table.targetPrice} > 0`
    ),
    check(
      "alerts_trigger_count_check",
      sql`${table.triggerCount} >= 0`
    ),

    pgPolicy("alerts_select_own", {
      for: "select",
      to: "authenticated",
      using: sql`auth.uid() = user_id`,
    }),

    pgPolicy("alerts_insert_own", {
      for: "insert",
      to: "authenticated",
      withCheck: sql`auth.uid() = user_id`,
    }),

    pgPolicy("alerts_update_own", {
      to: "authenticated",
      for: "update",
      using: sql`auth.uid() = user_id`,
      withCheck: sql`auth.uid() = user_id`,
    }),

    pgPolicy("alerts_delete_own", {
      for: "delete",
      to: "authenticated",
      using: sql`auth.uid() = user_id`,
    }),
  ]
).enableRLS();



// --------------------------------------------------
// Notifications and email outbox
// --------------------------------------------------

export type NotificationEmailStatus =
  | "pending"
  | "processing"
  | "sent"
  | "failed";

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),

    // Preserve notification history if the source alert is later deleted.
    alertId: uuid("alert_id").references(() => alerts.id, {
      onDelete: "set null",
    }),

    alertTriggerSequence: integer("alert_trigger_sequence").notNull(),

    coinId: text("coin_id").notNull(),
    symbol: text("symbol").notNull(),
    condition: text("condition").$type<"above" | "below">().notNull(),

    targetPrice: numeric("target_price", {
      precision: 20,
      scale: 8,
    }).notNull(),

    observedPrice: numeric("observed_price", {
      precision: 20,
      scale: 8,
    }).notNull(),

    title: text("title").notNull(),
    message: text("message").notNull(),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),

    readAt: timestamp("read_at", { withTimezone: true }),

    // The notification itself is the durable email outbox record.
    emailStatus: text("email_status")
      .$type<NotificationEmailStatus>()
      .notNull()
      .default("pending"),

    emailAttempts: integer("email_attempts").notNull().default(0),
    emailNextAttemptAt: timestamp("email_next_attempt_at", {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),

    // Snapshot recipient and sender so retries always reuse the same payload.
    emailRecipient: text("email_recipient"),
    emailSender: text("email_sender"),
    emailFirstAttemptAt: timestamp("email_first_attempt_at", { withTimezone: true }),
    emailLockedAt: timestamp("email_locked_at", { withTimezone: true }),
    emailSentAt: timestamp("email_sent_at", { withTimezone: true }),
    resendEmailId: text("resend_email_id"),
    emailIdempotencyKey: text("email_idempotency_key").notNull(),
    emailLastError: text("email_last_error"),
  },
  (table) => [
    index("notifications_user_created_idx").on(
      table.userId,
      table.createdAt.desc()
    ),
    index("notifications_email_queue_idx").on(
      table.emailStatus,
      table.emailNextAttemptAt
    ),

    unique("notifications_alert_sequence_unique").on(
      table.alertId,
      table.alertTriggerSequence
    ),
    unique("notifications_email_idempotency_key_unique").on(
      table.emailIdempotencyKey
    ),

    check(
      "notifications_condition_check",
      sql`${table.condition} IN ('above', 'below')`
    ),
    check(
      "notifications_email_status_check",
      sql`${table.emailStatus} IN ('pending', 'processing', 'sent', 'failed')`
    ),
    check(
      "notifications_email_attempts_check",
      sql`${table.emailAttempts} >= 0`
    ),
    check(
      "notifications_alert_sequence_check",
      sql`${table.alertTriggerSequence} > 0`
    ),
    check(
      "notifications_target_price_check",
      sql`${table.targetPrice} > 0`
    ),
    check(
      "notifications_observed_price_check",
      sql`${table.observedPrice} > 0`
    ),
    check(
      "notifications_email_idempotency_key_check",
      sql`length(${table.emailIdempotencyKey}) BETWEEN 1 AND 256`
    ),

    // Authenticated clients can read their own notifications. Mutations,
    // including read state and email delivery state, go through owner-scoped
    // server actions using the trusted server-side database connection.
    pgPolicy("notifications_select_own", {
      for: "select",
      to: "authenticated",
      using: sql`auth.uid() = user_id`,
    }),
  ]
).enableRLS();

// --------------------------------------------------
// Relations
// --------------------------------------------------

export const profilesRelations = relations(profiles, () => ({}));

export const portfoliosRelations = relations(portfolios, ({ many }) => ({
  holdings: many(holdings),
  transactions: many(transactions),
}));

export const holdingsRelations = relations(holdings, ({ one }) => ({
  // Both columns participate in the portfolio relationship so Drizzle's
  // relational query model matches the database ownership constraint.
  portfolio: one(portfolios, {
    fields: [holdings.portfolioId, holdings.userId],
    references: [portfolios.id, portfolios.userId],
  }),
}));

export const transactionsRelations = relations(
  transactions,
  ({ one }) => ({
    portfolio: one(portfolios, {
      fields: [transactions.portfolioId, transactions.userId],
      references: [portfolios.id, portfolios.userId],
    }),
  })
);

// --------------------------------------------------
// Inferred TypeScript model exports
// --------------------------------------------------

export type Profile = typeof profiles.$inferSelect;
export type NewProfile = typeof profiles.$inferInsert;

export type Portfolio = typeof portfolios.$inferSelect;
export type NewPortfolio = typeof portfolios.$inferInsert;

export type Holding = typeof holdings.$inferSelect;
export type NewHolding = typeof holdings.$inferInsert;

export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;

export type WatchlistItem = typeof watchlistItems.$inferSelect;
export type NewWatchlistItem = typeof watchlistItems.$inferInsert;

export type Alert = typeof alerts.$inferSelect;
export type NewAlert = typeof alerts.$inferInsert;

export type Notification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;
