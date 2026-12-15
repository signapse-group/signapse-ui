// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { MarketChartDrawingConflictPreview } from "@/app/[lang]/(main)/market-charts/market-chart-drawing-conflict-preview"
import type { MarketChartDrawingData } from "@/app/lib/market-charts/definitions"

afterEach(cleanup)

function renderPreview(
  data: MarketChartDrawingData,
  geometryDescription = "Anchor positions: every saved point."
) {
  return render(
    <MarketChartDrawingConflictPreview
      data={data}
      labels={{
        anchorCount: `${data.points.length} anchors`,
        color: `Color: ${data.style.color}`,
        geometryDescription,
        size: `Drawing size ${data.style.size}`,
        tool: data.tool,
      }}
    />
  )
}

describe("MarketChartDrawingConflictPreview", () => {
  it("exposes localized anchor positions to assistive technology", () => {
    const firstVersion: MarketChartDrawingData = {
      tool: "trend-line",
      points: [
        { timestamp: 1_000, price: 10 },
        { timestamp: 2_000, price: 20 },
      ],
      style: { color: "rose", size: 3 },
    }
    const secondVersion: MarketChartDrawingData = {
      ...firstVersion,
      points: [
        { timestamp: 1_000, price: 12 },
        { timestamp: 2_000, price: 22 },
      ],
    }
    const firstDescription =
      "Vị trí các điểm neo: Điểm neo 1: 01/01/1970 00:00:01, giá 10; Điểm neo 2: 01/01/1970 00:00:02, giá 20."
    const secondDescription =
      "Anchor positions: Anchor 1: 01/01/1970 00:00:01, price 12; Anchor 2: 01/01/1970 00:00:02, price 22."

    const renderVersion = (
      data: MarketChartDrawingData,
      geometryDescription: string
    ) => (
      <MarketChartDrawingConflictPreview
        data={data}
        labels={{
          anchorCount: `${data.points.length} anchors`,
          color: `Color: ${data.style.color}`,
          geometryDescription,
          size: `Drawing size ${data.style.size}`,
          tool: data.tool,
        }}
      />
    )

    render(
      <div>
        {renderVersion(firstVersion, firstDescription)}
        {renderVersion(secondVersion, secondDescription)}
      </div>
    )

    expect(screen.getByRole("img", { name: firstDescription })).toBeVisible()
    expect(screen.getByRole("img", { name: secondDescription })).toBeVisible()
  })

  it("shows readable tool and style details with the full trend-line geometry", () => {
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
          geometryDescription:
            "Anchor positions: Anchor 1: 01/01/1970 00:00:01, price 10; Anchor 2: 01/01/1970 00:00:02, price 20.",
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
      "6.00,58.00 106.00,6.00"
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

  it("shows a one-anchor horizontal ray in the chart's default direction", () => {
    const { container } = renderPreview({
      tool: "horizontal-ray",
      points: [{ timestamp: 1_000, price: 100 }],
      style: { color: "blue", size: 1 },
    })

    expect(container.querySelector("polyline")).toHaveAttribute(
      "points",
      "56.00,32.00 6.00,32.00"
    )
  })

  it("does not stretch an incomplete segment across the chart", () => {
    const { container } = renderPreview({
      tool: "segment",
      points: [{ timestamp: 1_000, price: 100 }],
      style: { color: "blue", size: 1 },
    })

    expect(container.querySelector("polyline")).not.toBeInTheDocument()
  })

  it.each([
    ["circle", 'circle[fill="none"]'],
    ["rectangle", "polygon"],
    ["triangle", "polygon"],
    ["parallelogram", "polygon"],
    ["arrow-marker", 'polygon[fill="#7c3aed"]'],
  ] as const)("renders %s with its own shape geometry", (tool, selector) => {
    const points = [
      { timestamp: 1_000, price: 100 },
      { timestamp: 2_000, price: 110 },
      { timestamp: 3_000, price: 95 },
    ]
    const { container } = renderPreview({
      tool,
      points:
        tool === "rectangle" || tool === "circle" || tool === "arrow-marker"
          ? points.slice(0, 2)
          : points,
      style: { color: "violet", size: 2 },
    })

    expect(container.querySelector(selector)).toBeInTheDocument()
  })

  it("renders a channel with the chart's three parallel boundaries", () => {
    const { container } = renderPreview({
      tool: "price-channel-line",
      points: [
        { timestamp: 1_000, price: 20 },
        { timestamp: 2_000, price: 20 },
        { timestamp: 3_000, price: 10 },
      ],
      style: { color: "emerald", size: 2 },
    })

    expect(container.querySelectorAll("polyline")).toHaveLength(3)
    expect(container.querySelectorAll("polyline")[0]).toHaveAttribute(
      "points",
      "6.00,6.00 106.00,6.00"
    )
    expect(container.querySelectorAll("polyline")[1]).toHaveAttribute(
      "points",
      "6.00,58.00 106.00,58.00"
    )
    expect(container.querySelectorAll("polyline")[2]).toHaveAttribute(
      "points",
      "6.00,-46.00 106.00,-46.00"
    )
  })

  it("starts a price line at its anchor", () => {
    const { container } = renderPreview({
      tool: "price-line",
      points: [{ timestamp: 1_000, price: 100 }],
      style: { color: "blue", size: 1 },
    })

    expect(container.querySelector("polyline")).toHaveAttribute(
      "points",
      "56.00,32.00 106.00,32.00"
    )
  })

  it("renders Fibonacci levels instead of the anchor chord", () => {
    const { container } = renderPreview({
      tool: "fibonacci-line",
      points: [
        { timestamp: 1_000, price: 100 },
        { timestamp: 2_000, price: 120 },
      ],
      style: { color: "orange", size: 1 },
    })

    expect(container.querySelectorAll("polyline")).toHaveLength(7)
    expect(container.querySelector("polyline")).toHaveAttribute(
      "points",
      "6.00,58.00 106.00,58.00"
    )
  })

  it("keeps every free-draw anchor in order", () => {
    const { container } = renderPreview({
      tool: "free-draw",
      points: [
        { timestamp: 1_000, price: 100 },
        { timestamp: 2_000, price: 105 },
        { timestamp: 3_000, price: 102 },
        { timestamp: 4_000, price: 108 },
      ],
      style: { color: "rose", size: 3 },
    })

    expect(container.querySelector("polyline")).toHaveAttribute(
      "points",
      "6.00,58.00 39.33,25.50 72.67,45.00 106.00,6.00"
    )
  })
})
