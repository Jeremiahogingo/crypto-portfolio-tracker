"use client";

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
} from "chart.js";
import type { ChartOptions } from "chart.js";
import { Bar } from "react-chartjs-2";
import { CalendarDays } from "lucide-react";
import ChartEmptyState from "@/components/charts/ChartEmptyState";
import type { ActivityPoint } from "@/lib/analytics/calc";
import { useTheme } from "@/context/ThemeContext";
import {
  getChartTheme,
  getCartesianChartOptions,
} from "@/utils/chartTheme";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

interface MonthlyActivityChartProps {
  points: ActivityPoint[];
  height?: number;
}

export default function MonthlyActivityChart({
  points,
  height = 260,
}: MonthlyActivityChartProps) {
  const { theme } = useTheme();
  const chartTheme = getChartTheme(theme);

  if (points.length === 0) {
    return (
      <ChartEmptyState
        icon={CalendarDays}
        height={height}
        message="No trading activity recorded yet."
      />
    );
  }

  const data = {
    labels: points.map((point) => point.month),
    datasets: [
      {
        label: "Buys",
        data: points.map((point) => point.buys),
        backgroundColor: `${chartTheme.accent}cc`,
        borderRadius: 5,
      },
      {
        label: "Sells",
        data: points.map((point) => point.sells),
        backgroundColor: `${chartTheme.danger}cc`,
        borderRadius: 5,
      },
    ],
  };

  const baseOptions = getCartesianChartOptions<"bar">(chartTheme);
  const options: ChartOptions<"bar"> = {
    ...baseOptions,
    plugins: {
      ...baseOptions.plugins,
      legend: { ...baseOptions.plugins?.legend, position: "bottom" },
      tooltip: {
        ...baseOptions.plugins?.tooltip,
        callbacks: {
          label: (context) =>
            ` ${context.dataset.label}: $${Number(context.raw).toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
        },
      },
    },
    scales: {
      ...baseOptions.scales,
      x: { ...baseOptions.scales?.x, grid: { ...baseOptions.scales?.x?.grid, display: false } },
      y: {
        ...baseOptions.scales?.y,
        ticks: {
          ...baseOptions.scales?.y?.ticks,
          callback: (value) => `$${Number(value).toLocaleString()}`,
        },
      },
    },
  };

  return (
    <div className="w-full" style={{ height }}>
      <Bar data={data} options={options} />
    </div>
  );
}
