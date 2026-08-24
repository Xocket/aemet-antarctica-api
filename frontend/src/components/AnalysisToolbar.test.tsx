import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SettingsProvider } from "../context/SettingsContext";
import type { QueryFilters } from "../types/api";
import { AnalysisToolbar } from "./AnalysisToolbar";

const INITIAL_FILTERS: QueryFilters = {
  station: "juan_carlos_i",
  start: "2026-02-10T00:00:00",
  end: "2026-02-12T00:00:00",
  tz: "UTC",
  aggregation: "hourly",
  types: ["temperature", "pressure", "speed"],
};

describe("AnalysisToolbar", () => {
  it("renders station pills, date range picker, channel toggles, and fetch button", () => {
    render(
      <SettingsProvider>
        <AnalysisToolbar
          filters={INITIAL_FILTERS}
          onChange={vi.fn()}
          onSubmit={vi.fn()}
          loading={false}
          onOpenMap={vi.fn()}
        />
      </SettingsProvider>,
    );

    expect(screen.getByTestId("analysis-toolbar")).toBeInTheDocument();
    expect(screen.getByText(/Base Antártica Española Juan Carlos I/i)).toBeInTheDocument();
    expect(screen.getByText(/Base Antártica Española Gabriel de Castilla/i)).toBeInTheDocument();
    expect(screen.getByTestId("modern-date-range-picker")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Fetch Data/i })).toBeInTheDocument();
  });

  it("calls onChange when a station pill is clicked", () => {
    const handleChange = vi.fn();
    render(
      <SettingsProvider>
        <AnalysisToolbar
          filters={INITIAL_FILTERS}
          onChange={handleChange}
          onSubmit={vi.fn()}
          loading={false}
          onOpenMap={vi.fn()}
        />
      </SettingsProvider>,
    );

    const gdcPill = screen.getByText(/Base Antártica Española Gabriel de Castilla/i);
    fireEvent.click(gdcPill);

    expect(handleChange).toHaveBeenCalledWith(
      expect.objectContaining({ station: "gabriel_de_castilla" }),
    );
  });

  it("calls onSubmit when Fetch Data button is clicked", () => {
    const handleSubmit = vi.fn();
    render(
      <SettingsProvider>
        <AnalysisToolbar
          filters={INITIAL_FILTERS}
          onChange={vi.fn()}
          onSubmit={handleSubmit}
          loading={false}
          onOpenMap={vi.fn()}
        />
      </SettingsProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Fetch Data/i }));
    expect(handleSubmit).toHaveBeenCalledTimes(1);
  });

  it("renders Wikipedia, ES, and Maps links for both stations", () => {
    render(
      <SettingsProvider>
        <AnalysisToolbar
          filters={INITIAL_FILTERS}
          onChange={vi.fn()}
          onSubmit={vi.fn()}
          loading={false}
        />
      </SettingsProvider>,
    );

    const wikiLinks = screen.getAllByRole("link", { name: /Wikipedia/i });
    expect(wikiLinks.length).toBeGreaterThanOrEqual(2);

    const esLinks = screen.getAllByRole("link", { name: /ES/i });
    expect(esLinks.length).toBeGreaterThanOrEqual(2);

    const mapsLinks = screen.getAllByRole("link", { name: /Maps/i });
    expect(mapsLinks.length).toBeGreaterThanOrEqual(2);
  });
});
