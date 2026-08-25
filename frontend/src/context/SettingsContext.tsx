/** Application Settings & Theme Context Provider. */

import React, { createContext, useContext, useEffect, useState } from "react";

import {
  type AppSettings,
  type ChartViewMode,
  DEFAULT_SETTINGS,
  type DecimalPrecision,
  type DecimalSeparator,
  type Theme,
  type TimeFormat,
} from "../types/settings";

const STORAGE_KEY = "aemet_explorer_settings_v1";

interface SettingsContextType {
  settings: AppSettings;
  theme: Theme;
  timeFormat: TimeFormat;
  decimalPrecision: DecimalPrecision;
  decimalSeparator: DecimalSeparator;
  chartViewMode: ChartViewMode;
  adminToken: string;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  setTimeFormat: (format: TimeFormat) => void;
  setDecimalPrecision: (precision: DecimalPrecision) => void;
  setDecimalSeparator: (separator: DecimalSeparator) => void;
  setChartViewMode: (mode: ChartViewMode) => void;
  setAdminToken: (token: string) => void;
  updateSettings: (updates: Partial<AppSettings>) => void;
}

const SettingsContext = createContext<SettingsContextType | null>(null);

function loadSettings(): AppSettings {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<AppSettings>;
      return { ...DEFAULT_SETTINGS, ...parsed };
    }
  } catch {
    /* ignore localStorage errors */
  }
  return DEFAULT_SETTINGS;
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      /* ignore storage errors */
    }
    // Apply theme to document element
    document.documentElement.setAttribute("data-theme", settings.theme);
    if (settings.theme === "dark") {
      document.documentElement.classList.add("dark");
      document.documentElement.classList.remove("light");
    } else {
      document.documentElement.classList.add("light");
      document.documentElement.classList.remove("dark");
    }
  }, [settings]);

  const updateSettings = (updates: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...updates }));
  };

  const toggleTheme = () => {
    setSettings((prev) => ({
      ...prev,
      theme: prev.theme === "dark" ? "light" : "dark",
    }));
  };

  const setTheme = (theme: Theme) => updateSettings({ theme });
  const setTimeFormat = (timeFormat: TimeFormat) => updateSettings({ timeFormat });
  const setDecimalPrecision = (decimalPrecision: DecimalPrecision) =>
    updateSettings({ decimalPrecision });
  const setDecimalSeparator = (decimalSeparator: DecimalSeparator) =>
    updateSettings({ decimalSeparator });
  const setChartViewMode = (chartViewMode: ChartViewMode) =>
    updateSettings({ chartViewMode });
  const setAdminToken = (adminToken: string) => updateSettings({ adminToken });

  return (
    <SettingsContext.Provider
      value={{
        settings,
        theme: settings.theme,
        timeFormat: settings.timeFormat,
        decimalPrecision: settings.decimalPrecision,
        decimalSeparator: settings.decimalSeparator,
        chartViewMode: settings.chartViewMode,
        adminToken: settings.adminToken,
        toggleTheme,
        setTheme,
        setTimeFormat,
        setDecimalPrecision,
        setDecimalSeparator,
        setChartViewMode,
        setAdminToken,
        updateSettings,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error("useSettings must be used within a SettingsProvider");
  }
  return context;
}
