import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { Row } from "../types/api";
import { DataTable } from "./DataTable";

const ROWS: Row[] = [
  {
    station: "JCI",
    datetime: "2026-02-10T01:00:00+01:00",
    count: 6,
    temperature: -1.35,
    pressure: 980.4,
    speed: 8.5,
  },
  {
    station: "JCI",
    datetime: "2026-02-10T02:00:00+01:00",
    count: 6,
    temperature: -1.1,
    pressure: 980.8,
    speed: 8.6,
  },
];

describe("DataTable", () => {
  it("renders rows and formatted metrics", () => {
    render(
      <DataTable
        rows={ROWS}
        aggregation="hourly"
        types={["temperature", "pressure", "speed"]}
      />,
    );

    expect(screen.getByText("2026-02-10T01:00:00+01:00")).toBeInTheDocument();
    expect(screen.getByText("2026-02-10T02:00:00+01:00")).toBeInTheDocument();
    expect(screen.getByText("-1.35")).toBeInTheDocument();
    expect(screen.getByText("980.40")).toBeInTheDocument();
    expect(screen.getByText("8.50")).toBeInTheDocument();
  });

  it("renders station column for raw aggregation", () => {
    render(
      <DataTable
        rows={ROWS}
        aggregation="none"
        types={["temperature"]}
      />,
    );

    expect(screen.getByText("Station")).toBeInTheDocument();
    expect(screen.getAllByText("JCI").length).toBe(2);
  });
});
