/**
 * Global Scientific Application Header.
 * Features official AEMET logo branding, product identity, live UTC clock, and utilities.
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
    <header className="global-app-header" role="banner">
      {/* Brand & Identity */}
      <div className="header-identity-group">
        <a href="/" className="header-brand-link" title="AEMET Antarctica Telemetry Portal">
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

        <div className="header-product-info">
          <div className="product-title-row">
            <h1 className="product-title">Antarctica Telemetry</h1>
            <span className="product-edition-badge">AEMET OpenData</span>
          </div>
          <p className="product-subtitle">
            Continuous meteorological observation network · Livingston &amp; Deception Islands
          </p>
        </div>
      </div>

      {/* Global Utilities */}
      <div className="header-utilities-group">
        {/* Live UTC Clock */}
        <div className="header-utc-clock font-tabular" title="Live Coordinated Universal Time (UTC)">
          <span className="clock-pulse-dot" />
          <span className="clock-text">LIVE {utcTimeStr}</span>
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

        {/* Technical Documentation Help */}
        <button
          type="button"
          className="header-util-btn"
          onClick={() =>
            alert(
              "AEMET Antarctica Telemetry Portal\n\nOfficial meteorological dataset from Spanish Antarctic Stations:\n• Juan Carlos I (WMO 89064, Livingston Island)\n• Gabriel de Castilla (WMO 89070, Deception Island)\n\nWorkflow:\n1. Choose station and query period in the Analysis Toolbar.\n2. Select desired telemetry channels (Temperature, Pressure, Wind).\n3. Click 'Fetch Data' to stream and visualize synchronized observations.",
            )
          }
          title="Product Guide & Technical Metadata"
          aria-label="Product Guide & Technical Metadata"
        >
          <IconHelp size={16} />
        </button>

        {/* Settings Drawer Trigger */}
        <button
          type="button"
          className={`header-util-btn ${isSettingsOpen ? "active" : ""}`}
          onClick={onOpenSettings}
          title="Open Explorer Settings"
          aria-label="Open Explorer Settings"
          aria-expanded={isSettingsOpen}
        >
          <IconSettings size={16} />
        </button>
      </div>
    </header>
  );
}
