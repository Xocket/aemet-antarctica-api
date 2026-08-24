/** Metric Charting component featuring Small Multiples (default) and Combined Overlay mode. */

import React, { useMemo } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useSettings } from "../context/SettingsContext";
import type { Metric, Row } from "../types/api";
import type { DecimalPrecision, TimeFormat } from "../types/settings";
import {
  formatDateTime,
  formatMetric,
  formatTime,
  METRIC_COLORS,
  METRIC_LABELS,
  METRIC_UNITS,
} from "../utils/formatters";
import { IconLayers, IconLayoutGrid } from "./Icons";

interface MetricChartsProps {
  rows: Row[];
  types: Metric[];
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    value: number;
    dataKey: string;
    color: string;
    payload: Row;
  }>;
  label?: string;
  focusedMetric?: Metric;
}

function ChartTooltip({ active, payload, focusedMetric }: CustomTooltipProps) {
  const { timeFormat, decimalPrecision } = useSettings();

  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const row = payload[0].payload;
  const timeFormatted = formatDateTime(row.datetime, timeFormat);

  return (
    <div className="chart-tooltip-card">
      <div className="tooltip-header">{timeFormatted}</div>
      <div className="tooltip-metrics">
        {payload.map((item) => {
          const metricKey = item.dataKey as Metric;
          if (focusedMetric && metricKey !== focusedMetric) return null;
          const label = METRIC_LABELS[metricKey] ?? metricKey;
          const unit = METRIC_UNITS[metricKey] ?? "";
          const valFormatted = formatMetric(item.value, metricKey, decimalPrecision);

          return (
            <div key={metricKey} className="tooltip-row">
              <div className="tooltip-row-label">
                <span className="tooltip-dot" style={{ backgroundColor: item.color }} />
                <span>{label}</span>
              </div>
              <span className="tooltip-row-value">
                {valFormatted} {unit}
              </span>
            </div>
          );
        })}
      </div>
      {row.count ? (
        <div className="tooltip-footer">{row.count} sample observations</div>
      ) : null}
    </div>
  );
}

function calculateDomain(rows: Row[], metric: Metric): [number, number] {
  const values = rows
    .map((r) => r[metric])
    .filter((v): v is number => v !== null && v !== undefined && !Number.isNaN(v));

  if (values.length === 0) {
    return [0, 10];
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  const padding = range === 0 ? Math.abs(min) * 0.1 || 1 : range * 0.15;

  return [
    Math.floor((min - padding) * 10) / 10,
    Math.ceil((max + padding) * 10) / 10,
  ];
}

function calculateStats(rows: Row[], metric: Metric, precision: DecimalPrecision = 1) {
  const values = rows
    .map((r) => r[metric])
    .filter((v): v is number => v !== null && v !== undefined && !Number.isNaN(v));

  if (values.length === 0) {
    return { min: "—", max: "—", avg: "—" };
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const avg = values.reduce((sum, v) => sum + v, 0) / values.length;

  return {
    min: formatMetric(min, metric, precision),
    max: formatMetric(max, metric, precision),
    avg: formatMetric(avg, metric, precision),
  };
}

function downsampleForChart(rows: Row[], targetCount = 600): Row[] {
  if (rows.length <= targetCount) return rows;

  const result: Row[] = [rows[0]]; // keep first
  const bucketSize = (rows.length - 2) / (targetCount - 2);

  for (let i = 0; i < targetCount - 2; i++) {
    const startIdx = Math.floor(i * bucketSize) + 1;
    const endIdx = Math.min(Math.floor((i + 1) * bucketSize) + 1, rows.length - 1);
    const midIdx = Math.floor((startIdx + endIdx) / 2);
    if (midIdx < rows.length - 1) {
      result.push(rows[midIdx]);
    }
  }

  result.push(rows[rows.length - 1]); // keep last
  return result;
}

function generateChartTicks(chartRows: Row[]): string[] {
  if (chartRows.length <= 8) {
    return chartRows.map((r) => r.datetime);
  }
  const tickCount = 6;
  const step = (chartRows.length - 1) / (tickCount - 1);
  const ticks: string[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < tickCount; i++) {
    const idx = Math.min(Math.round(i * step), chartRows.length - 1);
    const dt = chartRows[idx].datetime;
    if (!seen.has(dt)) {
      seen.add(dt);
      ticks.push(dt);
    }
  }
  return ticks;
}

function formatChartTick(
  isoString: string,
  timeFormat: TimeFormat,
  diffDays: number,
): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  // Multi-year/multi-month (e.g. 1 year of data): format as "Jul 2026", "Aug 2026"
  if (diffDays > 180) {
    return new Intl.DateTimeFormat("en-GB", {
      month: "short",
      year: "numeric",
    }).format(date);
  }
  // Medium range (15 - 180 days): format as "15 Jul", "1 Aug"
  if (diffDays > 15) {
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
    }).format(date);
  }
  // Multi-day (2 - 15 days): format as "10 Feb", "11 Feb"
  if (diffDays > 2) {
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
    }).format(date);
  }
  // Within 1-2 days: format as "14:00"
  return formatTime(isoString, timeFormat);
}

