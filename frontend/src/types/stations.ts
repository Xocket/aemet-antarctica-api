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
  googleMapsUrl: string;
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
    googleMapsUrl: "https://www.google.com/maps/place/Juan+Carlos+I+Antarctic+Base,+Antarctica/@-62.6631925,-60.3929353,1703m/data=!3m1!1e3!4m6!3m5!1s0xbc712a5254eceacb:0xea7795e4ac85a5db!8m2!3d-62.6632489!4d-60.3871444!16s%2Fg%2F11vdvcqmwg",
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
    googleMapsUrl: "https://www.google.com/maps/place/Gabriel+de+Castilla+Base,+Antarctica/@-62.9769488,-60.6771078,516m/data=!3m1!1e3!4m15!1m8!3m7!1s0xbc712a5254eceacb:0xea7795e4ac85a5db!2sJuan+Carlos+I+Antarctic+Base,+Antarctica!3b1!8m2!3d-62.6632489!4d-60.3871444!16s%2Fg%2F11vdvcqmwg!3m5!1s0xbc7730becd6c2703:0x76c11d8b15b675bb!8m2!3d-62.9769945!4d-60.6759264!16s%2Fg%2F11vdv857ds",
    aemetOpenDataUrl: "https://opendata.aemet.es/dist/index.html?#/antartida/antartida_datos",
  },
};

export const STATION_DETAILS = POLAR_STATIONS;
