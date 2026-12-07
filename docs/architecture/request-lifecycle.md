# Request and Data Flows

## 1. Authenticated page request

1. The browser requests a Next.js route.
2. The request proxy/interception layer runs according to `src/proxy.ts`.
3. A Server Component or server-side query requests the current user through
   `getCurrentUser()`.
4. The request-scoped Supabase server client reads the session from cookies and
   calls `auth.getUser()` to verify the user with Supabase.
5. If no user is returned, protected content/actions must not proceed.
6. The profile is loaded using the verified user ID. Onboarding state is
   handled by the route/layout logic.
7. User-owned data queries include the authenticated `userId` and any relevant
   portfolio identifier in their predicates.

A decoded client-side token or a user ID submitted in a form is not sufficient
authorization. The server must verify the session for the request.

## 2. Public market-data request

### CoinGecko-backed routes

1. The client calls a same-origin GET Route Handler under `/api/crypto/`.
2. The handler parses and validates user-controlled query parameters.
3. A server-side CoinGecko adapter builds the complete provider URL and
   delegates to the process-level `UpstreamRequestCoordinator`.
4. The coordinator checks the endpoint-specific freshness cache. Fresh
   responses are returned without another provider request.
5. Concurrent requests with the same URL share one in-flight operation.
6. When a request is needed, the coordinator calls CoinGecko with a bounded
   timeout. A successful response is stored with its original retrieval time.
7. A 429 response starts or extends a provider-wide cooldown shared by global,
   markets, and trending endpoints. The coordinator parses `Retry-After`
   seconds or HTTP-date values and uses a safe default when the header is
   missing or malformed.
8. During cooldown, or after another upstream failure, a prior successful
   response may be served as `cached` if it is no older than 15 minutes.
   Without an acceptable cached response, the Route Handler returns its
   static sample fallback with `meta.source = "fallback"`.
9. The handler returns `data` and `meta`. `meta.source` is `live`,
   `cached`, or `fallback`; cached responses retain the original
   `fetchedAt` timestamp.

The market Route Handlers are dynamic and return `Cache-Control: no-store`.
The successful-response cache lives in the coordinator, not in the Next.js
route response cache. Its cache, in-flight map, and cooldown are process-local.
They do not coordinate across independent server processes or serverless
instances.

### News routes

The news Route Handler calls the RSS/Atom aggregation adapter. It fetches
configured feeds independently, tolerates partial failures, normalizes and
deduplicates articles, and uses local fallback articles if every feed fails.
Its caching is separate from the CoinGecko coordinator.

These are public market-information endpoints. They must not be repurposed to
return user-specific portfolio data without adding explicit authentication,
authorization, and cache isolation.

## 3. Add a BUY or SELL

1. A Client Component submits a FormData payload to the transaction Server
   Action.
2. The action verifies the current user.
3. Zod validates required identifiers, event type, timestamps, and notes.
4. Decimal strings are parsed directly by the decimal utility. They are not
   converted through JavaScript `Number` before validation.
5. The action resolves the user's default portfolio server-side.
6. A database transaction acquires the portfolio row lock.
7. The transaction row is inserted with session-derived `userId`, calculated
   `totalValue`, and database-generated `ledger_sequence`.
8. The ledger is read in `executed_at`, then `ledger_sequence` order and replayed.
9. The derived holding is inserted, updated, or deleted.
10. The DB transaction commits; the UI path is revalidated.

If replay rejects an oversell or any write fails, the database transaction is
rolled back and the action returns an error.

## 4. Correct a holding

A holding edit is not a direct write to the derived `holdings` row. The action:

1. Verifies the current user and validates the holding ID and decimal inputs.
2. Looks up the owning portfolio without first taking a holding-row lock.
3. Locks the owning portfolio row, then re-reads the holding with ownership
   predicates.
4. Inserts an `adjustment` ledger event containing the corrected absolute
   quantity and average cost basis.
5. Replays the ledger and updates/deletes the holding projection.
6. Commits both event and projection together.

A zero-quantity adjustment closes the position while preserving previous
transactions. It is not equivalent to the explicit delete-holding operation.

## 5. Delete a ledger event

1. Verify the user and locate the event within their ownership scope.
2. Acquire the portfolio lock before the write.
3. Re-read the event after acquiring the lock.
4. Delete it with user and portfolio predicates.
5. Replay the remaining ledger.
6. If a later SELL becomes invalid, throw and roll back the deletion.

## 7. Scheduled alert evaluation and notification delivery

1. QStash sends a signed `POST /api/cron/alerts` at the configured
   five-minute cadence.
2. The route verifies the `Upstash-Signature` against the raw request body,
   exact configured endpoint URL, issuer, time claims, and current/next
   signing keys. Manual `GET` requests use the constant-time
   `CRON_SECRET` Bearer check.
3. The evaluator selects a bounded batch of enabled alerts in
   least-recently-evaluated order. It requests their prices using the strict
   upstream-only CoinGecko mode; it does not accept a coordinator cache hit,
   stale cached response, or static fallback.
4. If CoinGecko is rate-limited or unavailable, no trigger state is changed.
   The attempted batch timestamp is advanced so other alerts can be selected
   on subsequent runs.
5. For each returned positive finite price, a database transaction locks the
   alert row with `FOR UPDATE`, re-reads its current armed state, and
   evaluates the crossing again.
6. The transaction updates the alert's armed state and trigger sequence and
   inserts an owner-scoped notification/outbox row atomically. A failed
   notification insert rolls back the alert state change.
7. The email worker claims a bounded batch with one atomic
   `FOR UPDATE SKIP LOCKED` update, sends the stored sender/recipient/body
   through Resend, and records sent/retry/failed state. Each trigger event has
   one stable idempotency key; retries stop before Resend's 24-hour key
   retention expires.
8. The notification page reads only the current user's rows. Authenticated
   database clients have SELECT-only privileges; read-state writes are
   performed through owner-scoped Server Actions on the trusted server path.

Alert evaluation and email delivery run as independent stages. A CoinGecko
outage does not prevent already-persisted email notifications from being
delivered. Missing Resend configuration does not prevent in-app notifications
from being created, but email is recorded as unavailable for that trigger.

## 8. Failure semantics

| Failure | Expected behaviour |
|---|---|
| No valid Supabase user | Reject protected operation; do not read/mutate user data |
| Invalid form data | Return validation error; no DB write |
| Decimal input exceeds precision/range | Reject before persistence |
| Portfolio not found/owned | Reject without disclosing another user's records |
| Oversell during replay | Roll back the transaction |
| Deletion makes later sale invalid | Roll back the deletion |
| CoinGecko unavailable | Market route may return fallback data and mark `meta.source` |
| Some RSS feeds unavailable | Aggregator may return successful feeds; fallback is used when all fail |
| All news feeds unavailable | Return fallback news with `meta.source = "fallback"` |

