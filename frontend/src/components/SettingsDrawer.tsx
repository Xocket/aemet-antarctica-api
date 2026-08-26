/** Slide-over right Settings Drawer. */

import { useEffect } from "react";

import { useSettings } from "../context/SettingsContext";
import type { Aggregation } from "../types/api";
import { DEFAULT_SETTINGS, type DecimalPrecision, type Theme, type TimeFormat } from "../types/settings";
import { CachePanel } from "./CachePanel";
import { LogsPanel } from "./LogsPanel";
import { IconMoon, IconSun, IconX } from "./Icons";

interface SettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SettingsDrawer({ isOpen, onClose }: SettingsDrawerProps) {
  const {
    settings,
    theme,
    timeFormat,
    decimalPrecision,
    setTheme,
    setTimeFormat,
    setDecimalPrecision,
    updateSettings,
    adminToken,
    setAdminToken,
  } = useSettings();

  // Close on Escape key press
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="drawer-overlay" onClick={onClose} role="presentation">
      <aside
        className="drawer-panel"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Explorer Settings"
      >
        <div className="drawer-header">
          <div>
            <h2 className="drawer-title">Explorer Settings</h2>
            <p className="drawer-subtitle">Settings apply instantly and are saved locally</p>
          </div>
          <button
            type="button"
            className="icon-button close-button"
            onClick={onClose}
            aria-label="Close Settings"
          >
            <IconX size={18} />
          </button>
        </div>

        <div className="drawer-content">
          {/* Theme Section */}
          <section className="setting-group">
            <label className="setting-label">Interface Theme</label>
            <div className="segmented-control">
              <button
                type="button"
                className={`segment-btn ${theme === "dark" ? "active" : ""}`}
                onClick={() => setTheme("dark" as Theme)}
              >
                <IconMoon size={15} />
                <span>Dark Mode</span>
              </button>
              <button
                type="button"
                className={`segment-btn ${theme === "light" ? "active" : ""}`}
                onClick={() => setTheme("light" as Theme)}
              >
                <IconSun size={15} />
                <span>Light Mode</span>
              </button>
            </div>
          </section>

          {/* Time Format */}
          <section className="setting-group">
            <label className="setting-label">Time Display Format</label>
            <div className="segmented-control">
              <button
                type="button"
                className={`segment-btn ${timeFormat === "24h" ? "active" : ""}`}
                onClick={() => setTimeFormat("24h" as TimeFormat)}
              >
                <span>24-Hour (14:00)</span>
              </button>
              <button
                type="button"
                className={`segment-btn ${timeFormat === "12h" ? "active" : ""}`}
                onClick={() => setTimeFormat("12h" as TimeFormat)}
              >
                <span>12-Hour (02:00 PM)</span>
              </button>
            </div>
            <p className="setting-help">
              Controls time columns in the data table and chart tooltips.
            </p>
          </section>

          {/* Numeric Decimal Precision */}
          <section className="setting-group">
            <label className="setting-label">Numeric Decimal Precision</label>
            <div className="segmented-control">
              <button
                type="button"
                className={`segment-btn ${decimalPrecision === 1 ? "active" : ""}`}
                onClick={() => setDecimalPrecision(1 as DecimalPrecision)}
              >
                <span>1 Decimal (e.g. -4.2)</span>
              </button>
              <button
                type="button"
                className={`segment-btn ${decimalPrecision === 2 ? "active" : ""}`}
                onClick={() => setDecimalPrecision(2 as DecimalPrecision)}
              >
                <span>2 Decimals (e.g. -4.25)</span>
              </button>
            </div>
            <p className="setting-help">
              Calibrates displayed precision for temperature, pressure, and wind speed.
            </p>
          </section>

          {/* Decimal Separator (Dot vs Comma) */}
          <section className="setting-group">
            <label className="setting-label">Decimal Separator Format</label>
            <div className="segmented-control">
              <button
                type="button"
                className={`segment-btn ${settings.decimalSeparator === "dot" ? "active" : ""}`}
                onClick={() => updateSettings({ decimalSeparator: "dot" })}
              >
                <span>Dot . (US/UK style)</span>
              </button>
              <button
                type="button"
                className={`segment-btn ${settings.decimalSeparator === "comma" ? "active" : ""}`}
                onClick={() => updateSettings({ decimalSeparator: "comma" })}
              >
                <span>Comma , (EU style)</span>
              </button>
            </div>
            <p className="setting-help">
              Format numbers across tables, tooltips, and badges as 12.34 or 12,34.
            </p>
          </section>

