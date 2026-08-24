/**
 * Official AEMET Top Application Header using detalle_logo_aemet.png and live UTC clock.
 */

import { useEffect, useState } from "react";

import { useSettings } from "../context/SettingsContext";
import { IconHelp, IconMoon, IconSettings, IconSun } from "./Icons";

interface HeaderProps {
  onOpenSettings: () => void;
  isSettingsOpen: boolean;
}

export function Header({ onOpenSettings, isSettingsOpen }: HeaderProps) {
  const { theme, toggleTheme } = useSettings();
  const [utcTimeStr, setUtcTimeStr] = useState<string>("");

  // Live real-time UTC Clock
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const day = now.getUTCDate();
      const month = now.toLocaleString("en-GB", { month: "short", timeZone: "UTC" });
      const year = now.getUTCFullYear();
      const hours = String(now.getUTCHours()).padStart(2, "0");
      const minutes = String(now.getUTCMinutes()).padStart(2, "0");
      const seconds = String(now.getUTCSeconds()).padStart(2, "0");
      setUtcTimeStr(`${hours}:${minutes}:${seconds} UTC · ${day} ${month} ${year}`);
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="aemet-navbar" role="banner">
      {/* Left: Official AEMET Logo Image & Subtitle */}
      <div className="navbar-brand-group">
        <img
          src="/detalle_logo_aemet.png"
          alt="AEMET - Agencia Estatal de Meteorología"
          className="aemet-brand-img"
          onError={(e) => {
            // Fallback if public path varies
            (e.target as HTMLImageElement).style.display = "none";
          }}
        />

        <div className="navbar-divider" />

        <div className="navbar-title-group">
          <h1 className="navbar-title-text">Antarctica Telemetry</h1>
          <p className="navbar-subtitle-text">Official telemetry from Spanish Antarctic Meteorological Stations</p>
        </div>
      </div>

      {/* Right: Live UTC Clock, Help & Settings */}
      <div className="navbar-actions-group">
        {/* UTC Time Badge */}
        <div className="utc-clock-badge font-tabular" title="Live Coordinated Universal Time">
          <span className="utc-time">{utcTimeStr}</span>
        </div>

        {/* Theme Toggle */}
        <button
          type="button"
          className="nav-icon-btn"
          onClick={toggleTheme}
          title={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
          aria-label={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
        >
          {theme === "dark" ? <IconSun size={17} /> : <IconMoon size={17} />}
        </button>

        {/* Help Button */}
        <button
          type="button"
          className="nav-icon-btn"
          onClick={() => alert("AEMET Antarctica Telemetry Dashboard\nContinuous observations from Juan Carlos I (89064) and Gabriel de Castilla (89070) automatic weather stations.\n\nUse the controls to choose station, dates, and metrics, then click 'Fetch Data'.")}
          title="Documentation & Help"
          aria-label="Documentation & Help"
        >
          <IconHelp size={17} />
        </button>

        {/* Settings Button */}
        <button
          type="button"
          className={`nav-icon-btn ${isSettingsOpen ? "active" : ""}`}
          onClick={onOpenSettings}
          title="Open Explorer Settings"
          aria-label="Open Explorer Settings"
          aria-expanded={isSettingsOpen}
        >
          <IconSettings size={17} />
        </button>
      </div>
    </header>
  );
}
