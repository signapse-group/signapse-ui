import type { Dictionary } from "@/app/lib/i18n/dictionary-types"

const TIMEZONE_GROUP_ORDER = [
  "Africa",
  "America",
  "Antarctica",
  "Asia",
  "Atlantic",
  "Australia",
  "Europe",
  "Indian",
  "Pacific",
  "Etc",
] as const

export type TimezoneItem = {
  value: string
  label: string
}

export type TimezoneGroup = {
  value: string
  label: string
  items: TimezoneItem[]
}

function getTimezoneGroupLabel(value: string, dictionary: Dictionary): string {
  const schedule = dictionary.telegram.schedule

  switch (value) {
    case "Africa":
      return schedule.timezoneGroupAfrica
    case "America":
      return schedule.timezoneGroupAmericas
    case "Asia":
      return schedule.timezoneGroupAsia
    case "Australia":
      return schedule.timezoneGroupAustralia
    case "Europe":
      return schedule.timezoneGroupEurope
    case "Pacific":
      return schedule.timezoneGroupPacific
    case "Etc":
      return schedule.timezoneGroupEtc
    default:
      return value
  }
}

function getTimezoneOffset(timeZone: string) {
  try {
    const part = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "longOffset",
    })
      .formatToParts(new Date())
      .find((item) => item.type === "timeZoneName")?.value

    if (!part || part === "GMT") return "GMT+00:00"

    const match = part.match(/^GMT([+-])(\d{1,2})(?::?(\d{2}))?$/)
    if (!match) return part

    return `GMT${match[1]}${match[2].padStart(2, "0")}:${match[3] ?? "00"}`
  } catch {
    return "GMT+00:00"
  }
}

function getTimezoneLocation(timeZone: string) {
  const parts = timeZone.split("/")
  return (parts[parts.length - 1] ?? timeZone).replaceAll("_", " ")
}

export function getTimezoneGroups(
  dictionary: Dictionary,
  selectedTimezone?: string
): TimezoneGroup[] {
  const zones = new Set<string>(["Asia/Bangkok", "UTC"])

  if (selectedTimezone) zones.add(selectedTimezone)

  if (typeof Intl.supportedValuesOf === "function") {
    Intl.supportedValuesOf("timeZone").forEach((timeZone) =>
      zones.add(timeZone)
    )
  }

  const groups = new Map<string, TimezoneItem[]>()

  Array.from(zones)
    .sort()
    .forEach((timeZone) => {
      const group = timeZone.includes("/") ? timeZone.split("/")[0] : "Etc"
      const label = getTimezoneLocation(timeZone)
      const offset = getTimezoneOffset(timeZone)
      const item = {
        value: timeZone,
        label: `(${offset}) ${label} — ${timeZone}`,
      }

      groups.set(group, [...(groups.get(group) ?? []), item])
    })

  return Array.from(groups.entries())
    .sort(
      ([left], [right]) =>
        TIMEZONE_GROUP_ORDER.indexOf(
          left as (typeof TIMEZONE_GROUP_ORDER)[number]
        ) -
        TIMEZONE_GROUP_ORDER.indexOf(
          right as (typeof TIMEZONE_GROUP_ORDER)[number]
        )
    )
    .map(([value, items]) => ({
      value,
      label: getTimezoneGroupLabel(value, dictionary),
      items,
    }))
}
