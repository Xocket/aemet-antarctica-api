import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { QueryFilters } from "../types/api";
import { FilterBar } from "./FilterBar";

const STATIONS = [
  { slug: "juan_carlos_i", label: "Meteo Station Juan Carlos I (89064)" },
  { slug: "gabriel_de_castilla", label: "Meteo Station Gabriel de Castilla (89070)" },
];

const INITIAL_FILTERS: QueryFilters = {
  station: "juan_carlos_i",
  start: "2026-02-10T00:00:00",
  end: "2026-02-12T00:00:00",
  tz: "UTC",
  aggregation: "hourly",
  types: ["temperature", "pressure", "speed"],
};

describe("FilterBar", () => {
  it("renders station options, timeline picker, and submit button", () => {
    render(
      <FilterBar
        filters={INITIAL_FILTERS}
        stations={STATIONS}
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        onOpenStationModal={vi.fn()}
        loading={false}
        isOfflineOnly={false}
        onToggleOfflineOnly={vi.fn()}
      />,
    );

    expect(screen.getByTestId("polar-map")).toBeInTheDocument();
    expect(screen.getByTestId("timeline-picker")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Run Timeseries Query/i })).toBeInTheDocument();
  });

  it("calls onChange when station is selected from the map", () => {
    const handleChange = vi.fn();
    render(
      <FilterBar
        filters={INITIAL_FILTERS}
        stations={STATIONS}
        onChange={handleChange}
        onSubmit={vi.fn()}
        onOpenStationModal={vi.fn()}
        loading={false}
        isOfflineOnly={false}
        onToggleOfflineOnly={vi.fn()}
      />,
    );

    const gdcPill = screen.getByText("Gabriel de Castilla");
    fireEvent.click(gdcPill);

    expect(handleChange).toHaveBeenCalledWith(
      expect.objectContaining({ station: "gabriel_de_castilla" }),
    );
  });

  it("calls onSubmit when the form is submitted", () => {
    const handleSubmit = vi.fn();
    render(
      <FilterBar
        filters={INITIAL_FILTERS}
        stations={STATIONS}
        onChange={vi.fn()}
        onSubmit={handleSubmit}
        onOpenStationModal={vi.fn()}
        loading={false}
        isOfflineOnly={false}
        onToggleOfflineOnly={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Run Timeseries Query/i }));
    expect(handleSubmit).toHaveBeenCalledTimes(1);
  });
});
