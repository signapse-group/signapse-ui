import { describe, expect, it, vi } from "vitest"
import { registerOverlay } from "klinecharts"

vi.mock("klinecharts", () => ({ registerOverlay: vi.fn() }))

import {
  MARKET_CHART_DRAWING_TOOLS,
  marketChartDrawingDataSchema,
  marketChartDrawingSetResponseSchema,
  type MarketChartDrawingData,
  type MarketChartDrawingResponse,
} from "@/app/lib/market-charts/definitions"
import {
  registerMarketChartDrawingOverlays,
  restoreMarketChartDrawingOverlayData,
  serializeMarketChartDrawingData,
} from "@/app/[lang]/(main)/market-charts/market-chart-drawing"
import {
  MARKET_CHART_DRAWING_COLOR_PRESETS,
  MARKET_CHART_DRAWING_SIZES,
} from "@/app/[lang]/(main)/market-charts/market-chart-drawing-style"

describe("market chart drawing persistence conversion", () => {
  it("accepts nullable create correlation in GET drawings and requires the field", () => {
    const drawing = {
      id: "00000000-0000-4000-8000-000000000021",
      version: 1,
      data: {
        tool: "horizontal-line",
        points: [{ timestamp: 1_700_000_120_000, price: 110 }],
        style: { color: "violet", size: 3 },
      },
      createRequestId: null,
    }

    expect(
      marketChartDrawingSetResponseSchema.safeParse({
        revision: 1,
        drawings: [drawing],
      }).success
    ).toBe(true)
    expect(
      marketChartDrawingSetResponseSchema.safeParse({
        revision: 1,
        drawings: [{ ...drawing, createRequestId: "" }],
      }).success
    ).toBe(false)
    expect(
      marketChartDrawingSetResponseSchema.safeParse({
        revision: 1,
        drawings: [
          { id: drawing.id, version: drawing.version, data: drawing.data },
        ],
      }).success
    ).toBe(false)
  })

  it("accepts the UI tool and style options within the API point limit", () => {
    const point = { timestamp: 1_700_000_000_000, price: 100 }

    expect(MARKET_CHART_DRAWING_TOOLS).toHaveLength(32)
    for (const tool of MARKET_CHART_DRAWING_TOOLS) {
      expect(
        marketChartDrawingDataSchema.safeParse({
          tool,
          points:
            tool === "arrow-marker"
              ? [point, { ...point, price: 101 }]
              : [point],
          style: { color: "blue", size: 1 },
        }).success
      ).toBe(true)
    }
    for (const { value: color } of MARKET_CHART_DRAWING_COLOR_PRESETS) {
      for (const size of MARKET_CHART_DRAWING_SIZES) {
        expect(
          marketChartDrawingDataSchema.safeParse({
            tool: "trend-line",
            points: [point],
            style: { color, size },
          }).success
        ).toBe(true)
      }
    }
    expect(
      marketChartDrawingDataSchema.safeParse({
        tool: "free-draw",
        points: Array.from({ length: 51 }, (_, index) => ({
          timestamp: index,
          price: index,
        })),
        style: { color: "blue", size: 1 },
      }).success
    ).toBe(false)
  })

  it("round trips the API geometry and style for all drawing tools", () => {
    const points = [
      { timestamp: 1_700_000_000_000, price: 123.45 },
      { timestamp: 1_700_000_060_000, price: 124.75 },
    ]

    for (const [index, tool] of MARKET_CHART_DRAWING_TOOLS.entries()) {
      const data: MarketChartDrawingData = {
        tool,
        points,
        style: {
          color: "violet",
          size: ((index % 5) + 1) as MarketChartDrawingData["style"]["size"],
        },
      }
      const restored = restoreMarketChartDrawingOverlayData({
        id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
        version: 2,
        data,
        createRequestId: null,
      } satisfies MarketChartDrawingResponse)

      expect(
        serializeMarketChartDrawingData({
          name: restored.name,
          points: restored.points,
          extendData: restored.extendData,
        })
      ).toEqual(data)
    }
  })

  it("requires exactly two distinct anchors for Arrow Marker", () => {
    const tail = { timestamp: 1_700_000_000_000, price: 100 }
    const tip = { ...tail, price: 101 }
    const style = { color: "blue", size: 1 }

    for (const points of [[tail], [tail, tail], [tail, tip, tail]]) {
      expect(
        marketChartDrawingDataSchema.safeParse({
          tool: "arrow-marker",
          points,
          style,
        }).success
      ).toBe(false)
      expect(
        serializeMarketChartDrawingData({
          name: "signapseArrowMarker",
          extendData: null,
          points: points.map(({ timestamp, price }) => ({
            timestamp,
            value: price,
          })),
        })
      ).toBeNull()
    }
  })

  it("renders a filled polygon with its tip at the second anchor in either direction", () => {
    registerMarketChartDrawingOverlays()
    const template = vi
      .mocked(registerOverlay)
      .mock.calls.map(([overlay]) => overlay)
      .find(({ name }) => name === "signapseArrowMarker")
    const draw = template?.createPointFigures
    if (!draw) throw new Error("Arrow Marker overlay was not registered")

    const render = (coordinates: { x: number; y: number }[], size = 1) =>
      draw({
        coordinates,
        overlay: { extendData: { style: { color: "blue", size } } },
      } as Parameters<typeof draw>[0])
    const tail = { x: 30, y: 100 }
    const tip = { x: 180, y: 60 }
    const forward = render([tail, tip])
    expect(template?.totalStep).toBe(3)
    expect(forward).toMatchObject({
      type: "polygon",
      styles: { style: "fill", color: "#2563eb" },
    })
    expect(forward).toHaveProperty("attrs.coordinates.3", tip)
    expect(render([tip, tail])).toHaveProperty("attrs.coordinates.3", tail)
    expect(render([tail, tip], 5)).not.toEqual(forward)
    expect(render([tail, tail])).toEqual([])
  })

  it("preserves all free-draw anchors in order and omits session state", () => {
    const points = Array.from({ length: 50 }, (_, index) => ({
      timestamp: 1_700_000_000_000 + index * 60_000,
      price: 100 + Math.sin(index / 3),
    }))
    const restored = restoreMarketChartDrawingOverlayData({
      id: "00000000-0000-4000-8000-000000000001",
      version: 1,
      createRequestId: null,
      data: {
        tool: "free-draw",
        points,
        style: { color: "emerald", size: 4 },
      },
    })

    expect(
      serializeMarketChartDrawingData({
        name: restored.name,
        points: restored.points,
        extendData: {
          ...restored.extendData,
          isMagnetEnabled: true,
          isLocked: true,
          isVisible: false,
        },
      })
    ).toEqual({
      tool: "free-draw",
      points,
      style: { color: "emerald", size: 4 },
    })
  })

  it("keeps ordered multipoint pattern geometry and rejects incomplete input", () => {
    const points = [
      { timestamp: 10_000, price: 12 },
      { timestamp: 20_000, price: 18 },
      { timestamp: 30_000, price: 14 },
      { timestamp: 40_000, price: 22 },
      { timestamp: 50_000, price: 16 },
    ]
    const restored = restoreMarketChartDrawingOverlayData({
      id: "00000000-0000-4000-8000-000000000002",
      version: 1,
      createRequestId: null,
      data: {
        tool: "xabcd-pattern",
        points,
        style: { color: "blue", size: 2 },
      },
    })

    expect(
      serializeMarketChartDrawingData({
        name: restored.name,
        points: restored.points,
        extendData: restored.extendData,
      })?.points
    ).toEqual(points)
    expect(
      serializeMarketChartDrawingData({
        name: restored.name,
        points: [{ timestamp: 10_000 }],
        extendData: restored.extendData,
      })
    ).toBeNull()
  })
})
