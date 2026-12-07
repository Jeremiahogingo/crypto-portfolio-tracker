import "server-only";

import type {
  CGCoinSearch,
  CGGlobal,
  CGMarketCoin,
  CGTrending,
} from "@/types/coingecko";
import type { MarketOrder } from "@/types/market";
import { serverEnv } from "@/lib/env/server";
import { coinGeckoCoordinator } from "@/lib/api/upstream-coordinator";

const BASE_URL = serverEnv.coinGeckoBaseUrl;
const API_KEY = serverEnv.coinGeckoDemoApiKey;
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_STALE_MS = 15 * 60 * 1_000;

export class CoinGeckoError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly retryAfter?: string | null,
  ) {
    super(message);
    this.name = "CoinGeckoError";
  }
}

interface FetchOptions {
  revalidate?: number;
  params?: Record<string, string | number | boolean | undefined>;
  requireUpstream?: boolean;
}

async function cgFetch<T>(path: string, options: FetchOptions = {}) {
  const {
    revalidate = 60,
    params,
    requireUpstream = false,
  } = options;

  const url = new URL(`${BASE_URL}${path}`);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }

  const headers: Record<string, string> = { accept: "application/json" };
  if (API_KEY) headers["x-cg-demo-api-key"] = API_KEY;

  return coinGeckoCoordinator.request<T>(
    url.toString(),
    revalidate * 1_000,
    MAX_STALE_MS,
    async () => {
      let response: Response;
      try {
        response = await fetch(url.toString(), {
          headers,
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          cache: "no-store",
        });
      } catch (cause) {
        const timedOut =
          cause instanceof Error &&
          (cause.name === "TimeoutError" || cause.name === "AbortError");
        if (timedOut) {
          throw new CoinGeckoError("CoinGecko request timed out", 504);
        }
        throw new CoinGeckoError("Network error contacting CoinGecko");
      }

      if (!response.ok) {
        throw new CoinGeckoError(
          `CoinGecko responded with HTTP ${response.status}`,
          response.status,
          response.headers.get("retry-after"),
        );
      }

      try {
        return (await response.json()) as T;
      } catch {
        throw new CoinGeckoError("CoinGecko returned an invalid JSON response", 502);
      }
    },
    { requireUpstream },
  );
}

export interface GetMarketsParams {
  vs_currency?: string;
  order?: MarketOrder;
  per_page?: number;
  page?: number;
  ids?: string[];
  sparkline?: boolean;
}

export async function getMarkets(
  params: GetMarketsParams = {},
  options: { requireUpstream?: boolean } = {},
) {
  return cgFetch<CGMarketCoin[]>("/coins/markets", {
    revalidate: 60,
    requireUpstream: options.requireUpstream,
    params: {
      vs_currency: params.vs_currency ?? "usd",
      order: params.order ?? "market_cap_desc",
      per_page: params.per_page ?? 100,
      page: params.page ?? 1,
      sparkline: params.sparkline ?? false,
      price_change_percentage: "24h",
      ids: params.ids?.join(","),
    },
  });
}

export async function getGlobal() {
  return cgFetch<CGGlobal>("/global", { revalidate: 120 });
}

export async function getTrending() {
  return cgFetch<CGTrending>("/search/trending", { revalidate: 300 });
}

/**
 * Search CoinGecko's full catalogue. Search entries are metadata only;
 * selected coins still require /coins/markets before displaying a quote.
 */
export async function getCoinSearch(query: string) {
  return cgFetch<CGCoinSearch>("/search", {
    revalidate: 300,
    params: { query: query.trim() },
  });
}