          {/* Default Station Preference */}
          <section className="setting-group">
            <label className="setting-label" htmlFor="default-station-select">
              Default Station
            </label>
            <select
              id="default-station-select"
              className="setting-select"
              value={settings.defaultStation}
              onChange={(e) => updateSettings({ defaultStation: e.target.value })}
            >
              <option value="juan_carlos_i">Meteo Station Juan Carlos I (89064)</option>
              <option value="gabriel_de_castilla">Meteo Station Gabriel de Castilla (89070)</option>
            </select>
          </section>

          {/* Default Aggregation Preference */}
          <section className="setting-group">
            <label className="setting-label" htmlFor="default-agg-select">
              Default Aggregation
            </label>
            <select
              id="default-agg-select"
              className="setting-select"
              value={settings.defaultAggregation}
              onChange={(e) =>
                updateSettings({ defaultAggregation: e.target.value as Aggregation })
              }
            >
              <option value="none">None (Raw 10-Minute)</option>
              <option value="hourly">Hourly Mean</option>
              <option value="daily">Daily Mean</option>
              <option value="monthly">Monthly Mean</option>
            </select>
          </section>

          {/* Admin token for the protected operations endpoints */}
          <section className="setting-group">
            <label className="setting-label" htmlFor="admin-token-input">
              Admin Token
            </label>
            <input
              id="admin-token-input"
              type="password"
              className="setting-input"
              placeholder="Bearer token for /admin endpoints"
              value={adminToken}
              onChange={(e) => setAdminToken(e.target.value)}
              autoComplete="off"
            />
            <p className="setting-help">
              The ADMIN_SYNC_TOKEN of the backend (see .env). Needed to view the log
              tail, cache stats and to clear the cache. Stored only in this browser.
            </p>
          </section>

          {/* Cached data overview and clear */}
          <CachePanel active={isOpen} />

          {/* Operations: service log tail (R4) */}
          <LogsPanel active={isOpen} />

          {/* Stations and FAQ */}
          <section className="setting-group drawer-docs-section">
            <label className="setting-label">Stations</label>
            <div className="drawer-docs-card">
              <ul className="docs-list">
                <li>
                  <strong>BAE Juan Carlos I (89064):</strong> Livingston Island, elevation
                  12 m
                </li>
                <li>
                  <strong>BAE Gabriel de Castilla (89070):</strong> Deception Island,
                  elevation 15 m
                </li>
              </ul>
            </div>
          </section>

          <section className="setting-group drawer-docs-section">
            <label className="setting-label">FAQ</label>
            <div className="drawer-docs-card">
              <details className="faq-item">
                <summary>Why is the average different between raw, hourly and daily?</summary>
                <p>
                  With complete data, hourly and raw match exactly. Daily and monthly
                  buckets align to the station timezone (UTC), while the window you
                  select is interpreted in the timezone dropdown, so the daily value
                  can cover a slightly different set of samples than the raw rows of
                  the same day. Missing samples add a small difference too: hourly
                  buckets weigh each hour equally, daily averages weigh each sample.
                </p>
              </details>
              <details className="faq-item">
                <summary>Why are some years empty?</summary>
                <p>
                  The stations run only in the austral summer, about November to March.
                  Some years have data all year, most do not. An empty winter window is
                  normal.
                </p>
              </details>
              <details className="faq-item">
                <summary>What does the timezone selector do?</summary>
                <p>
                  It sets the timezone of the times you type in the window fields. The
                  results always come in Europe/Madrid time with the summer or winter
                  offset.
                </p>
              </details>
              <details className="faq-item">
                <summary>What is the admin token for?</summary>
                <p>
                  On the public instance, the log tail and the cache clear are protected
                  by the ADMIN_SYNC_TOKEN from the backend .env. Locally the admin
                  endpoints are open, so no token is needed. Cache stats are public
                  everywhere.
                </p>
              </details>
              <details className="faq-item">
                <summary>Where does the data come from?</summary>
                <p>
                  AEMET OpenData, the Spanish state weather agency, for the two Spanish
                  Antarctic stations.
                </p>
              </details>
            </div>
          </section>
        </div>

        <div className="drawer-footer">
          <button
            type="button"
            className="secondary-btn"
            onClick={() => updateSettings(DEFAULT_SETTINGS)}
          >
            Reset to Defaults
          </button>
          <button type="button" className="primary-btn" onClick={onClose}>
            Done
          </button>
        </div>
      </aside>
    </div>
  );
}