export const MetricCharts = React.memo(function MetricCharts({ rows, types }: MetricChartsProps) {
  const { chartViewMode, setChartViewMode, timeFormat, decimalPrecision } = useSettings();

  // Fetched metrics available in dataset
  const fetchedMetrics = useMemo(() => {
    return types.length > 0 ? types : (["temperature", "pressure", "speed"] as Metric[]);
  }, [types]);

  // Local visible metrics state for instant interactive chart filtering
  const [visibleMetrics, setVisibleMetrics] = React.useState<Metric[]>(fetchedMetrics);

  // Sync visible metrics when fetched types change
  React.useEffect(() => {
    setVisibleMetrics(fetchedMetrics);
  }, [fetchedMetrics]);

  const toggleVisibleMetric = (metric: Metric) => {
    if (!fetchedMetrics.includes(metric)) return;
    setVisibleMetrics((prev) => {
      if (prev.includes(metric)) {
        // If unselecting the last visible metric, reset to all fetched metrics
        if (prev.length === 1) return fetchedMetrics;
        return prev.filter((m) => m !== metric);
      }
      return [...prev, metric];
    });
  };

  const activeMetrics = useMemo(() => {
    return visibleMetrics.filter((m) => fetchedMetrics.includes(m));
  }, [visibleMetrics, fetchedMetrics]);

  // Downsample to max 600 points for 60fps charting performance
  const chartData = useMemo(() => downsampleForChart(rows, 600), [rows]);

  const diffDays = useMemo(() => {
    if (rows.length < 2) return 1;
    const first = new Date(rows[0].datetime);
    const last = new Date(rows[rows.length - 1].datetime);
    return Math.max(1, Math.abs(last.getTime() - first.getTime()) / (1000 * 3600 * 24));
  }, [rows]);

  const chartTicks = useMemo(() => generateChartTicks(chartData), [chartData]);
  const showDots = rows.length <= 35;

  if (rows.length === 0) {
    return null;
  }

  return (
    <div className="charts-container" data-testid="metric-charts">
      <div className="charts-toolbar">
        <div className="charts-title-group">
          <h3 className="charts-heading">Timeseries Visualizer</h3>
          <span className="charts-subheading">
            {chartViewMode === "overlay"
              ? "Overlay View (Synchronized Multi-Axis)"
              : "Small Multiples (Calibrated Independent Scales)"}
            {rows.length > 1000 ? ` · Optimized (${rows.length.toLocaleString("en-GB")} records)` : ""}
          </span>
        </div>

        {/* Interactive Channel Filters for Graph View (Bonus 4) */}
        <div className="chart-series-filter-group" role="group" aria-label="Toggle visible chart series">
          {(["temperature", "pressure", "speed"] as Metric[]).map((metric) => {
            const isFetched = fetchedMetrics.includes(metric);
            const isVisible = isFetched && visibleMetrics.includes(metric);
            const color = METRIC_COLORS[metric];
            const label = METRIC_LABELS[metric];
            const unit = METRIC_UNITS[metric];

            return (
              <button
                key={metric}
                type="button"
                className={`chart-series-filter-btn metric-${metric} ${isVisible ? "active" : ""} ${!isFetched ? "disabled-metric" : ""}`}
                onClick={() => toggleVisibleMetric(metric)}
                disabled={!isFetched}
                title={
                  !isFetched
                    ? `${label} was not requested in this query`
                    : `Click to ${isVisible ? "hide" : "show"} ${label} series`
                }
              >
                <svg className="chip-bg-landscape" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M0,30 L0,16 Q30,6 60,18 T100,10 L100,30 Z" fill="currentColor" opacity="0.25" />
                </svg>
                <span className="series-dot" style={{ backgroundColor: color.primary }} />
                <span>{label}</span>
                <span className="series-unit font-tabular">({unit})</span>
              </button>
            );
          })}
        </div>

        {/* View Mode Toggle: Overlay on Left (Default), Small Multiples on Right (Bonus 3) */}
        <div className="chart-view-toggle">
          <button
            type="button"
            className={`view-toggle-btn ${chartViewMode === "overlay" ? "active" : ""}`}
            onClick={() => setChartViewMode("overlay")}
            title="Combined Multi-Axis Overlay"
          >
            <IconLayers size={14} />
            <span>Overlay View</span>
          </button>
          <button
            type="button"
            className={`view-toggle-btn ${chartViewMode === "small-multiples" ? "active" : ""}`}
            onClick={() => setChartViewMode("small-multiples")}
            title="Small Multiples (Independent Calibrated Scales)"
          >
            <IconLayoutGrid size={14} />
            <span>Small Multiples</span>
          </button>
        </div>
      </div>

      {chartViewMode === "small-multiples" ? (
        /* Small Multiples: One focused mini-chart per active metric */
        <div className="small-multiples-grid">
          {activeMetrics.map((metric) => {
            const domain = calculateDomain(rows, metric);
            const stats = calculateStats(rows, metric, decimalPrecision);
            const color = METRIC_COLORS[metric];
            const label = METRIC_LABELS[metric];
            const unit = METRIC_UNITS[metric];

            return (
              <div key={metric} className={`mini-chart-card mini-chart-${metric}`}>
                <div className="mini-chart-header">
                  <div className="mini-chart-title">
                    <span
                      className="metric-indicator"
                      style={{ backgroundColor: color.primary }}
                    />
                    <span className="metric-name">{label}</span>
                    <span className="metric-unit-tag font-tabular">({unit})</span>
                  </div>

                  <div className="mini-chart-stats font-tabular">
                    <span className="stat-pill">
                      <em className="stat-label">MIN</em> <strong>{stats.min}</strong> <span className="stat-unit">{unit}</span>
                    </span>
                    <span className="stat-pill">
                      <em className="stat-label">AVG</em> <strong>{stats.avg}</strong> <span className="stat-unit">{unit}</span>
                    </span>
                    <span className="stat-pill">
                      <em className="stat-label">MAX</em> <strong>{stats.max}</strong> <span className="stat-unit">{unit}</span>
                    </span>
                  </div>
                </div>

                <div className="mini-chart-body">
                  <ResponsiveContainer width="100%" height={165}>
                    <LineChart
                      data={chartData}
                      syncId="aemet-antarctica-sync"
                      margin={{ top: 10, right: 20, left: 10, bottom: 5 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="var(--color-border-subtle)"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="datetime"
                        ticks={chartTicks}
                        tickFormatter={(val) => formatChartTick(val, timeFormat, diffDays)}
                        stroke="var(--color-text-muted)"
                        tick={{ fontSize: 11, fontFamily: "var(--font-mono)" }}
                        tickLine={false}
                        minTickGap={35}
                      />
                      <YAxis
                        domain={domain}
                        stroke="var(--color-text-muted)"
                        tick={{ fontSize: 11, fontFamily: "var(--font-mono)" }}
                        tickLine={false}
                        tickMargin={6}
                        tickFormatter={(val) => formatMetric(val, metric, decimalPrecision)}
                        width={55}
                      />
                      <Tooltip
                        content={<ChartTooltip focusedMetric={metric} />}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey={metric}
                        stroke={color.primary}
                        strokeWidth={2}
                        dot={showDots ? { r: 3.5, strokeWidth: 1 } : false}
                        activeDot={{ r: 5, strokeWidth: 1, stroke: "#fff" }}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Combined Overlay Mode */
        <div className="overlay-chart-card">
          <ResponsiveContainer width="100%" height={320}>
            <LineChart
              data={chartData}
              margin={{ top: 10, right: 25, left: 10, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
              <XAxis
                dataKey="datetime"
                ticks={chartTicks}
                tickFormatter={(val) => formatChartTick(val, timeFormat, diffDays)}
                stroke="var(--color-text-muted)"
                tick={{ fontSize: 11, fontFamily: "var(--font-mono)" }}
                minTickGap={35}
              />
              <YAxis
                yAxisId="temp"
                orientation="left"
                stroke={METRIC_COLORS.temperature.primary}
                tick={{ fontSize: 11, fontFamily: "var(--font-mono)" }}
                tickFormatter={(v) => `${v}°C`}
                width={50}
                hide={!activeMetrics.includes("temperature")}
              />
              <YAxis
                yAxisId="pres"
                orientation="right"
                stroke={METRIC_COLORS.pressure.primary}
                tick={{ fontSize: 11, fontFamily: "var(--font-mono)" }}
                tickFormatter={(v) => `${v}hPa`}
                width={65}
                hide={!activeMetrics.includes("pressure")}
              />
              <YAxis
                yAxisId="speed"
                orientation="right"
                stroke={METRIC_COLORS.speed.primary}
                tick={{ fontSize: 11, fontFamily: "var(--font-mono)" }}
                tickFormatter={(v) => `${v}m/s`}
                width={50}
                hide={!activeMetrics.includes("speed")}
              />
              <Tooltip content={<ChartTooltip />} isAnimationActive={false} />
              <Legend />
              {activeMetrics.includes("temperature") ? (
                <Line
                  yAxisId="temp"
                  type="monotone"
                  dataKey="temperature"
                  name="Temperature (°C)"
                  stroke={METRIC_COLORS.temperature.primary}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4 }}
                />
              ) : null}
              {activeMetrics.includes("pressure") ? (
                <Line
                  yAxisId="pres"
                  type="monotone"
                  dataKey="pressure"
                  name="Pressure (hPa)"
                  stroke={METRIC_COLORS.pressure.primary}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4 }}
                />
              ) : null}
              {activeMetrics.includes("speed") ? (
                <Line
                  yAxisId="speed"
                  type="monotone"
                  dataKey="speed"
                  name="Speed (m/s)"
                  stroke={METRIC_COLORS.speed.primary}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4 }}
                />
              ) : null}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
});
