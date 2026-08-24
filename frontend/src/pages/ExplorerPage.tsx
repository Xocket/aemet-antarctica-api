/** Main Scientific Explorer Page with full interactive map, timeline picker, and engineering feasibility. */

import { useMemo, useRef, useState } from "react";

import { DataTable } from "../components/DataTable";
import { DownloadSplitButton } from "../components/DownloadSplitButton";
import { FeasibilityPanel } from "../components/FeasibilityPanel";
import { FilterBar } from "../components/FilterBar";
import { Header } from "../components/Header";
import { IconAlertTriangle, IconInfo } from "../components/Icons";
import { MetricCharts } from "../components/MetricCharts";
import { SettingsDrawer } from "../components/SettingsDrawer";
import { StationModal } from "../components/StationModal";
import { StatusSummary } from "../components/StatusSummary";
import { useSettings } from "../context/SettingsContext";
import { useObservations, useStations } from "../hooks/useApi";
import type { QueryFilters } from "../types/api";

export function ExplorerPage() {
  const { settings } = useSettings();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [activeModalStation, setActiveModalStation] = useState<string | null>(null);
  const [isOfflineOnly, setIsOfflineOnly] = useState(false);
  const [queryDurationMs, setQueryDurationMs] = useState<number | null>(null);

  // Initial verified 2026 campaign default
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

  const handleRunQuery = () => {
    queryStartTimestampRef.current = performance.now();
    setQueryDurationMs(null);
    setArmedFilters({ ...filters });
  };

  const handleCancelQuery = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setArmedFilters(null);
  };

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
      { slug: "juan_carlos_i", label: "Meteo Station Juan Carlos I (89064)" },
      { slug: "gabriel_de_castilla", label: "Meteo Station Gabriel de Castilla (89070)" },
    ];
  }, [stationsQuery.data]);

  return (
    <div className="app-container">
      {/* Top Header */}
      <Header
        onOpenSettings={() => setIsSettingsOpen(true)}
        isSettingsOpen={isSettingsOpen}
      />

      {/* Settings Slide-Over Drawer */}
      <SettingsDrawer
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />

      {/* Geological & Wikipedia Reference Modal */}
      <StationModal
        stationSlug={activeModalStation}
        onClose={() => setActiveModalStation(null)}
      />

      {/* Interactive Filter Card with Polar Map and Timeline */}
      <FilterBar
        filters={filters}
        stations={stationOptions}
        onChange={setFilters}
        onSubmit={handleRunQuery}
        onCancel={handleCancelQuery}
        onOpenStationModal={setActiveModalStation}
        loading={isFetching}
        isOfflineOnly={isOfflineOnly}
        onToggleOfflineOnly={setIsOfflineOnly}
      />

      {/* Error Alert State */}
      {isError ? (
        <div className="error-banner-alert" role="alert">
          <IconAlertTriangle size={20} />
          <div>
            <strong>Query Request Failed:</strong> {error?.message || "An unexpected error occurred while communicating with the server."}
          </div>
        </div>
      ) : null}

      {/* Initial Idle State (Before query run) */}
      {!response && !isFetching && armedFilters === null ? (
        <div className="state-box" data-testid="state-idle">
          <IconInfo size={28} className="state-icon" />
          <h3 className="state-title">Ready for Antarctic Timeseries Exploration</h3>
          <p className="state-desc">
            Select a station from the map or pick an Austral Summer campaign above, then click <strong>Run Timeseries Query</strong>.
          </p>
        </div>
      ) : null}

      {/* Loading In-Progress State */}
      {isFetching && !response ? (
        <div className="state-box" data-testid="state-loading">
          <div className="spinner" style={{ width: 32, height: 32, borderWidth: 3 }} />
          <h3 className="state-title">Synchronizing Antarctic Telemetry…</h3>
          <p className="state-desc">
            Consulting persistent SQLite WAL cache and downloading monthly campaign data chunks from AEMET OpenData.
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

      {/* Results View */}
      {response ? (
        <>
          {/* Metadata Summary Chips, Query Stopwatch & Polar Winter Notice */}
          <StatusSummary
            meta={response.meta}
            rows={response.data}
            queryDurationMs={queryDurationMs}
            onOpenStationModal={setActiveModalStation}
          />

          {/* Wind Farm Engineering Feasibility Readout */}
          {response.data.length > 0 ? (
            <FeasibilityPanel
              rows={response.data}
              stationLabel={response.meta.station_label}
            />
          ) : null}

          {/* Action Toolbar with Split Download */}
          {response.data.length > 0 && armedFilters ? (
            <div className="action-toolbar-row">
              <span className="results-badge">
                Showing <strong>{response.data.length}</strong> calibrated {response.meta.aggregation === "none" ? "observations" : "aggregated buckets"}
              </span>
              <DownloadSplitButton filters={armedFilters} />
            </div>
          ) : null}

          {/* Empty Records Notice */}
          {response.data.length === 0 ? (
            <div className="state-box" data-testid="state-empty">
              <IconInfo size={28} />
              <h3 className="state-title">No Observations Recorded for this Window</h3>
              <p className="state-desc">
                The station was closed or inactive during this specific timeframe. Spanish Antarctic bases operate exclusively during the Austral Summer Campaign (November to March). Try selecting a summer campaign preset above.
              </p>
            </div>
          ) : (
            <>
              {/* Timeseries Visualisation (Small Multiples by default) */}
              <MetricCharts rows={response.data} types={response.meta.types} />

              {/* Paginated Sortable Data Table */}
              <DataTable
                rows={response.data}
                aggregation={response.meta.aggregation}
                types={response.meta.types}
              />
            </>
          )}
        </>
      ) : null}

      {/* Footer */}
      <footer className="footer-bar">
        <span>
          Data Source: AEMET OpenData (Agencia Estatal de Meteorología) · Spanish Antarctic Program (CSIC &amp; Ejército de Tierra)
        </span>
        <span>
          Local SQLite Persistence (WAL Mode) · Sub-millisecond Coordination
        </span>
      </footer>
    </div>
  );
}
