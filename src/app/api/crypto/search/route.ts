/**
 * GET /api/crypto/search
 *
 * Searches CoinGecko's full coin catalogue by name, symbol or ID.
 * Results contain catalogue metadata, not current price quotes.
 */

import { NextRequest, NextResponse } from "next/server";

import { getCoinSearch } from "@/lib/api/coingecko";
import { normalizeCoinSearch } from "@/lib/api/normalize";
import { parseCoinSearchQuery } from "@/lib/api/route-validation";
import { searchFallbackCoins } from "@/lib/api/fallback-markets";

import type { ApiResponse, CoinSearchCoin } from "@/types/market";

export const dynamic = "force-dynamic";

function getErrorStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  return "status" in error && typeof error.status === "number"
    ? error.status
    : undefined;
}

function getErrorRetryAt(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  return "retryAt" in error && typeof error.retryAt === "number"
    ? error.retryAt
    : undefined;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const parsed = parseCoinSearchQuery(request.nextUrl.searchParams);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const upstream = await getCoinSearch(parsed.data.query);
    const data = normalizeCoinSearch(upstream.data);
    const response: ApiResponse<CoinSearchCoin[]> = {
      data,
      meta: {
        source: upstream.source,
        fetchedAt: upstream.fetchedAt,
        count: data.length,
      },
    };

    return NextResponse.json(response, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    console.warn("[api/crypto/search] provider search failed", {
      queryLength: parsed.data.query.length,
      status: getErrorStatus(error),
      retryAt: getErrorRetryAt(error),
    });

    const data = searchFallbackCoins(parsed.data.query);
    const response: ApiResponse<CoinSearchCoin[]> = {
      data,
      meta: {
        source: "fallback",
        fetchedAt: new Date().toISOString(),
        count: data.length,
      },
    };

    return NextResponse.json(response, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  }
}
