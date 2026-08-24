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
  it("renders station options, date controls, and submit button", () => {
    render(
      <FilterBar
        filters={INITIAL_FILTERS}
        stations={STATIONS}
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        loading={false}
      />,
    );

    expect(
      screen.getByRole("option", { name: "Meteo Station Juan Carlos I (89064)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Meteo Station Gabriel de Castilla (89070)" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Run Query/i })).toBeInTheDocument();
  });

  it("calls onChange when station changes", () => {
    const handleChange = vi.fn();
    render(
      <FilterBar
        filters={INITIAL_FILTERS}
        stations={STATIONS}
        onChange={handleChange}
        onSubmit={vi.fn()}
        loading={false}
      />,
    );

    const stationSelect = screen.getByLabelText(/Meteorological Station/i);
    fireEvent.change(stationSelect, { target: { value: "gabriel_de_castilla" } });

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
        loading={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Run Query/i }));
    expect(handleSubmit).toHaveBeenCalledTimes(1);
  });
});
