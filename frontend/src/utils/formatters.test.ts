import { describe, expect, it } from "vitest";

import type { Row } from "../types/api";
import {
  detectDstTransition,
  extractOffset,
  formatDate,
  formatDateTime,
  formatMetric,
  formatMetricWithUnit,
  formatTime,
} from "./formatters";

describe("formatters", () => {
  describe("formatMetric & formatMetricWithUnit", () => {
    it("formats null and undefined as em-dash", () => {
      expect(formatMetric(null, "temperature")).toBe("—");
      expect(formatMetric(undefined, "pressure")).toBe("—");
      expect(formatMetric(Number.NaN, "speed")).toBe("—");
      expect(formatMetricWithUnit(null, "temperature")).toBe("—");
    });

    it("formats numbers with default 2 decimal places", () => {
      expect(formatMetric(-4.234, "temperature")).toBe("-4.23");
      expect(formatMetric(985.67, "pressure")).toBe("985.67");
      expect(formatMetric(12.0, "speed")).toBe("12.00");
    });

    it("respects custom decimal precision", () => {
      expect(formatMetric(-4.234, "temperature", 2)).toBe("-4.23");
      expect(formatMetricWithUnit(-4.234, "temperature", 2)).toBe("-4.23 °C");
      expect(formatMetricWithUnit(985.6, "pressure", 1)).toBe("985.6 hPa");
      expect(formatMetricWithUnit(8.55, "speed", 2)).toBe("8.55 m/s");
    });
  });

  describe("extractOffset", () => {
    it("extracts timezone offsets from ISO strings", () => {
      expect(extractOffset("2026-02-12T01:00:00+01:00")).toBe("+01:00");
      expect(extractOffset("2026-07-15T14:30:00+02:00")).toBe("+02:00");
      expect(extractOffset("2026-02-12T00:00:00Z")).toBe("Z");
    });
  });

  describe("formatDate and formatTime", () => {
    it("formats date into clean readable format", () => {
      const formatted = formatDate("2026-02-12T01:00:00+01:00");
      expect(formatted).toContain("12");
      expect(formatted).toContain("Feb");
      expect(formatted).toContain("2026");
    });

    it("formats time in 24h format by default", () => {
      const formatted = formatTime("2026-02-12T14:30:00+01:00", "24h");
      expect(formatted).toContain("14:30");
    });

    it("formats time in 12h format when configured", () => {
      const formatted = formatTime("2026-02-12T14:30:00+01:00", "12h");
      expect(formatted).toMatch(/0?2:30\s*(pm|PM)/i);
    });

    it("formats full datetime combined", () => {
      const formatted = formatDateTime("2026-02-12T14:30:00+01:00", "24h");
      expect(formatted).toContain("Feb");
      expect(formatted).toContain("14:30");
    });
  });

  describe("detectDstTransition", () => {
    it("detects no transition when offsets are uniform", () => {
      const rows: Row[] = [
        { station: null, datetime: "2026-02-10T01:00:00+01:00", count: 6, temperature: 1, pressure: 990, speed: 5 },
        { station: null, datetime: "2026-02-10T02:00:00+01:00", count: 6, temperature: 1, pressure: 990, speed: 5 },
      ];
      const result = detectDstTransition(rows);
      expect(result.hasTransition).toBe(false);
    });

    it("detects spring-forward shift (+01:00 -> +02:00)", () => {
      const rows: Row[] = [
        { station: null, datetime: "2024-03-31T01:50:00+01:00", count: 1, temperature: 1, pressure: 990, speed: 5 },
        { station: null, datetime: "2024-03-31T03:00:00+02:00", count: 1, temperature: 1, pressure: 990, speed: 5 },
      ];
      const result = detectDstTransition(rows);
      expect(result.hasTransition).toBe(true);
      expect(result.message).toContain("Spring-Forward");
      expect(result.message).toContain("CET (+01:00) to CEST (+02:00)");
    });

    it("detects fall-back shift (+02:00 -> +01:00)", () => {
      const rows: Row[] = [
        { station: null, datetime: "2024-10-27T02:50:00+02:00", count: 1, temperature: 1, pressure: 990, speed: 5 },
        { station: null, datetime: "2024-10-27T02:10:00+01:00", count: 1, temperature: 1, pressure: 990, speed: 5 },
      ];
      const result = detectDstTransition(rows);
      expect(result.hasTransition).toBe(true);
      expect(result.message).toContain("Fall-Back");
      expect(result.message).toContain("CEST (+02:00) to CET (+01:00)");
    });
  });
});
