/** Metric Charting component featuring Small Multiples (default) and Combined Overlay mode. */

import React, { useMemo } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useSettings } from "../context/SettingsContext";
import type { Metric, Row } from "../types/api";
import type { DecimalPrecision, DecimalSeparator, TimeFormat } from "../types/settings";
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
  timeFormat: TimeFormat;
  decimalPrecision: DecimalPrecision;
  decimalSeparator: DecimalSeparator;
}

function ChartTooltip({ active, payload, focusedMetric, timeFormat, decimalPrecision, decimalSeparator }: CustomTooltipProps) {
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
          const valFormatted = formatMetric(item.value, metricKey, decimalPrecision, decimalSeparator);

          return (
            <div key={metricKey} className="tooltip-row">
              <div className="tooltip-row-label">
                <span className="tooltip-dot" style={{ backgroundColor: item.color }} />
                <span>{label}</span>
              </div>
              <span className="tooltip-row-value font-tabular">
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
  const vals = rows
    .map((r) => r[metric])
    .filter((v): v is number => v !== null && v !== undefined && !Number.isNaN(v));

  if (vals.length === 0) return [0, 100];
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const padding = (max - min) * 0.08 || 2;
  return [Math.floor(min - padding), Math.ceil(max + padding)];
}

function calculateStats(
  rows: Row[],
  metric: Metric,
  precision: DecimalPrecision = 2,
  separator: DecimalSeparator = "dot",
): { min: string; max: string; avg: string } {
  const vals = rows
    .map((r) => r[metric])
    .filter((v): v is number => v !== null && v !== undefined && !Number.isNaN(v));

  if (vals.length === 0) return { min: "—", max: "—", avg: "—" };

  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;

  return {
    min: formatMetric(min, metric, precision, separator),
    max: formatMetric(max, metric, precision, separator),
    avg: formatMetric(avg, metric, precision, separator),
  };
}

function downsampleForChart(rows: Row[], targetCount: number = 600): Row[] {
  if (rows.length <= targetCount) return rows;
  const step = (rows.length - 1) / (targetCount - 1);
  const sampled: Row[] = [];
  for (let i = 0; i < targetCount; i++) {
    const idx = Math.min(Math.round(i * step), rows.length - 1);
    sampled.push(rows[idx]);
  }
  return sampled;
}

function generateChartTicks(chartData: Row[]): string[] {
  if (chartData.length <= 1) return [];
  const maxTicks = 7;
  const step = Math.ceil(chartData.length / maxTicks);
  const ticks: string[] = [];
  for (let i = 0; i < chartData.length; i += step) {
    ticks.push(chartData[i].datetime);
  }
  const lastDatetime = chartData[chartData.length - 1].datetime;
  if (!ticks.includes(lastDatetime)) {
    ticks.push(lastDatetime);
  }
  return ticks;
}

function formatChartTick(
  isoString: string,
  timeFormat: TimeFormat,
  diffDays: number,
): string {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return isoString;

  if (diffDays > 365) {
    return d.toLocaleDateString("en-US", {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    });
  }
  if (diffDays > 30) {
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  }
  if (diffDays > 2) {
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: timeFormat === "24h" ? "2-digit" : "numeric",
      hour12: timeFormat === "12h",
      timeZone: "UTC",
    });
  }
  return formatTime(isoString, timeFormat);
}

