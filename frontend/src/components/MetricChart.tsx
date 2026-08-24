/** Multi-series time chart (Recharts) for the selected metrics. */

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

import type { Metric, Row } from "../types/api";

const METRIC_COLORS: Record<Metric, string> = {
  temperature: "#f97316",
  pressure: "#38bdf8",
  speed: "#4ade80",
};

interface MetricChartProps {
  rows: Row[];
  types: Metric[];
}

export function MetricChart({ rows, types }: MetricChartProps) {
  if (rows.length === 0) return null;
  const chartData = rows.map((row) => ({
    datetime: row.datetime.slice(5, 16).replace("T", " "),
    ...Object.fromEntries(types.map((metric) => [metric, row[metric]])),
  }));

  return (
    <div className="chart-wrapper" data-testid="metric-chart">
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={chartData} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
          <XAxis dataKey="datetime" stroke="#94a3b8" fontSize={11} />
          <YAxis stroke="#94a3b8" fontSize={11} />
          <Tooltip
            contentStyle={{
              background: "#0f172a",
              border: "1px solid #334155",
              borderRadius: 8,
            }}
          />
          <Legend />
          {types.map((metric) => (
            <Line
              key={metric}
              type="monotone"
              dataKey={metric}
              stroke={METRIC_COLORS[metric]}
              dot={false}
              strokeWidth={1.8}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
