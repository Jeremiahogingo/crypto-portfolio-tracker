import assert from "node:assert/strict";
import test from "node:test";

import {
  chunkMarketIds,
  MARKET_IDS_PER_REQUEST,
  mergeMarketBatchResponses,
} from "../src/lib/api/market-batches";
import type { ApiResponse, MarketCoin } from "../src/types/market";

function makeCoin(id: string): MarketCoin {
  return {
    id,
    symbol: id.toUpperCase(),
    name: id,
    logoUrl: "",
    price: 1,
    change24h: 0,
    marketCap: 1,
    volume24h: 1,
    rank: 1,
  };
}

function response(
  ids: string[],
  source: "live" | "cached" | "fallback",
  fetchedAt: string,
): ApiResponse<MarketCoin[]> {
  const data = ids.map(makeCoin);
  return {
    data,
    meta: { source, fetchedAt, count: data.length },
  };
}

test("market quote IDs are chunked into batches no larger than 50", () => {
  const ids = Array.from({ length: 123 }, (_, index) => `coin-${index}`);
  const chunks = chunkMarketIds(ids);

  assert.equal(chunks.length, 3);
  assert.deepEqual(chunks.map((chunk) => chunk.length), [50, 50, 23]);
  assert.deepEqual(chunks.flat(), ids);
  assert.ok(chunks.every((chunk) => chunk.length <= MARKET_IDS_PER_REQUEST));
});

test("market ID chunking handles empty and exact-boundary inputs", () => {
  assert.deepEqual(chunkMarketIds([]), []);
  assert.deepEqual(
    chunkMarketIds(Array.from({ length: 50 }, (_, index) => String(index))).map((chunk) => chunk.length),
    [50],
  );
  assert.throws(() => chunkMarketIds(["bitcoin"], 0), RangeError);
});

test("market batches merge in requested ID order, not provider response order", () => {
  const merged = mergeMarketBatchResponses(
    [
      response(["ethereum", "bitcoin"], "live", "2026-12-07T10:00:00.000Z"),
      response(["solana"], "live", "2026-12-07T10:01:00.000Z"),
    ],
    ["bitcoin", "solana", "ethereum"],
  );

  assert.deepEqual(
    merged.data.map((coin) => coin.id),
    ["bitcoin", "solana", "ethereum"],
  );
  assert.equal(merged.meta.source, "live");
  assert.equal(merged.meta.fetchedAt, "2026-12-07T10:00:00.000Z");
  assert.equal(merged.meta.count, 3);
});

test("one cached batch downgrades aggregate provenance and retains its oldest timestamp", () => {
  const merged = mergeMarketBatchResponses(
    [
      response(["bitcoin"], "live", "2026-12-07T10:02:00.000Z"),
      response(["ethereum"], "cached", "2026-12-07T09:55:00.000Z"),
    ],
    ["bitcoin", "ethereum"],
  );

  assert.equal(merged.meta.source, "cached");
  assert.equal(merged.meta.fetchedAt, "2026-12-07T09:55:00.000Z");
});

test("one sample batch downgrades aggregate provenance below cached", () => {
  const merged = mergeMarketBatchResponses(
    [
      response(["bitcoin"], "cached", "2026-12-07T10:00:00.000Z"),
      response(["ethereum"], "fallback", "2026-12-07T10:01:00.000Z"),
    ],
    ["bitcoin", "ethereum"],
  );

  assert.equal(merged.meta.source, "fallback");
  assert.equal(merged.data.length, 2);
});

test("missing IDs stay missing rather than being fabricated as zero-priced coins", () => {
  const merged = mergeMarketBatchResponses(
    [response(["bitcoin"], "live", "2026-12-07T10:00:00.000Z")],
    ["bitcoin", "delisted-coin"],
  );

  assert.deepEqual(merged.data.map((coin) => coin.id), ["bitcoin"]);
  assert.equal(merged.meta.count, 1);
});

test("market response merge rejects missing or invalid batch timestamps", () => {
  assert.throws(
    () => mergeMarketBatchResponses([], ["bitcoin"]),
    /At least one market response/,
  );
  assert.throws(
    () => mergeMarketBatchResponses(
      [response(["bitcoin"], "live", "not-a-date")],
      ["bitcoin"],
    ),
    /invalid fetchedAt/,
  );
});
