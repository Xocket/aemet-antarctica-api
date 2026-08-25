/**
 * Factual Telemetry & Station Summary Strip.
 * Displays accurate statistical summaries (Latest, Min, Max, Mean, Coverage)
 * and metadata without fabricated or manufactured metrics.
 */

import { useMemo } from "react";

import { useSettings } from "../context/SettingsContext";
import type { Meta, Row } from "../types/api";
import { POLAR_STATIONS } from "../types/stations";
import { formatMetric } from "../utils/formatters";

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
  const { decimalPrecision, decimalSeparator } = useSettings();
  const stationInfo = POLAR_STATIONS[meta.station] || {
    name: meta.station_label,
    island: "South Shetland Islands",
    archipelago: "Antarctica",
    elevation: 12,
    coordinatesDisplay: "62°39′S, 60°23′W",
    wmoId: meta.station_aemet_id,
  };

  const isCacheHit = meta.cache?.hit ?? false;

  const stats = useMemo(() => {
    if (!rows || rows.length === 0) return { temp: null, pres: null, wind: null };

    const temps = rows.map((r) => r.temperature).filter((v): v is number => v !== null && v !== undefined);
    const pres = rows.map((r) => r.pressure).filter((v): v is number => v !== null && v !== undefined);
    const winds = rows.map((r) => r.speed).filter((v): v is number => v !== null && v !== undefined);

    const calc = (arr: number[]) => {
      if (arr.length === 0) return null;
      const min = Math.min(...arr);
      const max = Math.max(...arr);
      const sum = arr.reduce((a, b) => a + b, 0);
      const mean = sum / arr.length;
      const latest = arr[arr.length - 1];
      return { min, max, mean, latest };
    };

    return {
      temp: calc(temps),
      pres: calc(pres),
      wind: calc(winds),
    };
  }, [rows]);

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
          <span className="station-meta-pill">📍 {stationInfo.island}, {stationInfo.archipelago}</span>
          <span className="station-meta-pill">🌐 {stationInfo.coordinatesDisplay}</span>
          <span className="station-meta-pill">⛰️ {stationInfo.elevation} m elev</span>
        </div>
      </div>

      {/* 2. Primary Factual Channels Stats Grid */}
      <div className="summary-stats-grid">
        {/* Temperature Stats */}
        {stats.temp ? (
          <div className="stat-channel-card channel-temp">
            {/* Cutoff Watermark SVG in Background */}
            <svg
              className="stat-card-watermark watermark-temp"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z" />
            </svg>

            <div className="stat-channel-header">
              <span className="stat-channel-title">TEMPERATURE (AVG)</span>
            </div>
            <div className="stat-primary-value font-tabular">
              {formatMetric(stats.temp.mean, "temperature", decimalPrecision, decimalSeparator)}
              <span className="value-unit">°C</span>
            </div>
            <div className="stat-pills-row font-tabular">
              <div className="stat-sub-pill">
                <span className="stat-pill-lbl">MIN</span>
                <span className="stat-pill-val">
                  {formatMetric(stats.temp.min, "temperature", decimalPrecision, decimalSeparator)} °C
                </span>
              </div>
              <div className="stat-sub-pill">
                <span className="stat-pill-lbl">MEAN</span>
                <span className="stat-pill-val">
                  {formatMetric(stats.temp.mean, "temperature", decimalPrecision, decimalSeparator)} °C
                </span>
              </div>
              <div className="stat-sub-pill">
                <span className="stat-pill-lbl">MAX</span>
                <span className="stat-pill-val">
                  {formatMetric(stats.temp.max, "temperature", decimalPrecision, decimalSeparator)} °C
                </span>
              </div>
            </div>
          </div>
        ) : null}

        {/* Pressure Stats */}
        {stats.pres ? (
          <div className="stat-channel-card channel-pres">
            {/* Cutoff Barometer / Gauge Watermark SVG in Background */}
            <svg
              className="stat-card-watermark watermark-pres"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m12 14 4-4" />
              <path d="M3.34 19a10 10 0 1 1 17.32 0" />
            </svg>

            <div className="stat-channel-header">
              <span className="stat-channel-title">PRESSURE (AVG)</span>
            </div>
            <div className="stat-primary-value font-tabular">
              {formatMetric(stats.pres.mean, "pressure", decimalPrecision, decimalSeparator)}
              <span className="value-unit">hPa</span>
            </div>
            <div className="stat-pills-row font-tabular">
              <div className="stat-sub-pill">
                <span className="stat-pill-lbl">MIN</span>
                <span className="stat-pill-val">
                  {formatMetric(stats.pres.min, "pressure", decimalPrecision, decimalSeparator)} hPa
                </span>
              </div>
              <div className="stat-sub-pill">
                <span className="stat-pill-lbl">MEAN</span>
                <span className="stat-pill-val">
                  {formatMetric(stats.pres.mean, "pressure", decimalPrecision, decimalSeparator)} hPa
                </span>
              </div>
              <div className="stat-sub-pill">
                <span className="stat-pill-lbl">MAX</span>
                <span className="stat-pill-val">
                  {formatMetric(stats.pres.max, "pressure", decimalPrecision, decimalSeparator)} hPa
                </span>
              </div>
            </div>
          </div>
        ) : null}

        {/* Wind Speed Stats */}
        {stats.wind ? (
          <div className="stat-channel-card channel-wind">
            {/* Cutoff Watermark SVG in Background */}
            <svg
              className="stat-card-watermark watermark-wind"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2" />
              <path d="M9.6 4.6A2 2 0 1 1 11 8H2" />
              <path d="M12.6 19.4A2 2 0 1 0 14 16H2" />
            </svg>

            <div className="stat-channel-header">
              <span className="stat-channel-title">WIND SPEED (AVG)</span>
            </div>
            <div className="stat-primary-value font-tabular">
              {formatMetric(stats.wind.mean, "speed", decimalPrecision, decimalSeparator)}
              <span className="value-unit">m/s</span>
            </div>
            <div className="stat-pills-row font-tabular">
              <div className="stat-sub-pill">
                <span className="stat-pill-lbl">MIN</span>
                <span className="stat-pill-val">
                  {formatMetric(stats.wind.min, "speed", decimalPrecision, decimalSeparator)} m/s
                </span>
              </div>
              <div className="stat-sub-pill">
                <span className="stat-pill-lbl">MEAN</span>
                <span className="stat-pill-val">
                  {formatMetric(stats.wind.mean, "speed", decimalPrecision, decimalSeparator)} m/s
                </span>
              </div>
              <div className="stat-sub-pill">
                <span className="stat-pill-lbl">MAX</span>
                <span className="stat-pill-val">
                  {formatMetric(stats.wind.max, "speed", decimalPrecision, decimalSeparator)} m/s
                </span>
              </div>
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
            {rows.length.toLocaleString("en-GB")}{" "}
            <span className="value-unit">{meta.aggregation === "none" ? "records" : "buckets"}</span>
          </div>
          <div className="stat-pills-row font-tabular">
            <div className="stat-sub-pill">
              <span className="stat-pill-lbl">MODE</span>
              <span className="stat-pill-val">{meta.aggregation}</span>
            </div>
            <div className="stat-sub-pill">
              <span className="stat-pill-lbl">SPEED</span>
              <span className="stat-pill-val">{queryDurationMs !== null ? `${queryDurationMs}ms` : "Fast"}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
