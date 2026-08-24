/**
 * Operations panel: live tail of the service's in-memory log ring buffer.
 * Supports minimum-level filtering and CSV download via the same endpoint.
 */

import { useCallback, useEffect, useState } from "react";

import { ApiError, fetchServiceLogs, serviceLogsPath, type LogRecord } from "../api/client";

const LEVELS = ["ALL", "DEBUG", "INFO", "WARNING", "ERROR"] as const;
type LevelFilter = (typeof LEVELS)[number];

const LEVEL_CLASS: Record<string, string> = {
  DEBUG: "log-level-debug",
  INFO: "log-level-info",
  WARNING: "log-level-warning",
  ERROR: "log-level-error",
  CRITICAL: "log-level-error",
};

interface LogsPanelProps {
  active: boolean; // only poll while the drawer is open
}

export function LogsPanel({ active }: LogsPanelProps) {
  const [records, setRecords] = useState<LogRecord[]>([]);
  const [levelFilter, setLevelFilter] = useState<LevelFilter>("INFO");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRecords(await fetchServiceLogs(levelFilter === "ALL" ? null : levelFilter, 200));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load service logs.");
    } finally {
      setLoading(false);
    }
  }, [levelFilter]);

  useEffect(() => {
    if (active) void refresh();
  }, [active, refresh]);

  return (
    <section className="setting-group logs-section" aria-label="Service logs">
      <label className="setting-label">Operations — Service Log Tail</label>

      <div className="logs-controls">
        <select
          className="setting-select logs-level-select"
          value={levelFilter}
          onChange={(event) => setLevelFilter(event.target.value as LevelFilter)}
          aria-label="Minimum log level"
        >
          {LEVELS.map((level) => (
            <option key={level} value={level}>
              {level}
            </option>
          ))}
        </select>
        <button type="button" className="segment-btn" onClick={() => void refresh()} disabled={loading}>
          {loading ? "Loading…" : "Refresh"}
        </button>
        <a
          className="segment-btn logs-download"
          href={serviceLogsPath(levelFilter === "ALL" ? null : levelFilter, 500, "csv")}
        >
          CSV
        </a>
      </div>

      {error ? <p className="setting-help logs-error">{error}</p> : null}

      {records.length === 0 && !loading ? (
        <p className="setting-help">No records at this level — the ring buffer keeps the last 2000.</p>
      ) : (
        <div className="logs-table-wrapper">
          <table className="logs-table font-tabular">
            <thead>
              <tr>
                <th>Time</th>
                <th>Lvl</th>
                <th>Message</th>
              </tr>
            </thead>
            <tbody>
              {[...records]
                .reverse()
                .slice(0, 100)
                .map((record, index) => (
                  <tr key={`${record.timestamp}-${index}`} title={`${record.logger}${record.request_id ? ` · ${record.request_id}` : ""}`}>
                    <td className="log-time">{record.timestamp.slice(11, 19)}</td>
                    <td>
                      <span className={`log-badge ${LEVEL_CLASS[record.level] ?? ""}`}>
                        {record.level.slice(0, 4)}
                      </span>
                    </td>
                    <td className="log-message">{record.message}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          {records.length > 100 ? (
            <p className="setting-help">Showing the latest 100 of {records.length} records.</p>
          ) : null}
        </div>
      )}
    </section>
  );
}
