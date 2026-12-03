// @vitest-environment jsdom

import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { MarketChartDrawingConflictPreview } from "@/app/[lang]/(main)/market-charts/market-chart-drawing-conflict-preview"
import type { MarketChartDrawingData } from "@/app/lib/market-charts/definitions"

describe("MarketChartDrawingConflictPreview", () => {
  it("shows readable tool and style details with geometry on a shared comparison scale", () => {
    const data: MarketChartDrawingData = {
      tool: "trend-line",
      points: [
        { timestamp: 1_000, price: 10 },
        { timestamp: 2_000, price: 20 },
      ],
      style: { color: "rose", size: 3 },
    }
    const compareTo: MarketChartDrawingData = {
      ...data,
      points: [
        { timestamp: 0, price: 0 },
        { timestamp: 3_000, price: 30 },
      ],
    }
    const { container } = render(
      <MarketChartDrawingConflictPreview
        compareTo={compareTo}
        data={data}
        labels={{
          anchorCount: "2 anchors",
          color: "Color: Rose",
          size: "Drawing size 3",
          tool: "Trend line",
        }}
      />
    )

    expect(screen.getByText("Trend line")).toBeVisible()
    expect(screen.getByText("2 anchors")).toBeVisible()
    expect(screen.getByText("Color: Rose")).toBeVisible()
    expect(screen.getByText("Drawing size 3")).toBeVisible()
    expect(container.querySelector("polyline")).toHaveAttribute(
      "points",
      "39.33,40.67 72.67,23.33"
    )
    expect(container.querySelector("polyline")).toHaveAttribute(
      "stroke",
      "#e11d48"
    )
    expect(container.querySelector("polyline")).toHaveAttribute(
      "stroke-width",
      "3"
    )
  })

  it("shows the direction of single-anchor horizontal tools", () => {
    const { container } = render(
      <MarketChartDrawingConflictPreview
        data={{
          tool: "horizontal-line",
          points: [{ timestamp: 1_000, price: 100 }],
          style: { color: "blue", size: 1 },
        }}
        labels={{
          anchorCount: "1 anchor",
          color: "Color: Blue",
          size: "Drawing size 1",
          tool: "Horizontal line",
        }}
      />
    )

    expect(container.querySelector("polyline")).toHaveAttribute(
      "points",
      "6.00,32.00 106.00,32.00"
    )
  })
})
