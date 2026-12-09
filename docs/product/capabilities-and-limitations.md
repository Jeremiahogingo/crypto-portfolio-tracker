# Product Capabilities and Limitations

## 1. Current application areas

The production build currently contains routes for:

- Dashboard (`/`)
- Portfolio (`/portfolio`)
- Analytics (`/analytics`)
- Markets (`/markets`)
- News (`/news`)
- Alerts (`/alerts`)
- Notifications (`/notifications`)
- Watchlist (`/watchlist`)
- Settings (`/settings`)
- Onboarding (`/onboarding`)
- Login and signup (`/login`, `/signup`)
- Public market API routes under `/api/crypto/`

The exact UI and route implementation in `src/app/` is authoritative.

## 2. Portfolio capabilities

The data model supports profiles, portfolios, holdings, and a transaction/event
ledger. The current server-action flow resolves a user's default portfolio for
several operations. The schema can represent multiple portfolios; verify the
UI/action selection flow before describing full multi-portfolio switching as a
user-facing capability.

The ledger supports BUY, SELL, and ADJUSTMENT. A holding is a derived current
position. Users can edit or delete BUY/SELL events; each change runs under a
portfolio lock and replays the asset ledger. An edit that makes a later sale
invalid is rejected and rolled back. ADJUSTMENT events are corrected through
the holding workflow rather than edited as trades. A manual correction is kept
as an adjustment event; zero quantity closes the projection but retains history.

Transaction history is fetched in owner-scoped pages of 100 records. Search and
type filters apply to the currently displayed page. Portfolio-wide analytics
and cumulative investment timelines use the full ledger, not just the visible
history page. Multiple-portfolio selection is not yet a user-facing capability.

## 3. Market and news information

The market API adapter uses CoinGecko for markets, global statistics, and
trending information. The route layer uses cache revalidation and fallback
payloads. News is aggregated from RSS/Atom publishers and normalized into a
common article format. Partial feed failures are tolerated; fallback news is
used when all feeds fail.

These are cached market/news views, not exchange execution or guaranteed
real-time tick feeds.

## 4. Analytics semantics

Current position valuation uses current holding quantity, market price, and
cost basis. Net cash invested is derived from BUY value less SELL proceeds.
ADJUSTMENT changes the recorded position but is excluded from cash-flow
analytics and monthly buy/sell activity.

A transaction ledger by itself is not a complete historical account-value
series. Historical daily portfolio valuation requires timestamped price and
position snapshots or an equivalent historical data source. Do not market a
chart as historical portfolio value unless its data pipeline actually stores
and uses those snapshots.

The current accounting rule is weighted-average cost. It is not a tax-lot
engine and does not calculate FIFO/specific-identification tax obligations.

## 5. Alerts and notifications

Users can create and manage price-alert configurations and view durable in-app
notifications at `/notifications`. The protected scheduled worker evaluates
enabled alerts against a successful upstream CoinGecko response, then writes
the trigger state and notification in the same database transaction.

The worker intentionally fails closed: a fresh process cache hit, stale cached
quote, static fallback, missing price, or upstream error cannot trigger an
alert. Each alert is re-armed only after price moves back across its threshold.

Email delivery is implemented through Resend's API and a database outbox.
Delivery requires `RESEND_API_KEY` and a verified `RESEND_FROM_EMAIL`.
Transient failures are retried with the same stored request payload and
trigger-specific idempotency key, within a bounded retry window. When Resend
is not configured at trigger time, the in-app notification is still created
and the email status records that delivery was unavailable; that notification
is not automatically re-enqueued later.

The alert worker is scheduled independently of the application host.
QStash sends signed POST deliveries every five minutes. The deployment must
have its current and next signing keys configured and an exact public endpoint
URL. The QStash Free plan currently lists 1,000 messages per day; a five-minute
schedule consumes 288 deliveries daily before retries. A configured schedule
does not prove that the target database migration or runtime environment is
ready.
Push notifications are not implemented.

## 6. Explicit non-goals

The project is not documented as:

- A custodial wallet or key vault.
- A broker or exchange.
- An automated trading/execution engine.
- A tax-preparation/tax-lot accounting product.
- A guaranteed real-time market data terminal.

Exchange synchronization, CSV import/export, tax reports, snapshots, additional
providers, and push notifications should be treated as future work unless
present in the current source and deployment.
