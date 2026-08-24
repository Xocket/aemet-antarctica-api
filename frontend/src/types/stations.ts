/** Authoritative Polar Station Geographic Data Model. */

export interface PolarStationModel {
  id: string;
  slug: string;
  wmoId: string;
  name: string;
  shortName: string;
  island: string;
  archipelago: string;
  latitude: number;
  longitude: number;
  elevation: number;
  coordinatesDisplay: string;
  operator: string;
  geology: string;
  wikipediaEsUrl: string;
  wikipediaEnUrl: string;
  aemetOpenDataUrl: string;
}

export const POLAR_STATIONS: Record<string, PolarStationModel> = {
  juan_carlos_i: {
    id: "juan_carlos_i",
    slug: "juan_carlos_i",
    wmoId: "89064",
    name: "Base Antártica Española Juan Carlos I",
    shortName: "BAE JCI",
    island: "Livingston Island",
    archipelago: "South Shetland Islands",
    latitude: -62.6627778,
    longitude: -60.3880556,
    elevation: 12,
    coordinatesDisplay: "62°39′46″ S, 60°23′17″ W",
    operator: "CSIC (UTM) & AEMET",
    geology: "Península Hurd glaciated coastline, Johnsons Glacier moraines.",
    wikipediaEsUrl: "https://es.wikipedia.org/wiki/Base_Ant%C3%A1rtica_Juan_Carlos_I",
    wikipediaEnUrl: "https://en.wikipedia.org/wiki/Juan_Carlos_I_Base",
    aemetOpenDataUrl: "https://opendata.aemet.es/dist/index.html?#/antartida/antartida_datos",
  },
  gabriel_de_castilla: {
    id: "gabriel_de_castilla",
    slug: "gabriel_de_castilla",
    wmoId: "89070",
    name: "Base Antártica Española Gabriel de Castilla",
    shortName: "BAE GdC",
    island: "Deception Island",
    archipelago: "South Shetland Islands",
    latitude: -62.9777778,
    longitude: -60.675,
    elevation: 15,
    coordinatesDisplay: "62°58′40″ S, 60°40′30″ W",
    operator: "Ejército de Tierra & AEMET",
    geology: "Active volcanic caldera (Port Foster). Geothermal anomalies & pyroclastic ash.",
    wikipediaEsUrl: "https://es.wikipedia.org/wiki/Base_Ant%C3%A1rtica_Gabriel_de_Castilla",
    wikipediaEnUrl: "https://en.wikipedia.org/wiki/Gabriel_de_Castilla_Base",
    aemetOpenDataUrl: "https://opendata.aemet.es/dist/index.html?#/antartida/antartida_datos",
  },
};

export const STATION_DETAILS = POLAR_STATIONS;

