/**
 * Antarctica Telemetry Dashboard — Master Redesign.
 * A single, cohesive, data-dense scientific workspace.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { AnalysisToolbar } from "../components/AnalysisToolbar";
import { DataTable } from "../components/DataTable";
import { DownloadSplitButton } from "../components/DownloadSplitButton";
import { Header } from "../components/Header";
import { IconAlertTriangle, IconInfo, IconWind } from "../components/Icons";
import { LocationMapModal } from "../components/LocationMapModal";
import { MetricCharts } from "../components/MetricCharts";
import { SettingsDrawer } from "../components/SettingsDrawer";
import { TelemetrySummaryStrip } from "../components/TelemetrySummaryStrip";
import { useSettings } from "../context/SettingsContext";
import { useObservations } from "../hooks/useApi";
import type { QueryFilters } from "../types/api";

export function ExplorerPage() {
  const { settings } = useSettings();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);
  const [queryDurationMs, setQueryDurationMs] = useState<number | null>(null);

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

  const abortControllerRef = useRef<AbortController | null>(null);
  const queryStartTimestampRef = useRef<number | null>(null);

  // Observations query (armed on mount / user click)
  const observationsQuery = useObservations(
    armedFilters ?? filters,
    armedFilters !== null,
  );

  const handleRunQuery = useCallback(() => {
    queryStartTimestampRef.current = performance.now();
    setQueryDurationMs(null);
    setArmedFilters({ ...filters });
  }, [filters]);

  const handleCancelQuery = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setArmedFilters(null);
  }, []);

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

  // Compute duration once data arrives
  const response = observationsQuery.data;
  const isFetching = observationsQuery.isFetching;
  const isError = observationsQuery.isError;
  const error = observationsQuery.error;

  useMemo(() => {
    if (response && queryStartTimestampRef.current !== null) {
      const elapsed = Math.round(performance.now() - queryStartTimestampRef.current);
      setQueryDurationMs(elapsed);
      queryStartTimestampRef.current = null;
    }
  }, [response]);

  return (
    <div className="scientific-portal-layout">
      {/* 1. Global Application Header */}
      <Header
        onOpenSettings={() => setIsSettingsOpen(true)}
        isSettingsOpen={isSettingsOpen}
        timezone={filters.tz}
      />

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

      {/* 2. Unified Analysis Control Surface */}
      <AnalysisToolbar
        filters={filters}
        onChange={setFilters}
        onSubmit={handleRunQuery}
        onCancel={handleCancelQuery}
        loading={isFetching}
        onOpenMap={() => setIsMapModalOpen(true)}
      />

      {/* 3. Dominant Telemetry Workstation */}
      <main className="dominant-telemetry-surface" aria-label="Antarctic Telemetry Workspace">
        {/* Error Alert Banner */}
        {isError ? (
          <div className="telemetry-error-banner" role="alert">
            <IconAlertTriangle size={18} className="error-icon" />
            <div className="error-content">
              <strong>Query Execution Failed:</strong> {error?.message || "An unexpected error occurred while communicating with the AEMET API."}
            </div>
            <button
              type="button"
              className="error-retry-btn"
              onClick={handleRunQuery}
            >
              Retry
            </button>
          </div>
        ) : null}

        {/* Idle Prompt State */}
        {!response && !isFetching && armedFilters === null ? (
          <div className="telemetry-empty-surface" data-testid="state-idle">
            <div className="empty-watermark-icon">
              <IconWind size={36} />
            </div>
            <h2 className="empty-heading">Ready for Telemetry Query</h2>
            <p className="empty-explanation">
              Select your station and observation period above, then click <strong>Fetch Data</strong> to stream continuous records.
            </p>
          </div>
        ) : null}

        {/* Loading Progress State */}
        {isFetching && !response ? (
          <div className="telemetry-empty-surface" data-testid="state-loading">
            <div className="spinner" style={{ width: 32, height: 32, borderWidth: 3 }} />
            <h2 className="empty-heading">Streaming Antarctic Observations…</h2>
            <p className="empty-explanation">
              Aggregating calibrated 10-minute records from AEMET OpenData.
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
        {response ? (
          <div className="telemetry-data-workspace">
            {/* Factual Summary Strip */}
            <TelemetrySummaryStrip
              meta={response.meta}
              rows={response.data}
              queryDurationMs={queryDurationMs}
            />

            {/* Zero Records Case */}
            {response.data.length === 0 ? (
              <div className="telemetry-empty-surface" data-testid="state-empty">
                <IconInfo size={32} />
                <h2 className="empty-heading">No Observations in Query Window</h2>
                <p className="empty-explanation">
                  No telemetry records exist for the selected time window. Adjust your dates or try another station.
                </p>
              </div>
            ) : (
              <>
                {/* Dominant Multi-Variable Timeseries Visualization */}
                <section className="chart-visualization-section" aria-label="Timeseries Telemetry Graphs">
                  <MetricCharts rows={response.data} types={response.meta.types} />
                </section>

                {/* Calibrated Tabular Data & Export Section */}
                <section className="tabular-records-section" aria-label="Calibrated Records Table">
                  <div className="table-toolbar-header">
                    <div className="table-heading-group">
                      <h3 className="table-heading-title">Observation Log</h3>
                      <span className="table-count-badge font-tabular">
                        {response.data.length} {response.meta.aggregation === "none" ? "records" : "aggregated buckets"}
                      </span>
                    </div>

                    {armedFilters ? (
                      <div className="table-export-actions">
                        <DownloadSplitButton filters={armedFilters} />
                      </div>
                    ) : null}
                  </div>

                  <DataTable
                    rows={response.data}
                    aggregation={response.meta.aggregation}
                    types={response.meta.types}
                  />
                </section>
              </>
            )}
          </div>
        ) : null}
      </main>

      {/* Global Technical Footer */}
      <footer className="global-app-footer" role="contentinfo">
        <div className="footer-left">
          <span>Source: AEMET OpenData (Agencia Estatal de Meteorología) · Spanish Antarctic Program (CSIC &amp; Ejército de Tierra)</span>
        </div>
        <div className="footer-right font-tabular">
          <span>SQLite WAL Cache Architecture · Synchronized Latency</span>
        </div>
      </footer>
    </div>
  );
}
