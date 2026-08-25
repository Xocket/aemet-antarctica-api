/**
 * Cached data section: per-station stored days/records plus a guarded
 * cache clear. Both require the admin token stored in Settings.
 */

import { useCallback, useEffect, useState } from "react";

import { ApiError, clearCache, fetchCacheStats, type CacheStats } from "../api/client";
import { useSettings } from "../context/SettingsContext";

interface CachePanelProps {
  active: boolean; // only fetch while the drawer is open
}

export function CachePanel({ active }: CachePanelProps) {
  const { adminToken } = useSettings();
  const [stats, setStats] = useState<CacheStats[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);

  const refresh = useCallback(async () => {
    if (!adminToken) return;
    setLoading(true);
    setError(null);
    try {
      setStats(await fetchCacheStats(adminToken));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load cache stats.");
    } finally {
      setLoading(false);
    }
  }, [adminToken]);

  useEffect(() => {
    if (!active || !adminToken) return;
    void refresh();
    const interval = window.setInterval(() => void refresh(), 30_000);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [active, adminToken, refresh]);

  const handleClear = useCallback(
    async (station: string | null) => {
      if (!adminToken || confirming !== station) {
        setConfirming(station);
        return;
      }
      setClearing(true);
      setError(null);
      try {
        await clearCache(adminToken, station ?? undefined);
        setConfirming(null);
        setStats(await fetchCacheStats(adminToken));
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Cache clear failed.");
      } finally {
        setClearing(false);
      }
    },
    [adminToken, confirming],
  );

  const totalDays = stats.reduce((sum, entry) => sum + entry.days, 0);
  const totalRecords = stats.reduce((sum, entry) => sum + entry.records, 0);

  return (
    <section className="setting-group logs-section" aria-label="Cached data">
      <label className="setting-label">Cached Data</label>

      {!adminToken ? (
        <p className="setting-help logs-error">
          Cache info is protected. Add the admin token in Settings above to see it.
        </p>
      ) : (
        <>
          <div className="logs-controls">
            <button
              type="button"
              className="segment-btn"
              onClick={() => void refresh()}
              disabled={loading}
            >
              {loading ? "Loading..." : "Refresh"}
            </button>
            <span className="setting-help cache-summary font-tabular">
              {totalDays} days, {totalRecords.toLocaleString("en-GB")} records
            </span>
          </div>

          {error ? <p className="setting-help logs-error">{error}</p> : null}

          {stats.length === 0 && !loading ? (
            <p className="setting-help">No cached data yet. Fetch a window to start caching.</p>
          ) : (
            <div className="logs-table-wrapper">
              <table className="logs-table font-tabular">
                <thead>
                  <tr>
                    <th>Station</th>
                    <th>Days</th>
                    <th>Records</th>
                    <th>Windows</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {stats.map((entry) => (
                    <tr key={entry.station_id}>
                      <td className="log-message">{entry.slug ?? entry.station_id}</td>
                      <td>{entry.days}</td>
                      <td>{entry.records.toLocaleString("en-GB")}</td>
                      <td>{entry.windows}</td>
                      <td>
                        <button
                          type="button"
                          className="segment-btn cache-clear-btn"
                          onClick={() => void handleClear(entry.slug ?? entry.station_id)}
                          disabled={clearing}
                        >
                          {confirming === (entry.slug ?? entry.station_id) ? "Confirm?" : "Clear"}
                        </button>
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={4} className="log-message">
                      All stations
                    </td>
                    <td>
                      <button
                        type="button"
                        className="segment-btn cache-clear-btn"
                        onClick={() => void handleClear(null)}
                        disabled={clearing || stats.length === 0}
                      >
                        {confirming === null ? "Clear all" : "Confirm?"}
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
              <p className="setting-help">
                Clearing removes the stored measurements and their sync bookkeeping. On the
                public instance this also removes the seeded sample day.
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}