
# Deployment Guide

## 1. Deployment model

The application is a Next.js App Router deployment backed by Supabase Auth
and Supabase PostgreSQL.

The Next.js application and database are separate operational components.

This guide is host-neutral. Add provider-specific build, domain, caching,
secret-store and rate-limiting steps in the deployment platform configuration
rather than hard-coding one host into application documentation.

## 2. Required configuration

Configure these variables in the deployment platform's encrypted
environment or secret store.

| Variable | Required | Exposure |
|---|---|---|
| NEXT_PUBLIC_SUPABASE_URL | Yes | Public |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | Yes | Public |
| DATABASE_URL | Yes | Server only |
| COINGECKO_BASE_URL | No | Server only |
| COINGECKO_DEMO_API_KEY | No | Server only |
| CRON_SECRET | Optional; manual GET/POST operations only | Server only |
| QSTASH_CURRENT_SIGNING_KEY | Yes for QStash scheduling | Server only |
| QSTASH_NEXT_SIGNING_KEY | Yes for QStash scheduling | Server only |
| QSTASH_ENDPOINT_URL | Yes for QStash scheduling | Server only |
| RESEND_API_KEY | No; required for email delivery | Server only |
| RESEND_FROM_EMAIL | No; required with RESEND_API_KEY | Server only |

### Supabase configuration

`NEXT_PUBLIC_SUPABASE_URL` must point to the Supabase project root.

Production deployments must use HTTPS.

`NEXT_PUBLIC_SUPABASE_ANON_KEY` is the public Supabase client key.
It is not a substitute for database authorization or Row Level Security.

### Database configuration

`DATABASE_URL` must use a PostgreSQL connection URL:

- `postgres://`
- `postgresql://`

This variable is server-only.

The Drizzle connection may operate with a PostgreSQL role that bypasses RLS.
Every user-facing database query must therefore enforce ownership explicitly.

Never expose this variable through a `NEXT_PUBLIC_` variable or browser code.

### CoinGecko configuration

`COINGECKO_BASE_URL` is optional and defaults to:

`https://api.coingecko.com/api/v3`

Production custom endpoints must use HTTPS.

`COINGECKO_DEMO_API_KEY` is optional. When configured, it is sent only
from the server-side API client.

### M3 preview deployment

Deploy the M3 pull-request branch `feature/m3-alert-delivery` as a Vercel
**Preview** deployment. The production branch is `main`; a deployment log
showing `Branch: main` is a production-branch deployment, not the feature
preview required for M3 staging verification.

In Vercel Project Settings → Environment Variables, add the following
variables with the **Preview** environment selected and the Git branch scoped
to `feature/m3-alert-delivery`:

| Variable | Value source |
|---|---|
| `DATABASE_URL` | PostgreSQL connection URL for the dedicated staging Supabase project |
| `NEXT_PUBLIC_SUPABASE_URL` | URL of that same staging Supabase project |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public anon key from that same staging Supabase project |

All three must point to the same staging project. Do not use the production
database or production Supabase public credentials for this preview. Do not
use the placeholder CI database URL; it exists only for GitHub's build job.

The Next.js build evaluates server and public environment validation while
collecting API route configuration. Consequently, `DATABASE_URL`,
`NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY` must be set
before the Preview build starts, even though the worker is not invoked during
the build.

After Vercel creates the branch preview URL, set these additional Preview
variables for the same branch:

- `QSTASH_CURRENT_SIGNING_KEY` and `QSTASH_NEXT_SIGNING_KEY` from the
  same QStash region/account.
- `QSTASH_ENDPOINT_URL` to the exact HTTPS branch-preview URL followed by
  `/api/cron/alerts`.
- `RESEND_API_KEY` and `RESEND_FROM_EMAIL` if real email delivery is part
  of the staging smoke test.

The QStash endpoint URL is validated during build, so redeploy after adding
these variables. Environment-variable edits apply to new deployments only;
they do not update an already-created Preview deployment.

Do not add a production QStash schedule or promote the Preview deployment
until the staging smoke tests have passed.

