/**
 * Cached data section: per-station stored days/records (public, from the
 * stations catalogue) plus a guarded cache clear. Clearing requires the
 * admin token stored in Settings.
 */

import { useCallback, useEffect, useState } from "react";

import { ApiError, clearCache, fetchStations } from "../api/client";
import { useSettings } from "../context/SettingsContext";
import type { Station } from "../types/api";

interface CachePanelProps {
  active: boolean; // only fetch while the drawer is open
}

export function CachePanel({ active }: CachePanelProps) {
  const { adminToken } = useSettings();
  const [stations, setStations] = useState<Station[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStations(await fetchStations());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load cache stats.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    void refresh();
    const interval = window.setInterval(() => void refresh(), 30_000);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [active, refresh]);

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
        setStations(await fetchStations());
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Cache clear failed.");
      } finally {
        setClearing(false);
      }
    },
    [adminToken, confirming],
  );

  const withData = stations.filter((s) => (s.status?.cached_records ?? 0) > 0);
  const totalDays = withData.reduce((sum, s) => sum + (s.status?.cached_days ?? 0), 0);
  const totalRecords = withData.reduce((sum, s) => sum + (s.status?.cached_records ?? 0), 0);

  return (
    <section className="setting-group logs-section" aria-label="Cached data">
      <label className="setting-label">Cached Data</label>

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

      {withData.length === 0 && !loading ? (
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
              {withData.map((station) => (
                <tr key={station.slug}>
                  <td className="log-message">{station.slug}</td>
                  <td>{station.status?.cached_days ?? 0}</td>
                  <td>{(station.status?.cached_records ?? 0).toLocaleString("en-GB")}</td>
                  <td>{station.status?.cache_windows ?? 0}</td>
                  <td>
                    <button
                      type="button"
                      className="segment-btn cache-clear-btn"
                      onClick={() => void handleClear(station.slug)}
                      disabled={clearing || !adminToken}
                      title={
                        adminToken
                          ? "Clear the cached data of this station"
                          : "Add the admin token in Settings to clear the cache"
                      }
                    >
                      {confirming === station.slug ? "Confirm?" : "Clear"}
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
                    disabled={clearing || withData.length === 0 || !adminToken}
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
    </section>
  );
}