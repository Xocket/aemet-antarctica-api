import { fireEvent, render, screen } from "@testing-library/react";
import * as d3 from "d3-geo";
import { describe, expect, it, vi } from "vitest";

import southShetlandData from "../data/south-shetland-islands.json";
import { POLAR_STATIONS } from "../types/stations";
import { PolarMap } from "./PolarMap";

describe("PolarMap & Coordinate Verification", () => {
  it("verifies authoritative station geographic coordinates and elevations", () => {
    const jci = POLAR_STATIONS.juan_carlos_i;
    const gdc = POLAR_STATIONS.gabriel_de_castilla;

    // Juan Carlos I: -62.6627778 S, -60.3880556 W, 12m elevation
    expect(jci.latitude).toBeCloseTo(-62.6627778, 6);
    expect(jci.longitude).toBeCloseTo(-60.3880556, 6);
    expect(jci.latitude).toBeLessThan(0); // South
    expect(jci.longitude).toBeLessThan(0); // West
    expect(jci.elevation).toBe(12);
    expect(jci.island).toBe("Livingston Island");

    // Gabriel de Castilla: -62.9777778 S, -60.6750000 W, 15m elevation
    expect(gdc.latitude).toBeCloseTo(-62.9777778, 6);
    expect(gdc.longitude).toBeCloseTo(-60.675, 6);
    expect(gdc.latitude).toBeLessThan(0); // South
    expect(gdc.longitude).toBeLessThan(0); // West
    expect(gdc.elevation).toBe(15);
    expect(gdc.island).toBe("Deception Island");
  });

  it("verifies that D3 Polar Stereographic projection maps station coordinates accurately within canvas", () => {
    const proj = d3
      .geoStereographic()
      .rotate([60.5, 0, 0])
      .fitExtent(
        [
          [30, 25],
          [640 - 30, 260 - 25],
        ],
        southShetlandData as unknown as d3.ExtendedFeatureCollection,
      );

    const jciProj = proj([POLAR_STATIONS.juan_carlos_i.longitude, POLAR_STATIONS.juan_carlos_i.latitude]);
    const gdcProj = proj([POLAR_STATIONS.gabriel_de_castilla.longitude, POLAR_STATIONS.gabriel_de_castilla.latitude]);

    expect(jciProj).not.toBeNull();
    expect(gdcProj).not.toBeNull();

    if (jciProj && gdcProj) {
      // Must be within canvas dimensions [640, 260]
      expect(jciProj[0]).toBeGreaterThan(0);
      expect(jciProj[0]).toBeLessThan(640);
      expect(jciProj[1]).toBeGreaterThan(0);
      expect(jciProj[1]).toBeLessThan(260);

      expect(gdcProj[0]).toBeGreaterThan(0);
      expect(gdcProj[0]).toBeLessThan(640);
      expect(gdcProj[1]).toBeGreaterThan(0);
      expect(gdcProj[1]).toBeLessThan(260);

      // Livingston Island is to the north-east of Deception Island
      // In south polar stereographic projection, JCI latitude is north of GdC, and slightly east
      expect(jciProj[1]).toBeLessThan(gdcProj[1]); // North is smaller y in SVG
      expect(jciProj[0]).toBeGreaterThan(gdcProj[0]); // East is larger x in SVG
    }
  });

  it("renders the geographic map and allows selecting stations", () => {
    const handleSelect = vi.fn();
    render(
      <PolarMap
        selectedStation="juan_carlos_i"
        onSelectStation={handleSelect}
      />,
    );

    expect(screen.getByTestId("polar-geographic-map")).toBeInTheDocument();
    expect(screen.getByText(/South Shetland Islands Geographic Network/i)).toBeInTheDocument();
    expect(screen.getByText(/GSHHG 10m · Polar Stereographic/i)).toBeInTheDocument();

    // Click Gabriel de Castilla station card
    const gdcCard = screen.getByText(/Base Antártica Española Gabriel de Castilla/i);
    fireEvent.click(gdcCard);

    expect(handleSelect).toHaveBeenCalledWith("gabriel_de_castilla");
  });
});