### Privileged Supabase access

The application currently does not require `SUPABASE_SERVICE_ROLE_KEY`.

Do not configure or introduce a service-role key unless a reviewed
administrative feature genuinely requires it.

Never expose service-role credentials in browser code.

### Alert scheduler and email delivery

The application host does not need to provide cron execution. Use
[Upstash QStash](https://upstash.com/docs/qstash/features/schedules) to send
a signed HTTP `POST` to the deployed endpoint every five minutes. QStash
supports one-minute schedule resolution and request signing.

For each staging/production deployment, configure these server-only
environment variables:

- `QSTASH_CURRENT_SIGNING_KEY`: current signing key from the QStash console.
- `QSTASH_NEXT_SIGNING_KEY`: next signing key from the QStash console.
- `QSTASH_ENDPOINT_URL`: exact public URL of this deployment's
  `/api/cron/alerts` route, for example
  `https://<staging-host>/api/cron/alerts`.

Configure both signing keys together. The endpoint URL must use HTTPS and
must not contain query parameters. Requests are accepted only when the
QStash JWT HMAC-SHA256 signature, issuer, destination URL, expiry,
not-before time, and SHA-256 hash of the raw request body are valid.
Optional JWT `typ`, `iat`, and `jti` claims are not required by the receiver.
Both keys are accepted during key rotation.

Create one schedule from the QStash Console or with its schedule
API. The following PowerShell example uses a stable staging schedule ID and
reads the QStash API token from a local variable (never commit it). Set `QSTASH_API_URL` to the region selected for your QStash account. The
EU region is `https://qstash-eu-central-1.upstash.io` (also available as
`https://qstash.upstash.io`); the US region is
`https://qstash-us-east-1.upstash.io`. Each region is independent, so your
API token, signing keys, and schedule must all belong to the same region:

```powershell
$destination = [uri]::EscapeDataString($env:QSTASH_ENDPOINT_URL)
$qstashApiUrl = if ($env:QSTASH_API_URL) {
  $env:QSTASH_API_URL.TrimEnd("/")
} else {
  "https://qstash.upstash.io"
}

$headers = @{
  Authorization = "Bearer $env:QSTASH_TOKEN"
  "Content-Type" = "application/json"
  "Upstash-Cron" = "*/5 * * * *"
  "Upstash-Schedule-Id" = "crypto-portfolio-tracker-alerts-staging"
  "Upstash-Method" = "POST"
  "Upstash-Retries" = "3"
}

Invoke-RestMethod -Method Post `
  -Uri "$qstashApiUrl/v2/schedules/$destination" `
  -Headers $headers `
  -Body "{}"
```

The destination URL is URL-encoded as the schedule API path parameter.
Keep the same schedule ID when updating this staging schedule. Use a
different ID for production and do not create it until production is
intentionally released. Verify the returned destination, method, cron
expression, retry count, and schedule ID in the QStash Console.

The QStash API token is needed only by an administrator creating or managing
the schedule. It is not required by the application worker and must not be
placed in the application environment. Do not forward the token to the
destination endpoint. Keep the signing keys in the deployment secret store.

`CRON_SECRET` is optional and retained for manual/operational invocations:
`GET /api/cron/alerts` and a `POST` without an `Upstash-Signature` header
require `Authorization: Bearer <CRON_SECRET>`. QStash requests use signed
POSTs, not the shared manual secret. Do not put secrets in URLs or query
strings.

The current QStash Free plan lists 1,000 messages per day. A five-minute
schedule uses 288 scheduled deliveries per day before any retries; each
retry counts as an additional message. Free-plan limits and absence of an
uptime SLA should be considered before relying on this for production
notifications. See [QStash pricing](https://upstash.com/pricing/qstash).

Email delivery uses Resend. Configure `RESEND_API_KEY` and a verified
`RESEND_FROM_EMAIL` sender. When these are absent, in-app notifications are
still created, but email delivery is marked unavailable and is not queued for
later automatic sending. Never commit real values.

The GitHub Actions M3 acceptance step requires repository Actions secrets
`M3_DATABASE_URL`, `M3_TEST_USER_A_ID`, and `M3_TEST_USER_B_ID`. Point the
database URL at a dedicated staging/test Supabase database and use two
dedicated Auth test-user UUIDs. The workflow fails if any secret is missing;
do not use production customer identities or paste database credentials into
CI logs.

The worker runs alert evaluation and email delivery as independent stages.
Alert evaluation requires a successful upstream CoinGecko response and does
not use fresh-cache, stale-cache, or fallback quotes. The database migration
must be applied before deploying this worker version.

### Environment files

`.env.example` is the committed configuration template.

`.env.local` and other real environment files must remain ignored by Git.

Never commit passwords, database URLs, API keys or other secret values.

Keep production and preview/staging configuration separate. Never use a
production database URL for a preview deployment unless that is an
explicitly reviewed operational decision.

The application validates required environment values and rejects malformed
or insecure production service URLs.

## 3. Recommended release sequence

1. Review the release diff, tests, migration SQL and dependency changes.
2. Ensure a recoverable database backup exists.
3. Apply pending Drizzle migrations to the intended database.
4. Verify expected migration IDs, columns, indexes, constraints and
   sequence defaults.
5. Build the Next.js application from the same commit.
6. Deploy the application and configure its environment.
7. Run smoke tests for authentication, onboarding, portfolio reads,
   market APIs and non-destructive page flows.
8. Observe application logs, database connectivity, upstream fallback
   frequency and latency.

For schema changes, ensure the previous application version remains
compatible with the expanded schema during rolling deployment.
Use expand/migrate/contract when a change cannot be applied safely in one step.

## 4. Build and runtime commands

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm start
```

The build was validated during development with Node `24.22.2`
and Next.js `16.4.6`.

Verify the actual versions installed from the lockfile and deployment
runtime before release.

## 5. Database release controls

- Generate and commit migrations before deployment.
- Review SQL and snapshots; never rely on an implicit production schema push.
- Apply migrations once through the release process.
- Preserve the migration journal and hashes.
- Verify RLS, constraints, unique indexes and required sequence defaults
  after relevant migrations.
- Use a restricted operational process for production database access.
- Maintain recoverable database backups.

## 6. Cache, routing and HTTP security

The market-data API uses route and fetch revalidation.

Confirm cache headers and host behaviour after deployment.
Never place user-specific responses in a public or shared cache.

The application proxy handles session refresh and protected-page redirects.
It is not the authorization boundary; Server Actions, database queries and
Route Handlers must apply their own access controls.

Public market and news API routes intentionally expose public data.
They validate their inputs and must not expose private user information.

HTTP security headers are configured through `next.config.ts`.

Content Security Policy and distributed rate limiting require separate
validation against the application's resource dependencies and deployment
platform.

## 7. Deployment acceptance checklist

- [ ] Production secrets configured in the host's secret store.
- [ ] No secrets committed or exposed in browser bundles.
- [ ] Environment validation succeeds.
- [ ] Migration history is current and matches the release.
- [ ] RLS policies and database constraints are present.
- [ ] Production build succeeds.
- [ ] Login, logout and protected-route behaviour work.
- [ ] User data remains owner-scoped.
- [ ] Market APIs return expected live/cached/fallback metadata.
- [ ] External scheduler authenticates with CRON_SECRET and is invoked at the intended cadence.
- [ ] Alert evaluation fails closed during CoinGecko cooldown/outage and never triggers from cache/fallback quotes.
- [ ] In-app notification reads and owner-scoped mutations work.
- [ ] Resend sender is verified and a test email reaches the intended recipient.
- [ ] Portfolio and ledger reads work.
- [ ] No test data remains in production.
- [ ] HTTP security headers are present.
- [ ] Rate limiting is enabled at the appropriate application or host layer.
- [ ] Backups and recovery ownership are identified.
- [ ] Logs and monitoring do not leak secrets.
