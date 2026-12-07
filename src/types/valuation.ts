/** Price provenance and portfolio-valuation contracts. */
export type PriceSource = "live" | "cached" | "fallback";
export type PriceStatus = PriceSource | "unavailable";

export interface MarketSnapshot {
  price: number | null;
  change24h: number | null;
  /** Exact provenance from market API metadata; never guessed by the caller. */
  source?: PriceSource;
}

export interface HoldingValuation {
  currentPrice: number | null;
  change24h: number | null;
  currentValue: number | null;
  costTotal: number;
  /** P&L is calculated only from a verified live quote. */
  pnl: number | null;
  pnlPercent: number | null;
  priceStatus: PriceStatus;
}

export interface ValuationInput {
  quantity: number | string;
  costBasis: number | string;
}

export type HoldingWithValuation<T extends ValuationInput> = Omit<
  T,
  "quantity" | "costBasis"
> & {
  quantity: number;
  costBasis: number;
} & HoldingValuation;

export interface PortfolioValuationSummary {
  /** Null unless all active positions have verified live prices. */
  totalValue: number | null;
  /** Sum of positions with verified live quotes only. */
  knownValue: number;
  /** Value of positions with cached but potentially stale quotes. */
  cachedValue: number;
  /** Cached plus static sample value; never included in verified totals. */
  indicativeValue: number;
  totalCost: number;
  totalPnl: number | null;
  totalPnlPercent: number | null;
  change24hValue: number | null;
  change24hPercent: number | null;
  pricedCount: number;
  cachedCount: number;
  fallbackCount: number;
  unavailableCount: number;
  totalHoldings: number;
  assetCount: number;
  valuationCoverage: number;
  hasCompleteValuation: boolean;
  hasComplete24hChange: boolean;
}
