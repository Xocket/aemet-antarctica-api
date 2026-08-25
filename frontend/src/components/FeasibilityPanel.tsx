/** GS Inima Wind Energy Feasibility Study Engineering Panel. */

import React, { useMemo } from "react";

import { useSettings } from "../context/SettingsContext";
import type { Row } from "../types/api";
import { formatMetric } from "../utils/formatters";
import { IconInfo, IconWind } from "./Icons";

interface FeasibilityPanelProps {
  rows: Row[];
  stationLabel: string;
}

export const FeasibilityPanel = React.memo(function FeasibilityPanel({ rows, stationLabel }: FeasibilityPanelProps) {
  const { decimalPrecision, decimalSeparator } = useSettings();

  const stats = useMemo(() => {
    if (rows.length === 0) return null;

    const speeds = rows
      .map((r) => r.speed)
      .filter((v): v is number => v !== null && v !== undefined && !Number.isNaN(v));

    const temps = rows
      .map((r) => r.temperature)
      .filter((v): v is number => v !== null && v !== undefined && !Number.isNaN(v));

    const pressures = rows
      .map((r) => r.pressure)
      .filter((v): v is number => v !== null && v !== undefined && !Number.isNaN(v));

    if (speeds.length === 0 && temps.length === 0) return null;

    const avgSpeed = speeds.length > 0 ? speeds.reduce((a, b) => a + b, 0) / speeds.length : 0;
    const maxSpeed = speeds.length > 0 ? Math.max(...speeds) : 0;
    const minTemp = temps.length > 0 ? Math.min(...temps) : 0;
    const avgTemp = temps.length > 0 ? temps.reduce((a, b) => a + b, 0) / temps.length : 0;
    const avgPres = pressures.length > 0 ? pressures.reduce((a, b) => a + b, 0) / pressures.length : 990;

    // Air density from the ideal gas law using measured station conditions: rho = P / (R_spec * T)
    const rhoApprox = (avgPres * 100) / (287.05 * (avgTemp + 273.15));

    // Mean wind power density: average of instantaneous 0.5 * rho * v^3 over all samples (Jensen's inequality)
    const powerDensity =
      speeds.length > 0
        ? speeds.reduce((sum, v) => sum + 0.5 * rhoApprox * v ** 3, 0) / speeds.length
        : 0;

    // Percentage of sub-zero operation
    const subZeroCount = temps.filter((t) => t < 0).length;
    const subZeroPct = temps.length > 0 ? (subZeroCount / temps.length) * 100 : 0;

    // High wind cut-out risk (> 15 m/s)
    const galeCount = speeds.filter((s) => s > 15).length;
    const galePct = speeds.length > 0 ? (galeCount / speeds.length) * 100 : 0;

    // IEC Wind Resource Classification
    let iecClass = "Class III (Moderate)";
    let iecBadge = "Moderate Yield";
    if (avgSpeed >= 8.5) {
      iecClass = "IEC Class I (High Wind Regime)";
      iecBadge = "Exceptional Polar Resource";
    } else if (avgSpeed >= 7.5) {
      iecClass = "IEC Class II (Medium-High)";
      iecBadge = "High Feasibility";
    }

    return {
      avgSpeed,
      maxSpeed,
      minTemp,
      avgTemp,
      avgPres,
      powerDensity,
      subZeroPct,
      galePct,
      rhoApprox,
      iecClass,
      iecBadge,
    };
  }, [rows]);

  if (!stats) return null;

  return (
    <section className="feasibility-card" data-testid="feasibility-panel" aria-label="Wind Energy Feasibility Study">
      <div className="feasibility-header">
        <div className="feasibility-title-row">
          <div className="feasibility-icon-badge">
            <IconWind size={22} className="turbine-icon-svg" />
          </div>
          <div>
            <div className="feasibility-heading-line">
              <h3 className="feasibility-title">Wind Energy Generation Feasibility Assessment</h3>
              <span className="feasibility-iec-badge font-tabular">{stats.iecClass}</span>
            </div>
            <p className="feasibility-subtitle">
              Engineering parameters derived for GS Inima Antarctic Wind Farm study · {stationLabel}
            </p>
          </div>
        </div>
        <div className="feasibility-tag font-tabular">
          <span className="feasibility-status-dot" />
          <span>{stats.iecBadge}</span>
        </div>
      </div>

      <div className="feasibility-grid">
        {/* Metric 1: Mean Velocity */}
        <div className="feasibility-metric-card">
          <div className="feasibility-metric-head">
            <span className="feasibility-metric-label">MEAN WIND VELOCITY</span>
            <span className="feasibility-metric-tag font-tabular">hub height calc</span>
            <span
              className="metric-info-anchor"
              tabIndex={0}
              title="About mean wind velocity"
              aria-label="About mean wind velocity"
            >
              <IconInfo size={13} />
              <span className="metric-info-tooltip" role="tooltip">
                Directly from the queried data: the arithmetic mean of the 10-minute wind
                samples. The "hub height calc" tag is aspirational — no hub-height
                extrapolation is applied; a real wind study would scale from the ~10 m
                measurement height to the turbine hub.
              </span>
            </span>
          </div>
          <div className="feasibility-metric-main font-tabular">
            <span className="metric-huge-num">{formatMetric(stats.avgSpeed, "speed", decimalPrecision, decimalSeparator)}</span>
            <span className="metric-unit-text">m/s</span>
          </div>
          {/* Visual Wind Speed Bar: 0 to 25 m/s */}
          <div className="feasibility-progress-track" title={`Mean wind: ${stats.avgSpeed.toFixed(2)} m/s`}>
            <div
              className="feasibility-progress-fill speed-fill"
              style={{ width: `${Math.min(100, Math.max(5, (stats.avgSpeed / 25) * 100))}%` }}
            />
          </div>
          <div className="feasibility-metric-footer font-tabular">
            <span>Peak 10-min Wind: <strong>{formatMetric(stats.maxSpeed, "speed", decimalPrecision, decimalSeparator)} m/s</strong></span>
          </div>
        </div>

        {/* Metric 2: Estimated Power Density */}
        <div className="feasibility-metric-card">
          <div className="feasibility-metric-head">
            <span className="feasibility-metric-label">WIND POWER DENSITY (WPD)</span>
            <span className="feasibility-metric-tag font-tabular">0.5·ρ·E[v³]</span>
            <span
              className="metric-info-anchor"
              tabIndex={0}
              title="About wind power density"
              aria-label="About wind power density"
            >
              <IconInfo size={13} />
              <span className="metric-info-tooltip" role="tooltip">
                Computed from the queried data as 0.5·ρ·E[v³] over all samples. Air density
                ρ comes from the ideal gas law using the window's average station pressure
                and temperature. Liberty: ρ is a window average, not per-sample, and
                humidity is not modelled.
              </span>
            </span>
          </div>
          <div className="feasibility-metric-main font-tabular">
            <span className="metric-huge-num">{formatMetric(stats.powerDensity, undefined, 0, decimalSeparator)}</span>
            <span className="metric-unit-text">W/m²</span>
          </div>
          {/* Visual Power Density Bar */}
          <div className="feasibility-progress-track" title={`Power density: ${stats.powerDensity.toFixed(0)} W/m²`}>
            <div
              className="feasibility-progress-fill power-fill"
              style={{ width: `${Math.min(100, Math.max(5, (stats.powerDensity / 1500) * 100))}%` }}
            />
          </div>
          <div className="feasibility-metric-footer font-tabular">
            <span>Air Density (ρ): <strong>{formatMetric(stats.rhoApprox, undefined, 3, decimalSeparator)} kg/m³</strong></span>
          </div>
        </div>

        {/* Metric 3: Sub-zero De-icing Window */}
        <div className="feasibility-metric-card">
          <div className="feasibility-metric-head">
            <span className="feasibility-metric-label">SUB-ZERO DE-ICING EXPOSURE</span>
            <span className="feasibility-metric-tag font-tabular">T &lt; 0°C</span>
            <span
              className="metric-info-anchor"
              tabIndex={0}
              title="About sub-zero exposure"
              aria-label="About sub-zero exposure"
            >
              <IconInfo size={13} />
              <span className="metric-info-tooltip" role="tooltip">
                Straight from the data: the share of queried samples with temperature below
                0 °C. No liberties taken.
              </span>
            </span>
          </div>
          <div className="feasibility-metric-main font-tabular">
            <span className="metric-huge-num">{formatMetric(stats.subZeroPct, undefined, 1, decimalSeparator)}</span>
            <span className="metric-unit-text">% window</span>
          </div>
          {/* Visual Subzero Percentage Bar */}
          <div className="feasibility-progress-track" title={`Sub-zero exposure: ${stats.subZeroPct.toFixed(1)}%`}>
            <div
              className="feasibility-progress-fill temp-fill"
              style={{ width: `${Math.min(100, Math.max(5, stats.subZeroPct))}%` }}
            />
          </div>
          <div className="feasibility-metric-footer font-tabular">
            <span>Min: <strong>{formatMetric(stats.minTemp, "temperature", decimalPrecision, decimalSeparator)} °C</strong> · Avg: <strong>{formatMetric(stats.avgTemp, "temperature", decimalPrecision, decimalSeparator)} °C</strong></span>
          </div>
        </div>

        {/* Metric 4: High-Wind Cut-out Risk */}
        <div className="feasibility-metric-card">
          <div className="feasibility-metric-head">
            <span className="feasibility-metric-label">GALE CUT-OUT RISK</span>
            <span className="feasibility-metric-tag font-tabular">v &gt; 15 m/s</span>
            <span
              className="metric-info-anchor"
              tabIndex={0}
              title="About gale cut-out risk"
              aria-label="About gale cut-out risk"
            >
              <IconInfo size={13} />
              <span className="metric-info-tooltip" role="tooltip">
                Straight from the data: the share of queried samples with wind speed above
                15 m/s. Liberty: 15 m/s is our chosen cut-out proxy — real turbines follow
                manufacturer-specific cut-out curves.
              </span>
            </span>
          </div>
          <div className="feasibility-metric-main font-tabular">
            <span className="metric-huge-num">{formatMetric(stats.galePct, undefined, 1, decimalSeparator)}</span>
            <span className="metric-unit-text">% time</span>
          </div>
          {/* Visual Gale Risk Bar */}
          <div className="feasibility-progress-track" title={`Gale duration: ${stats.galePct.toFixed(1)}%`}>
            <div
              className="feasibility-progress-fill gale-fill"
              style={{ width: `${Math.min(100, Math.max(3, stats.galePct))}%` }}
            />
          </div>
          <div className="feasibility-metric-footer font-tabular">
            <span>Mean Station Pres: <strong>{formatMetric(stats.avgPres, "pressure", decimalPrecision, decimalSeparator)} hPa</strong></span>
          </div>
        </div>
      </div>
    </section>
  );
});
