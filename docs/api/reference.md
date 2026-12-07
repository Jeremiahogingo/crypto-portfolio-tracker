# API Reference

## 1. API design

The currently built HTTP API surface is focused on public market information
and news. Portfolio/profile/watchlist/alert mutations are implemented as
Next.js Server Actions, not as a separately versioned public REST API. Do not
invent or rely on REST paths for those mutations.

Base URL examples use the same origin as the Next.js application:

```text
http://localhost:3000
```

The public market endpoints are GET-only and do not accept user portfolio
records.

## 2. Common market response envelope

Market routes use an envelope of this form:

```json
{
  "data": "<route-specific normalized payload>",
  "meta": {
    "source": "cached",
    "fetchedAt": "2026-11-22T08:00:00.000Z",
    "count": 1
  }
}
```

For the CoinGecko-backed global, markets, and trending endpoints,
`meta.source` has three values:

| Value | Meaning |
|---|---|
| `live` | A successful HTTP response fetched from the provider for this request. |
| `cached` | A previously successful provider response reused from the process cache, either inside the freshness window or after an upstream refresh failure/rate-limit cooldown. |
| `fallback` | Static sample data returned because no acceptable successful provider response is available. |

For `cached` data, `fetchedAt` is the timestamp of the original successful
upstream request; it is not reset when the response is reused. For static
fallback data, `fetchedAt` is generated when the fallback response is built.
The timestamp is a retrieval indicator, not a claim about the market's exact
publication or exchange timestamp.

Clients must not treat HTTP 200 as proof of live data. Inspect `meta.source`
and `meta.fetchedAt` when displaying freshness or making calculations that
require a verified live quote.

## 3. Route catalog

| Method and path | Purpose | Upstream freshness / cache behaviour |
|---|---|---|
| `GET /api/crypto/global` | Aggregate market statistics | 120-second CoinGecko coordinator freshness |
| `GET /api/crypto/markets` | Normalized market coin list | 60-second CoinGecko coordinator freshness |
| `GET /api/crypto/search` | Coin catalogue metadata search | 300-second CoinGecko coordinator freshness |
| `GET /api/crypto/trending` | Trending assets | 300-second CoinGecko coordinator freshness |
| `GET /api/crypto/news` | Aggregated RSS/Atom news articles | 300-second news cache |

The global, markets, and trending handlers are dynamic and return
`Cache-Control: no-store, max-age=0`. Their successful upstream responses
are cached by the application-level coordinator, not by the Next.js route
response cache. The news route has a separate RSS/Atom feed aggregation and
cache implementation.

The route handler and shared TypeScript types remain authoritative if a
parameter or field changes.

### 3.1 `GET /api/crypto/global`

Returns normalized aggregate market information used for market overview
cards, including global market aggregates and dominance metrics.

- Query parameters: none.
- Upstream: CoinGecko global endpoint.
- Coordinator freshness: 120 seconds.
- Maximum stale age: 15 minutes.
- Failure behaviour: a previous successful response is returned as
  `cached` while it remains within the stale-age limit. If no usable
  successful response exists, the handler returns the local `fallbackGlobal`
  payload with `meta.source = "fallback"`.

Example:

```bash
curl http://localhost:3000/api/crypto/global
```

### 3.2 `GET /api/crypto/markets`

Returns normalized market coin records. It fronts CoinGecko's markets endpoint.

| Query parameter | Default | Behaviour |
|---|---|---|
| `vs_currency` | `usd` | Quote currency; normalized to lowercase |
| `per_page` | `100` | Integer page size from 1–250 |
| `page` | `1` | One-indexed positive integer page |
| `ids` | omitted | Comma-separated CoinGecko IDs; validated, normalized, and limited to 250 |
| `order` | `market_cap_desc` | Supported market order |
| `sparkline` | `false` | Enabled only when value is `true` |

The upstream request asks for 24-hour percentage change. Invalid or duplicated
parameters are rejected before a provider request is made.

- Upstream: CoinGecko `/coins/markets`.
- Coordinator freshness: 60 seconds.
- Maximum stale age: 15 minutes.
- Cache key: complete upstream URL, including currency, ordering, pagination,
  ID selection, and sparkline parameters.
- Failure behaviour: the coordinator first attempts a previous successful
  response marked `cached`. If none is usable, the handler returns
  `selectFallbackMarkets(parsed.data)`, preserving requested IDs, ordering,
  and pagination, with `meta.source = "fallback"`.

