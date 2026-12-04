// @vitest-environment jsdom

import { createRef } from "react"
import { act, cleanup, render, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

const chartFixture = vi.hoisted(() => {
  const overlays: Array<Record<string, unknown>> = []
  const root = document.createElement("div")
  let nextId = 0
  const overrideOverlay = vi.fn((patch: Record<string, unknown>) => {
    const targets = overlays.filter(
      (overlay) =>
        (!patch.id || overlay.id === patch.id) &&
        (!patch.groupId || overlay.groupId === patch.groupId)
    )
    targets.forEach((overlay) => Object.assign(overlay, patch))
    return targets.length > 0
  })
  const chart: Record<string, unknown> = {
    createOverlay: vi.fn((config: Record<string, unknown>) => {
      const id = `overlay-${++nextId}`
      overlays.push({ ...config, id, points: config.points ?? [] })
      return id
    }),
    getDataList: vi.fn(() => []),
    getDom: vi.fn((paneId?: string) => (paneId ? null : root)),
    getIndicators: vi.fn(() => []),
    getOverlays: vi.fn((filter: Record<string, unknown> = {}) =>
      overlays.filter(
        (overlay) =>
          (!filter.id || overlay.id === filter.id) &&
          (!filter.groupId || overlay.groupId === filter.groupId)
      )
    ),
    overrideOverlay,
    removeOverlay: vi.fn((filter: Record<string, unknown>) => {
      const before = overlays.length
      for (let index = overlays.length - 1; index >= 0; index -= 1) {
        const overlay = overlays[index]
        if (
          overlay &&
          (!filter.id || overlay.id === filter.id) &&
          (!filter.groupId || overlay.groupId === filter.groupId)
        ) {
          overlays.splice(index, 1)
        }
      }
      return overlays.length < before
    }),
    convertFromPixel: vi.fn(() => []),
    convertToPixel: vi.fn(() => ({ x: 0, y: 0 })),
    getBarSpace: vi.fn(() => 8),
    resize: vi.fn(),
    setDataLoader: vi.fn(),
    setLeftMinVisibleBarCount: vi.fn(),
    setLocale: vi.fn(),
    setOffsetRightDistance: vi.fn(),
    setPaneOptions: vi.fn(),
    setPeriod: vi.fn(),
    setRightMinVisibleBarCount: vi.fn(),
    setStyles: vi.fn(),
    setSymbol: vi.fn(),
    subscribeAction: vi.fn(),
    unsubscribeAction: vi.fn(),
    scrollToDataIndex: vi.fn(),
    executeAction: vi.fn(),
    resetData: vi.fn(),
  }

  return { chart, overlays, overrideOverlay, root }
})

vi.mock("klinecharts", () => ({
  dispose: vi.fn(),
  getSupportedIndicators: vi.fn(() => []),
  getSupportedLocales: vi.fn(() => ["en-US"]),
  init: vi.fn(() => chartFixture.chart),
  registerIndicator: vi.fn(),
  registerLocale: vi.fn(),
  registerOverlay: vi.fn(),
}))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "dark" }) }))

import {
  MarketChartCanvas,
  type MarketChartCanvasHandle,
  type MarketChartDrawingChange,
} from "@/app/[lang]/(main)/market-charts/market-chart-canvas"
import type { MarketChartDrawingResponse } from "@/app/lib/market-charts/definitions"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"

const contextKey = "7:11:1h"
const savedDrawing: MarketChartDrawingResponse = {
  id: "00000000-0000-4000-8000-000000000021",
  version: 1,
  data: {
    tool: "horizontal-line",
    points: [{ timestamp: 1_700_000_120_000, price: 110 }],
    style: { color: "violet", size: 3 },
  },
}

class TestResizeObserver {
  observe() {}
  disconnect() {}
  unobserve() {}
}

function renderCanvas(
  ref: React.RefObject<MarketChartCanvasHandle | null>,
  savedDrawings: MarketChartDrawingResponse[],
  savedDrawingsVersion: number,
  onDrawingChange: (change: MarketChartDrawingChange) => void,
  onDrawingToolComplete: () => void
) {
  return (
    <LocalizationProvider locale="vi" dictionary={viDictionary}>
      <MarketChartCanvas
        ref={ref}
        assetId={11}
        workspaceId={7}
        candles={[]}
        dataVersion={0}
        liveQuote={null}
        liveQuoteIsLive={false}
        calendarLayerEnabled={false}
        annotationLayerEnabled={false}
        timeframe="1h"
        savedDrawings={savedDrawings}
        savedDrawingsContextKey={contextKey}
        savedDrawingsVersion={savedDrawingsVersion}
        onDrawingChange={onDrawingChange}
        onDrawingToolComplete={onDrawingToolComplete}
        onLoadOlderCandles={async () => ({
          success: true,
          data: {
            annotations: [],
            candles: [],
            economicCalendarEvents: [],
            from: null,
          },
        })}
      />
    </LocalizationProvider>
  )
}

