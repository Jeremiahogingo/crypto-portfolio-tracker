import type {
  ApiResponse,
  MarketCoin,
  MarketDataSource,
} from "@/types/market";

export const MARKET_IDS_PER_REQUEST = 50;

const SOURCE_TRUST_ORDER: Record<MarketDataSource, number> = {
  live: 0,
  cached: 1,
  fallback: 2,
};

/** Split a selected-asset lookup into bounded provider requests. */
export function chunkMarketIds(
  ids: readonly string[],
  maxPerRequest = MARKET_IDS_PER_REQUEST,
): string[][] {
  if (!Number.isInteger(maxPerRequest) || maxPerRequest < 1) {
    throw new RangeError("maxPerRequest must be a positive integer.");
  }

  const chunks: string[][] = [];
  for (let index = 0; index < ids.length; index += maxPerRequest) {
    chunks.push(ids.slice(index, index + maxPerRequest));
  }
  return chunks;
}

/**
 * Merge market responses in the caller's requested ID order.
 *
 * The aggregate source is deliberately conservative: one cached batch makes
 * the merged response cached; any sample fallback batch makes the merged
 * response fallback. The oldest batch timestamp is retained so the aggregate
 * never appears fresher than one of its constituent responses.
 */
export function mergeMarketBatchResponses(
  responses: readonly ApiResponse<MarketCoin[]>[],
  requestedIds: readonly string[],
): ApiResponse<MarketCoin[]> {
  if (responses.length === 0) {
    throw new Error("At least one market response is required.");
  }

  const byId = new Map<string, MarketCoin>();
  for (const response of responses) {
    for (const coin of response.data) {
      byId.set(coin.id, coin);
    }
  }

  const data = requestedIds.flatMap((id) => {
    const coin = byId.get(id);
    return coin ? [coin] : [];
  });

  const source = responses.reduce<MarketDataSource>(
    (leastTrusted, response) =>
      SOURCE_TRUST_ORDER[response.meta.source] >
      SOURCE_TRUST_ORDER[leastTrusted]
        ? response.meta.source
        : leastTrusted,
    "live",
  );

  const fetchedAtMs = responses
    .map((response) => Date.parse(response.meta.fetchedAt))
    .filter(Number.isFinite);

  if (fetchedAtMs.length !== responses.length) {
    throw new Error("A market response has an invalid fetchedAt timestamp.");
  }

  return {
    data,
    meta: {
      source,
      fetchedAt: new Date(Math.min(...fetchedAtMs)).toISOString(),
      count: data.length,
    },
  };
}
