import { describe, expect, it } from "vitest"

import {
  ECONOMIC_CALENDAR_FILTER_PARAMS,
  buildEconomicCalendarEntryPath,
  buildEconomicCalendarListPath,
  buildEconomicCalendarQuery,
  clearEconomicCalendarFilters,
  getUtc7DateKeyFromTimestamp,
  setEconomicCalendarFilter,
} from "@/app/[lang]/(main)/economic-calendar/economic-calendar-date"

describe("economic calendar filters", () => {
  it("preserves list context through detail routes without forwarding unrelated params", () => {
    const params = {
      date: "2026-11-21",
      q: "core inflation",
      currencyCode: "USD",
      impact: "HIGH",
      sort: "scheduledAt_desc",
      page: "3",
      returnTo: "https://example.invalid",
    }

    expect(buildEconomicCalendarListPath(params)).toBe(
      "/economic-calendar?date=2026-11-21&q=core+inflation&currencyCode=USD&impact=HIGH&sort=scheduledAt_desc"
    )
    expect(buildEconomicCalendarEntryPath(42, params)).toBe(
      "/economic-calendar/42?date=2026-11-21&q=core+inflation&currencyCode=USD&impact=HIGH&sort=scheduledAt_desc"
    )
  })

  it("combines only published date, title, currency, and impact filters", () => {
    expect(
      buildEconomicCalendarQuery("2026-11-21", {
        [ECONOMIC_CALENDAR_FILTER_PARAMS.title]: "inflation",
        [ECONOMIC_CALENDAR_FILTER_PARAMS.currencyCode]: "USD",
        [ECONOMIC_CALENDAR_FILTER_PARAMS.impact]: "HIGH",
        unsupportedField: "ignored",
      })
    ).toEqual({
      scheduledFrom: "2026-11-21T00:00:00+07:00",
      scheduledBefore: "2026-11-22T00:00:00+07:00",
      q: "inflation",
      currencyCode: "USD",
      impact: "HIGH",
    })
  })

  it("keeps the selected day half-open at the UTC+07:00 boundaries", () => {
    expect(getUtc7DateKeyFromTimestamp("2026-11-20T16:59:59.999Z")).toBe(
      "2026-11-20"
    )
    expect(getUtc7DateKeyFromTimestamp("2026-11-20T17:00:00Z")).toBe(
      "2026-11-21"
    )
    expect(getUtc7DateKeyFromTimestamp("2026-11-21T17:00:00Z")).toBe(
      "2026-11-22"
    )
  })

  it("removes one filter or clears both while retaining date, title, and sort", () => {
    const current = new URLSearchParams(
      "date=2026-11-21&q=inflation&sort=scheduledAt_desc&currencyCode=USD&impact=HIGH"
    )

    const withoutCurrency = setEconomicCalendarFilter(
      current,
      ECONOMIC_CALENDAR_FILTER_PARAMS.currencyCode,
      ""
    )
    expect(
      withoutCurrency.get(ECONOMIC_CALENDAR_FILTER_PARAMS.currencyCode)
    ).toBe(null)
    expect(withoutCurrency.get(ECONOMIC_CALENDAR_FILTER_PARAMS.impact)).toBe(
      "HIGH"
    )
    expect(withoutCurrency.get("date")).toBe("2026-11-21")
    expect(withoutCurrency.get(ECONOMIC_CALENDAR_FILTER_PARAMS.title)).toBe(
      "inflation"
    )
    expect(withoutCurrency.get("sort")).toBe("scheduledAt_desc")

    const cleared = clearEconomicCalendarFilters(current)
    expect(cleared.get(ECONOMIC_CALENDAR_FILTER_PARAMS.currencyCode)).toBeNull()
    expect(cleared.get(ECONOMIC_CALENDAR_FILTER_PARAMS.impact)).toBeNull()
    expect(cleared.get("date")).toBe("2026-11-21")
    expect(cleared.get(ECONOMIC_CALENDAR_FILTER_PARAMS.title)).toBe("inflation")
    expect(cleared.get("sort")).toBe("scheduledAt_desc")
  })
})
