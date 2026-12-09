// src/lib/portfolio/queries.ts
//
// Server-side portfolio queries.
//
// ─── Trust model ─────────────────────────────────────────────────────────
// These run through the Drizzle client, which bypasses RLS (see the warning
// in src/lib/db/index.ts). Every query MUST scope by userId explicitly.
// That's why getDefaultPortfolio() reads the session and filters by
// session.auth.id — the safety comes from the filter, not from RLS.
//
// ─── Why cache() ─────────────────────────────────────────────────────────
// The dashboard and portfolio pages both call getDefaultPortfolio and
// getHoldings. Wrapping in React's cache() means one DB round-trip per
// request regardless of how many components ask.
//
// Note: this is only safe because the cache is per-request (React's cache
// resets between requests). Module-level memoization would be a data leak.

import { cache } from "react";
import { and, asc, count, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { portfolios, holdings, type Portfolio, type Holding } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/get-current-user";
import { transactions, type Transaction } from "@/db/schema";

/**
 * A bounded page of transaction history, scoped to the authenticated owner
 * and selected portfolio.
 */
export interface TransactionPage {
  items: Transaction[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

const TRANSACTION_PAGE_SIZE = 100;

export const getTransactions = cache(
  async (
    portfolioId: string,
    requestedPage = 1
  ): Promise<TransactionPage> => {
    const session = await getCurrentUser();
    if (!session) {
      return {
        items: [],
        page: 1,
        pageSize: TRANSACTION_PAGE_SIZE,
        totalItems: 0,
        totalPages: 1,
      };
    }

    const where = and(
      eq(transactions.portfolioId, portfolioId),
      eq(transactions.userId, session.auth.id)
    );

    const [countResult] = await db
      .select({ totalItems: count() })
      .from(transactions)
      .where(where);

    const totalItems = Number(countResult?.totalItems ?? 0);
    const totalPages = Math.max(
      1,
      Math.ceil(totalItems / TRANSACTION_PAGE_SIZE)
    );
    const safeRequestedPage =
      Number.isSafeInteger(requestedPage) && requestedPage > 0
        ? requestedPage
        : 1;
    const page = Math.min(safeRequestedPage, totalPages);

    const items = await db
      .select()
      .from(transactions)
      .where(where)
      .orderBy(desc(transactions.executedAt), desc(transactions.ledgerSequence))
      .limit(TRANSACTION_PAGE_SIZE)
      .offset((page - 1) * TRANSACTION_PAGE_SIZE);

    return {
      items,
      page,
      pageSize: TRANSACTION_PAGE_SIZE,
      totalItems,
      totalPages,
    };
  }
);

/**
 * Full transaction ledger for portfolio-wide analytics.
 *
 * Unlike the paginated history view, this returns every ledger event so
 * lifetime invested totals and cumulative monthly charts never silently
 * omit older transactions. Always scope both owner and portfolio.
 */
export const getAllTransactions = cache(
  async (portfolioId: string): Promise<Transaction[]> => {
    const session = await getCurrentUser();
    if (!session) return [];

    return db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.portfolioId, portfolioId),
          eq(transactions.userId, session.auth.id)
        )
      )
      .orderBy(asc(transactions.executedAt), asc(transactions.ledgerSequence));
  }
);

/**
 * The user's default (first-created) portfolio.
 *
 * Onboarding creates one named "Main". If a user has multiple portfolios
 * (future feature), this returns the oldest, which is a stable default —
 * newer portfolios appear later in the list and won't silently become the
 * default on a fresh page load.
 *
 * Returns null when unauthenticated or when the portfolio was never
 * provisioned (trigger failure, manual user creation via Supabase dashboard).
 */
export const getDefaultPortfolio = cache(
  async (): Promise<Portfolio | null> => {
    const session = await getCurrentUser();
    if (!session) return null;

    const [portfolio] = await db
      .select()
      .from(portfolios)
      .where(eq(portfolios.userId, session.auth.id))
      .orderBy(portfolios.createdAt)
      .limit(1);

    return portfolio ?? null;
  }
);

/**
 * All holdings in a portfolio.
 *
 * Takes portfolioId rather than looking it up internally so callers that
 * already have the portfolio (almost all do — they render its name) don't
 * force a second lookup. Order by createdAt so the table order is stable
 * across reloads; sorting by value is done at render time.
 */
export const getHoldings = cache(
  async (portfolioId: string): Promise<Holding[]> => {
    const session = await getCurrentUser();
    if (!session) return [];

    // Double-scope by userId AND portfolioId. If portfolioId ever leaked
    // from another user (via a bug), the userId clause blocks access.
    return db
      .select()
      .from(holdings)
      .where(
        and(
          eq(holdings.portfolioId, portfolioId),
          eq(holdings.userId, session.auth.id)
        )
      )
      .orderBy(holdings.createdAt);
  }
);