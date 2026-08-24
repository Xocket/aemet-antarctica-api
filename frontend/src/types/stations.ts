/** Detailed polar station metadata, coordinates, geological context, and Wikipedia sources. */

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
  operationalSeason: {
    activeMonths: string[];
    openPeriod: string;
    closedPeriod: string;
    description: string;
    source: string;
    sourceUrl: string;
  };
  wikipediaUrl: string;
  aemetUrl: string;
}

export const STATION_DETAILS: Record<string, StationDetail> = {
  juan_carlos_i: {
    slug: "juan_carlos_i",
    aemetId: "89064",
    name: "Juan Carlos I",
    officialName: "Base Antártica Española Juan Carlos I (BAE JCI)",
    island: "Livingston Island",
    archipelago: "South Shetland Islands, Antarctica",
    coordinates: {
      lat: "62°39'46\" S",
      lon: "60°23'17\" W",
      latDec: -62.6628,
      lonDec: -60.3881,
    },
    elevation: "12 m (39 ft)",
    operator: "CSIC (Unidad de Tecnología Marina) & AEMET",
    geology: "Hurd Peninsula glaciated coastline, Johnsons Glacier moraines, marine permafrost.",
    operationalSeason: {
      activeMonths: ["11", "12", "01", "02", "03"],
      openPeriod: "Mid-November to Late March (Austral Summer)",
      closedPeriod: "April to October (Austral Polar Winter — Unmanned)",
      description:
        "The station is strictly seasonal. Telemetry is collected and transmitted during the Austral Summer scientific campaign. During the Antarctic winter (April–October), the base is winterized, uncrewed, and continuous transmission is suspended.",
      source: "Comité Polar Español (CPE) & AEMET Programa Antártico",
      sourceUrl: "https://www.polarspan.es/",
    },
    wikipediaUrl: "https://en.wikipedia.org/wiki/Juan_Carlos_I_Base",
    aemetUrl: "https://www.aemet.es/es/conocermas/antartida",
  },
  gabriel_de_castilla: {
    slug: "gabriel_de_castilla",
    aemetId: "89070",
    name: "Gabriel de Castilla",
    officialName: "Base Antártica Española Gabriel de Castilla (BAE GdC)",
    island: "Deception Island",
    archipelago: "South Shetland Islands, Antarctica",
    coordinates: {
      lat: "62°58'40\" S",
      lon: "60°40'30\" W",
      latDec: -62.9778,
      lonDec: -60.675,
    },
    elevation: "15 m (49 ft)",
    operator: "Spanish Army (Ejército de Tierra) & AEMET",
    geology:
      "Active volcanic caldera (Port Foster). Unique geothermal anomalies, pyroclastic terrain, active volcanic seismology monitoring.",
    operationalSeason: {
      activeMonths: ["12", "01", "02", "03"],
      openPeriod: "December to Mid-March (Austral Summer)",
      closedPeriod: "Mid-March to November (Austral Polar Winter — Unmanned)",
      description:
        "Located inside the submerged caldera of an active volcano. Operations run exclusively during the Spanish Army Antarctic Campaign. In polar winter, pack ice and extreme gale conditions prevent station occupation.",
      source: "Ejército de Tierra Campaña Antártica & AEMET OpenData",
      sourceUrl: "https://ejercito.defensa.gob.es/unidades/Antartica/",
    },
    wikipediaUrl: "https://en.wikipedia.org/wiki/Gabriel_de_Castilla_Base",
    aemetUrl: "https://opendata.aemet.es/",
  },
};
