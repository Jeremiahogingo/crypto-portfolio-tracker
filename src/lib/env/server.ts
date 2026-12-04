
/**
 * src/lib/env/server.ts
 *
 * Server-only application configuration.
 *
 * Never import this module from Client Components.
 */

import "server-only";

import { parseServerEnvironment } from "./validation";

export const serverEnv = Object.freeze(
  parseServerEnvironment({
    databaseUrl: process.env.DATABASE_URL,
    coinGeckoBaseUrl: process.env.COINGECKO_BASE_URL,
    coinGeckoDemoApiKey: process.env.COINGECKO_DEMO_API_KEY,
    resendApiKey: process.env.RESEND_API_KEY,
    resendFromEmail: process.env.RESEND_FROM_EMAIL,
    alertsCronSecret: process.env.CRON_SECRET?.trim() || process.env.ALERTS_CRON_SECRET,
    qstashCurrentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY,
    qstashNextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY,
    qstashEndpointUrl: process.env.QSTASH_ENDPOINT_URL,
    nodeEnv: process.env.NODE_ENV,
  })
);
