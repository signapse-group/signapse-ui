import type {
  MarketChartEconomicCalendarEventRequest,
  MarketChartEconomicCalendarEventResponse,
} from "@/app/lib/market-charts/definitions"
import type { EconomicCalendarImpactLevel } from "@/app/lib/economic-calendar/definitions"

export const MARKET_CHART_CALENDAR_LOOKAHEAD_DAYS = 7
export const MARKET_CHART_CALENDAR_WAITING_WINDOW_MS = 60 * 60 * 1000
export const MARKET_CHART_CALENDAR_REFRESH_INTERVAL_MS = 60 * 1000

const MARKET_CHART_CALENDAR_DAY_MS = 24 * 60 * 60 * 1000

export type MarketChartCalendarEventState =
  "UPCOMING" | "AWAITING_PUBLICATION" | "PUBLISHED" | "EXPIRED" | "INVALID"

type ComparableCalendarValue = {
  unit: string
  value: number
}

function parseComparableCalendarValue(
  value: string | null | undefined
): ComparableCalendarValue | null {
  const match = value
    ?.trim()
    .match(
      /^([+-]?)\s*(?:([$€£¥]|[A-Z]{3})\s*)?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)\s*([A-Z][A-Z0-9]*(?:\s+[A-Z][A-Z0-9]*)*|%)?$/i
    )

  if (!match) {
    return null
  }

  const numericValue = Number(`${match[1]}${match[3].replace(/,/g, "")}`)

  if (!Number.isFinite(numericValue)) {
    return null
  }

  return {
    value: numericValue,
    unit: [match[2], match[4]?.trim().replace(/\s+/g, " ")]
      .filter(Boolean)
      .join(" "),
  }
}

export function getMarketChartCalendarActualDirection(
  actualValue: string | null | undefined,
  forecastValue: string | null | undefined
): "higher" | "lower" | null {
  const actual = parseComparableCalendarValue(actualValue)
  const forecast = parseComparableCalendarValue(forecastValue)

  if (!actual || !forecast || actual.unit !== forecast.unit) {
    return null
  }

  if (actual.value > forecast.value) {
    return "higher"
  }

  return actual.value < forecast.value ? "lower" : null
}

export function getMarketChartCalendarEventTimestamp(
  event: MarketChartEconomicCalendarEventResponse
): number | null {
  const scheduledAt = event.scheduledAt ? Date.parse(event.scheduledAt) : NaN

  if (Number.isFinite(scheduledAt)) {
    return scheduledAt
  }

  const time = event.time ? Date.parse(event.time) : NaN

  return Number.isFinite(time) ? time : null
}

export function getMarketChartCalendarEventKey(
  event: MarketChartEconomicCalendarEventResponse
): string {
  if (event.id !== undefined && event.id !== null) {
    return `id:${event.id}`
  }

  return `anonymous:${JSON.stringify([
    getMarketChartCalendarEventTimestamp(event),
    event.assetId,
    event.title,
    event.currencyCode,
    event.type,
  ])}`
}

export function sortMarketChartCalendarEvents(
  events: readonly MarketChartEconomicCalendarEventResponse[]
): MarketChartEconomicCalendarEventResponse[] {
  return events
    .map((event, index) => ({
      event,
      index,
      timestamp: getMarketChartCalendarEventTimestamp(event),
    }))
    .sort(
      (left, right) =>
        (left.timestamp ?? Number.POSITIVE_INFINITY) -
          (right.timestamp ?? Number.POSITIVE_INFINITY) ||
        left.index - right.index
    )
    .map(({ event }) => event)
}

