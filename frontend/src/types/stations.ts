/** Verified Polar Station metadata, coordinates, and Spanish Wikipedia resources. */

export interface StationDetail {
  slug: string;
  aemetId: string;
  name: string;
  officialName: string;
  island: string;
  archipelago: string;
  coordinates: {
    lat: string;
    lon: string;
    latDec: number;
    lonDec: number;
  };
  elevation: string;
  operator: string;
  geology: string;
  wikipediaEsUrl: string;
  wikipediaEnUrl: string;
  aemetOpenDataUrl: string;
}

export const STATION_DETAILS: Record<string, StationDetail> = {
  juan_carlos_i: {
    slug: "juan_carlos_i",
    aemetId: "89064",
    name: "Juan Carlos I",
    officialName: "Base Antártica Española Juan Carlos I (BAE JCI)",
    island: "Livingston Island (Isla Livingston)",
    archipelago: "South Shetland Islands (Islas Shetland del Sur)",
    coordinates: {
      lat: "62°39'46\" S",
      lon: "60°23'17\" W",
      latDec: -62.6628,
      lonDec: -60.3881,
    },
    elevation: "12 m",
    operator: "CSIC (UTM) / AEMET",
    geology: "Península Hurd, costa de Bahía Sur. Terreno periglaciar con morrenas glaciares.",
    wikipediaEsUrl: "https://es.wikipedia.org/wiki/Base_Ant%C3%A1rtica_Juan_Carlos_I",
    wikipediaEnUrl: "https://en.wikipedia.org/wiki/Juan_Carlos_I_Base",
    aemetOpenDataUrl: "https://opendata.aemet.es/dist/index.html?#/antartida/antartida_datos",
  },
  gabriel_de_castilla: {
    slug: "gabriel_de_castilla",
    aemetId: "89070",
    name: "Gabriel de Castilla",
    officialName: "Base Antártica Española Gabriel de Castilla (BAE GdC)",
    island: "Deception Island (Isla Decepción)",
    archipelago: "South Shetland Islands (Islas Shetland del Sur)",
    coordinates: {
      lat: "62°58'40\" S",
      lon: "60°40'30\" W",
      latDec: -62.9778,
      lonDec: -60.675,
    },
    elevation: "15 m",
    operator: "Ejército de Tierra / AEMET",
    geology: "Caldera de volcán activo sumergido (Puerto Foster). Anomalías geotérmicas y lapiás piroclásticos.",
    wikipediaEsUrl: "https://es.wikipedia.org/wiki/Base_Ant%C3%A1rtica_Gabriel_de_Castilla",
    wikipediaEnUrl: "https://en.wikipedia.org/wiki/Gabriel_de_Castilla_Base",
    aemetOpenDataUrl: "https://opendata.aemet.es/dist/index.html?#/antartida/antartida_datos",
  },
};
