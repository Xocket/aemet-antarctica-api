/** Timezone catalogue and offset calculation using Intl.supportedValuesOf. */

export interface TimezoneOption {
  value: string;
  label: string;
  offsetFormatted: string;
  group: "Suggested" | "All Time Zones";
}

/** Compute current UTC offset string (e.g. "+02:00" or "-05:00") for an IANA timezone. */
export function getTimezoneOffset(timeZone: string, date = new Date()): string {
  try {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "shortOffset",
    });
    const parts = formatter.formatToParts(date);
    const tzPart = parts.find((p) => p.type === "timeZoneName");
    if (!tzPart) return "UTC";

    // Value is like "GMT+2", "GMT-5", "GMT", "GMT+05:30"
    const val = tzPart.value.replace("GMT", "");
    if (!val || val === "+0" || val === "-0") return "UTC (+00:00)";

    // Format single digit e.g. "+2" -> "+02:00"
    if (/^[+-]\d{1,2}$/.test(val)) {
      const sign = val[0];
      const num = Number.parseInt(val.slice(1), 10);
      return `${sign}${String(num).padStart(2, "0")}:00`;
    }
    return val;
  } catch {
    return "UTC";
  }
}

/** Get list of all supported timezones with a priority 'Suggested' section at top. */
export function getTimezoneOptions(): TimezoneOption[] {
  let browserTz = "UTC";
  try {
    browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    /* fallback to UTC */
  }

  const suggestedSet = new Set<string>(["Europe/Madrid", "UTC", browserTz]);

  const suggestedList: TimezoneOption[] = Array.from(suggestedSet).map((tz) => {
    let friendly = tz;
    if (tz === "Europe/Madrid") friendly = "Europe/Madrid (Station Output CET/CEST)";
    else if (tz === "UTC") friendly = "UTC (Standard Reference / Base)";
    else if (tz === browserTz) friendly = `${tz} (Your Browser Local Time)`;

    const offset = getTimezoneOffset(tz);
    return {
      value: tz,
      label: `${friendly} · ${offset}`,
      offsetFormatted: offset,
      group: "Suggested",
    };
  });

  let allIana: string[] = [];
  try {
    if (typeof Intl.supportedValuesOf === "function") {
      allIana = Intl.supportedValuesOf("timeZone");
    }
  } catch {
    allIana = [];
  }

  if (allIana.length === 0) {
    allIana = [
      "UTC",
      "Europe/Madrid",
      "Europe/London",
      "Europe/Berlin",
      "Europe/Paris",
      "America/New_York",
      "America/Chicago",
      "America/Los_Angeles",
      "America/Santiago",
      "Asia/Tokyo",
      "Asia/Singapore",
      "Australia/Sydney",
    ];
  }

  const remainingList: TimezoneOption[] = allIana
    .filter((tz) => !suggestedSet.has(tz))
    .sort((a, b) => a.localeCompare(b))
    .map((tz) => {
      const offset = getTimezoneOffset(tz);
      return {
        value: tz,
        label: `${tz} · ${offset}`,
        offsetFormatted: offset,
        group: "All Time Zones",
      };
    });

  return [...suggestedList, ...remainingList];
}
