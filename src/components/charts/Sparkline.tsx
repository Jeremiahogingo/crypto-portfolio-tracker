interface SparklineProps {
  values: number[];
  symbol: string;
  tone: "positive" | "negative" | "neutral";
}

const VIEW_WIDTH = 320;
const VIEW_HEIGHT = 72;
const INSET = 4;

const TONE_COLORS = {
  positive: "var(--app-success)",
  negative: "var(--app-danger)",
  neutral: "var(--app-secondary)",
} as const;

/**
 * Lightweight seven-day price curve.
 *
 * Uses the provider's sparkline series directly and draws a smooth SVG path,
 * avoiding a separate Chart.js instance for every watchlist card.
 */
export default function Sparkline({
  values,
  symbol,
  tone,
}: SparklineProps) {
  if (
    values.length < 2 ||
    !values.every((value) => Number.isFinite(value) && value >= 0)
  ) {
    return null;
  }

  let minimum = Number.POSITIVE_INFINITY;
  let maximum = Number.NEGATIVE_INFINITY;

  for (const value of values) {
    minimum = Math.min(minimum, value);
    maximum = Math.max(maximum, value);
  }

  const valueRange = maximum - minimum || 1;
  const drawableWidth = VIEW_WIDTH - INSET * 2;
  const drawableHeight = VIEW_HEIGHT - INSET * 2;

  const points = values.map((value, index) => ({
    x: INSET + (index / (values.length - 1)) * drawableWidth,
    y: VIEW_HEIGHT - INSET - ((value - minimum) / valueRange) * drawableHeight,
  }));

  const first = points[0];
  if (!first) return null;

  const path = points.slice(1).reduce(
    (segments, point, index) => {
      const previous = points[index];
      if (!previous) return segments;

      const distance = point.x - previous.x;
      const controlOne = previous.x + distance * 0.35;
      const controlTwo = previous.x + distance * 0.65;

      return (
        segments +
        ` C ${controlOne} ${previous.y}, ${controlTwo} ${point.y}, ${point.x} ${point.y}`
      );
    },
    `M ${first.x} ${first.y}`,
  );

  return (
    <svg
      aria-label={`Seven-day price trend for ${symbol}`}
      className="block h-[68px] w-full overflow-visible"
      role="img"
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      preserveAspectRatio="none"
    >
      <title>Seven-day price trend for {symbol}</title>
      <path
        d={path}
        fill="none"
        stroke={TONE_COLORS[tone]}
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
