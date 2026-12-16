import { describe, expect, it, vi } from "vitest"

vi.mock("klinecharts", () => ({
  registerFigure: vi.fn(),
  registerOverlay: vi.fn(),
}))

import {
  getMarketChartCalendarGuideX,
  type MarketChartAnnotationMarkerPosition,
} from "@/app/[lang]/(main)/market-charts/market-chart-annotation-overlay"

function calendarPosition(
  id: string,
  x: number
): MarketChartAnnotationMarkerPosition {
  return {
    kind: "calendar",
    group: {
      id,
      time: x,
      anchorPrice: 1,
      events: [],
      priority: "normal",
    },
    countLabel: null,
    x,
    y: 0,
  }
}

describe("getMarketChartCalendarGuideX", () => {
  it("keeps a selected marker's guide after focus moves into its detail", () => {
    expect(
      getMarketChartCalendarGuideX(
        [calendarPosition("selected", 24)],
        [null, "selected", null]
      )
    ).toBe(24)
  })

  it("prefers the hovered marker and falls back to a focused calendar marker", () => {
    const positions = [
      calendarPosition("selected", 24),
      calendarPosition("hovered", 48),
      calendarPosition("focused", 72),
    ]

    expect(
      getMarketChartCalendarGuideX(positions, [
        "hovered",
        "selected",
        "focused",
      ])
    ).toBe(48)
    expect(
      getMarketChartCalendarGuideX(positions, [
        null,
        "non-calendar-selection",
        "focused",
      ])
    ).toBe(72)
  })

  it("does not draw a guide when the selected marker is hidden or out of range", () => {
    expect(
      getMarketChartCalendarGuideX([], ["selected", null, null])
    ).toBeUndefined()
  })
})
