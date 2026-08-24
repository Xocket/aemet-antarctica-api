/** Unit tests for the API client path building. */

import { describe, expect, it } from "vitest";

import { observationsPath } from "../api/client";
import type { QueryFilters } from "../types/api";

const base: QueryFilters = {
  station: "juan_carlos_i",
  start: "2026-02-10T00:00:00",
  end: "2026-02-11T00:00:00",
  tz: "UTC",
  aggregation: "hourly",
  types: ["temperature", "pressure", "speed"],
};

describe("observationsPath", () => {
  it("builds the canonical query", () => {
    const path = observationsPath(base, "json");
    expect(path).toBe(
      "/api/v1/observations?station=juan_carlos_i" +
        "&start=2026-02-10T00%3A00%3A00&end=2026-02-11T00%3A00%3A00" +
        "&aggregation=hourly&tz=UTC&limit=100000",
    );
  });

  it("appends selected types only when fewer than all three", () => {
    const path = observationsPath(
      { ...base, types: ["speed"] },
      "json",
    );
    expect(path).toContain("types=speed");
  });

  it("omits empty tz and switches format to csv", () => {
    const path = observationsPath({ ...base, tz: "" }, "csv");
    expect(path).not.toContain("tz=");
    expect(path).toContain("format=csv");
  });
});