Example:

```bash
curl "http://localhost:3000/api/crypto/markets?vs_currency=usd&per_page=50&page=1&ids=bitcoin,ethereum&sparkline=true"
```

### 3.3 `GET /api/crypto/search`

Searches CoinGecko's coin catalogue by name, symbol, or CoinGecko asset ID.
This endpoint returns catalogue metadata only; it does not invent or infer a
current quote. The UI fetches market data separately from
`GET /api/crypto/markets` using the selected result's ID.

| Query parameter | Required | Behaviour |
|---|---|---|
| `query` | yes | Trimmed search text from 2 to 100 characters |

Duplicate query parameters and control characters are rejected before the
provider request is made.

- Upstream: CoinGecko `/search`.
- Coordinator freshness: 300 seconds.
- Cache key: the complete search URL, including the normalized query.
- Failure behaviour: a small bundled sample catalogue is searched and
  returned with `meta.source = "fallback"`. This is not the full catalogue
  and must be shown as sample data, not as a definitive no-match result.

Example:

```bash
curl "http://localhost:3000/api/crypto/search?query=bitcoin"
```

The client debounces interactive searches and caches search metadata for
five minutes. For a selected search result page, current prices and market
statistics are requested separately in batches of no more than 50 asset IDs.

### 3.4 `GET /api/crypto/trending`

Returns the current trending-asset list (the upstream adapter describes the
most-searched assets over the preceding 24 hours).

- Query parameters: none.
- Upstream: CoinGecko trending search endpoint.
- Coordinator freshness: 300 seconds.
- Maximum stale age: 15 minutes.
- Failure behaviour: a previous successful response is returned as
  `cached` while usable; otherwise local fallback trending data is returned
  with `meta.source = "fallback"`.

Example:

```bash
curl http://localhost:3000/api/crypto/trending
```

### 3.5 `GET /api/crypto/news`

Returns normalized news articles aggregated from RSS/Atom sources.

| Query parameter | Default | Behaviour |
|---|---|---|
| `limit` | `30` | Integer result limit from 1–50 |

The aggregator fetches configured RSS/Atom sources independently, tolerates
partial failures, normalizes records, de-duplicates by article URL, sorts
newest-first, and limits the result. When every source fails, the route returns
local fallback articles with `meta.source = "fallback"`.

- Upstream: configured RSS/Atom feeds.
- Cache: 300 seconds, managed by the news route/adapter.
- This endpoint does not use the CoinGecko request coordinator.

Example:

```bash
curl "http://localhost:3000/api/crypto/news?limit=20"
```

## 4. CoinGecko request coordination

The server-side adapter in `src/lib/api/coingecko.ts` delegates requests to
`src/lib/api/upstream-coordinator.ts`.

### 4.1 Successful-response caching

- Freshness is endpoint-specific: global 120 seconds, markets 60 seconds,
  coin catalogue search 300 seconds, trending 300 seconds.
- A successful response is stored with its original retrieval timestamp.
- A fresh response is reused without another provider request.
- Cache keys include the complete provider URL, so semantically different
  market queries use separate cache entries.
- The cache is bounded to 256 entries and expired entries are pruned.
- A successful response can be served as stale data for up to 15 minutes if
  a refresh fails.

The Markets page refreshes market quote data every 60 seconds, global
statistics every 120 seconds, and trending data every 300 seconds while the
page is visible. Background polling is disabled in hidden tabs. Catalogue
search is debounced and uses a five-minute React Query cache rather than
polling on every keystroke.

### 4.2 Request deduplication

Concurrent requests with the same complete provider URL share one in-flight
operation. Different endpoint/query keys remain independent, except that all
CoinGecko keys share the rate-limit cooldown.

### 4.3 HTTP 429 and `Retry-After`

Any CoinGecko HTTP 429 starts or extends one process-wide provider cooldown.
The coordinator understands:

- Non-negative integer delta-seconds, such as `Retry-After: 30`.
- HTTP-date values, such as `Retry-After: Sun, 22 Nov 2026 08:30:00 GMT`.

Missing, malformed, negative, fractional, or unsafe delta-seconds use the
60-second default cooldown. While the cooldown is active, no new CoinGecko
request is started by that coordinator. A usable stale success is returned as
`cached`; otherwise the API route falls back to its static sample data.

### 4.4 Deployment boundary

The coordinator is process-local. Its cache, in-flight request map, and
cooldown are shared by requests handled by the same Node.js process and the
singleton is retained across Next.js development hot reloads.

