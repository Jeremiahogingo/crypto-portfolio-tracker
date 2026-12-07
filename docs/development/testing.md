# Testing Strategy

## 1. Test layers

| Layer | Purpose | Current command/location |
|---|---|---|
| Pure unit tests | Decimal validation and ledger replay rules | `npm test`; `tests/portfolio-ledger.test.ts` |
| Analytics tests | Adjustment exclusion from cash-flow views | `npm test`; `tests/analytics-adjustments.test.ts` |
| PostgreSQL integration | Actual Drizzle/PostgreSQL writes, replay, constraints, rollback | `npm run test:db`; `tests/ledger-database.integration.ts` |
| Static checks | Type correctness and lint rules | `npx tsc --noEmit`, `npx eslint src tests` |
| Production compilation | Next.js route/build validation | `npm run build` |
| Dependency audit | Known advisories | `npm audit` / `npm audit --omit=dev` |

Component tests and browser E2E tests are not represented as configured suites
in the current package scripts. Add and document them when introduced.

## 2. Unit and analytics tests

```powershell
npm test
```

Alert-specific regression tests live in `tests/alerts-evaluation.test.ts`
and `tests/alerts-migrations.test.ts`. They are included in `npm test`.
These tests validate pure policy and migration metadata; they do not replace
database-backed concurrency, cross-user authorization, or live provider
integration tests.

The suite covers:

- BUY accumulation and weighted-average cost.
- SELL acquisition-cost removal and oversell rejection.
- ADJUSTMENT reset semantics and zero-quantity close.
- BUY events after a zero adjustment.
- Recorded `total_value` as the canonical BUY/ADJUSTMENT acquisition value.
- Decimal arithmetic, accepted scale, range, and database formatting.
- Sixteen-place transaction-total precision.
- Net invested, investment timeline, and monthly trading activity excluding
  adjustments.
- Above/below alert threshold crossing, disarming, and re-arming boundaries.
- Rejection of cached/fallback provenance and invalid alert prices.
- Cron Bearer-token validation and Resend transient/permanent retry policy.
- QStash signed-request validation, including signature integrity, body hash, canonical URL, signing-key rotation, token expiry, and authorization claims.
- Stable event idempotency-key generation and bounded retry-window rules.
- Upstream strict-fetch cache bypass, provider cooldown fail-closed behaviour,
  no-stale-fallback behaviour, and request-class deduplication.
- Drizzle migration journal/snapshot linkage, alert/notification constraints,
  RLS state, named foreign keys, and SELECT-only notification grants.

The M3 alert evaluator and email outbox have a dedicated PostgreSQL
acceptance suite (`npm run test:db:alerts`). It must run against a dedicated
staging/test database after migration 0007 is applied. The suite verifies
concurrent alert workers, user isolation, outbox claim/retry leases, and
notification delivery state constraints. CI requires the three M3 staging
secrets described below; missing secrets fail the workflow rather than
silently skipping acceptance coverage.

## 3. PostgreSQL integration tests

```powershell
npm run test:db
```

The integration script requires `DATABASE_URL` and an existing portfolio. It
uses a temporary random coin ID and exercises the actual Drizzle transaction,
portfolio lock, `ledger_sequence`, database constraints, and holding
projection. Each scenario is rolled back; the script also checks that test
ledger/holding rows are absent after rollback.

**Run this suite against a dedicated staging or test database, not a busy
production database.** The test selects an existing portfolio and acquires its
row lock. Rolled-back transactions also consume sequence values, so sequence
gaps are expected. The suite is not a load test and is not designed to run
concurrently with production activity.

## 4. M3 PostgreSQL alert acceptance tests

Run against a dedicated Supabase staging/test project after applying all
committed migrations:

```powershell
$env:M3_TEST_USER_A_ID = "<existing auth.users UUID for test user A>"
$env:M3_TEST_USER_B_ID = "<existing auth.users UUID for test user B>"
npm run test:db:alerts
```

The test requires `DATABASE_URL` and two distinct, existing Supabase Auth
user UUIDs. Use accounts created only for integration testing; do not use
production customer identities. The database connection must be able to
insert/delete fixture rows, set the `authenticated` role, and inspect the
Supabase `auth.users` table. Keep the credentials in `.env.local` or an
approved secret store; never commit them.

The suite creates uniquely named alerts and notifications and deletes its
fixtures in a `finally` block. It exercises the actual PostgreSQL transactions
and row locks while injecting deterministic market data and an in-memory
email sender. It does not call CoinGecko or Resend. It verifies:

- Two concurrent alert evaluators can create only one trigger notification.
- Disabled alerts are not evaluated or mutated.
- Provider outages do not create false trigger observations.
- Concurrent outbox workers claim and send a notification once.
- Transient delivery failures persist retry state and can later succeed.
- Expired processing leases can be reclaimed.
- Exhausted jobs are finalized without another provider call.
- The authenticated database role sees only its own notifications and cannot
  mutate email delivery state.

Run this only against a disposable/staging database. The integration script
deletes its own fixture rows and must not be pointed at a production database.
If the test process is interrupted before cleanup, remove only rows carrying
the unique `m3-integration-` coin ID prefix after verifying the fixture owner.

## 5. Required checks before a merge

```powershell
npm test
npm run test:db
npx tsc --noEmit
npx eslint src tests
npm run build
npm audit --omit=dev
```

If dependency changes are included, also inspect the full `npm audit` output,
review package-lock changes, and avoid `npm audit fix --force` without a
compatibility review.

## 6. Test design rules

- Keep accounting functions pure and deterministic.
- Use exact decimal strings in financial fixtures.
- Test the boundaries of every PostgreSQL numeric precision/scale.
- Include negative-path tests, not just successful writes.
- Verify rollback after a rejected mutation.
- Test equal event timestamps to verify `ledger_sequence` ordering.
- Use unique test asset identifiers; never reuse a real user's coin/position.
- Clean up or roll back all test data.
- Do not assert random sequence numbers are contiguous.
- Do not print secrets, auth tokens, or full database URLs in test output.
