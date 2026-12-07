/**
 * src/types/market.ts
 *
 * Domain types exposed to the client. CoinGecko-specific response shapes
 * remain inside server-side API adapters.
 */

export const MARKET_ORDER_OPTIONS = [
  "market_cap_desc",
  "market_cap_asc",
  "volume_desc",
  "volume_asc",
  "id_asc",
  "id_desc",
] as const;

export type MarketOrder = (typeof MARKET_ORDER_OPTIONS)[number];

export type MarketDataSource = "live" | "cached" | "fallback";

export interface MarketCoin {
  id: string;
  symbol: string;
  name: string;
  logoUrl: string;
  price: number | null;
  change24h: number | null;
  marketCap: number;
  volume24h: number;
  rank: number;
  sparkline?: number[];
}

/** Catalogue metadata; this is not a current market quote. */
export interface CoinSearchCoin {
  id: string;
  name: string;
  symbol: string;
  apiSymbol: string;
  marketCapRank: number | null;
  logoUrl: string;
}

export interface GlobalMarketStats {
  totalMarketCap: number | null;
  totalVolume: number | null;
  btcDominance: number | null;
  ethDominance: number | null;
  activeCoins: number | null;
  marketCapChange24h: number | null;
}

export interface TrendingCoin {
  id: string;
  name: string;
  symbol: string;
  logoUrl: string;
  rank: number;
  price: number | null;
  change24h: number | null;
}

export interface ApiResponse<T> {
  data: T;
  meta: {
    source: MarketDataSource;
    fetchedAt: string;
    count: number;
  };
}
