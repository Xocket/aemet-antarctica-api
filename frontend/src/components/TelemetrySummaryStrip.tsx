/**
 * Factual Telemetry & Station Summary Strip.
 * Displays accurate statistical summaries (Latest, Min, Max, Mean, Coverage)
 * and metadata without fabricated or manufactured metrics.
 */

import { useMemo } from "react";

import { useSettings } from "../context/SettingsContext";
import type { Meta, Metric, Row } from "../types/api";
import { POLAR_STATIONS } from "../types/stations";

interface TelemetrySummaryStripProps {
  meta: Meta;
  rows: Row[];
  queryDurationMs: number | null;
}

export function TelemetrySummaryStrip({
  meta,
  rows,
  queryDurationMs,
}: TelemetrySummaryStripProps) {
  const { decimalPrecision } = useSettings();
  const stationInfo = POLAR_STATIONS[meta.station] || POLAR_STATIONS.juan_carlos_i;

  // Calculate factual statistical aggregates for each active channel
  const stats = useMemo(() => {
    const calcStats = (accessor: (r: Row) => number | null) => {
      const vals = rows
        .map(accessor)
        .filter((v): v is number => v !== null && !isNaN(v));

      if (vals.length === 0) return null;

      const latest = vals[vals.length - 1];
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      const sum = vals.reduce((a, b) => a + b, 0);
      const mean = sum / vals.length;

      return { latest, min, max, mean, count: vals.length };
    };

    return {
      temp: meta.types.includes("temperature" as Metric)
        ? calcStats((r) => r.temperature)
        : null,
      pres: meta.types.includes("pressure" as Metric)
        ? calcStats((r) => r.pressure)
        : null,
      wind: meta.types.includes("speed" as Metric)
        ? calcStats((r) => r.speed)
        : null,
    };
  }, [rows, meta.types]);

  const isCacheHit = meta.cache?.hit ?? false;

  return (
    <section className="telemetry-summary-strip" data-testid="telemetry-summary-strip">
      {/* 1. Station Identity & Coordinates Context */}
      <div className="summary-station-block">
        <div className="station-identity-line">
          <span className="station-emblem-dot" />
          <h2 className="station-heading-name">{meta.station_label}</h2>
          <span className="station-wmo-badge font-tabular">WMO {stationInfo.wmoId}</span>
        </div>
        <div className="station-geo-line font-tabular">
          <span>{stationInfo.island}, {stationInfo.archipelago}</span>
          <span className="geo-bullet">·</span>
          <span>{stationInfo.coordinatesDisplay}</span>
          <span className="geo-bullet">·</span>
          <span>{stationInfo.elevation} m elev</span>
        </div>
      </div>

      {/* 2. Primary Factual Channels Stats Grid */}
      <div className="summary-stats-grid">
        {/* Temperature Stats */}
        {stats.temp ? (
          <div className="stat-channel-card channel-temp">
            <div className="stat-channel-header">
              <span className="stat-channel-title">TEMPERATURE</span>
              <span className="stat-channel-unit font-tabular">°C</span>
            </div>
            <div className="stat-primary-value font-tabular">
              {stats.temp.latest.toFixed(decimalPrecision)} <span className="value-unit">°C</span>
            </div>
            <div className="stat-sub-row font-tabular">
              <span>Min: <strong>{stats.temp.min.toFixed(decimalPrecision)}</strong></span>
              <span>Avg: <strong>{stats.temp.mean.toFixed(decimalPrecision)}</strong></span>
              <span>Max: <strong>{stats.temp.max.toFixed(decimalPrecision)}</strong></span>
            </div>
          </div>
        ) : null}

        {/* Pressure Stats */}
        {stats.pres ? (
          <div className="stat-channel-card channel-pres">
            <div className="stat-channel-header">
              <span className="stat-channel-title">PRESSURE</span>
              <span className="stat-channel-unit font-tabular">hPa</span>
            </div>
            <div className="stat-primary-value font-tabular">
              {stats.pres.latest.toFixed(decimalPrecision)} <span className="value-unit">hPa</span>
            </div>
            <div className="stat-sub-row font-tabular">
              <span>Min: <strong>{stats.pres.min.toFixed(decimalPrecision)}</strong></span>
              <span>Avg: <strong>{stats.pres.mean.toFixed(decimalPrecision)}</strong></span>
              <span>Max: <strong>{stats.pres.max.toFixed(decimalPrecision)}</strong></span>
            </div>
          </div>
        ) : null}

        {/* Wind Speed Stats */}
        {stats.wind ? (
          <div className="stat-channel-card channel-wind">
            <div className="stat-channel-header">
              <span className="stat-channel-title">WIND SPEED</span>
              <span className="stat-channel-unit font-tabular">m/s</span>
            </div>
            <div className="stat-primary-value font-tabular">
              {stats.wind.latest.toFixed(decimalPrecision)} <span className="value-unit">m/s</span>
            </div>
            <div className="stat-sub-row font-tabular">
              <span>Min: <strong>{stats.wind.min.toFixed(decimalPrecision)}</strong></span>
              <span>Avg: <strong>{stats.wind.mean.toFixed(decimalPrecision)}</strong></span>
              <span>Max: <strong>{stats.wind.max.toFixed(decimalPrecision)}</strong></span>
            </div>
          </div>
        ) : null}

        {/* Data Coverage & Query Telemetry Block */}
        <div className="stat-channel-card channel-meta">
          <div className="stat-channel-header">
            <span className="stat-channel-title">DATA COVERAGE</span>
            <span className={`cache-state-pill font-tabular ${isCacheHit ? "hit" : "miss"}`}>
              {isCacheHit ? "CACHE HIT" : "API FETCH"}
            </span>
          </div>
          <div className="stat-primary-value font-tabular">
            {rows.length} <span className="value-unit">{meta.aggregation === "none" ? "records" : "buckets"}</span>
          </div>
          <div className="stat-sub-row font-tabular">
            <span>Interval: <strong>{meta.aggregation}</strong></span>
            {queryDurationMs !== null ? (
              <span>Latency: <strong>{queryDurationMs} ms</strong></span>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
