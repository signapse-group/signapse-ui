// @vitest-environment jsdom

import { createRef, useState, useSyncExternalStore } from "react"
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import type { ChartAlerts } from "@/app/[lang]/(main)/market-charts/alerts/live-chart"
import { levelRule } from "@/app/[lang]/(main)/market-charts/alerts/conditions/model"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  registerOverlay,
  type OverlayCreateFiguresCallbackParams,
} from "klinecharts"

const chartFixture = vi.hoisted(() => {
  const overlays: Array<Record<string, unknown>> = []
  const root = document.createElement("div")
  let nextId = 0
  const getDataList = vi.fn<() => { timestamp: number }[]>(() => [])
  const getVisibleRange = vi.fn(() => ({ realFrom: 0, realTo: 0 }))
  const getDom = vi.fn((paneId?: string) => (paneId ? null : root))
  const convertToPixel = vi.fn((points: unknown) => {
    const convert = (point: unknown) => {
      if (!point || typeof point !== "object") return { x: NaN, y: NaN }
      const value = point as { timestamp?: unknown; value?: unknown }
      return { x: value.timestamp, y: value.value }
    }
    return Array.isArray(points) ? points.map(convert) : convert(points)
  })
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
    getDataList,
    getDom,
    getIndicators: vi.fn(() => []),
    getOverlays: vi.fn((filter: Record<string, unknown> = {}) =>
      overlays.filter(
        (overlay) =>
          (!filter.id || overlay.id === filter.id) &&
          (!filter.groupId || overlay.groupId === filter.groupId)
      )
    ),
    getVisibleRange,
    getStyles: vi.fn(() => ({
      crosshair: { horizontal: { features: [] } },
      separator: { size: 1 },
      indicator: { tooltip: { showRule: "always" } },
      yAxis: {
        tickText: { family: "Geist, sans-serif", size: 10, weight: "normal" },
      },
    })),
    getSize: vi.fn(() => ({
      width: 100,
      height: 100,
      left: 0,
      right: 100,
      top: 0,
      bottom: 100,
    })),
    getYAxes: vi.fn(() => []),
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
    convertToPixel,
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

  return {
    chart,
    overlays,
    overrideOverlay,
    root,
    getDom,
    getDataList,
    getVisibleRange,
    convertToPixel,
  }
})

vi.mock("klinecharts", () => ({
  dispose: vi.fn(),
  getSupportedIndicators: vi.fn(() => []),
  getSupportedLocales: vi.fn(() => ["en-US"]),
  init: vi.fn(() => chartFixture.chart),
  registerFigure: vi.fn(),
  registerIndicator: vi.fn(),
  registerLocale: vi.fn(),
  registerOverlay: vi.fn(),
}))
vi.mock("@/components/preference-theme", () => ({
  useTheme: () => ({ resolvedTheme: "dark" }),
}))

import {
  MarketChartCanvas,
  type MarketChartCanvasHandle,
  type MarketChartDrawingChange,
  type MarketChartDrawingSelection,
} from "@/app/[lang]/(main)/market-charts/market-chart-canvas"
import {
  MarketChartDrawingPersistenceQueue,
  type MarketChartDrawingActionResult,
  type MarketChartDrawingPersistenceActions,
} from "@/app/[lang]/(main)/market-charts/market-chart-drawing-persistence"
import type {
  MarketChartAnnotationResponse,
  MarketChartCandleItemResponse,
  MarketChartDrawingMutationResponse,
  MarketChartDrawingResponse,
  MarketChartDrawingSetResponse,
  MarketChartTimeframe,
} from "@/app/lib/market-charts/definitions"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { DrawerTitle } from "@/components/ui/drawer"
import { DrawerContentInOverlay } from "@/components/ui/drawer-content-in-overlay"
import { MARKET_CHART_ANNOTATION_OVERLAY } from "@/app/[lang]/(main)/market-charts/market-chart-annotation-overlay"

