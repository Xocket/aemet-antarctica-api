/** Application Header with scientific station branding and quick actions. */

import { useSettings } from "../context/SettingsContext";
import { IconMoon, IconSettings, IconSun } from "./Icons";

interface HeaderProps {
  onOpenSettings: () => void;
  isSettingsOpen: boolean;
}

export function Header({ onOpenSettings, isSettingsOpen }: HeaderProps) {
  const { theme, toggleTheme } = useSettings();

  return (
    <header className="app-header">
      <div className="header-brand">
        <div className="brand-badge">
          <span className="badge-dot" />
          <span>POLAR OBSERVATION NETWORK</span>
        </div>
        <h1 className="header-title">AEMET Antarctica Explorer</h1>
        <p className="header-subtitle">
          Continuous 10-minute meteorological series from <em>Juan Carlos I</em> (89064) &amp;{" "}
          <em>Gabriel de Castilla</em> (89070) stations · Wind Farm Feasibility Study
        </p>
      </div>

      <div className="header-actions">
        <button
          type="button"
          className="icon-button"
          onClick={toggleTheme}
          title={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
          aria-label={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
        >
          {theme === "dark" ? <IconSun size={18} /> : <IconMoon size={18} />}
        </button>

        <button
          type="button"
          className={`icon-button ${isSettingsOpen ? "active" : ""}`}
          onClick={onOpenSettings}
          title="Open Explorer Settings"
          aria-label="Open Explorer Settings"
          aria-expanded={isSettingsOpen}
        >
          <IconSettings size={18} />
        </button>
      </div>
    </header>
  );
}