export const MetricCharts = React.memo(function MetricCharts({ rows, types }: MetricChartsProps) {
  const { chartViewMode, setChartViewMode, timeFormat, decimalPrecision, decimalSeparator } = useSettings();

  const fetchedMetrics = useMemo(() => {
    return types.length > 0 ? types : (["temperature", "pressure", "speed"] as Metric[]);
  }, [types]);

  const [visibleMetrics, setVisibleMetrics] = React.useState<Metric[]>(fetchedMetrics);

  React.useEffect(() => {
    setVisibleMetrics(fetchedMetrics);
  }, [fetchedMetrics]);

  const toggleVisibleMetric = (metric: Metric) => {
    if (!fetchedMetrics.includes(metric)) return;
    setVisibleMetrics((prev) => {
      if (prev.includes(metric)) {
        if (prev.length === 1) return fetchedMetrics;
        return prev.filter((m) => m !== metric);
      }
      return [...prev, metric];
    });
  };

  const activeMetrics = useMemo(() => {
    return visibleMetrics.filter((m) => fetchedMetrics.includes(m));
  }, [visibleMetrics, fetchedMetrics]);

  const chartData = useMemo(() => downsampleForChart(rows, 600), [rows]);

  const diffDays = useMemo(() => {
    if (rows.length < 2) return 1;
    const first = new Date(rows[0].datetime);
    const last = new Date(rows[rows.length - 1].datetime);
    return Math.max(1, Math.abs(last.getTime() - first.getTime()) / (1000 * 3600 * 24));
  }, [rows]);

  const monthSegments = useMemo(() => {
    if (chartData.length < 15 || diffDays < 25) return [];
    const segments: { start: string; end: string; isEven: boolean }[] = [];
    let currentMonthKey = "";
    let startDatetime = "";
    let monthIndex = 0;

    chartData.forEach((row, idx) => {
      const d = new Date(row.datetime);
      if (isNaN(d.getTime())) return;
      const monthKey = `${d.getUTCFullYear()}-${d.getUTCMonth()}`;

      if (monthKey !== currentMonthKey) {
        if (currentMonthKey !== "" && startDatetime) {
          segments.push({
            start: startDatetime,
            end: chartData[idx - 1].datetime,
            isEven: monthIndex % 2 === 1,
          });
          monthIndex++;
        }
        currentMonthKey = monthKey;
        startDatetime = row.datetime;
      }
    });

    if (startDatetime && chartData.length > 0) {
      segments.push({
        start: startDatetime,
        end: chartData[chartData.length - 1].datetime,
        isEven: monthIndex % 2 === 1,
      });
    }

    return segments;
  }, [chartData, diffDays]);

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
            {chartViewMode === "small-multiples"
              ? "Split Channels (Independent Calibrated Scales)"
              : "Unified Overlay (Synchronized Multi-Axis)"}
            {rows.length > 1000 ? ` · Optimized (${rows.length.toLocaleString("en-GB")} records)` : ""}
          </span>
        </div>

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

        <div className="chart-view-toggle">
          <button
            type="button"
            className={`view-toggle-btn ${chartViewMode === "small-multiples" ? "active" : ""}`}
            onClick={() => setChartViewMode("small-multiples")}
            title="Split Channels (Independent Calibrated Scales)"
          >
            <IconLayoutGrid size={14} />
            <span>Split Channels</span>
          </button>
          <button
            type="button"
            className={`view-toggle-btn ${chartViewMode === "overlay" ? "active" : ""}`}
            onClick={() => setChartViewMode("overlay")}
            title="Unified Overlay (Synchronized Multi-Axis)"
          >
            <IconLayers size={14} />
            <span>Unified Overlay</span>
          </button>
        </div>
      </div>

      {chartViewMode === "small-multiples" ? (
        <div className="small-multiples-grid">
          {activeMetrics.map((metric) => {
            const domain = calculateDomain(rows, metric);
            const stats = calculateStats(rows, metric, decimalPrecision, decimalSeparator);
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
                  <ResponsiveContainer width="100%" height={165} debounce={50}>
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
                      {monthSegments
                        .filter((seg) => seg.isEven)
                        .map((seg) => (
                          <ReferenceArea
                            key={`month-${seg.start}`}
                            x1={seg.start}
                            x2={seg.end}
                            fill="rgba(128, 128, 128, 0.05)"
                            ifOverflow="extendDomain"
                          />
                        ))}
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
                        tickFormatter={(val) => formatMetric(val, metric, decimalPrecision, decimalSeparator)}
                        width={55}
                      />
                      <Tooltip
                        content={<ChartTooltip focusedMetric={metric} timeFormat={timeFormat} decimalPrecision={decimalPrecision} decimalSeparator={decimalSeparator} />}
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
        <div className="overlay-chart-card">
          <ResponsiveContainer width="100%" height={320} debounce={50}>
            <LineChart
              data={chartData}
              margin={{ top: 10, right: 25, left: 10, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
              {monthSegments
                .filter((seg) => seg.isEven)
                .map((seg) => (
                  <ReferenceArea
                    key={`month-overlay-${seg.start}`}
                    x1={seg.start}
                    x2={seg.end}
                    fill="rgba(128, 128, 128, 0.05)"
                    ifOverflow="extendDomain"
                  />
                ))}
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
                tickFormatter={(v) => `${formatMetric(v, "temperature", decimalPrecision, decimalSeparator)}°C`}
                width={55}
                hide={!activeMetrics.includes("temperature")}
              />
              <YAxis
                yAxisId="pres"
                orientation="right"
                stroke={METRIC_COLORS.pressure.primary}
                tick={{ fontSize: 11, fontFamily: "var(--font-mono)" }}
                tickFormatter={(v) => `${formatMetric(v, "pressure", decimalPrecision, decimalSeparator)}hPa`}
                width={70}
                hide={!activeMetrics.includes("pressure")}
              />
              <YAxis
                yAxisId="speed"
                orientation="right"
                stroke={METRIC_COLORS.speed.primary}
                tick={{ fontSize: 11, fontFamily: "var(--font-mono)" }}
                tickFormatter={(v) => `${formatMetric(v, "speed", decimalPrecision, decimalSeparator)}m/s`}
                width={55}
                hide={!activeMetrics.includes("speed")}
              />
              <Tooltip
                content={<ChartTooltip timeFormat={timeFormat} decimalPrecision={decimalPrecision} decimalSeparator={decimalSeparator} />}
                isAnimationActive={false}
              />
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