describe("MarketChartCanvas saved drawing sync", () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    chartFixture.overlays.splice(0)
    vi.clearAllMocks()
  })

  it("adds remote drawings without discarding a trend-line draft or local drawing controls", async () => {
    vi.stubGlobal("ResizeObserver", TestResizeObserver)
    const ref = createRef<MarketChartCanvasHandle>()
    const onDrawingChange = vi.fn()
    const onDrawingToolComplete = vi.fn()
    render(renderCanvas(ref, [], 0, onDrawingChange, onDrawingToolComplete))

    await waitFor(() => expect(ref.current).not.toBeNull())
    act(() => {
      ref.current!.setDrawingsVisible(false)
      ref.current!.setDrawingsLocked(true)
      ref.current!.setDrawingMagnet(true)
      ref.current!.setDrawingTool("trend-line")
    })

    const draft = chartFixture.overlays.find(
      (overlay) =>
        typeof overlay.extendData === "object" &&
        overlay.extendData !== null &&
        !("drawingId" in overlay.extendData)
    )
    expect(draft).toBeDefined()
    const firstAnchor = { timestamp: 1_700_000_000_000, value: 100 }
    act(() => {
      chartFixture.overrideOverlay({
        id: draft!.id,
        points: [firstAnchor],
      })
    })
    expect(draft?.points).toEqual([firstAnchor])

    act(() => ref.current!.syncSavedDrawings([savedDrawing]))
    expect(draft?.points).toEqual([firstAnchor])

    const remote = chartFixture.overlays.find(
      (overlay) =>
        typeof overlay.extendData === "object" &&
        overlay.extendData !== null &&
        "drawingId" in overlay.extendData &&
        overlay.extendData.drawingId === savedDrawing.id
    )
    expect(remote).toMatchObject({
      visible: false,
      lock: true,
      mode: "weak_magnet",
    })
    expect(ref.current!.setDrawingsVisible(true)).toBe(true)
    expect(remote?.visible).toBe(true)

    const points = [firstAnchor, { timestamp: 1_700_000_060_000, value: 105 }]
    act(() => {
      chartFixture.overrideOverlay({ id: draft!.id, points })
      const onDrawEnd = draft?.onDrawEnd as
        ((event: { chart: unknown; overlay: unknown }) => void) | undefined
      onDrawEnd?.({ chart: chartFixture.chart, overlay: draft })
    })

    expect(onDrawingChange).toHaveBeenCalledWith(
      expect.objectContaining({
        contextKey,
        overlayId: draft?.id,
        data: expect.objectContaining({
          tool: "trend-line",
          points: [
            { timestamp: firstAnchor.timestamp, price: firstAnchor.value },
            { timestamp: points[1]!.timestamp, price: points[1]!.value },
          ],
        }),
        metadata: null,
      })
    )
    expect(onDrawingToolComplete).toHaveBeenCalledOnce()
  })

  it("reuses a locally saved overlay when catch-up confirms its drawing", async () => {
    vi.stubGlobal("ResizeObserver", TestResizeObserver)
    const ref = createRef<MarketChartCanvasHandle>()
    render(renderCanvas(ref, [], 0, vi.fn(), vi.fn()))

    await waitFor(() => expect(ref.current).not.toBeNull())
    act(() => ref.current!.setDrawingTool("horizontal-line"))

    const localOverlay = chartFixture.overlays.find(
      (overlay) =>
        typeof overlay.extendData === "object" &&
        overlay.extendData !== null &&
        !("drawingId" in overlay.extendData)
    )
    expect(localOverlay).toBeDefined()

    act(() => {
      expect(
        ref.current!.setDrawingPersistenceMetadata(localOverlay!.id as string, {
          drawingId: savedDrawing.id,
          version: savedDrawing.version,
        })
      ).toBe(true)
      ref.current!.syncSavedDrawings([savedDrawing])
    })

    const matchingOverlays = chartFixture.overlays.filter(
      (overlay) =>
        typeof overlay.extendData === "object" &&
        overlay.extendData !== null &&
        "drawingId" in overlay.extendData &&
        overlay.extendData.drawingId === savedDrawing.id
    )
    expect(matchingOverlays).toHaveLength(1)
    expect(matchingOverlays[0]?.id).toBe(localOverlay?.id)
  })
})