export function groupMarketChartCalendarEventsByLocalDay(
  events: readonly MarketChartEconomicCalendarEventResponse[]
): Array<{
  key: string
  timestamp: number | null
  events: MarketChartEconomicCalendarEventResponse[]
}> {
  const groups = new Map<
    string,
    {
      key: string
      timestamp: number | null
      events: MarketChartEconomicCalendarEventResponse[]
    }
  >()

  for (const event of sortMarketChartCalendarEvents(events)) {
    const timestamp = getMarketChartCalendarEventTimestamp(event)
    const date = timestamp === null ? null : new Date(timestamp)
    const key = date
      ? `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
      : "unscheduled"
    const group = groups.get(key) ?? { key, timestamp, events: [] }

    group.events.push(event)
    groups.set(key, group)
  }

  return [...groups.values()]
}

export function createMarketChartFutureCalendarRequest({
  assetId,
  currentTimestamp,
  impacts,
}: {
  assetId: number
  currentTimestamp: number
  impacts: readonly EconomicCalendarImpactLevel[]
}): MarketChartEconomicCalendarEventRequest | null {
  if (!Number.isFinite(currentTimestamp) || !impacts.length) {
    return null
  }

  return {
    assetId,
    from: new Date(
      currentTimestamp - MARKET_CHART_CALENDAR_WAITING_WINDOW_MS
    ).toISOString(),
    to: new Date(
      currentTimestamp +
        MARKET_CHART_CALENDAR_LOOKAHEAD_DAYS * MARKET_CHART_CALENDAR_DAY_MS
    ).toISOString(),
    impact: [...impacts],
  }
}

export function getMarketChartCalendarEventState(
  event: MarketChartEconomicCalendarEventResponse,
  currentTimestamp: number
): MarketChartCalendarEventState {
  const eventTimestamp = getMarketChartCalendarEventTimestamp(event)

  if (eventTimestamp === null || !Number.isFinite(currentTimestamp)) {
    return "INVALID"
  }

  if (event.status === "AVAILABLE") {
    return "PUBLISHED"
  }

  if (event.status !== "PENDING") {
    return "INVALID"
  }

  if (currentTimestamp < eventTimestamp) {
    return "UPCOMING"
  }

  return currentTimestamp <
    eventTimestamp + MARKET_CHART_CALENDAR_WAITING_WINDOW_MS
    ? "AWAITING_PUBLICATION"
    : "EXPIRED"
}

export function getUpcomingMarketChartCalendarEvents({
  currentTimestamp,
  events,
  lookaheadDays,
}: {
  currentTimestamp: number
  events: readonly MarketChartEconomicCalendarEventResponse[]
  lookaheadDays: number
}) {
  const endTimestamp =
    currentTimestamp + lookaheadDays * MARKET_CHART_CALENDAR_DAY_MS

  return events
    .map((event) => ({
      event,
      timestamp: getMarketChartCalendarEventTimestamp(event),
    }))
    .filter(
      ({ timestamp }) =>
        timestamp !== null &&
        timestamp > currentTimestamp &&
        timestamp < endTimestamp &&
        Number.isFinite(currentTimestamp)
    )
    .sort(
      (left, right) =>
        (left.timestamp ?? Number.POSITIVE_INFINITY) -
        (right.timestamp ?? Number.POSITIVE_INFINITY)
    )
    .map(({ event }) => event)
}

export function getAwaitingMarketChartCalendarEvents({
  currentTimestamp,
  events,
}: {
  currentTimestamp: number
  events: readonly MarketChartEconomicCalendarEventResponse[]
}) {
  return events
    .map((event) => ({
      event,
      timestamp: getMarketChartCalendarEventTimestamp(event),
    }))
    .filter(({ event, timestamp }) => {
      if (timestamp === null || event.status !== "PENDING") {
        return false
      }

      return (
        currentTimestamp >= timestamp &&
        currentTimestamp < timestamp + MARKET_CHART_CALENDAR_WAITING_WINDOW_MS
      )
    })
    .sort(
      (left, right) =>
        (left.timestamp ?? Number.POSITIVE_INFINITY) -
        (right.timestamp ?? Number.POSITIVE_INFINITY)
    )
    .map(({ event }) => event)
}

export function getNextMarketChartCalendarEvent({
  currentTimestamp,
  events,
  lookaheadDays,
}: {
  currentTimestamp: number
  events: readonly MarketChartEconomicCalendarEventResponse[]
  lookaheadDays: number
}) {
  return (
    getUpcomingMarketChartCalendarEvents({
      currentTimestamp,
      events,
      lookaheadDays,
    })[0] ?? null
  )
}
