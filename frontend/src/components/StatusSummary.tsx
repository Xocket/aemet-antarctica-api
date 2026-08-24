/** Structured Results Summary, Metadata Status, and Polar Winter Intelligence. */

import { useMemo, useState } from "react";

import type { Meta, Row } from "../types/api";
import { STATION_DETAILS } from "../types/stations";
import { detectDstTransition, formatDate } from "../utils/formatters";
import { IconAlertTriangle, IconChevronDown, IconInfo } from "./Icons";

interface StatusSummaryProps {
  meta: Meta;
  rows: Row[];
  queryDurationMs?: number | null;
  onOpenStationModal: (slug: string) => void;
}

export function StatusSummary({
  meta,
  rows,
  queryDurationMs,
  onOpenStationModal,
}: StatusSummaryProps) {
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);

  const dstInfo = useMemo(() => detectDstTransition(rows), [rows]);

  const startDateFormatted = formatDate(meta.start_utc);
  const endDateFormatted = formatDate(meta.end_utc);

  // Check if queried window spans polar winter (April to October)
  const isWinterOverlap = useMemo(() => {
    const start = new Date(meta.start_utc);
    const end = new Date(meta.end_utc);
    const diffMonths = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());

    if (diffMonths >= 3) {
      // Any multi-month range spanning across winter
      return true;
    }
    const startMonth = start.getUTCMonth() + 1; // 1-12
    return startMonth >= 4 && startMonth <= 10;
  }, [meta.start_utc, meta.end_utc]);

  const stationDetail = STATION_DETAILS[meta.station];

  return (
    <div className="status-summary-card" data-testid="status-summary">
      {/* Top Stat Chips */}
      <div className="stat-chips-row">
        <div className="stat-chip" data-testid="chip-count">
          <span className="stat-chip-label">DATASET SIZE</span>
          <span className="stat-chip-value">
            <strong>{meta.count}</strong> {meta.aggregation === "none" ? "records" : "buckets"}
          </span>
        </div>

        <div className="stat-chip" data-testid="chip-aggregation">
          <span className="stat-chip-label">AGGREGATION</span>
          <span className="stat-chip-value">{meta.aggregation.toUpperCase()}</span>
        </div>

        <div className="stat-chip" data-testid="chip-range">
          <span className="stat-chip-label">TIME WINDOW</span>
          <span className="stat-chip-value">
            {startDateFormatted} — {endDateFormatted}
          </span>
        </div>

        <div className="stat-chip" data-testid="chip-timezone">
          <span className="stat-chip-label">OUTPUT TIMEZONE</span>
          <span className="stat-chip-value">
            {meta.output_timezone}{" "}
            <span className="tz-offset-tag">
              {rows.length > 0 && rows[0].datetime.includes("+02:00") ? "CEST (+02:00)" : "CET (+01:00)"}
            </span>
          </span>
        </div>

        {queryDurationMs !== undefined && queryDurationMs !== null ? (
          <div className="stat-chip stat-chip-speed" data-testid="chip-duration">
            <span className="stat-chip-label">QUERY TIME</span>
            <span className="stat-chip-value font-tabular">
              ⏱ {queryDurationMs < 1000 ? `${queryDurationMs} ms` : `${(queryDurationMs / 1000).toFixed(2)} s`}
            </span>
          </div>
        ) : null}
      </div>

      {/* Polar Winter Notice Banner (when window includes winter months) */}
      {isWinterOverlap ? (
        <div className="polar-winter-banner" role="status">
          <span className="polar-winter-icon">❄️</span>
          <div className="polar-winter-text">
            <strong>Austral Polar Winter Operational Notice:</strong> Spanish Antarctic stations (*Juan Carlos I* &amp; *Gabriel de Castilla*) operate exclusively during the Austral Summer (Nov–Mar). During the polar winter (Apr–Oct), bases are uncrewed and winterized. Gaps in data during polar winter reflect this natural operational schedule.{" "}
            <button
              type="button"
              className="inline-modal-link"
              onClick={() => onOpenStationModal(meta.station)}
            >
              View Official Operating Schedule &amp; Sources ↗
            </button>
          </div>
        </div>
      ) : null}

      {/* DST Transition Notice Banner */}
      {dstInfo.hasTransition ? (
        <div className="dst-notice-banner" role="status">
          <IconInfo size={16} className="dst-notice-icon" />
          <div className="dst-notice-text">
            <strong>Daylight Saving Transition in Range:</strong> {dstInfo.message} Per-row offsets
            are declared explicitly in the table.
          </div>
        </div>
      ) : null}

      {/* Malformed Records Warning */}
      {meta.malformed_source_records > 0 ? (
        <div className="malformed-warning-banner" role="alert">
          <IconAlertTriangle size={16} className="warning-icon" />
          <span>
            <strong>{meta.malformed_source_records}</strong> incomplete or unparseable source records
            were safely skipped upstream.
          </span>
        </div>
      ) : null}

      {/* Demoted System & Cache Traceability Disclosure */}
      <div className="system-details-disclosure">
        <button
          type="button"
          className="disclosure-toggle"
          onClick={() => setIsDetailsOpen((prev) => !prev)}
          aria-expanded={isDetailsOpen}
        >
          <span className="disclosure-title">
            <span
              className={`cache-badge ${meta.cache?.hit ? "hit" : "miss"}`}
              data-testid="cache-state"
            >
              CACHE {meta.cache?.hit ? "HIT" : "MISS"}
            </span>
            <span>Traceability &amp; Upstream Origin ({meta.station_label})</span>
          </span>
          <IconChevronDown
            size={14}
            className={`disclosure-chevron ${isDetailsOpen ? "rotated" : ""}`}
          />
        </button>

        {isDetailsOpen ? (
          <div className="disclosure-content">
            <div className="details-grid">
              <div className="detail-item">
                <span className="detail-key">Station AEMET ID:</span>
                <span className="detail-val">{meta.station_aemet_id} ({meta.station_label})</span>
              </div>
              <div className="detail-item">
                <span className="detail-key">Cache Status:</span>
                <span className="detail-val">
                  {meta.cache?.hit
                    ? "Served from SQLite WAL persistent cache"
                    : "Synchronized live from AEMET OpenData API"}
                </span>
              </div>
              {meta.cache?.fetched_at_utc ? (
                <div className="detail-item">
                  <span className="detail-key">Source Fetch Timestamp:</span>
                  <span className="detail-val">{meta.cache.fetched_at_utc}</span>
                </div>
              ) : null}
              {stationDetail ? (
                <div className="detail-item">
                  <span className="detail-key">Geographic Coordinates:</span>
                  <span className="detail-val">{stationDetail.coordinates.lat}, {stationDetail.coordinates.lon} ({stationDetail.elevation})</span>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
