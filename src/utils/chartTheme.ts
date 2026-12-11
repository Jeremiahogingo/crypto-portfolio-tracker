import type { ChartOptions } from "chart.js";
import type { Theme } from "@/context/ThemeContext";

export interface ChartTheme {
  text: string;
  mutedText: string;
  grid: string;
  border: string;
  surface: string;
  tooltipBackground: string;
  tooltipTitle: string;
  tooltipBody: string;
  accent: string;
  danger: string;
}

const CHART_THEMES: Record<Theme, ChartTheme> = {
  dark: {
    text: "#eceef1",
    mutedText: "#8c949e",
    grid: "rgba(140, 148, 158, 0.14)",
    border: "#242a31",
    surface: "#131619",
    tooltipBackground: "#20262d",
    tooltipTitle: "#eceef1",
    tooltipBody: "#c3c9d0",
    accent: "#7ee0b4",
    danger: "#f26b63",
  },
  light: {
    text: "#15181c",
    mutedText: "#646d78",
    grid: "rgba(100, 109, 120, 0.16)",
    border: "#e2e5ea",
    surface: "#ffffff",
    tooltipBackground: "#ffffff",
    tooltipTitle: "#15181c",
    tooltipBody: "#646d78",
    accent: "#0e7a56",
    danger: "#c9423a",
  },
};

export function getChartTheme(theme: Theme): ChartTheme {
  return CHART_THEMES[theme];
}

export function getCartesianChartOptions<
  TType extends "line" | "bar",
>(theme: ChartTheme): ChartOptions<TType> {
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      intersect: false,
      mode: "index",
    },
    plugins: {
      legend: {
        labels: {
          color: theme.text,
          usePointStyle: true,
          pointStyle: "circle",
          padding: 18,
          boxWidth: 8,
        },
      },
      tooltip: {
        backgroundColor: theme.tooltipBackground,
        titleColor: theme.tooltipTitle,
        bodyColor: theme.tooltipBody,
        borderColor: theme.border,
        borderWidth: 1,
        padding: 12,
        cornerRadius: 10,
        displayColors: true,
      },
    },
    scales: {
      x: {
        grid: { color: theme.grid, drawTicks: false },
        border: { color: theme.border },
        ticks: { color: theme.mutedText },
      },
      y: {
        grid: { color: theme.grid, drawTicks: false },
        border: { display: false },
        ticks: { color: theme.mutedText },
      },
    },
  };
  return options as unknown as ChartOptions<TType>;
}

export function getDoughnutChartOptions(
  theme: ChartTheme,
): ChartOptions<"doughnut"> {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "bottom",
        labels: {
          color: theme.text,
          usePointStyle: true,
          pointStyle: "circle",
          padding: 12,
          boxWidth: 8,
        },
      },
      tooltip: {
        backgroundColor: theme.tooltipBackground,
        titleColor: theme.tooltipTitle,
        bodyColor: theme.tooltipBody,
        borderColor: theme.border,
        borderWidth: 1,
        padding: 12,
        cornerRadius: 10,
        displayColors: true,
      },
    },
  };
}
