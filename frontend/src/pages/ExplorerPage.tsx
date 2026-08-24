/** Main page: filters → query → chart + table (+ CSV download). */

import { useState } from "react";

import { observationsPath } from "../api/client";
import { DataTable } from "../components/DataTable";
import { FilterBar } from "../components/FilterBar";
import { MetricChart } from "../components/MetricChart";
import { StatusBanner } from "../components/StatusBanner";
import { useObservations, useStations } from "../hooks/useApi";
import type { QueryFilters } from "../types/api";

// Defaults target the 2026 campaign window with verified data availability.
const DEFAULT_FILTERS: QueryFilters = {
  station: "juan_carlos_i",
  start: "2026-02-10T00:00:00",
  end: "2026-02-12T00:00:00",
  tz: "UTC",
  aggregation: "hourly",
  types: ["temperature", "pressure", "speed"],
};

export function ExplorerPage() {
  const [filters, setFilters] = useState<QueryFilters>(DEFAULT_FILTERS);
  const [armedFilters, setArmedFilters] = useState<QueryFilters | null>(null);

  const stationsQuery = useStations();
  const observationsQuery = useObservations(
    armedFilters ?? filters,
    armedFilters !== null,
  );

  const response = observationsQuery.data;
  const csvHref = armedFilters ? observationsPath(armedFilters, "csv") : undefined;

  return (
    <main className="explorer">
      <header>
        <h1>AEMET Antarctica Explorer</h1>
        <p className="subtitle">
          Juan Carlos I &amp; Gabriel de Castilla meteorological stations ·
          10-minute observations, aggregated on request
        </p>
      </header>

      <FilterBar
        filters={filters}
        stations={
          stationsQuery.data?.map((station) => ({
            slug: station.slug,
            label: station.label,
          })) ?? [{ slug: DEFAULT_FILTERS.station, label: DEFAULT_FILTERS.station }]
        }
        onChange={setFilters}
        onSubmit={() => setArmedFilters(filters)}
        loading={observationsQuery.isFetching}
      />

      {observationsQuery.isError ? (
        <div className="error-banner" role="alert">
          Query failed: {observationsQuery.error.message}
        </div>
      ) : null}

      {observationsQuery.isFetching && !response ? (
        <div className="empty">Loading observations…</div>
      ) : null}

      {response ? (
        <>
          <div className="toolbar">
            <StatusBanner meta={response.meta} />
            {csvHref ? (
              <a className="download" href={csvHref}>
                ⬇ Download CSV
              </a>
            ) : null}
          </div>
          <MetricChart rows={response.data} types={response.meta.types} />
          <DataTable
            rows={response.data}
            aggregation={response.meta.aggregation}
            types={response.meta.types}
          />
        </>
      ) : !observationsQuery.isFetching && armedFilters === null ? (
        <div className="empty">Set your filters and press “Query”.</div>
      ) : null}

      {response && response.data.length === 0 ? (
        <div className="empty">
          No observations in this window — Antarctic stations only report during
          the campaign season (roughly November–March).
        </div>
      ) : null}

      <footer>
        <span>
          Data: AEMET OpenData · cached locally (SQLite) to protect the source API
        </span>
      </footer>
    </main>
  );
}
