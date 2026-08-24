/**
 * Main Antarctica Telemetry Dashboard Page matching the reference design.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { DataTable } from "../components/DataTable";
import { DownloadSplitButton } from "../components/DownloadSplitButton";
import { FeasibilityPanel } from "../components/FeasibilityPanel";
import { FilterBar } from "../components/FilterBar";
import { Header } from "../components/Header";
import { IconAlertTriangle, IconInfo, IconWind } from "../components/Icons";
import { MetricCharts } from "../components/MetricCharts";
import { ModernDateRangePicker } from "../components/ModernDateRangePicker";
import { PolarMap } from "../components/PolarMap";
import { SettingsDrawer } from "../components/SettingsDrawer";
import { StatusSummary } from "../components/StatusSummary";
import { TimezoneCombobox } from "../components/TimezoneCombobox";
import { useSettings } from "../context/SettingsContext";
import { useObservations, useStations } from "../hooks/useApi";
import type { QueryFilters } from "../types/api";

export function ExplorerPage() {
  const { settings } = useSettings();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMapOpen, setIsMapOpen] = useState(true);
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

  const stationsQuery = useStations();
  const observationsQuery = useObservations(
    armedFilters ?? filters,
    armedFilters !== null,
  );

  // Instant station selector callback (0ms lag)
  const handleSelectStation = useCallback((stationSlug: string) => {
    setFilters((prev) => ({ ...prev, station: stationSlug }));
  }, []);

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

  const stationOptions = useMemo(() => {
    if (stationsQuery.data && stationsQuery.data.length > 0) {
      return stationsQuery.data.map((s) => ({ slug: s.slug, label: s.label }));
    }
    return [
      { slug: "juan_carlos_i", label: "Base Antártica Española Juan Carlos I" },
      { slug: "gabriel_de_castilla", label: "Base Antártica Española Gabriel de Castilla" },
    ];
  }, [stationsQuery.data]);

  return (
    <div className="telemetry-app-layout">
      {/* 1. Top Fixed Header Navbar */}
      <Header
        onOpenSettings={() => setIsSettingsOpen(true)}
        isSettingsOpen={isSettingsOpen}
      />

      {/* Settings Slide-Over Drawer */}
      <SettingsDrawer
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />

      {/* 2. Top Wide Range & Timezone Bar */}
      <div className="top-filter-bar-card" data-testid="top-filter-bar">
        <div className="top-bar-left">
          <label className="top-bar-label">TIME WINDOW</label>
          <ModernDateRangePicker
            start={filters.start}
            end={filters.end}
            onChange={(start, end) => setFilters((prev) => ({ ...prev, start, end }))}
            disabled={isFetching}
          />
        </div>

        <div className="top-bar-right">
          <label className="top-bar-label">INPUT TIME ZONE</label>
          <TimezoneCombobox
            value={filters.tz}
            onChange={(tz) => setFilters((prev) => ({ ...prev, tz }))}
            disabled={isFetching}
          />
        </div>
      </div>

      {/* 3. Main Two-Column Interactive Dashboard Layout */}
      <div className="dashboard-content-layout">
        {/* Left Column: Query Controls Sidebar (Sticky) */}
        <aside className="dashboard-sidebar-pane" aria-label="Query Controls">
          <FilterBar
            filters={filters}
            stations={stationOptions}
            onChange={setFilters}
            onSubmit={handleRunQuery}
            onCancel={handleCancelQuery}
            loading={isFetching}
            onToggleMap={() => setIsMapOpen((prev) => !prev)}
            isMapOpen={isMapOpen}
          />
        </aside>

        {/* Right Column: Geographic Map (Top) + Telemetry Display (Bottom) */}
        <main className="dashboard-main-pane" aria-label="Telemetry Analytics">
          {/* Top Map Card (When open) */}
          {isMapOpen ? (
            <PolarMap
              selectedStation={filters.station}
              onSelectStation={handleSelectStation}
              disabled={isFetching}
            />
          ) : null}

          {/* Error Alert Banner */}
          {isError ? (
            <div className="error-banner-alert" role="alert">
              <IconAlertTriangle size={20} />
              <div>
                <strong>Query Request Failed:</strong> {error?.message || "An unexpected error occurred while communicating with the server."}
              </div>
            </div>
          ) : null}

          {/* Idle Empty State (Matching reference design) */}
          {!response && !isFetching && armedFilters === null ? (
            <div className="dashboard-empty-card" data-testid="state-idle">
              <div className="empty-icon-circle">
                <IconWind size={28} className="empty-icon-svg" />
              </div>
              <h3 className="empty-title">Ready for Polar Exploration</h3>
              <p className="empty-desc">
                Select your station on the map or from the list to visualize the data.
                <br />
                Then click <strong>Fetch Data</strong> to see the charts.
              </p>
            </div>
          ) : null}

          {/* Loading In-Progress State */}
          {isFetching && !response ? (
            <div className="dashboard-empty-card" data-testid="state-loading">
              <div className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
              <h3 className="empty-title">Streaming Polar Telemetry…</h3>
              <p className="empty-desc">
                Downloading and aggregating continuous 10-minute records from AEMET OpenData.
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

          {/* Active Data Results View */}
          {response ? (
            <div className="dashboard-results-stack">
              {/* Metadata Summary Chips & Query Stopwatch */}
              <StatusSummary
                meta={response.meta}
                rows={response.data}
                queryDurationMs={queryDurationMs}
              />

              {/* Wind Farm Engineering Feasibility Readout */}
              {response.data.length > 0 ? (
                <FeasibilityPanel
                  rows={response.data}
                  stationLabel={response.meta.station_label}
                />
              ) : null}

              {/* Results Action Bar */}
              {response.data.length > 0 && armedFilters ? (
                <div className="action-toolbar-row">
                  <span className="results-badge font-tabular">
                    Showing <strong>{response.data.length}</strong> calibrated {response.meta.aggregation === "none" ? "observations" : "aggregated buckets"}
                  </span>
                  <DownloadSplitButton filters={armedFilters} />
                </div>
              ) : null}

              {/* Empty Records Notice */}
              {response.data.length === 0 ? (
                <div className="dashboard-empty-card" data-testid="state-empty">
                  <IconInfo size={28} />
                  <h3 className="empty-title">No Observations Recorded for this Window</h3>
                  <p className="empty-desc">
                    No observations were returned for this timeframe. Try adjusting your date window.
                  </p>
                </div>
              ) : (
                <>
                  {/* Timeseries Visualisation */}
                  <MetricCharts rows={response.data} types={response.meta.types} />

                  {/* Paginated Sortable Data Table */}
                  <DataTable
                    rows={response.data}
                    aggregation={response.meta.aggregation}
                    types={response.meta.types}
                  />
                </>
              )}
            </div>
          ) : null}
        </main>
      </div>

      {/* Clean Bottom Footer (No 'Data' prefix) */}
      <footer className="aemet-footer">
        <span>
          Source: AEMET OpenData (Agencia Estatal de Meteorología) · Spanish Antarctic Program (CSIC &amp; Ejército de Tierra)
        </span>
        <span className="font-tabular">
          SQLite WAL Cache Coordination
        </span>
      </footer>
    </div>
  );
}
