import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SettingsProvider } from "../context/SettingsContext";
import type { Row } from "../types/api";
import { DataTable } from "./DataTable";

const ROWS: Row[] = [
  {
    station: "Juan Carlos I",
    datetime: "2026-02-10T01:00:00+01:00",
    count: 6,
    temperature: -1.35,
    pressure: 980.4,
    speed: 8.5,
  },
  {
    station: "Juan Carlos I",
    datetime: "2026-02-10T02:00:00+01:00",
    count: 6,
    temperature: -1.1,
    pressure: 980.8,
    speed: 8.6,
  },
];

describe("DataTable", () => {
  it("renders split Date and Time columns with formatted metrics", () => {
    render(
      <SettingsProvider>
        <DataTable
          rows={ROWS}
          aggregation="hourly"
          types={["temperature", "pressure", "speed"]}
        />
      </SettingsProvider>,
    );

    expect(screen.getByText("Date")).toBeInTheDocument();
    expect(screen.getByText(/Time/)).toBeInTheDocument();
    expect(screen.getAllByText("10 Feb 2026").length).toBe(2);
    expect(screen.getByText("01:00")).toBeInTheDocument();
    expect(screen.getByText("02:00")).toBeInTheDocument();
    expect(screen.getByText("-1.35")).toBeInTheDocument();
    expect(screen.getByText("980.40")).toBeInTheDocument();
    expect(screen.getByText("8.50")).toBeInTheDocument();
  });

  it("renders station column for raw aggregation", () => {
    render(
      <SettingsProvider>
        <DataTable
          rows={ROWS}
          aggregation="none"
          types={["temperature"]}
        />
      </SettingsProvider>,
    );

    expect(screen.getByText("Station")).toBeInTheDocument();
    expect(screen.getAllByText("Juan Carlos I").length).toBe(2);
  });
});
