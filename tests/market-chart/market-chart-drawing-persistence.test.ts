import { describe, expect, it, vi } from "vitest"

vi.mock("klinecharts", () => ({ registerOverlay: vi.fn() }))

import {
  MARKET_CHART_DRAWING_TOOLS,
  marketChartDrawingDataSchema,
  marketChartDrawingSetResponseSchema,
  type MarketChartDrawingData,
  type MarketChartDrawingResponse,
} from "@/app/lib/market-charts/definitions"
import {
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

    expect(MARKET_CHART_DRAWING_TOOLS).toHaveLength(31)
    for (const tool of MARKET_CHART_DRAWING_TOOLS) {
      expect(
        marketChartDrawingDataSchema.safeParse({
          tool,
          points: [point],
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

  it("round trips the API geometry and style for all 31 tools", () => {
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
