/**
 * Antarctica Telemetry Dashboard — Master Redesign.
 * A single, cohesive, data-dense scientific workspace.
 */

import { useCallback, useEffect, useMemo, useState } from "react";

import { AnalysisToolbar } from "../components/AnalysisToolbar";
import { DataTable } from "../components/DataTable";
import { DownloadSplitButton } from "../components/DownloadSplitButton";
import { FeasibilityPanel } from "../components/FeasibilityPanel";
import { Header } from "../components/Header";
import { IconAlertTriangle, IconInfo, IconTelemetryQuery } from "../components/Icons";
import { LocationMapModal } from "../components/LocationMapModal";
import { MetricCharts } from "../components/MetricCharts";
import { QueryProgressBar } from "../components/QueryProgressBar";
import { SettingsDrawer } from "../components/SettingsDrawer";
import { TelemetrySummaryStrip } from "../components/TelemetrySummaryStrip";
import { useSettings } from "../context/SettingsContext";
import { useObservationsStream } from "../hooks/useObservationsStream";
import { METRIC_UNITS } from "../types/api";
import type { Metric, QueryFilters, Row } from "../types/api";

export function ExplorerPage() {
  const { settings } = useSettings();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Default initial query filters
  const initialFilters = useMemo<QueryFilters>(
    () => ({
      station: settings.defaultStation || "juan_carlos_i",
      start: "2026-02-10T00:00:00",
      end: "2026-02-12T00:00:00",
      tz: "UTC",
      aggregation: settings.defaultAggregation || "hourly",
      types: ["temperature", "pressure", "speed"],
    }),
    [settings.defaultStation, settings.defaultAggregation],
  );

  const [filters, setFilters] = useState<QueryFilters>(initialFilters);
  const [armedFilters, setArmedFilters] = useState<QueryFilters | null>(null);

  const {
    state: streamState,
    run: runQuery,
    cancel: cancelQuery,
  } = useObservationsStream();

  const handleRunQuery = useCallback(() => {
    setArmedFilters({ ...filters });
    void runQuery(filters);
  }, [filters, runQuery]);

  const handleCancelQuery = useCallback(() => {
    cancelQuery();
  }, [cancelQuery]);

  // Global Keyboard Shortcut: Ctrl+Enter / Cmd+Enter to Fetch Data
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        handleRunQuery();
      }
      if (e.key === "Escape" && isSettingsOpen) {
        setIsSettingsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleRunQuery, isSettingsOpen]);

  const { status, response, previewRows, progress, error, queryDurationMs, isStreaming } =
    streamState;
  const isFetching = status === "loading";
  const isError = status === "error";

  // While streaming, show the rows that have already arrived instead of an empty shell.
  const livePreviewActive = isFetching && (previewRows.length > 0);
  const effectiveRows: Row[] = response?.data ?? (livePreviewActive ? previewRows : []);
  const effectiveTypes: Metric[] =
    response?.meta.types ??
    (armedFilters && armedFilters.types.length > 0
      ? armedFilters.types
      : ["temperature", "pressure", "speed"]);
  const effectiveAggregation = response?.meta.aggregation ?? armedFilters?.aggregation ?? "none";
  const recordsSoFar = progress?.records_so_far ?? previewRows.length;

  // Client-side data filters: min/max per metric, AND logic. A row is shown in
  // the table and the charts only when every active bound evaluates to true.
  const [filterInputs, setFilterInputs] = useState<
    Partial<Record<Metric, { min: string; max: string }>>
  >({});

  const setBound = (m: Metric, side: "min" | "max", value: string) =>
    setFilterInputs((prev) => ({ ...prev, [m]: { ...prev[m], [side]: value } }));

  const resetFilters = () => setFilterInputs({});

  const filteredRows = useMemo(() => {
    const active = (Object.keys(filterInputs) as Metric[]).filter((m) => {
      const bounds = filterInputs[m];
      return bounds !== undefined && (bounds.min !== "" || bounds.max !== "");
    });
    if (active.length === 0) return effectiveRows;
    return effectiveRows.filter((row) =>
      active.every((m) => {
        const bounds = filterInputs[m]!;
        const value = row[m];
        if (value === null || value === undefined || Number.isNaN(value)) return false;
        if (bounds.min !== "" && !Number.isNaN(Number(bounds.min)) && value < Number(bounds.min)) {
          return false;
        }
        if (bounds.max !== "" && !Number.isNaN(Number(bounds.max)) && value > Number(bounds.max)) {
          return false;
        }
        return true;
      }),
    );
  }, [effectiveRows, filterInputs]);

  // Auto-collapse header and station selector upwards the moment data appears
  useEffect(() => {
    if (effectiveRows.length > 0) {
      setIsCollapsed(true);
    }
  }, [effectiveRows.length]);

  // Smooth scroll-driven auto-collapse/uncollapse
  useEffect(() => {
    const handleScroll = () => {
      const currentY = window.scrollY;
      if (effectiveRows.length > 0) {
        if (currentY <= 15 && isCollapsed) {
          // Reached the very top: smooth uncollapse
          setIsCollapsed(false);
        } else if (currentY > 80 && !isCollapsed) {
          // Scrolled down: auto-collapse to save vertical viewport space
          setIsCollapsed(true);
        }
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [effectiveRows.length, isCollapsed]);

  return (
    <div className="scientific-portal-layout">
      {/* 1. Global Application Header (Smooth Collapsible Wrapper) */}
      <div className={`app-header-collapsible-wrapper ${isCollapsed ? "is-collapsed" : ""}`}>
        <Header
          onOpenSettings={() => setIsSettingsOpen(true)}
          isSettingsOpen={isSettingsOpen}
          timezone={filters.tz}
        />
      </div>

      {/* Settings Slide-Over Drawer */}
      <SettingsDrawer
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />

      {/* Focused Location Map Modal */}
      <LocationMapModal
        isOpen={isMapModalOpen}
        onClose={() => setIsMapModalOpen(false)}
        selectedStation={filters.station}
        onSelectStation={(st) => setFilters((prev) => ({ ...prev, station: st }))}
        disabled={isFetching}
      />

      {/* 2. Unified Analysis Control Surface with Upward Collapse support */}
      <AnalysisToolbar
        filters={filters}
        onChange={setFilters}
        onSubmit={handleRunQuery}
        onCancel={handleCancelQuery}
        loading={isFetching}
        onOpenMap={() => setIsMapModalOpen(true)}
        isCollapsed={isCollapsed}
        onToggleCollapse={() => setIsCollapsed((prev) => !prev)}
        hasData={effectiveRows.length > 0 || !!response}
      />

      {/* 2.5 Full-width query progress rail (streaming queries only) */}
      {isFetching && isStreaming ? (
        <QueryProgressBar progress={progress} recordsSoFar={recordsSoFar} />
      ) : null}

      {/* 3. Dominant Telemetry Workstation */}
      <main className="dominant-telemetry-surface" aria-label="Antarctic Telemetry Workspace">
        {/* Error Alert Banner */}
        {isError ? (
          <div className="telemetry-error-banner" role="alert">
            <IconAlertTriangle size={18} className="error-icon" />
            <div className="error-content">
              <strong>Query Execution Failed:</strong>{" "}
              {error?.message ||
                "An unexpected error occurred while communicating with the AEMET API."}
            </div>
            <button type="button" className="error-retry-btn" onClick={handleRunQuery}>
              Retry
            </button>
          </div>
        ) : null}

        {/* Cancelled state */}
        {status === "cancelled" ? (
          <div className="telemetry-empty-surface" data-testid="state-cancelled">
            <IconInfo size={32} />
            <h2 className="empty-heading">Query Cancelled</h2>
            <p className="empty-explanation">
              The request was aborted before completion. Fetched chunks remain cached —
              retrying will resume from where the cache left off.
            </p>
          </div>
        ) : null}

        {/* Idle Prompt State */}
        {status === "idle" && !armedFilters ? (
          <div className="telemetry-empty-surface" data-testid="state-idle">
            <div className="empty-watermark-icon">
              <IconTelemetryQuery size={42} />
            </div>
            <h2 className="empty-heading">Ready for Telemetry Query</h2>
            <p className="empty-explanation">
              Select your station and observation period above, then click{" "}
              <strong>Fetch Data</strong> to stream continuous records. Windows longer
              than a month stream with live progress.
            </p>
          </div>
        ) : null}

        {/* Loading Progress State (no preview rows yet) */}
        {isFetching && effectiveRows.length === 0 ? (
          <div className="telemetry-empty-surface" data-testid="state-loading">
            <div className="spinner" style={{ width: 32, height: 32, borderWidth: 3 }} />
            <h2 className="empty-heading">Streaming Antarctic Observations…</h2>
            <p className="empty-explanation">
              {isStreaming
                ? "Fetching the window from AEMET in monthly chunks — progress shown above."
                : "Aggregating calibrated 10-minute records from AEMET OpenData."}
            </p>
            <button
              type="button"
              className="secondary-btn btn-sm"
              onClick={handleCancelQuery}
              style={{ marginTop: 8 }}
            >
              Cancel Query
            </button>
          </div>
        ) : null}

        {/* Active Telemetry Data Presentation */}
        {(response ?? livePreviewActive) ? (
          <div className="telemetry-data-workspace">
            {/* Factual Summary Strip (final response only) */}
            {response ? (
              <TelemetrySummaryStrip
                meta={response.meta}
                rows={response.data}
                queryDurationMs={queryDurationMs}
              />
            ) : (
              <div className="telemetry-preview-note font-tabular" data-testid="preview-note">
                Live preview — {recordsSoFar.toLocaleString("en-GB")} records received so far
                {progress ? ` · day ${progress.days_done} of ${progress.days_total}` : ""}
              </div>
            )}

            {/* Client-side data filters (table + charts, AND logic) */}
            {effectiveRows.length > 0 && !livePreviewActive ? (
              <section className="metric-filter-bar" aria-label="Data filters">
                <div className="metric-filter-head">
                  <span className="metric-filter-title">DATA FILTERS</span>
                  <span className="filter-count-note font-tabular">
                    Showing {filteredRows.length} of {effectiveRows.length}
                  </span>
                </div>
                <div className="metric-filter-inputs">
                  {effectiveTypes.map((m) => (
                    <label key={m} className="metric-filter-group">
                      <span className="metric-filter-label">
                        {m === "temperature"
                          ? "Temperature"
                          : m === "pressure"
                            ? "Pressure"
                            : "Wind Speed"}{" "}
                        ({METRIC_UNITS[m]})
                      </span>
                      <span className="metric-filter-bounds">
                        <input
                          type="number"
                          className="metric-filter-input font-tabular"
                          placeholder="min"
                          value={filterInputs[m]?.min ?? ""}
                          onChange={(e) => setBound(m, "min", e.target.value)}
                          aria-label={`Minimum ${m}`}
                        />
                        <span className="metric-filter-sep">–</span>
                        <input
                          type="number"
                          className="metric-filter-input font-tabular"
                          placeholder="max"
                          value={filterInputs[m]?.max ?? ""}
                          onChange={(e) => setBound(m, "max", e.target.value)}
                          aria-label={`Maximum ${m}`}
                        />
                      </span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  className="metric-filter-reset"
                  onClick={resetFilters}
                  disabled={filteredRows.length === effectiveRows.length}
                >
                  Reset
                </button>
              </section>
            ) : null}

            {/* Zero Records Case (final response only) */}
            {response && response.data.length === 0 ? (
              <div className="telemetry-empty-surface" data-testid="state-empty">
                <IconInfo size={32} />
                <h2 className="empty-heading">No Observations in Query Window</h2>
                <p className="empty-explanation">
                  No telemetry records exist for the selected time window. Adjust your
                  dates or try another station.
                </p>
              </div>
            ) : (
              <>
                {/* Dominant Multi-Variable Timeseries Visualization */}
                {filteredRows.length > 0 ? (
                  <section
                    className="chart-visualization-section"
                    aria-label="Timeseries Telemetry Graphs"
                  >
                    <MetricCharts rows={filteredRows} types={effectiveTypes} />
                  </section>
                ) : null}

                {/* Wind Energy Feasibility Assessment (final response only) */}
                {response && response.data.length > 0 ? (
                  <FeasibilityPanel
                    rows={response.data}
                    stationLabel={response.meta.station_label}
                  />
                ) : null}

                {/* Calibrated Tabular Data & Export Section */}
                {filteredRows.length > 0 ? (
                  <section
                    className="tabular-records-section"
                    aria-label="Calibrated Records Table"
                  >
                    <div className="table-toolbar-header">
                      <div className="table-heading-group">
                        <h3 className="table-heading-title">Observation Log</h3>
                        <span className="table-count-badge font-tabular">
                          {filteredRows.length}{" "}
                          {effectiveAggregation === "none" ? "records" : "aggregated buckets"}
                          {livePreviewActive ? " (streaming…)" : ""}
                        </span>
                      </div>

                      {armedFilters && !livePreviewActive ? (
                        <div className="table-export-actions">
                          <DownloadSplitButton filters={armedFilters} />
                        </div>
                      ) : null}
                    </div>

                    <DataTable
                      rows={filteredRows}
                      aggregation={effectiveAggregation}
                      types={effectiveTypes}
                    />
                  </section>
                ) : null}
              </>
            )}
          </div>
        ) : null}
      </main>

      {/* Global Technical Footer */}
      <footer className="global-app-footer" role="contentinfo">
        <div className="footer-left">
          <span>
            Source: AEMET OpenData (Agencia Estatal de Meteorología) · Spanish Antarctic
            Program (CSIC &amp; Ejército de Tierra)
          </span>
        </div>
        <div className="footer-right font-tabular">
          <span>SQLite WAL Cache Architecture · Synchronized Latency</span>
        </div>
      </footer>
    </div>
  );
}
