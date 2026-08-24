import { useMemo, useState } from "react";

import { DataTable } from "../components/DataTable";
import { DownloadSplitButton } from "../components/DownloadSplitButton";
import { FilterBar } from "../components/FilterBar";
import { Header } from "../components/Header";
import { IconAlertTriangle, IconInfo } from "../components/Icons";
import { MetricCharts } from "../components/MetricCharts";
import { SettingsDrawer } from "../components/SettingsDrawer";
import { StatusSummary } from "../components/StatusSummary";
import { useSettings } from "../context/SettingsContext";
import { useObservations, useStations } from "../hooks/useApi";
import type { QueryFilters } from "../types/api";

export function ExplorerPage() {
  const { settings } = useSettings();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Default filters initialized with verified 2026 Antarctica campaign window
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

  const stationsQuery = useStations();
  const observationsQuery = useObservations(
    armedFilters ?? filters,
    armedFilters !== null,
  );

  const response = observationsQuery.data;
  const isFetching = observationsQuery.isFetching;
  const isError = observationsQuery.isError;
  const error = observationsQuery.error;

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

      {/* Filter Control Form */}
      <FilterBar
        filters={filters}
        stations={stationOptions}
        onChange={setFilters}
        onSubmit={() => setArmedFilters({ ...filters })}
        loading={isFetching}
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
          <h3 className="state-title">Ready for Timeseries Query</h3>
          <p className="state-desc">
            Adjust meteorological station, datetime window, timezone, and metric channels above, then press <strong>Run Query</strong>.
          </p>
        </div>
      ) : null}

      {/* Loading In-Progress State */}
      {isFetching && !response ? (
        <div className="state-box" data-testid="state-loading">
          <div className="spinner" style={{ width: 28, height: 28, borderWidth: 3 }} />
          <h3 className="state-title">Retrieving Antarctic Observations…</h3>
          <p className="state-desc">
            Consulting persistent SQLite cache and checking AEMET OpenData delta coverage.
          </p>
        </div>
      ) : null}

      {/* Results View */}
      {response ? (
        <>
          {/* Metadata Summary Chips & System Traceability */}
          <StatusSummary meta={response.meta} rows={response.data} />

          {/* Action Toolbar with Split Download */}
          {response.data.length > 0 && armedFilters ? (
            <div className="action-toolbar-row">
              <span className="results-badge">
                Showing <strong>{response.data.length}</strong> calibrated records
              </span>
              <DownloadSplitButton filters={armedFilters} />
            </div>
          ) : null}

          {/* Empty Records Notice */}
          {response.data.length === 0 ? (
            <div className="state-box" data-testid="state-empty">
              <IconInfo size={28} />
              <h3 className="state-title">No Observations Found</h3>
              <p className="state-desc">
                No measurements were recorded for this station during the selected time range.
                Antarctic stations primarily operate during campaign seasons (November–March). Try widening the time range.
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
          Data Source: AEMET OpenData (Agencia Estatal de Meteorología) · Spanish Antarctic Program
        </span>
        <span>
          Local SQLite Persistence (WAL Mode) · Sub-millisecond Cache Coordination
        </span>
      </footer>
    </div>
  );
}
