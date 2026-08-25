/**
 * Global Scientific Application Header.
 * Features official AEMET logo branding, Antarctica contour, theme-aware styling,
 * real-time timezone synchronized clock, and settings drawer trigger.
 */

import { useEffect, useState } from "react";

import { useSettings } from "../context/SettingsContext";
import { IconMoon, IconSettings, IconSun } from "./Icons";

interface HeaderProps {
  onOpenSettings: () => void;
  isSettingsOpen: boolean;
  timezone?: string;
}

export function Header({ onOpenSettings, isSettingsOpen, timezone = "UTC" }: HeaderProps) {
  const { theme, toggleTheme } = useSettings();
  const [clockTimeStr, setClockTimeStr] = useState<string>("");

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const tz = timezone || "UTC";
      try {
        const timePart = now.toLocaleTimeString("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
          timeZone: tz,
        });
        const datePart = now.toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: tz,
        });
        const tzAbbr = tz === "UTC" ? "UTC" : tz.split("/").pop()?.replace(/_/g, " ") || tz;
        setClockTimeStr(`${timePart} · ${datePart} (${tzAbbr})`);
      } catch {
        setClockTimeStr(now.toISOString().replace("T", " ").slice(0, 19) + " UTC");
      }
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [timezone]);

  return (
    <header className="global-app-header" role="banner">
      {/* Brand & Identity */}
      <div className="header-identity-group">
        <a href="/" className="header-brand-link" title="AEMET Antarctica Meteorological Portal">
          <img
            src="/detalle_logo_aemet.png"
            alt="AEMET - Agencia Estatal de Meteorología"
            className="header-aemet-logo"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
        </a>

        <div className="header-brand-divider" />

        <div className="header-brand-center">
          <img
            src="/antartica_contour.svg"
            alt="Antarctica Continent Contour"
            className="header-antarctica-img"
          />
          <h1 className="product-title">Meteorological Telemetry</h1>
          <a
            href="https://opendata.aemet.es/"
            target="_blank"
            rel="noopener noreferrer"
            className="product-edition-badge-link"
            title="Visit AEMET OpenData Portal"
          >
            AEMET OpenData
          </a>
        </div>
      </div>

      {/* Global Utilities */}
      <div className="header-utilities-group">
        {/* Real-time Clock synchronized with selected Timezone */}
        <div className="header-utc-clock font-tabular" title={`Current time in ${timezone}`}>
          <span className="clock-text">{clockTimeStr}</span>
        </div>

        {/* Theme Switcher */}
        <button
          type="button"
          className="header-util-btn"
          onClick={toggleTheme}
          title={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
          aria-label={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
        >
          {theme === "dark" ? <IconSun size={16} /> : <IconMoon size={16} />}
        </button>

        {/* Settings Drawer Trigger */}
        <button
          type="button"
          className={`header-util-btn ${isSettingsOpen ? "active" : ""}`}
          onClick={onOpenSettings}
          title="Open Explorer Settings & Documentation"
          aria-label="Open Explorer Settings & Documentation"
          aria-expanded={isSettingsOpen}
        >
          <IconSettings size={16} />
        </button>
      </div>
    </header>
  );
}