const contextKey = "7:11:1h"
const savedDrawing: MarketChartDrawingResponse = {
  id: "00000000-0000-4000-8000-000000000021",
  version: 1,
  createRequestId: null,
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

interface CanvasTestOptions {
  chartAlerts?: ChartAlerts
  assetId?: number
  candles?: MarketChartCandleItemResponse[]
  drawingToolActive?: boolean
  savedDrawingsContextKey?: string | null
  symbol?: string
}

const syntheticBTC1hCanvasOptions: CanvasTestOptions = {
  assetId: 13,
  candles: [
    {
      time: "2026-11-05T00:00:00.000Z",
      open: 100,
      high: 103,
      low: 98,
      close: 102,
      volume: 10,
    },
    {
      time: "2026-11-05T01:00:00.000Z",
      open: 102,
      high: 108,
      low: 101,
      close: 106,
      volume: 12,
    },
  ],
  savedDrawingsContextKey: "7:13:1h",
  symbol: "BTC/USDT",
}

function renderCanvas(
  ref: React.RefObject<MarketChartCanvasHandle | null>,
  savedDrawings: MarketChartDrawingResponse[],
  savedDrawingsVersion: number,
  onDrawingChange: (change: MarketChartDrawingChange) => void,
  onDrawingToolComplete: () => void,
  timeframe: MarketChartTimeframe = "1h",
  onDrawingSelectionChange?: (
    selection: MarketChartDrawingSelection | null
  ) => void,
  options: CanvasTestOptions = {}
) {
  const assetId = options.assetId ?? 11
  const workspaceId = 7

  return (
    <LocalizationProvider locale="vi" dictionary={viDictionary}>
      <MarketChartCanvas
        ref={ref}
        assetId={assetId}
        workspaceId={workspaceId}
        candles={options.candles ?? []}
        dataVersion={0}
        liveQuote={null}
        liveQuoteIsLive={false}
        calendarLayerEnabled={false}
        annotationLayerEnabled={false}
        chartAlerts={options.chartAlerts}
        drawingToolActive={options.drawingToolActive ?? false}
        timeframe={timeframe}
        symbol={options.symbol ?? "MARKET"}
        savedDrawings={savedDrawings}
        savedDrawingsContextKey={options.savedDrawingsContextKey ?? contextKey}
        savedDrawingsVersion={savedDrawingsVersion}
        onDrawingChange={onDrawingChange}
        onDrawingSelectionChange={onDrawingSelectionChange}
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

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function getSavedOverlayIds() {
  return chartFixture.overlays.flatMap((overlay) => {
    const extendData = overlay.extendData
    if (
      typeof extendData !== "object" ||
      extendData === null ||
      !("drawingId" in extendData) ||
      typeof extendData.drawingId !== "string"
    ) {
      return []
    }

    return [extendData.drawingId]
  })
}

function getOverlayIds() {
  return chartFixture.overlays.map((overlay) => String(overlay.id))
}

describe("MarketChartCanvas saved drawing sync", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    chartFixture.overlays.splice(0)
    vi.clearAllMocks()
    chartFixture.getDataList.mockReturnValue([])
    chartFixture.getVisibleRange.mockReturnValue({ realFrom: 0, realTo: 0 })
  })

  it.each([
    ["1h", "2026-12-04T06:00:00.000Z", "2026-12-04T07:00:00.000Z"],
    ["1mo", "2026-12-01T00:00:00.000Z", "2027-01-01T00:00:00.000Z"],
  ] as const)(
    "captures the end of a single visible %s candle",
    async (timeframe, start, end) => {
      vi.stubGlobal("ResizeObserver", TestResizeObserver)
      chartFixture.getDataList.mockReturnValue([
        { timestamp: Date.parse(start) },
      ])
      chartFixture.getVisibleRange.mockReturnValue({
        realFrom: 0.25,
        realTo: 0.75,
      })
      const ref = createRef<MarketChartCanvasHandle>()
      render(renderCanvas(ref, [], 0, vi.fn(), vi.fn(), timeframe))

      await waitFor(() => expect(ref.current).not.toBeNull())
      expect(ref.current!.getVisibleTimeRange()).toEqual({
        visibleFrom: start,
        visibleTo: end,
      })
    }
  )

  it("removes hidden price legends and restores the same configured instance", () => {
    vi.stubGlobal("ResizeObserver", TestResizeObserver)
    const ref = createRef<MarketChartCanvasHandle>()
    render(renderCanvas(ref, [], 0, vi.fn(), vi.fn()))
    const chart = chartFixture.chart
    const original = chart.getIndicators
    const ma = {
      id: "ma-1",
      name: "MA",
      visible: true,
      calcParams: [8, 21],
    } as const
    const config = { ...ma, calcParams: [...ma.calcParams] }
    const remove = vi.fn()
    const create = vi.fn(() => ma.id)
    try {
      chart.removeIndicator = remove
      chart.createIndicator = create
      chart.getIndicators = ({ name }: { name?: string } = {}) =>
        name ? [] : [{ ...ma, paneId: "candle_pane" }]
      act(() => {
        ref.current!.setIndicators([{ ...config, visible: false }])
      })
      expect(remove).toHaveBeenCalledWith({ id: ma.id })
      expect(create).not.toHaveBeenCalled()
      chart.getIndicators = original
      act(() => {
        ref.current!.setIndicators([config])
      })
      expect(create).toHaveBeenCalledWith(expect.objectContaining(config), true)
    } finally {
      chart.getIndicators = original
      delete chart.removeIndicator
      delete chart.createIndicator
    }
  })

  it("reserves candle space when six indicator panes share a short chart", () => {
    vi.stubGlobal("ResizeObserver", TestResizeObserver)
    const ref = createRef<MarketChartCanvasHandle>()
    render(renderCanvas(ref, [], 0, vi.fn(), vi.fn()))
    const panes: { name: string; paneId: string }[] = []
    const heights = new Map<string, number>()
    let height = 449
    const chart = chartFixture.chart
    const original = { ...chart }
    try {
      Object.assign(chart, {
        resize: () => {
          height = 1200
        },
        getSize: (id?: string) => ({
          height: id === "x_axis_pane" ? 24 : height,
        }),
        getIndicators: ({ name }: { name?: string } = {}) =>
          panes.filter((pane) => !name || pane.name === name),
        createIndicator: (pane: (typeof panes)[number]) => panes.push(pane),
        setPaneOptions: ({
          id,
          height,
          minHeight,
        }: {
          id: string
          height?: number
          minHeight: number
        }) => {
          if (height) heights.set(id, Math.max(height, minHeight))
        },
      })
      act(() => {
        ref.current!.setIndicators(
          (["MA", "MACD", "RSI", "KDJ", "ATR", "DMI", "VOL"] as const).map(
            (name) => ({
              name,
              id: name.toLowerCase(),
              visible: true,
              calcParams: [],
            })
          )
        )
      })
      expect(heights.size).toBe(6)
      const available = height - 24 - 6
      const used = [...heights.values()].reduce((sum, value) => sum + value, 0)
      expect(available - used).toBeGreaterThanOrEqual(available * 0.45)
      act(() => ref.current!.resize())
      expect(heights.get("market-chart-volume-vol")).toBe(92)
      expect(heights.get("market-chart-indicator-rsi")).toBe(96)
    } finally {
      delete chart.createIndicator
      Object.assign(chart, original)
    }
  })

  it("discards an Arrow Marker draft with coincident anchors without saving", async () => {
    vi.stubGlobal("ResizeObserver", TestResizeObserver)
    const ref = createRef<MarketChartCanvasHandle>()
    const onDrawingChange = vi.fn()
    const onDrawingToolComplete = vi.fn()
    render(renderCanvas(ref, [], 0, onDrawingChange, onDrawingToolComplete))

    await waitFor(() => expect(ref.current).not.toBeNull())
    act(() => {
      ref.current!.setDrawingTool("arrow-marker")
      const draft = chartFixture.overlays.find(
        ({ name }) => name === "signapseArrowMarker"
      )!
      const anchor = { timestamp: 1_700_000_000_000, value: 100 }
      draft.points = [anchor, { ...anchor }]
      const onDrawEnd = draft.onDrawEnd as (event: {
        chart: unknown
        overlay: unknown
      }) => void
      onDrawEnd({ chart: chartFixture.chart, overlay: draft })
    })

    expect(chartFixture.overlays).toHaveLength(0)
    expect(onDrawingChange).not.toHaveBeenCalled()
    expect(onDrawingToolComplete).toHaveBeenCalledTimes(1)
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

  it("completes a synthetic BTC/USDT 1H trend line and selects the new drawing", async () => {
    vi.stubGlobal("ResizeObserver", TestResizeObserver)
    const candles = syntheticBTC1hCanvasOptions.candles!
    const originalCandles = candles.map((candle) => ({ ...candle }))
    const ref = createRef<MarketChartCanvasHandle>()
    const onDrawingChange = vi.fn()
    const onDrawingSelectionChange = vi.fn()
    const onDrawingToolComplete = vi.fn()
    render(
      renderCanvas(
        ref,
        [],
        0,
        onDrawingChange,
        onDrawingToolComplete,
        "1h",
        onDrawingSelectionChange,
        syntheticBTC1hCanvasOptions
      )
    )

    await waitFor(() => expect(ref.current).not.toBeNull())
    act(() => ref.current!.setDrawingTool("trend-line"))

    const draft = chartFixture.overlays.find(
      (overlay) =>
        typeof overlay.extendData === "object" &&
        overlay.extendData !== null &&
        !("drawingId" in overlay.extendData)
    )
    expect(draft).toBeDefined()
    const points = [
      { timestamp: Date.parse(candles[0]!.time), value: 100 },
      { timestamp: Date.parse(candles[1]!.time), value: 105 },
    ]
    const resetData = chartFixture.chart.resetData as ReturnType<typeof vi.fn>
    const resetDataCalls = resetData.mock.calls.length
    act(() => {
      chartFixture.overrideOverlay({ id: draft!.id, points })
      const onDrawEnd = draft!.onDrawEnd as (event: {
        chart: unknown
        overlay: unknown
      }) => void
      onDrawEnd({ chart: chartFixture.chart, overlay: draft })
    })

    expect(onDrawingChange).toHaveBeenCalledWith(
      expect.objectContaining({
        contextKey: "7:13:1h",
        overlayId: draft!.id,
        data: expect.objectContaining({
          tool: "trend-line",
          points: [
            { timestamp: points[0]!.timestamp, price: points[0]!.value },
            { timestamp: points[1]!.timestamp, price: points[1]!.value },
          ],
        }),
      })
    )
    expect(onDrawingSelectionChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: draft!.id })
    )
    expect(onDrawingToolComplete).toHaveBeenCalledOnce()
    expect(resetData).toHaveBeenCalledTimes(resetDataCalls)
    expect(candles).toEqual(originalCandles)
  })

  it("cancels a draft on tool change and Escape without changing BTC/USDT 1H candles", async () => {
    vi.stubGlobal("ResizeObserver", TestResizeObserver)
    const candles = syntheticBTC1hCanvasOptions.candles!
    const originalCandles = candles.map((candle) => ({ ...candle }))
    const ref = createRef<MarketChartCanvasHandle>()
    const onDrawingChange = vi.fn()
    const onDrawingToolComplete = vi.fn()
    render(
      renderCanvas(
        ref,
        [],
        0,
        onDrawingChange,
        onDrawingToolComplete,
        "1h",
        undefined,
        {
          ...syntheticBTC1hCanvasOptions,
          drawingToolActive: true,
        }
      )
    )

    await waitFor(() => expect(ref.current).not.toBeNull())
    act(() => ref.current!.setDrawingTool("trend-line"))
    const firstDraft = chartFixture.overlays.find(
      (overlay) =>
        typeof overlay.extendData === "object" &&
        overlay.extendData !== null &&
        !("drawingId" in overlay.extendData)
    )
    expect(firstDraft).toBeDefined()
    const firstDraftId = String(firstDraft!.id)
    act(() => {
      chartFixture.overrideOverlay({
        id: firstDraftId,
        points: [{ timestamp: Date.parse(candles[0]!.time), value: 100 }],
      })
      ref.current!.setDrawingTool("horizontal-line")
    })

    expect(chartFixture.overlays.some(({ id }) => id === firstDraftId)).toBe(
      false
    )
    const replacementDraft = chartFixture.overlays.find(
      (overlay) =>
        typeof overlay.extendData === "object" &&
        overlay.extendData !== null &&
        !("drawingId" in overlay.extendData)
    )
    expect(replacementDraft?.extendData).toMatchObject({
      tool: "horizontal-line",
    })
    expect(chartFixture.overlays).toHaveLength(1)
    expect(onDrawingChange).not.toHaveBeenCalled()

    fireEvent.keyDown(window, { key: "Escape" })

    expect(chartFixture.overlays).toHaveLength(0)
    expect(onDrawingChange).not.toHaveBeenCalled()
    expect(onDrawingToolComplete).toHaveBeenCalledOnce()
    expect(candles).toEqual(originalCandles)
  })

  it("clears a drawing on alert selection and allows reselecting the same drawing without deleting it", async () => {
    vi.stubGlobal("ResizeObserver", TestResizeObserver)
    const pane = document.createElement("div")
    chartFixture.getDom.mockImplementation((id) =>
      id ? pane : chartFixture.root
    )
    const ref = createRef<MarketChartCanvasHandle>()
    const selection = vi.fn()
    const focus = vi.fn()
    const chartAlerts: ChartAlerts = {
      lang: "vi",
      rows: [
        {
          id: "1",
          name: "BTC",
          asset: "BTC",
          status: "active",
          rule: levelRule("20", "touch"),
          frequency: "once",
          cooldown: "off",
          telegram: false,
        },
      ],
      selected: null,
      focus,
      change: vi.fn(),
      cancelPick: vi.fn(),
    }
    const canvas = (drawingToolActive: boolean) =>
      renderCanvas(ref, [], 0, vi.fn(), vi.fn(), "1h", selection, {
        chartAlerts,
        drawingToolActive,
      })
    try {
      const { rerender } = render(canvas(false))
      await waitFor(() =>
        expect(pane.querySelector("button[aria-pressed]")).not.toBeNull()
      )
      act(() => ref.current!.syncSavedDrawings([savedDrawing]))
      const overlay = chartFixture.overlays.find((o) => o.onSelected) as {
        id: string
        onSelected: (e: unknown) => void
        onClick: (e: unknown) => void
      }
      act(() => overlay.onSelected({ overlay }))
      expect(selection).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: overlay.id })
      )
      fireEvent.click(pane.querySelector("button[aria-pressed]")!)
      expect(selection).toHaveBeenLastCalledWith(null)
      expect(focus).toHaveBeenCalledWith(chartAlerts.rows[0])
      act(() => overlay.onClick({ overlay }))
      expect(selection).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: overlay.id })
      )
      expect(chartFixture.overlays).toContain(overlay)
      rerender(canvas(true))
      expect(pane.querySelector("button[aria-pressed]")).toBeNull()
    } finally {
      chartFixture.getDom.mockImplementation((id) =>
        id ? null : chartFixture.root
      )
    }
  })

  it("keeps the current selection when another saved drawing changes remotely", async () => {
    vi.stubGlobal("ResizeObserver", TestResizeObserver)
    const ref = createRef<MarketChartCanvasHandle>()
    const onDrawingSelectionChange = vi.fn()
    const selectedDrawing = {
      ...savedDrawing,
      id: "00000000-0000-4000-8000-000000000022",
    }
    const remoteDrawing = {
      ...savedDrawing,
      id: "00000000-0000-4000-8000-000000000023",
    }
    const updatedRemoteDrawing = {
      ...remoteDrawing,
      version: 2,
      data: {
        ...remoteDrawing.data,
        points: [{ timestamp: 1_700_000_120_000, price: 125 }],
        style: { color: "blue" as const, size: 4 as const },
      },
    }
    render(
      renderCanvas(ref, [], 0, vi.fn(), vi.fn(), "1h", onDrawingSelectionChange)
    )

    await waitFor(() => expect(ref.current).not.toBeNull())
    act(() => ref.current!.syncSavedDrawings([selectedDrawing, remoteDrawing]))
    const selectedOverlay = chartFixture.overlays.find(
      (overlay) =>
        typeof overlay.extendData === "object" &&
        overlay.extendData !== null &&
        "drawingId" in overlay.extendData &&
        overlay.extendData.drawingId === selectedDrawing.id
    )
    expect(selectedOverlay).toBeDefined()
    const onSelected = selectedOverlay?.onSelected as
      ((event: { chart: unknown; overlay: unknown }) => void) | undefined
    act(() =>
      onSelected?.({ chart: chartFixture.chart, overlay: selectedOverlay })
    )
    expect(onDrawingSelectionChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: selectedOverlay?.id })
    )
    onDrawingSelectionChange.mockClear()

    act(() =>
      ref.current!.syncSavedDrawings([selectedDrawing, updatedRemoteDrawing])
    )

    expect(onDrawingSelectionChange).not.toHaveBeenCalled()
    expect(selectedOverlay).toBeDefined()
    expect(
      chartFixture.overlays.find(
        (overlay) =>
          typeof overlay.extendData === "object" &&
          overlay.extendData !== null &&
          "drawingId" in overlay.extendData &&
          overlay.extendData.drawingId === remoteDrawing.id
      )?.points
    ).toEqual([{ timestamp: 1_700_000_120_000, value: 125 }])
  })

  it("does not select a remotely updated drawing when nothing is selected", async () => {
    vi.stubGlobal("ResizeObserver", TestResizeObserver)
    const ref = createRef<MarketChartCanvasHandle>()
    const onDrawingSelectionChange = vi.fn()
    const remoteDrawing = { ...savedDrawing }
    const updatedRemoteDrawing = {
      ...remoteDrawing,
      version: 2,
      data: {
        ...remoteDrawing.data,
        points: [{ timestamp: 1_700_000_120_000, price: 125 }],
      },
    }
    render(
      renderCanvas(ref, [], 0, vi.fn(), vi.fn(), "1h", onDrawingSelectionChange)
    )

    await waitFor(() => expect(ref.current).not.toBeNull())
    act(() => ref.current!.syncSavedDrawings([remoteDrawing]))
    onDrawingSelectionChange.mockClear()

    act(() => ref.current!.syncSavedDrawings([updatedRemoteDrawing]))

    expect(onDrawingSelectionChange).not.toHaveBeenCalled()
  })

  it("captures only saved drawings whose rendered geometry intersects the viewport", async () => {
    vi.stubGlobal("ResizeObserver", TestResizeObserver)
    const ref = createRef<MarketChartCanvasHandle>()
    const drawings: MarketChartDrawingResponse[] = [
      {
        ...savedDrawing,
        data: {
          ...savedDrawing.data,
          tool: "horizontal-line",
          points: [{ timestamp: -10, price: 50 }],
        },
      },
      {
        ...savedDrawing,
        id: "00000000-0000-4000-8000-000000000022",
        data: {
          ...savedDrawing.data,
          tool: "trend-line",
          points: [
            { timestamp: -10, price: -10 },
            { timestamp: 110, price: 110 },
          ],
        },
      },
      {
        ...savedDrawing,
        id: "00000000-0000-4000-8000-000000000023",
        data: {
          ...savedDrawing.data,
          tool: "vertical-line",
          points: [{ timestamp: 50, price: -10 }],
        },
      },
      ...[120, -20, 140, -40, 160].map((price, index) => ({
        ...savedDrawing,
        id: `00000000-0000-4000-8000-${String(index + 24).padStart(12, "0")}`,
        data: {
          ...savedDrawing.data,
          tool: "horizontal-line" as const,
          points: [{ timestamp: -10, price }],
        },
      })),
    ]
    render(renderCanvas(ref, drawings, 1, vi.fn(), vi.fn()))

    await waitFor(() => expect(ref.current).not.toBeNull())
    const selectedOverlay = chartFixture.overlays.find(
      (overlay) =>
        typeof overlay.extendData === "object" &&
        overlay.extendData !== null &&
        "drawingId" in overlay.extendData &&
        overlay.extendData.drawingId === drawings[0]?.id
    )
    const onSelected = selectedOverlay?.onSelected as
      ((event: { chart: unknown; overlay: unknown }) => void) | undefined
    act(() =>
      onSelected?.({ chart: chartFixture.chart, overlay: selectedOverlay })
    )

    expect(ref.current!.getDrawingContextSnapshot(drawings)).toEqual({
      visibleDrawingReferences: drawings.slice(0, 3).map(({ id, version }) => ({
        drawingId: id,
        version,
      })),
      selectedDrawingReference: {
        drawingId: drawings[0]!.id,
        version: drawings[0]!.version,
      },
    })

    act(() => ref.current!.setDrawingsVisible(false))
    expect(ref.current!.getDrawingContextSnapshot(drawings)).toMatchObject({
      visibleDrawingReferences: [],
    })
  })

  it("reports the most recent hand-drawn drawing only after local persistence", async () => {
    vi.stubGlobal("ResizeObserver", TestResizeObserver)
    const ref = createRef<MarketChartCanvasHandle>()
    render(renderCanvas(ref, [], 0, vi.fn(), vi.fn()))

    await waitFor(() => expect(ref.current).not.toBeNull())
    act(() => ref.current!.setDrawingTool("horizontal-line"))
    const draft = chartFixture.overlays.find(
      (overlay) =>
        typeof overlay.extendData === "object" &&
        overlay.extendData !== null &&
        !("drawingId" in overlay.extendData)
    )
    expect(draft).toBeDefined()
    act(() => {
      chartFixture.overrideOverlay({
        id: draft!.id,
        points: [{ timestamp: 50, value: 50 }],
      })
      const onDrawEnd = draft?.onDrawEnd as
        ((event: { chart: unknown; overlay: unknown }) => void) | undefined
      onDrawEnd?.({ chart: chartFixture.chart, overlay: draft })
    })
    expect(ref.current!.getDrawingContextSnapshot([])).toEqual({
      visibleDrawingReferences: [],
    })

    act(() =>
      ref.current!.setDrawingPersistenceMetadata(draft!.id as string, {
        drawingId: savedDrawing.id,
        version: savedDrawing.version,
      })
    )
    expect(
      ref.current!.getDrawingContextSnapshot([savedDrawing])
    ).toMatchObject({
      mostRecentHandDrawnReference: {
        drawingId: savedDrawing.id,
        version: savedDrawing.version,
      },
    })

    const receivedInAnotherTab = {
      ...savedDrawing,
      id: "00000000-0000-4000-8000-000000000024",
    }
    act(() => {
      ref.current!.clearDrawings()
      ref.current!.syncSavedDrawings([receivedInAnotherTab])
    })
    expect(
      ref.current!.getDrawingContextSnapshot([receivedInAnotherTab])
    ).not.toHaveProperty("mostRecentHandDrawnReference")
  })

  it.each(["local", "remote"] as const)(
    "removes saved overlays after a %s clear",
    async (source) => {
      vi.stubGlobal("ResizeObserver", TestResizeObserver)
      const context = { workspaceId: 7, assetId: 11, timeframe: "1h" as const }
      const queue = new MarketChartDrawingPersistenceQueue(context, {
        load: vi
          .fn<MarketChartDrawingPersistenceActions["load"]>()
          .mockResolvedValueOnce({
            success: true,
            data: { revision: 1, drawings: [savedDrawing] },
          })
          .mockResolvedValue({
            success: true,
            data: { revision: 2, drawings: [] },
          }),
        clear: vi
          .fn()
          .mockResolvedValue({ success: true, data: { revision: 2 } }),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      })
      const ref = createRef<MarketChartCanvasHandle>()
      function Chart() {
        const { drawings, hydrationVersion } = useSyncExternalStore(
          queue.subscribe,
          queue.getSnapshot
        )
        return renderCanvas(ref, drawings, hydrationVersion, vi.fn(), vi.fn())
      }
      render(<Chart />)
      await act(async () => {
        await queue.load()
      })
      expect(getSavedOverlayIds()).toEqual([savedDrawing.id])

      await act(async () => {
        if (source === "local") {
          expect(await queue.clearAll()).toEqual({ status: "saved" })
        } else {
          queue.acceptChangedDrawing({ ...context, revision: 2 })
        }
      })
      expect(getSavedOverlayIds()).toEqual([])
      queue.dispose()
    }
  )

  it.each(["update", "delete"] as const)(
    "keeps a locally dragged drawing when a remote %s arrives before release",
    async (remoteChange) => {
      vi.stubGlobal("ResizeObserver", TestResizeObserver)
      const ref = createRef<MarketChartCanvasHandle>()
      let currentSet: MarketChartDrawingSetResponse = {
        revision: 1,
        drawings: [savedDrawing],
      }
      const mutationResponse =
        deferred<
          MarketChartDrawingActionResult<MarketChartDrawingMutationResponse>
        >()
      const actions: MarketChartDrawingPersistenceActions = {
        load: vi.fn(async () => ({ success: true as const, data: currentSet })),
        create: vi.fn(async () => ({
          success: true as const,
          data: { drawingId: savedDrawing.id, version: 1, revision: 1 },
        })),
        update: vi.fn(() => mutationResponse.promise),
        delete: vi.fn(async () => ({
          success: true as const,
          data: { revision: 3 },
        })),
        clear: vi.fn(async () => ({
          success: true as const,
          data: { revision: 4 },
        })),
      }
      const requestId = "f8a0bcb7-e3ce-4f2f-a386-163b6ae68c29"
      const queue = new MarketChartDrawingPersistenceQueue(
        { workspaceId: 7, assetId: 11, timeframe: "1h" },
        actions,
        {
          onMetadataChange(overlayId, metadata) {
            ref.current?.setDrawingPersistenceMetadata(overlayId, metadata)
          },
          onReplaceDrawing(overlayId, drawing) {
            ref.current?.replaceDrawing(overlayId, drawing)
          },
        },
        () => requestId
      )
      const onDrawingChange = (change: MarketChartDrawingChange) => {
        queue.save(change.overlayId, change.data, change.metadata)
      }
      let view: ReturnType<typeof render> | null = null
      const updateCanvas = () => {
        const snapshot = queue.getSnapshot()
        view?.rerender(
          renderCanvas(
            ref,
            snapshot.drawings,
            snapshot.hydrationVersion,
            onDrawingChange,
            vi.fn()
          )
        )
      }
      queue.subscribe(updateCanvas)
      view = render(renderCanvas(ref, [], 0, onDrawingChange, vi.fn()))
      await act(async () => {
        await queue.load()
      })

      const overlay = chartFixture.overlays.find(
        (candidate) =>
          typeof candidate.extendData === "object" &&
          candidate.extendData !== null &&
          "drawingId" in candidate.extendData &&
          candidate.extendData.drawingId === savedDrawing.id
      )
      expect(overlay).toBeDefined()
      const onPressedMoveStart = overlay?.onPressedMoveStart as
        ((event: { chart: unknown; overlay: unknown }) => void) | undefined
      const onPressedMoveEnd = overlay?.onPressedMoveEnd as
        ((event: { chart: unknown; overlay: unknown }) => void) | undefined
      const localPoint = { timestamp: 1_700_000_180_000, value: 140 }
      act(() => {
        onPressedMoveStart?.({ chart: chartFixture.chart, overlay })
        chartFixture.overrideOverlay({ id: overlay?.id, points: [localPoint] })
      })

      const remoteDrawing = {
        ...savedDrawing,
        version: 2,
        data: {
          ...savedDrawing.data,
          points: [{ timestamp: 1_700_000_120_000, price: 125 }],
          style: { color: "blue" as const, size: 4 as const },
        },
      }
      currentSet =
        remoteChange === "update"
          ? { revision: 2, drawings: [remoteDrawing] }
          : { revision: 2, drawings: [] }
      act(() => {
        expect(
          queue.acceptChangedDrawing({
            workspaceId: 7,
            assetId: 11,
            timeframe: "1h",
            revision: 2,
          })
        ).toBe(true)
      })

      await waitFor(() => expect(queue.getSnapshot().revision).toBe(2))
      expect(overlay?.points).toEqual([localPoint])
      expect(chartFixture.overlays).toContain(overlay)

      act(() => onPressedMoveEnd?.({ chart: chartFixture.chart, overlay }))
      await waitFor(() => expect(actions.update).toHaveBeenCalledOnce())
      expect(actions.update).toHaveBeenCalledWith(
        expect.objectContaining({ expectedVersion: savedDrawing.version })
      )
      mutationResponse.resolve({
        success: false,
        error: "Drawing changed",
        code: "DRAWING_VERSION_CONFLICT",
      })

      await waitFor(() =>
        expect(queue.getSnapshot().conflict?.latestLoaded).toBe(true)
      )
      expect(queue.getSnapshot().conflict).toMatchObject({
        latestDrawing: remoteChange === "update" ? remoteDrawing : null,
        localData: {
          points: [
            { timestamp: localPoint.timestamp, price: localPoint.value },
          ],
        },
      })
      expect(overlay?.points).toEqual([localPoint])
      queue.dispose()
    }
  )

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

  it.each(["event", "catch-up"] as const)(
    "reuses the pending overlay when %s confirms its create request before POST completes",
    async (delivery) => {
      vi.stubGlobal("ResizeObserver", TestResizeObserver)
      const ref = createRef<MarketChartCanvasHandle>()
      const createResponse =
        deferred<
          MarketChartDrawingActionResult<MarketChartDrawingMutationResponse>
        >()
      const requestId = "f8a0bcb7-e3ce-4f2f-a386-163b6ae68c29"
      const localId = "00000000-0000-4000-8000-000000000031"
      const remoteId = "00000000-0000-4000-8000-000000000032"
      const context = { workspaceId: 7, assetId: 11, timeframe: "1h" as const }
      let currentSet: MarketChartDrawingSetResponse = {
        revision: 0,
        drawings: [],
      }
      const actions: MarketChartDrawingPersistenceActions = {
        load: vi.fn(async () => ({ success: true as const, data: currentSet })),
        create: vi.fn(() => createResponse.promise),
        update: vi.fn(async () => ({
          success: true as const,
          data: { drawingId: localId, version: 2, revision: 3 },
        })),
        delete: vi.fn(async () => ({
          success: true as const,
          data: { revision: 3 },
        })),
        clear: vi.fn(async () => ({
          success: true as const,
          data: { revision: 4 },
        })),
      }
      const queue = new MarketChartDrawingPersistenceQueue(
        context,
        actions,
        {
          onMetadataChange(overlayId, metadata) {
            ref.current?.setDrawingPersistenceMetadata(overlayId, metadata)
          },
          onReplaceDrawing(overlayId, drawing) {
            ref.current?.replaceDrawing(overlayId, drawing)
          },
        },
        () => requestId
      )
      let view: ReturnType<typeof render> | null = null
      const updateCanvas = () => {
        const snapshot = queue.getSnapshot()
        view?.rerender(
          renderCanvas(
            ref,
            snapshot.drawings,
            snapshot.hydrationVersion,
            onDrawingChange,
            vi.fn()
          )
        )
      }
      const onDrawingChange = (change: MarketChartDrawingChange) => {
        drawingData.current = change.data
        queue.save(change.overlayId, change.data, change.metadata)
      }
      const drawingData: {
        current: MarketChartDrawingResponse["data"] | null
      } = {
        current: null,
      }
      queue.subscribe(updateCanvas)
      view = render(renderCanvas(ref, [], 0, onDrawingChange, vi.fn()))

      await waitFor(() => expect(ref.current).not.toBeNull())
      await act(async () => {
        await queue.load()
      })
      act(() => ref.current!.setDrawingTool("trend-line"))

      const localOverlay = chartFixture.overlays.find(
        (overlay) =>
          typeof overlay.extendData === "object" &&
          overlay.extendData !== null &&
          !("drawingId" in overlay.extendData)
      )
      expect(localOverlay).toBeDefined()
      const localOverlayId = String(localOverlay!.id)
      const points = [
        { timestamp: 1_700_000_000_000, value: 100 },
        { timestamp: 1_700_000_060_000, value: 105 },
      ]
      act(() => {
        chartFixture.overrideOverlay({ id: localOverlay!.id, points })
        const onDrawEnd = localOverlay?.onDrawEnd as
          ((event: { chart: unknown; overlay: unknown }) => void) | undefined
        onDrawEnd?.({ chart: chartFixture.chart, overlay: localOverlay })
      })
      await waitFor(() => expect(actions.create).toHaveBeenCalledOnce())
      if (!drawingData.current) throw new Error("Drawing data was not captured")

      const localDrawing: MarketChartDrawingResponse = {
        id: localId,
        version: 1,
        createRequestId: requestId,
        data: drawingData.current,
      }
      const remoteDrawing: MarketChartDrawingResponse = {
        ...localDrawing,
        id: remoteId,
        createRequestId: "c7a95873-ef7c-4897-b3c7-5e5c297bf100",
      }
      const localEvent = {
        ...context,
        revision: 1,
        drawing: localDrawing,
      }

      if (delivery === "event") {
        act(() => queue.acceptCreatedDrawing(localEvent))
        await waitFor(() => expect(getSavedOverlayIds()).toEqual([localId]))
        expect(getOverlayIds()).toHaveLength(1)
        act(() => queue.acceptCreatedDrawing(localEvent))
        expect(getSavedOverlayIds()).toEqual([localId])
        expect(getOverlayIds()).toHaveLength(1)
        act(() =>
          queue.acceptCreatedDrawing({
            ...context,
            revision: 2,
            drawing: remoteDrawing,
          })
        )
      } else {
        currentSet = { revision: 2, drawings: [remoteDrawing, localDrawing] }
        await act(async () => {
          await queue.load({ hydrate: false, silent: true })
        })
      }

      await waitFor(() =>
        expect(getSavedOverlayIds()).toEqual([localId, remoteId])
      )
      expect(getOverlayIds()).toHaveLength(2)
      expect(queue.getSnapshot().isSaving).toBe(true)

      if (delivery === "event") {
        act(() =>
          queue.remove(localOverlayId, drawingData.current!, {
            drawingId: localId,
            version: 1,
          })
        )
        await waitFor(() => expect(getSavedOverlayIds()).toEqual([remoteId]))
        expect(getOverlayIds()).toHaveLength(1)
        expect(actions.delete).not.toHaveBeenCalled()
      }

      await act(async () => {
        createResponse.resolve({
          success: true,
          data: { drawingId: localId, version: 1, revision: 1 },
        })
        await createResponse.promise
      })
      await waitFor(() =>
        expect(queue.getSnapshot().hasUnsavedChanges).toBe(false)
      )

      if (delivery === "event") {
        await waitFor(() => expect(actions.delete).toHaveBeenCalledOnce())
        expect(actions.delete).toHaveBeenCalledWith(
          expect.objectContaining({ drawingId: localId })
        )
        expect(getSavedOverlayIds()).toEqual([remoteId])
        expect(getOverlayIds()).toHaveLength(1)
      } else {
        expect(getSavedOverlayIds()).toEqual([localId, remoteId])
        expect(getOverlayIds()).toHaveLength(2)
      }

      queue.dispose()
      view?.unmount()
    }
  )
})