It is **not** a distributed cache or rate limiter. Multiple server processes,
serverless instances, regions, or independent deployments can each have their
own cache and cooldown. If a production deployment needs one coordinated
provider quota across replicas, introduce a shared cache and atomic
distributed cooldown (for example, through Redis or a database-backed
coordination service) and test its failure semantics.

The coordinator uses server memory only. The CoinGecko key never includes the
API credential, and the credential remains in a server-side request header.
The public market Route Handlers explicitly disable response caching so
client/intermediary caches do not obscure the `meta.source` contract.

## 5. Mutation interfaces: Server Actions

User-owned mutations are server-side functions under `src/lib/actions/`.
They are invoked by Next.js forms/components and participate in the App Router
request lifecycle. They are not documented as stable external REST endpoints.

Current action areas include:

- Holdings: create a quick-add BUY, correct a position through an ADJUSTMENT,
  and explicitly delete a holding with its associated history.
- Transactions: create BUY/SELL events and delete events with ledger replay.
- Profiles: onboarding completion and profile updates.
- Watchlist: add/remove entries using the authenticated user identity.
- Alerts: create, toggle, and delete user-owned alert configurations.

When adding a Server Action, document its input schema, result union, required
session, owner scope, transaction boundary, cache revalidation, and error
behaviour in the action module and tests. Do not copy an implementation detail
into this public HTTP route table.

### 5.1 Protected scheduled alert worker

`POST /api/cron/alerts` is the QStash scheduled worker entry point,
invoked at a five-minute cadence. It evaluates up to 100 enabled alerts from
a strict upstream-only CoinGecko request, creates in-app notifications
transactionally, and then drains up to 20 pending Resend email outbox records.
`GET` is reserved for authenticated manual invocation.

Scheduled requests use `POST` and QStash's `Upstash-Signature`
JWT. The handler validates the HMAC-SHA256 signature and both rotating
signing keys, the issuer, exact `QSTASH_ENDPOINT_URL`, expiry/not-before
timestamps, and raw request-body hash. It does not require optional JWT
header/type or `iat`/`jti` claims. Set
`QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, and
`QSTASH_ENDPOINT_URL` in the server-only environment.

`GET` remains for manual operations and requires
`Authorization: Bearer <CRON_SECRET>`. A manual `POST` may use the same
Bearer authentication when no QStash signature header is present. The
shared secret must contain at least 32 characters and is compared in
constant time. Never expose it in browser code, query parameters, URLs,
or logs.

Alert evaluation bypasses both fresh and stale market cache entries. If
CoinGecko is in cooldown, returns an error, or does not provide a positive
finite price for an asset, that asset is skipped and no trigger is created.
Public market endpoints may return cached/fallback values for display, but
those values are never accepted as verified alert prices.

The worker's email delivery stage runs even when market evaluation fails, so
already persisted notifications can continue delivery during provider outages.
The database outbox stores the sender, recipient, message, attempt timestamp,
and a trigger-specific Resend idempotency key. Transient failures use bounded
exponential retry; retries stop before Resend's 24-hour idempotency retention
window ends. Permanent failures and expired/exhausted jobs are marked failed
for operational review.

This route is internal operational infrastructure, not a public application
API for browser clients.

## 6. Error and fallback contract

The public market routes are designed to degrade gracefully. Upstream failures
may produce an HTTP success response containing cached or static fallback data.
Therefore:

- Check `meta.source` rather than treating HTTP 200 as proof of live data.
- Treat upstream data as untrusted external input and normalize it before use.
- Keep API credentials in server-only environment variables.
- Do not include tokens, full upstream URLs containing secrets, or connection
  strings in logs.
- Do not use cached or fallback quotes as verified financial prices. Portfolio
  valuation code must retain its explicit price-provenance requirements.

Server Actions should return typed success/error results for expected
validation and ownership failures. Unexpected failures should be logged
server-side with safe context and returned as generic user-facing messages.

## 7. Adding an API route

1. Add a route under `src/app/api/` with an explicit HTTP method.
2. Validate and bound all query/body inputs.
3. Reuse an adapter from `src/lib/api/`; keep provider-specific payloads out
   of components.
4. Normalize the response into a shared type under `src/types/`.
5. Define cache behaviour deliberately; never share-cache private user data.
6. Define failure and fallback semantics and expose source metadata if
   fallback is possible.
7. Add route tests and update this reference.
