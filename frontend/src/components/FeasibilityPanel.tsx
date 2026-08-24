/** GS Inima Wind Energy Feasibility Study Engineering Panel. */

import { useMemo } from "react";

import type { Row } from "../types/api";
import { formatMetric } from "../utils/formatters";
import { IconWind } from "./Icons";

interface FeasibilityPanelProps {
  rows: Row[];
  stationLabel: string;
}

export function FeasibilityPanel({ rows, stationLabel }: FeasibilityPanelProps) {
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

    // Air density from the ideal gas law using measured station conditions.
    const rhoApprox = (avgPres * 100) / (287.05 * (avgTemp + 273.15));

    // Mean wind power density: average of the instantaneous densities
    // 0.5·ρ·v³ over the samples — NOT 0.5·ρ·(mean v)³, which understates
    // the energy flux (Jensen's inequality: E[v³] ≥ (E[v])³).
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
    };
  }, [rows]);

  if (!stats) return null;

  return (
    <div className="feasibility-card" data-testid="feasibility-panel">
      <div className="feasibility-header">
        <div className="feasibility-title-row">
          <IconWind size={22} className="turbine-icon-svg" />
          <div>
            <h3 className="feasibility-title">Wind Energy Generation Feasibility Assessment</h3>
            <p className="feasibility-subtitle">
              Engineering parameters derived for GS Inima Antarctic Wind Farm study · {stationLabel}
            </p>
          </div>
        </div>
        <div className="feasibility-tag">
          <span>Feasibility Study Analytics</span>
        </div>
      </div>

      <div className="feasibility-grid">
        {/* Metric 1: Mean Velocity */}
        <div className="feasibility-metric">
          <span className="feasibility-metric-label">MEAN WIND VELOCITY</span>
          <span className="feasibility-metric-val font-tabular">
            {formatMetric(stats.avgSpeed, "speed", 2)} <small>m/s</small>
          </span>
          <span className="feasibility-metric-sub">
            Max 10-min Mean Wind: <strong>{formatMetric(stats.maxSpeed, "speed", 1)} m/s</strong>
          </span>
        </div>

        {/* Metric 2: Estimated Power Density */}
        <div className="feasibility-metric">
          <span className="feasibility-metric-label">MEAN POWER DENSITY</span>
          <span className="feasibility-metric-val font-tabular">
            {stats.powerDensity.toFixed(0)} <small>W/m²</small>
          </span>
          <span className="feasibility-metric-sub">
            Air Density (ρ): <strong>{stats.rhoApprox.toFixed(3)} kg/m³</strong>
          </span>
        </div>

        {/* Metric 3: Sub-zero De-icing Window */}
        <div className="feasibility-metric">
          <span className="feasibility-metric-label">SUB-ZERO EXPOSURE</span>
          <span className="feasibility-metric-val font-tabular">
            {stats.subZeroPct.toFixed(1)}% <small>of window</small>
          </span>
          <span className="feasibility-metric-sub">
            Min Temperature: <strong>{formatMetric(stats.minTemp, "temperature", 1)} °C</strong>
          </span>
        </div>

        {/* Metric 4: High-Wind Cut-out Risk */}
        <div className="feasibility-metric">
          <span className="feasibility-metric-label">GALE CUT-OUT RISK (&gt;15 m/s)</span>
          <span className="feasibility-metric-val font-tabular">
            {stats.galePct.toFixed(1)}% <small>duration</small>
          </span>
          <span className="feasibility-metric-sub">
            Mean Station Pressure: <strong>{formatMetric(stats.avgPres, "pressure", 1)} hPa</strong>
          </span>
        </div>
      </div>
    </div>
  );
}