describe("MarketChartCanvas annotation detail", () => {
  const getAnimations = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "getAnimations"
  )
  const event: MarketChartAnnotationResponse = {
    id: "hot-event",
    assetId: 11,
    time: "1970-01-01T00:00:25.000Z",
    annotationType: "HOT_EVENT",
    hotEvent: {
      eventId: 1,
      title: "Gold moves",
      summary: null,
      direction: "BULLISH",
      severity: null,
      confidence: null,
      topMarketReaction: null,
      marketReactions: [],
      evidence: [],
      links: { eventDetail: "/events/1" },
    },
    warmEpisode: null,
  }

  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, "getAnimations", {
      configurable: true,
      value: () => [],
    })
  })

  afterEach(() => {
    cleanup()
    if (getAnimations) {
      Object.defineProperty(
        HTMLElement.prototype,
        "getAnimations",
        getAnimations
      )
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, "getAnimations")
    }
    vi.unstubAllGlobals()
    chartFixture.overlays.splice(0)
    chartFixture.getDom.mockImplementation((paneId) =>
      paneId ? null : chartFixture.root
    )
    chartFixture.getDataList.mockReturnValue([])
    chartFixture.getVisibleRange.mockReturnValue({ realFrom: 0, realTo: 0 })
  })

  it.each([
    [390, "drawer-popup"],
    [767, "drawer-popup"],
    [768, "popover-content"],
  ])(
    "shares one overlay between event and calendar detail at %i px",
    async (width, slot) => {
      vi.stubGlobal("ResizeObserver", TestResizeObserver)
      vi.stubGlobal("matchMedia", (query: string) => ({
        matches: query === "(min-width: 768px)" && width >= 768,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }))

      const longDescription =
        "Synthetic, non-personal economic calendar detail for regression coverage. "
          .repeat(12)
          .slice(0, 445)
      expect(longDescription).toHaveLength(445)

      const pane = document.createElement("div")
      pane.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100)
      chartFixture.getDom.mockImplementation((paneId) =>
        paneId ? pane : chartFixture.root
      )
      chartFixture.getDataList.mockReturnValue([
        { timestamp: 25 },
        { timestamp: 26 },
      ])
      chartFixture.getVisibleRange.mockReturnValue({ realFrom: 0, realTo: 2 })

      function Chart({
        annotationDetailSuspended,
      }: {
        annotationDetailSuspended: boolean
      }) {
        const [selectedId, setSelectedId] = useState<string | null>(null)
        return (
          <LocalizationProvider locale="vi" dictionary={viDictionary}>
            <MarketChartCanvas
              assetId={11}
              workspaceId={7}
              candles={[]}
              dataVersion={0}
              liveQuote={null}
              liveQuoteIsLive={false}
              calendarLayerEnabled
              calendarEventGroups={[
                {
                  id: "calendar-group",
                  time: 26,
                  anchorPrice: 40,
                  priority: "normal",
                  events: [
                    {
                      id: 2,
                      time: "1970-01-01T00:00:00.026Z",
                      title: "US Natural Gas Storage",
                      currencyCode: "USD",
                      impact: "HIGH",
                      status: "PENDING",
                      description: longDescription,
                    },
                    {
                      id: 3,
                      time: "1970-01-01T00:00:00.026Z",
                      title: "US CPI",
                      currencyCode: "USD",
                      impact: "HIGH",
                      status: "PENDING",
                      description: "Synthetic second grouped release.",
                    },
                  ],
                },
                {
                  id: "calendar-future",
                  time: 27,
                  anchorPrice: 40,
                  priority: "normal",
                  events: [
                    {
                      id: 1,
                      time: "1970-01-01T00:00:00.027Z",
                      title: "US jobs release",
                      currencyCode: "USD",
                      impact: "HIGH",
                      status: "PENDING",
                      description: longDescription,
                    },
                  ],
                },
              ]}
              annotationLayerEnabled
              timeframe="1h"
              annotationGroups={[
                {
                  id: "hot-first",
                  time: 25,
                  anchorPrice: 40,
                  direction: "BULLISH",
                  annotations: [event],
                  priority: "normal",
                },
                {
                  id: "hot-second",
                  time: 26,
                  anchorPrice: 40,
                  direction: "MIXED",
                  annotations: [event, { ...event, id: "hot-event-2" }],
                  priority: "high",
                },
              ]}
              selectedAnnotationGroupId={selectedId}
              onAnnotationSelect={setSelectedId}
              onAnnotationClose={() => setSelectedId(null)}
              annotationDetailSuspended={annotationDetailSuspended}
              renderAnnotationDetail={(group, isMobile) =>
                isMobile ? (
                  <DrawerContentInOverlay>
                    <DrawerTitle>{group.id} selected</DrawerTitle>
                  </DrawerContentInOverlay>
                ) : (
                  `${group.id} selected`
                )
              }
              onLoadOlderCandles={vi.fn()}
            />
          </LocalizationProvider>
        )
      }

      const view = render(<Chart annotationDetailSuspended={false} />)
      const user = userEvent.setup()
      const overlays = chartFixture.overlays.filter(
        ({ name }) => name === MARKET_CHART_ANNOTATION_OVERLAY
      )
      expect(overlays).toHaveLength(1)
      const template = vi
        .mocked(registerOverlay)
        .mock.calls.find(
          ([options]) => options.name === MARKET_CHART_ANNOTATION_OVERLAY
        )?.[0]
      const overlay =
        overlays[0] as unknown as OverlayCreateFiguresCallbackParams<unknown>["overlay"]
      const chart =
        chartFixture.chart as unknown as OverlayCreateFiguresCallbackParams<unknown>["chart"]
      const draw = (pan = 0) =>
        template?.createPointFigures?.({
          chart,
          overlay,
          coordinates: [],
          bounding: {
            width: 100,
            height: 100,
            left: 0,
            top: 0,
            right: 100,
            bottom: 100,
          },
          xAxis: {
            convertTimestampToPixel: (timestamp: number) =>
              (timestamp - 25) * 30 + 25 + pan,
          } as OverlayCreateFiguresCallbackParams<unknown>["xAxis"],
          yAxis: {
            convertToPixel: (value: number) => value,
          } as OverlayCreateFiguresCallbackParams<unknown>["yAxis"],
        })
      const openCalendarMarker = (x: number) => {
        act(() => {
          const figure = draw(5)
          if (figure && !Array.isArray(figure)) {
            template?.onClick?.({ chart, overlay, figure, x, y: 84 })
          }
        })
        act(() => {
          draw(5)
        })
      }

      act(() => {
        draw()
      })
      const navigator = await screen.findByRole("button", {
        name: /Duyệt mốc sự kiện/,
      })
      expect(screen.getAllByRole("button")).toHaveLength(1)

      const overrideCount = chartFixture.overrideOverlay.mock.calls.length
      let figures: ReturnType<typeof draw>
      act(() => {
        figures = draw(5)
      })
      expect(chartFixture.overrideOverlay).toHaveBeenCalledTimes(overrideCount)
      expect(figures!).toMatchObject({
        attrs: {
          labelFont: "500 10px Geist, sans-serif",
          palette: { SEPARATOR: "#000000" },
          positions: [
            {
              group: { id: "hot-first", direction: "BULLISH" },
              x: 30,
              y: 22,
              countLabel: null,
            },
            {
              group: { id: "hot-second", direction: "MIXED" },
              x: 60,
              y: 22,
              countLabel: "2",
            },
            {
              kind: "calendar",
              group: { id: "calendar-group" },
              x: 60,
              y: 84,
              countLabel: "2",
            },
            {
              kind: "calendar",
              group: { id: "calendar-future" },
              x: 90,
              y: 84,
              countLabel: null,
            },
          ],
        },
      })

      act(() => {
        if (figures && !Array.isArray(figures)) {
          template?.onClick?.({ chart, overlay, figure: figures, x: 30, y: 22 })
        }
      })
      act(() => {
        draw(5)
      })
      const detail = await screen.findByText("hot-first selected")
      expect(detail.closest(`[data-slot="${slot}"]`)).toBeInTheDocument()
      view.rerender(<Chart annotationDetailSuspended />)
      expect(screen.queryByText("hot-first selected")).not.toBeInTheDocument()
      view.rerender(<Chart annotationDetailSuspended={false} />)
      const reopened = await screen.findByText("hot-first selected")
      fireEvent.keyDown(reopened, { key: "Escape" })
      await waitFor(() =>
        expect(screen.queryByText("hot-first selected")).not.toBeInTheDocument()
      )
      act(() => navigator.focus())
      fireEvent.keyDown(navigator, { key: "ArrowRight" })
      expect(navigator).toHaveAccessibleName(/2.*sự kiện/)
      await user.keyboard("{Enter}")
      act(() => {
        draw(5)
      })
      expect(await screen.findByText("hot-second selected")).toBeInTheDocument()
      const chartRange = chartFixture.getVisibleRange()
      const setSymbol = chartFixture.chart.setSymbol as ReturnType<typeof vi.fn>
      const setPeriod = chartFixture.chart.setPeriod as ReturnType<typeof vi.fn>
      const scrollToDataIndex = chartFixture.chart
        .scrollToDataIndex as ReturnType<typeof vi.fn>
      const chartContextCalls = {
        setSymbol: setSymbol.mock.calls.length,
        setPeriod: setPeriod.mock.calls.length,
        scrollToDataIndex: scrollToDataIndex.mock.calls.length,
      }
      openCalendarMarker(90)
      const calendarDetail = await screen.findByRole("heading", {
        name: "US jobs release",
      })
      expect(
        calendarDetail.closest('[data-slot="popover-content"]')
      ).toBeInTheDocument()
      expect(
        screen.queryByRole("button", { name: viDictionary.common.close })
      ).toBeNull()
      expect(screen.queryByText("hot-second selected")).not.toBeInTheDocument()
      expect(screen.getByText(longDescription)).toBeVisible()
      await user.keyboard("{Escape}")
      await waitFor(() => expect(calendarDetail).not.toBeInTheDocument())
      await waitFor(() => expect(navigator).toHaveFocus())

      fireEvent.keyDown(navigator, { key: "End" })
      expect(navigator).toHaveAccessibleName(/US jobs release/)
      await user.keyboard("{Enter}")
      act(() => {
        draw(5)
      })
      const keyboardSingleDetail = await screen.findByRole("heading", {
        name: "US jobs release",
      })
      await user.keyboard("{Escape}")
      await waitFor(() => expect(keyboardSingleDetail).not.toBeInTheDocument())
      await waitFor(() => expect(navigator).toHaveFocus())

      openCalendarMarker(60)
      expect(
        await screen.findByRole("heading", { name: "US Natural Gas Storage" })
      ).toBeVisible()
      expect(screen.getByText(longDescription)).toBeVisible()
      expect(screen.getByRole("heading", { name: "US CPI" })).toBeVisible()
      expect(
        screen.queryByRole("group", {
          name: viDictionary.marketCharts.calendar.groupSelection,
        })
      ).toBeNull()
      const keyboardDetail = screen.getByRole("heading", {
        name: "US Natural Gas Storage",
      })
      fireEvent.blur(window)
      await waitFor(() => expect(keyboardDetail).not.toBeInTheDocument())

      openCalendarMarker(60)
      const focusDetail = await screen.findByRole("heading", { name: "US CPI" })
      const region = focusDetail.closest('[role="region"]')!
      fireEvent.blur(region, { relatedTarget: document.body })
      await waitFor(() => expect(focusDetail).not.toBeInTheDocument())

      openCalendarMarker(60)
      const escapeDetail = await screen.findByRole("heading", {
        name: "US Natural Gas Storage",
      })
      await user.keyboard("{Escape}")
      await waitFor(() => expect(escapeDetail).not.toBeInTheDocument())
      await waitFor(() => expect(navigator).toHaveFocus())

      openCalendarMarker(90)
      const outsideDetail = await screen.findByRole("heading", {
        name: "US jobs release",
      })
      await user.click(document.body)
      await waitFor(() => expect(outsideDetail).not.toBeInTheDocument())
      expect(chartFixture.getVisibleRange()).toEqual(chartRange)
      expect(setSymbol).toHaveBeenCalledTimes(chartContextCalls.setSymbol)
      expect(setPeriod).toHaveBeenCalledTimes(chartContextCalls.setPeriod)
      expect(scrollToDataIndex).toHaveBeenCalledTimes(
        chartContextCalls.scrollToDataIndex
      )
    }
  )
})
