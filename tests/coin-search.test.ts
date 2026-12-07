import assert from "node:assert/strict";
import test from "node:test";

import { normalizeCoinSearch } from "../src/lib/api/normalize";
import { searchFallbackCoins } from "../src/lib/api/fallback-markets";
import { parseCoinSearchQuery } from "../src/lib/api/route-validation";
import { queryKeys } from "../src/lib/query/keys";

import type { CGCoinSearch } from "../src/types/coingecko";

test("coin search trims a valid catalogue query", () => {
  assert.deepEqual(
    parseCoinSearchQuery(new URLSearchParams("query=%20Bitcoin%20")),
    { success: true, data: { query: "Bitcoin" } },
  );
});

test("coin search rejects missing, short and duplicated query parameters", () => {
  assert.equal(parseCoinSearchQuery(new URLSearchParams()).success, false);
  assert.equal(
    parseCoinSearchQuery(new URLSearchParams("query=B")).success,
    false,
  );
  assert.equal(
    parseCoinSearchQuery(new URLSearchParams("query=BTC&query=ETH")).success,
    false,
  );
});

test("coin search rejects oversized and control-character queries", () => {
  assert.equal(
    parseCoinSearchQuery(
      new URLSearchParams(`query=${"a".repeat(101)}`),
    ).success,
    false,
  );
  assert.equal(
    parseCoinSearchQuery(new URLSearchParams("query=BTC%00")).success,
    false,
  );
});

test("normalizes catalogue IDs, symbols, ranks and safe HTTPS images", () => {
  const response: CGCoinSearch = {
    coins: [
      {
        id: "bitcoin",
        name: "Bitcoin",
        api_symbol: "bitcoin",
        symbol: "btc",
        market_cap_rank: 1,
        thumb: "https://assets.example/bitcoin.png",
      },
      {
        id: "new-asset",
        name: "New Asset",
        api_symbol: "new-asset",
        symbol: "new",
        market_cap_rank: null,
        thumb: "javascript:alert(1)",
        large: "http://assets.example/new.png",
      },
      {
        id: "bitcoin",
        name: "Duplicate Bitcoin",
        api_symbol: "bitcoin",
        symbol: "btc",
        market_cap_rank: 1,
        thumb: "https://assets.example/duplicate.png",
      },
      {
        id: "",
        name: "Invalid",
        api_symbol: "invalid",
        symbol: "inv",
        market_cap_rank: null,
      },
    ],
  };

  const result = normalizeCoinSearch(response);

  assert.equal(result.length, 2);
  assert.deepEqual(result[0], {
    id: "bitcoin",
    name: "Bitcoin",
    symbol: "BTC",
    apiSymbol: "bitcoin",
    marketCapRank: 1,
    logoUrl: "https://assets.example/bitcoin.png",
  });
  assert.equal(result[1]?.id, "new-asset");
  assert.equal(result[1]?.marketCapRank, null);
  assert.equal(result[1]?.logoUrl, "");
});

test("fallback catalogue search only returns bundled sample matches", () => {
  assert.deepEqual(
    searchFallbackCoins("btc").map((coin) => coin.id),
    ["bitcoin"],
  );
  assert.deepEqual(
    searchFallbackCoins("ethereum").map((coin) => coin.id),
    ["ethereum"],
  );
  assert.deepEqual(
    searchFallbackCoins("ether").map((coin) => coin.id),
    ["ethereum", "tether"],
  );
  assert.deepEqual(searchFallbackCoins("not-a-sample-asset"), []);
});

test("catalogue query keys normalize case and whitespace", () => {
  assert.deepEqual(
    queryKeys.coinSearch("  Bitcoin "),
    queryKeys.coinSearch("bitcoin"),
  );
  assert.notDeepEqual(
    queryKeys.coinSearch("bitcoin"),
    queryKeys.coinSearch("ethereum"),
  );
});
