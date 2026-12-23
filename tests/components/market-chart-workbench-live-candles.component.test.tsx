// @vitest-environment jsdom

vi.mock("@/lib/consent", () => ({
  onPreferenceGrant: () => undefined,
  preferenceStore: (key: "localStorage" | "sessionStorage") => window[key],
}))
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { MarketChartDrawingChange } from "@/app/[lang]/(main)/market-charts/market-chart-canvas"

const {
  routeSearchParams,
  routerReplace,
  routerPush,
  routerRefresh,
  getCandles,
  getAnnotations,
  getCalendarEvents,
  getDrawingSet,
  getSignalEngine,
  getSignalEngineTarget,
  sendSignalEngineScenario,
  createDrawing,
  clearDrawingSet,
  chartDrawingFixture,
  drawingServerRevision,
} = vi.hoisted(() => ({
  routeSearchParams: {
    current: new URLSearchParams("assetId=101&timeframe=1m"),
  },
  routerReplace: vi.fn(),
  routerPush: vi.fn(),
  routerRefresh: vi.fn(),
  getCandles: vi.fn(),
  getAnnotations: vi.fn(),
  getCalendarEvents: vi.fn(),
  getDrawingSet: vi.fn(),
  getSignalEngine: vi.fn(),
  getSignalEngineTarget: vi.fn(),
  sendSignalEngineScenario: vi.fn(),
  createDrawing: vi.fn(),
  clearDrawingSet: vi.fn(),
  chartDrawingFixture: {
    current: null as null | {
      contextKey: string
      onDrawingChange: (change: MarketChartDrawingChange) => void
      drawingIds: string[]
    },
  },
  drawingServerRevision: { current: 0 },
}))
const router = {
  replace: routerReplace,
  push: routerPush,
  refresh: routerRefresh,
}

vi.mock("next/navigation", () => ({
  usePathname: () => "/vi/market-charts",
  useRouter: () => router,
  useSearchParams: () => routeSearchParams.current,
}))

vi.mock("@/app/lib/i18n/dictionaries", () => ({
  getDictionary: vi.fn(),
  hasLocale: vi.fn(),
}))

vi.mock(
  "@/app/[lang]/(main)/market-charts/market-chart-candle-client",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("@/app/[lang]/(main)/market-charts/market-chart-candle-client")
      >()

    return { ...original, requestMarketChartCandles: getCandles }
  }
)

vi.mock("@/app/api/market-charts/action", () => ({
  getMarketChartAnnotations: getAnnotations,
  getMarketChartEconomicCalendarEvents: getCalendarEvents,
  getMarketChartDrawingSet: getDrawingSet,
  createMarketChartDrawing: createDrawing,
  updateMarketChartDrawing: vi.fn(async () => ({
    success: true,
    data: {
      drawingId: "00000000-0000-4000-8000-000000000001",
      version: 2,
      revision: 2,
    },
  })),
  deleteMarketChartDrawing: vi.fn(async () => ({
    success: true,
    data: { revision: 3 },
  })),
  clearMarketChartDrawings: clearDrawingSet,
}))

vi.mock("@/app/[lang]/(main)/market-charts/signal-engine-client", () => ({
  requestSignalEngineAssessment: getSignalEngine,
}))

vi.mock("@/app/api/signal-engine/action", () => ({
  getSignalEngineTarget,
  sendSignalEngineScenario,
}))

vi.mock("@/app/[lang]/(main)/local-entity-quick-detail-drawer", async () => {
  const React = await import("react")

  return {
    LocalEntityQuickDetailDrawer: ({
      entity,
      onBeforeClose,
      onClose,
    }: {
      entity: { id: number; kind: string } | null
      onBeforeClose: () => void
      onClose: () => void
    }) =>
      entity
        ? React.createElement(
            "div",
            { role: "dialog" },
            React.createElement(
              "output",
              { "data-testid": "quick-detail-entity" },
              `${entity.kind}:${entity.id}`
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: () => {
                  onBeforeClose()
                  onClose()
                },
              },
              "Close"
            )
          )
        : null,
  }
})

vi.mock(
  "@/app/[lang]/(main)/market-charts/market-chart-canvas",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("@/app/[lang]/(main)/market-charts/market-chart-canvas")
      >()
    const React = await import("react")

    return {
      ...original,
      MarketChartCalendarEventList: ({
        events,
      }: {
        events: Array<{
          id?: number | null
          title?: string | null
          description?: string | null
        }>
      }) =>
        React.createElement(
          "output",
          { "data-testid": "calendar-event-detail" },
          events
            .map(
              (event) => `${event.id}:${event.title}:${event.description ?? ""}`
            )
            .join(",")
        ),
      MarketChartCanvas: ({
        assetId,
        candles,
        pricePrecision,
        timeframe,
        annotations,
        calendarEvents,
        onCalendarEventSelect,
        liveCandle,
        liveQuote,
        liveQuoteIsLive,
        activeIndicators,
        nextEventBadge,
        savedDrawings,
        savedDrawingsContextKey,
        onDrawingChange,
        onLoadOlderCandles,
        onLoadedDataChange,
      }: {
        assetId: number
        candles: MarketChartCandleItemResponse[]
        pricePrecision?: number | null
        timeframe: MarketChartTimeframe
        annotations: Array<{ id?: string; time?: string }>
        onCalendarEventSelect: (event: unknown, group: unknown[]) => void
        calendarEvents: Array<{ id?: number; title?: string | null }>
        liveCandle: MarketChartCandleItemResponse | null
        liveQuote: { assetId: number; price: number } | null
        liveQuoteIsLive: boolean
        activeIndicators: { name: string }[]
        nextEventBadge?: React.ReactNode
        savedDrawings: Array<{ id: string; version: number }>
        savedDrawingsContextKey: string | null
        onDrawingChange: (change: MarketChartDrawingChange) => void
        onLoadOlderCandles: (
          request: MarketChartCandleRequest
        ) => Promise<{ success: boolean; data?: MarketChartLoadedData }>
        onLoadedDataChange: (data: MarketChartLoadedData) => void
      }) => {
        const chartData = createKLineData(candles)
        const latestCandle = chartData.at(-1) ?? null
        const chartStyles = createChartStyles(
          getMarketChartThemePalette("light"),
          {
            formatDateTime: (value, options, fallback) =>
              formatDateTime(value, "vi", options, fallback),
            formatNumber: (value, options) =>
              formatNumber(value, "vi", options),
            getReadoutCandle: () => latestCandle,
            notAvailable: viDictionary.marketCharts.format.notAvailable,
            pricePrecision: pricePrecision ?? 4,
            timeframe,
          }
        )
        const legend = latestCandle
          ? chartStyles.candle.tooltip.legend
              .template(
                { current: latestCandle, next: null, prev: null },
                {} as never
              )
              .map(({ title, value }) => [
                title,
                typeof value === "object" && value !== null
                  ? value.text
                  : value,
              ])
          : []

        chartDrawingFixture.current = savedDrawingsContextKey
          ? {
              contextKey: savedDrawingsContextKey,
              drawingIds: savedDrawings.map((drawing) => drawing.id),
              onDrawingChange,
            }
          : null

        return React.createElement(
          React.Fragment,
          null,
          nextEventBadge,
          React.createElement(
            "output",
            {
              "data-testid": "chart-candle-readout",
              "data-context": `${assetId}:${timeframe}`,
              "data-readout": JSON.stringify(legend),
            },
            JSON.stringify(legend)
          ),
          React.createElement(
            "output",
            { "data-testid": "chart-rest-candles" },
            JSON.stringify(candles)
          ),
          React.createElement(
            "output",
            { "data-testid": "chart-active-indicators" },
            activeIndicators.map(({ name }) => name).join(",")
          ),
          React.createElement(
            "output",
            {
              "data-testid": "chart-saved-drawings",
              "data-drawings": JSON.stringify(savedDrawings),
            },
            savedDrawings.map((drawing) => drawing.id).join(",")
          ),
          React.createElement(
            "output",
            { "data-testid": "chart-live-candle" },
            JSON.stringify(liveCandle)
          ),
          React.createElement("output", {
            "data-testid": "chart-accessible-quote",
            "data-price": liveQuote ? String(liveQuote.price) : "none",
            "data-tone": liveQuote
              ? liveQuoteIsLive
                ? "live"
                : "neutral"
              : "none",
          }),
          React.createElement(
            "output",
            { "data-testid": "chart-annotations" },
            JSON.stringify(annotations)
          ),
          calendarEvents.length > 0 &&
            React.createElement(
              "button",
              {
                onClick: () =>
                  onCalendarEventSelect(calendarEvents[0], calendarEvents),
              },
              "Select calendar marker"
            ),
          React.createElement(
            "output",
            { "data-testid": "chart-calendar-events" },
            JSON.stringify(calendarEvents)
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: async () => {
                const result = await onLoadOlderCandles({
                  assetId: 101,
                  countBack: 100,
                  timeframe: "1h",
                  to: "2026-08-19T10:00:00.000Z",
                })

                if (result.success && result.data) {
                  onLoadedDataChange(result.data)
                  window.dispatchEvent(
                    new Event("market-chart-fixture-older-page-complete")
                  )
                }
              },
            },
            "Load older fixture"
          )
        )
      },
    }
  }
)

import { MarketChartWorkbench } from "@/app/[lang]/(main)/market-charts/market-chart-workbench"
import { MarketChartWorkbenchClient } from "@/app/[lang]/(main)/market-charts/market-chart-workbench-client"
import {
  CURRENT_WORKSPACE_CHANGED_EVENT,
  WORKSPACE_CHANGE_REQUESTED_EVENT,
} from "@/app/lib/workspaces/events"
import {
  dispatchMarketConversationDrawingResult,
  MARKET_CHART_ASK_CONTEXT_EVENT,
} from "@/app/lib/market-query/chart-context-events"
import { WORKSPACE_WATCHLIST_ASSET_REMOVAL_REQUESTED_EVENT } from "@/app/lib/watchlists/events"
import { createKLineData } from "@/app/[lang]/(main)/market-charts/market-chart-candle-helpers"
import { createInitialMarketChartCandleLoad } from "@/app/[lang]/(main)/market-charts/market-chart-candle-client"
import { createMarketChartInitialLoadObserver } from "@/app/[lang]/(main)/market-charts/market-chart-initial-load-observability"
import {
  createChartStyles,
  formatMarketChartPrice,
  formatMarketChartVolume,
  getMarketChartCandleTimeFormatOptions,
  getMarketChartThemePalette,
} from "@/app/[lang]/(main)/market-charts/market-chart-theme"
import { formatDateTime, formatNumber } from "@/app/lib/i18n/format"
import { en as enDictionary } from "@/app/lib/i18n/dictionaries/en"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { PermissionProvider } from "@/components/permission-provider"
import { signalEngineResponse } from "../fixtures/signal-engine"
import type {
  MarketChartAnnotationResponse,
  MarketChartCandleItemResponse,
  MarketChartCandleRequest,
  MarketChartDrawingSetResponse,
  MarketChartEconomicCalendarEventResponse,
  MarketChartTimeframe,
} from "@/app/lib/market-charts/definitions"
import type { MarketChartLoadedData } from "@/app/[lang]/(main)/market-charts/market-chart-canvas"
import type { WorkspaceWatchlistAssetListItemResponse } from "@/app/lib/watchlists/definitions"

type EventListener = (event: Event) => void

function createDeferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise
  })

  return { promise, resolve }
}

class FakeEventSource {
  static readonly CONNECTING = 0
  static readonly CLOSED = 2
  static current: FakeEventSource | null = null
  static instances: FakeEventSource[] = []
  static drawingCurrent: FakeEventSource | null = null
  static drawingInstances: FakeEventSource[] = []
  readonly listeners = new Map<string, EventListener[]>()
  readonly url: string
  readonly isDrawingStream: boolean
  close = vi.fn()
  readyState = 1

  constructor(url: string | URL) {
    this.url = String(url)
    this.isDrawingStream =
      new URL(this.url).pathname === "/api/market-charts/drawings/live"
    if (this.isDrawingStream) {
      FakeEventSource.drawingCurrent = this
      FakeEventSource.drawingInstances.push(this)
    } else {
      FakeEventSource.current = this
      FakeEventSource.instances.push(this)
    }
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    const callback =
      typeof listener === "function"
        ? listener
        : (event: Event) => listener.handleEvent(event)
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), callback])
  }

  emit(type: string, value?: unknown) {
    const event =
      value === undefined
        ? new Event(type)
        : new MessageEvent(type, { data: JSON.stringify(value) })
    this.listeners.get(type)?.forEach((listener) => listener(event))
  }
}

class FakeResizeObserver {
  observe() {}
  disconnect() {}
}

const watchlistAssets: WorkspaceWatchlistAssetListItemResponse[] = [
  {
    id: 1,
    assetId: 101,
    assetName: "Bitcoin",
    assetSymbol: "BTC/USDT",
    assetType: "CRYPTO",
    createdDate: "2026-01-01T00:00:00.000Z",
  },
  {
    id: 2,
    assetId: 102,
    assetName: "Gold",
    assetSymbol: "XAUUSD",
    assetType: "COMMODITY",
    createdDate: "2026-01-02T00:00:00.000Z",
  },
]

const candlesForBoundary = {
  "1m": ["2026-08-23T00:00:00.000Z", "2026-08-23T00:01:00.000Z"],
  "1w": ["2026-08-17T00:00:00.000Z", "2026-08-24T00:00:00.000Z"],
  "1mo": ["2026-08-01T00:00:00.000Z", "2026-09-01T00:00:00.000Z"],
} satisfies Record<"1m" | "1w" | "1mo", readonly [string, string]>

function createRestCandles(times: readonly [string, string]) {
  return times.map((time, index) => ({
    time,
    open: 4230 + index * 10,
    high: 4250 + index * 10,
    low: 4225 + index * 10,
    close: 4235 + index * 10,
    volume: 1000 + index,
    partial: index === 1,
  })) satisfies MarketChartCandleItemResponse[]
}

function createCandleResponse(
  assetId: number,
  timeframe: MarketChartTimeframe
) {
  const asset = watchlistAssets.find(
    (candidate) => candidate.assetId === assetId
  )!
  const restCandles = createRestCandles(
    timeframe === "5m"
      ? ["2026-08-23T00:00:00.000Z", "2026-08-23T00:05:00.000Z"]
      : ["2026-08-23T00:00:00.000Z", "2026-08-23T00:01:00.000Z"]
  )

  return {
    provider: "fixture",
    symbol: asset.assetSymbol,
    asset: {
      id: asset.assetId,
      name: asset.assetName,
      symbol: asset.assetSymbol,
      type: asset.assetType,
      pricePrecision: 2,
    },
    timeframe,
    from: restCandles[0].time,
    to: restCandles[1].time,
    candles: restCandles,
  }
}

function expectedNativeCandleReadout(
  candle: MarketChartCandleItemResponse,
  timeframe: MarketChartTimeframe
) {
  const formatViNumber = (value: number, options?: Intl.NumberFormatOptions) =>
    formatNumber(value, "vi", options)
  const volume =
    typeof candle.volume === "number" && Number.isFinite(candle.volume)
      ? formatMarketChartVolume(candle.volume, formatViNumber)
      : viDictionary.marketCharts.format.notAvailable

  return [
    [
      "",
      formatDateTime(
        candle.time,
        "vi",
        getMarketChartCandleTimeFormatOptions(timeframe),
        viDictionary.marketCharts.format.notAvailable
      ),
    ],
    ["· Vol ", volume],
    ["O ", formatMarketChartPrice(candle.open, 2, formatViNumber)],
    ["H ", formatMarketChartPrice(candle.high, 2, formatViNumber)],
    ["L ", formatMarketChartPrice(candle.low, 2, formatViNumber)],
    ["C ", formatMarketChartPrice(candle.close, 2, formatViNumber)],
  ]
}

function createDrawingResponse(
  id: string,
  price: number,
  createRequestId: string | null = null
) {
  return {
    id,
    version: 1,
    createRequestId,
    data: {
      tool: "horizontal-line" as const,
      points: [{ timestamp: 1_700_000_000_000, price }],
      style: { color: "violet" as const, size: 2 as const },
    },
  }
}

async function makeChartDrawingUnsaved() {
  await waitFor(() =>
    expect(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.drawings.clearAll,
      })
    ).toBeEnabled()
  )

  createDrawing.mockResolvedValue({
    success: false,
    error: viDictionary.marketCharts.drawings.saveError,
  })

  const chart = chartDrawingFixture.current
  if (!chart) throw new Error("Chart drawing callback is unavailable")

  await act(async () => {
    chart.onDrawingChange({
      contextKey: chart.contextKey,
      overlayId: "unsaved-drawing",
      data: {
        tool: "trend-line",
        points: [
          { timestamp: 1_700_000_000_000, price: 100 },
          { timestamp: 1_700_000_060_000, price: 101 },
        ],
        style: { color: "blue", size: 1 },
      },
      metadata: null,
    })
  })

  await waitFor(() => expect(createDrawing).toHaveBeenCalledOnce())
  await screen.findByText(viDictionary.marketCharts.drawings.notSaved)
}

function createNextEvent(
  id: number | undefined,
  title: string,
  impact = "HIGH",
  minutes = 60
) {
  const scheduledAt = new Date(Date.now() + minutes * 60_000).toISOString()

  return {
    ...(id === undefined ? {} : { id }),
    assetId: 101,
    impact,
    scheduledAt,
    status: "PENDING" as const,
    time: scheduledAt,
    title,
  }
}

function createHotAnnotation(
  id: string,
  time: string,
  assetId = 101
): MarketChartAnnotationResponse {
  return {
    id,
    assetId,
    time,
    annotationType: "HOT_EVENT",
    hotEvent: {
      eventId: 1,
      severity: "HIGH",
      direction: "BULLISH",
      title: null,
      summary: null,
      confidence: null,
      topMarketReaction: null,
      marketReactions: [],
      evidence: [],
      links: { eventDetail: "/events/1" },
    },
    warmEpisode: null,
  }
}

function createPeriodAnnotation(
  id: string,
  time: string,
  assetId = 101
): MarketChartAnnotationResponse {
  return {
    id,
    assetId,
    time,
    annotationType: "WARM_EPISODE",
    hotEvent: null,
    warmEpisode: {
      warmEpisodeId: 7,
      periodStart: time,
      periodEnd: new Date(Date.parse(time) + 60 * 60 * 1000).toISOString(),
      direction: "BULLISH",
      summary: "Period annotation fixture",
      outcome: null,
      events: [],
    },
  }
}

describe("Market chart quote-driven candle flow", () => {
  afterEach(() => {
    cleanup()
    document.querySelector("#market-chart-leave-test-link")?.remove()
    window.history.replaceState(null, "", "/")
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    FakeEventSource.current = null
    FakeEventSource.instances = []
    FakeEventSource.drawingCurrent = null
    FakeEventSource.drawingInstances = []
  })

  beforeEach(() => {
    routeSearchParams.current = new URLSearchParams("assetId=101&timeframe=1m")
    window.history.replaceState(null, "", "/")
    routerReplace.mockReset()
    routerPush.mockReset()
    routerRefresh.mockReset()
    getCandles.mockReset()
    getAnnotations.mockReset().mockResolvedValue({ success: true, data: [] })
    getCalendarEvents.mockReset().mockResolvedValue({ success: true, data: [] })
    getDrawingSet.mockReset().mockResolvedValue({
      success: true,
      data: { revision: 0, drawings: [] },
    })
    getSignalEngine.mockReset().mockResolvedValue(signalEngineResponse())
    getSignalEngineTarget.mockReset().mockResolvedValue({
      destination: { id: 12, name: "Alerts" },
      outputLanguage: "en",
    })
    sendSignalEngineScenario.mockReset()
    createDrawing.mockReset().mockResolvedValue({
      success: true,
      data: {
        drawingId: "00000000-0000-4000-8000-000000000001",
        version: 1,
        revision: 1,
      },
    })
    clearDrawingSet.mockReset().mockResolvedValue({
      success: true,
      data: { revision: 4 },
    })
    drawingServerRevision.current = 0
    chartDrawingFixture.current = null
    vi.stubGlobal("EventSource", FakeEventSource)
    vi.stubGlobal("PointerEvent", MouseEvent)
    if (!HTMLElement.prototype.getAnimations) {
      Object.defineProperty(HTMLElement.prototype, "getAnimations", {
        value: () => [],
      })
    }
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: query === "(min-width: 768px)",
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }))
    )
    vi.stubGlobal("ResizeObserver", FakeResizeObserver)
    FakeEventSource.drawingCurrent = null
    FakeEventSource.drawingInstances = []
  })

  it("keeps the sidebar closed when resizing to mobile with the list closed", async () => {
    const event = createNextEvent(17, "Resize CPI")
    getCalendarEvents.mockResolvedValue({ success: true, data: [event] })
    getCandles.mockImplementation(async ({ assetId, timeframe }) => ({
      success: true,
      data: createCandleResponse(assetId, timeframe),
    }))
    const media = Object.assign(new EventTarget(), { matches: true })
    vi.stubGlobal("matchMedia", () => media)
    render(
      <LocalizationProvider locale="en" dictionary={enDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole("button", { name: "Select calendar marker" })
    )
    expect(screen.queryByTestId("market-chart-calendar-panel")).toBeNull()
    act(() => {
      media.matches = false
      media.dispatchEvent(new Event("change"))
    })
    expect(screen.queryByTestId("market-chart-calendar-panel")).toBeNull()
  })

  it.each(["asset", "timeframe"] as const)(
    "keeps the current chart indicators when staying after a dirty %s change",
    async (changeKind) => {
      const user = userEvent.setup()
      getCandles.mockImplementation(async ({ assetId, timeframe }) => ({
        success: true,
        data: createCandleResponse(assetId, timeframe),
      }))
      createDrawing.mockResolvedValue({
        success: false,
        error: viDictionary.marketCharts.drawings.saveError,
      })

      render(
        <LocalizationProvider locale="vi" dictionary={viDictionary}>
          <MarketChartWorkbench
            watchlistAssets={watchlistAssets}
            watchlistError={null}
            workspaceId={7}
          />
        </LocalizationProvider>
      )

      await screen.findByTestId("chart-rest-candles")
      await waitFor(() =>
        expect(
          screen.getByRole("button", {
            name: viDictionary.marketCharts.drawings.clearAll,
          })
        ).toBeEnabled()
      )

      const indicatorsTrigger = screen.getByRole("button", {
        name: viDictionary.marketCharts.controls.indicatorLabel,
      })
      expect(indicatorsTrigger.querySelector("svg")).toBeInTheDocument()
      expect(indicatorsTrigger.querySelector('[data-slot="badge"]')).toBeNull()
      await user.click(indicatorsTrigger)
      await user.click(
        await screen.findByRole("button", { name: /VOL Volume/ })
      )
      expect(
        screen.getByRole("tab", { name: /Đang dùng \(1\)/ })
      ).toBeInTheDocument()
      await user.keyboard("{Escape}")
      expect(indicatorsTrigger.querySelector("svg")).toBeInTheDocument()
      expect(
        indicatorsTrigger.querySelector('[data-slot="badge"]')
      ).toHaveTextContent("1")

      const chart = chartDrawingFixture.current
      if (!chart) throw new Error("Chart drawing callback is unavailable")
      await act(async () => {
        chart.onDrawingChange({
          contextKey: chart.contextKey,
          overlayId: "unsaved-drawing",
          data: {
            tool: "trend-line",
            points: [
              { timestamp: 1_700_000_000_000, price: 100 },
              { timestamp: 1_700_000_060_000, price: 101 },
            ],
            style: { color: "blue", size: 1 },
          },
          metadata: null,
        })
      })
      await waitFor(() => expect(createDrawing).toHaveBeenCalledOnce())

      if (changeKind === "asset") {
        await user.click(
          screen.getByRole("combobox", {
            name: viDictionary.marketCharts.controls.assetLabel,
          })
        )
        await user.click(
          await screen.findByRole("option", { name: "XAUUSD - Gold" })
        )
      } else {
        await user.click(
          screen.getByRole("combobox", {
            name: viDictionary.marketCharts.controls.timeframeLabel,
          })
        )
        await user.click(
          await screen.findByRole("option", {
            name: viDictionary.marketCharts.timeframes["5m"],
          })
        )
      }

      fireEvent.click(
        await screen.findByRole("button", {
          name: viDictionary.marketCharts.drawings.stay,
        })
      )

      expect(screen.getByTestId("chart-active-indicators")).toHaveTextContent(
        "VOL"
      )
    }
  )

  it.each([
    { errorBeforeFirstOpen: false, path: "the first connection" },
    {
      errorBeforeFirstOpen: true,
      path: "a connection that opens after an error",
    },
  ])(
    "catches up drawings on the first successful SSE open after $path",
    async ({ errorBeforeFirstOpen }) => {
      const saved = createDrawingResponse(
        "00000000-0000-4000-8000-000000000021",
        100
      )
      const remote = createDrawingResponse(
        "00000000-0000-4000-8000-000000000022",
        105
      )
      let includeRemoteDrawing = false
      getCandles.mockResolvedValue({
        success: true,
        data: createCandleResponse(101, "1m"),
      })
      getDrawingSet.mockImplementation(async () => ({
        success: true,
        data: includeRemoteDrawing
          ? { revision: 2, drawings: [saved, remote] }
          : { revision: 1, drawings: [saved] },
      }))

      render(
        <LocalizationProvider locale="vi" dictionary={viDictionary}>
          <MarketChartWorkbench
            watchlistAssets={watchlistAssets}
            watchlistError={null}
            workspaceId={7}
          />
        </LocalizationProvider>
      )

      await waitFor(() =>
        expect(screen.getByTestId("chart-saved-drawings")).toHaveTextContent(
          saved.id
        )
      )
      await waitFor(() => expect(FakeEventSource.drawingCurrent).not.toBeNull())
      const stream = FakeEventSource.drawingCurrent!
      const readsBeforeOpen = getDrawingSet.mock.calls.length
      includeRemoteDrawing = true

      if (errorBeforeFirstOpen) act(() => stream.emit("error"))
      act(() => stream.emit("open"))

      await waitFor(() =>
        expect(getDrawingSet).toHaveBeenCalledTimes(readsBeforeOpen + 1)
      )
      await waitFor(() =>
        expect(screen.getByTestId("chart-saved-drawings")).toHaveTextContent(
          remote.id
        )
      )
      expect(screen.getByTestId("chart-saved-drawings")).toHaveTextContent(
        saved.id
      )
    }
  )

  it("keeps saved drawings visible after catch-up fails and retries from the keyboard", async () => {
    const user = userEvent.setup()
    const saved = createDrawingResponse(
      "00000000-0000-4000-8000-000000000011",
      100
    )
    const remote = createDrawingResponse(
      "00000000-0000-4000-8000-000000000012",
      105
    )
    let failNextRead = false
    let includeRemoteDrawing = false
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })
    getDrawingSet.mockImplementation(async () => {
      if (failNextRead) {
        failNextRead = false
        return { success: false, error: "offline" }
      }

      return {
        success: true,
        data: {
          revision: includeRemoteDrawing ? 2 : 1,
          drawings: includeRemoteDrawing ? [saved, remote] : [saved],
        },
      }
    })

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
          workspaceId={7}
        />
      </LocalizationProvider>
    )

    await waitFor(() =>
      expect(screen.getByTestId("chart-saved-drawings")).toHaveTextContent(
        saved.id
      )
    )
    await waitFor(() => expect(FakeEventSource.drawingCurrent).not.toBeNull())
    const stream = FakeEventSource.drawingCurrent!
    const readsBeforeReconnect = getDrawingSet.mock.calls.length
    failNextRead = true
    act(() => stream.emit("open"))

    await waitFor(() =>
      expect(getDrawingSet).toHaveBeenCalledTimes(readsBeforeReconnect + 1)
    )
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("offline")
    expect(screen.getByTestId("chart-saved-drawings")).toHaveTextContent(
      saved.id
    )
    expect(screen.getByTestId("chart-saved-drawings")).not.toHaveTextContent(
      remote.id
    )

    const retry = screen.getByRole("button", {
      name: viDictionary.marketCharts.drawings.retry,
    })
    retry.focus()
    includeRemoteDrawing = true
    await user.keyboard("{Enter}")

    await waitFor(() =>
      expect(getDrawingSet).toHaveBeenCalledTimes(readsBeforeReconnect + 2)
    )
    await waitFor(() =>
      expect(screen.getByTestId("chart-saved-drawings")).toHaveTextContent(
        remote.id
      )
    )
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("keeps catch-up retry available while a local drawing save has failed", async () => {
    const user = userEvent.setup()
    const saved = createDrawingResponse(
      "00000000-0000-4000-8000-000000000021",
      100
    )
    const remote = createDrawingResponse(
      "00000000-0000-4000-8000-000000000022",
      105
    )
    let failNextRead = false
    let includeRemoteDrawing = false
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })
    getDrawingSet.mockImplementation(async () => {
      if (failNextRead) {
        failNextRead = false
        return { success: false, error: "offline" }
      }

      return {
        success: true,
        data: {
          revision: includeRemoteDrawing ? 2 : 1,
          drawings: includeRemoteDrawing ? [saved, remote] : [saved],
        },
      }
    })

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
          workspaceId={7}
        />
      </LocalizationProvider>
    )

    await waitFor(() =>
      expect(screen.getByTestId("chart-saved-drawings")).toHaveTextContent(
        saved.id
      )
    )
    await waitFor(() => expect(FakeEventSource.drawingCurrent).not.toBeNull())
    await makeChartDrawingUnsaved()

    const stream = FakeEventSource.drawingCurrent!
    const readsBeforeCatchUp = getDrawingSet.mock.calls.length
    failNextRead = true
    act(() => stream.emit("open"))

    await waitFor(() =>
      expect(getDrawingSet).toHaveBeenCalledTimes(readsBeforeCatchUp + 1)
    )
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("offline")
    expect(alert).toHaveTextContent(viDictionary.marketCharts.drawings.notSaved)
    expect(alert).toHaveTextContent(
      viDictionary.marketCharts.drawings.saveError
    )

    const retries = screen.getAllByRole("button", {
      name: viDictionary.marketCharts.drawings.retry,
    })
    expect(retries).toHaveLength(2)
    retries[0].focus()
    includeRemoteDrawing = true
    await user.keyboard("{Enter}")

    await waitFor(() =>
      expect(getDrawingSet).toHaveBeenCalledTimes(readsBeforeCatchUp + 2)
    )
    await waitFor(() =>
      expect(screen.getByTestId("chart-saved-drawings")).toHaveTextContent(
        remote.id
      )
    )
    expect(screen.getByRole("alert")).not.toHaveTextContent("offline")
    expect(screen.getByRole("alert")).toHaveTextContent(
      viDictionary.marketCharts.drawings.notSaved
    )
    expect(
      screen.getAllByRole("button", {
        name: viDictionary.marketCharts.drawings.retry,
      })
    ).toHaveLength(1)
  })

  it("adds an active chart's SSE drawing once", async () => {
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })
    const remote = createDrawingResponse(
      "00000000-0000-4000-8000-000000000016",
      105
    )

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
          workspaceId={7}
        />
      </LocalizationProvider>
    )

    await waitFor(() => expect(FakeEventSource.drawingCurrent).not.toBeNull())
    const stream = FakeEventSource.drawingCurrent!
    const event = {
      workspaceId: 7,
      assetId: 101,
      timeframe: "1m",
      revision: 1,
      drawing: remote,
    }

    act(() => stream.emit("drawing-created", event))
    await waitFor(() =>
      expect(screen.getByTestId("chart-saved-drawings")).toHaveTextContent(
        remote.id
      )
    )
    act(() => stream.emit("drawing-created", event))

    const visibleIds = screen.getByTestId("chart-saved-drawings").textContent
    expect(visibleIds?.split(remote.id)).toHaveLength(2)
  })

  it("opens and detaches Ask Signapse with the same chart source", async () => {
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })
    const events: CustomEvent[] = []
    const listener = (event: Event) => events.push(event as CustomEvent)
    window.addEventListener(MARKET_CHART_ASK_CONTEXT_EVENT, listener)

    try {
      const { unmount } = render(
        <LocalizationProvider locale="vi" dictionary={viDictionary}>
          <PermissionProvider permissions={["query:execute"]}>
            <MarketChartWorkbench
              watchlistAssets={watchlistAssets}
              watchlistError={null}
              workspaceId={7}
            />
          </PermissionProvider>
        </LocalizationProvider>
      )

      await screen.findByTestId("chart-rest-candles")
      const askButton = await screen.findByRole("button", {
        name: viDictionary.marketCharts.controls.askAboutChart,
      })
      await waitFor(() => expect(askButton).toBeEnabled())
      events.length = 0
      await userEvent.setup().click(askButton)

      expect(events.at(-1)).toMatchObject({
        type: MARKET_CHART_ASK_CONTEXT_EVENT,
        detail: {
          action: "open",
          context: {
            workspaceId: 7,
            assetId: 101,
            assetSymbol: "BTC/USDT",
            timeframe: "1m",
          },
        },
      })
      const detail = events.at(-1)?.detail as {
        context: { sourceTabId?: string }
        getDrawingContext?: () => Record<string, unknown> | null
        getVisibleTimeRange?: unknown
      }
      expect(detail.context.sourceTabId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      )
      expect(detail.getVisibleTimeRange).toBeTypeOf("function")
      expect(detail.getDrawingContext).toBeTypeOf("function")
      expect(detail.getDrawingContext?.()).toEqual({ drawingSetRevision: 0 })
      unmount()
      expect(events.at(-1)?.detail).toEqual({
        action: "close",
        sourceTabId: detail.context.sourceTabId,
      })
    } finally {
      window.removeEventListener(MARKET_CHART_ASK_CONTEXT_EVENT, listener)
    }
  })

  it("omits chart Ask in the toolbar and More menu without query permission", async () => {
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })
    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <PermissionProvider permissions={[]}>
          <MarketChartWorkbench
            watchlistAssets={watchlistAssets}
            watchlistError={null}
            workspaceId={7}
          />
        </PermissionProvider>
      </LocalizationProvider>
    )

    await screen.findByTestId("chart-rest-candles")
    const { askAboutChart, moreActions } = viDictionary.marketCharts.controls
    expect(screen.queryByRole("button", { name: askAboutChart })).toBeNull()
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: moreActions }))
    expect(
      await screen.findByRole("heading", { name: moreActions })
    ).toBeVisible()
    expect(screen.queryByRole("button", { name: askAboutChart })).toBeNull()
  })

  it("refreshes saved chat drawings only for their target chart without creating a second drawing", async () => {
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })
    const drawing = createDrawingResponse(
      "00000000-0000-4000-8000-000000000018",
      1
    )

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
          workspaceId={7}
        />
      </LocalizationProvider>
    )

    await screen.findByTestId("chart-rest-candles")
    await waitFor(() => expect(FakeEventSource.drawingCurrent).not.toBeNull())
    await waitFor(() =>
      expect(
        screen.getByRole("button", {
          name: viDictionary.marketCharts.drawings.clearAll,
        })
      ).toBeEnabled()
    )
    const loadsBeforeResult = getDrawingSet.mock.calls.length
    getDrawingSet.mockResolvedValue({
      success: true,
      data: { revision: 1, drawings: [drawing] },
    })
    const drawingResult = {
      targetChart: {
        workspaceId: 7,
        assetId: 101,
        assetSymbol: "BTC/USDT",
        timeframe: "1m",
      },
      analysisTimeframe: "1m",
      analysisFrom: "2026-08-23T00:00:00Z",
      analysisTo: "2026-08-23T01:00:00Z",
      savedDrawings: [drawing],
      notDrawn: [],
    }

    act(() => dispatchMarketConversationDrawingResult(drawingResult))
    await waitFor(() =>
      expect(screen.getByTestId("chart-saved-drawings")).toHaveTextContent(
        drawing.id
      )
    )
    expect(createDrawing).not.toHaveBeenCalled()

    act(() =>
      dispatchMarketConversationDrawingResult({
        ...drawingResult,
        targetChart: { ...drawingResult.targetChart, assetId: 102 },
      })
    )
    expect(screen.getByTestId("chart-saved-drawings").textContent).toBe(
      drawing.id
    )
    act(() => dispatchMarketConversationDrawingResult(drawingResult))
    expect(getDrawingSet).toHaveBeenCalledTimes(loadsBeforeResult + 1)
  })

  it("reloads drawing changes and protects a clear confirmation opened at an older revision", async () => {
    const user = userEvent.setup()
    const saved = createDrawingResponse(
      "00000000-0000-4000-8000-000000000017",
      105
    )
    const updated = {
      ...saved,
      version: 2,
      data: {
        ...saved.data,
        points: [{ timestamp: 1_700_000_000_000, price: 125 }],
        style: { color: "blue" as const, size: 4 as const },
      },
    }
    const remoteAfterClear = createDrawingResponse(
      "00000000-0000-4000-8000-000000000018",
      130
    )
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })
    getAnnotations.mockResolvedValue({
      success: true,
      data: [
        createHotAnnotation("annotation-1", "2026-08-23T00:00:00.000Z"),
        createPeriodAnnotation(
          "period-annotation-1",
          "2026-08-23T00:00:00.000Z"
        ),
      ],
    })
    drawingServerRevision.current = 1
    getDrawingSet.mockImplementation(async () => ({
      success: true,
      data:
        drawingServerRevision.current === 1
          ? { revision: 1, drawings: [saved] }
          : drawingServerRevision.current === 2
            ? { revision: 2, drawings: [updated] }
            : drawingServerRevision.current === 4
              ? { revision: 4, drawings: [remoteAfterClear] }
              : { revision: drawingServerRevision.current, drawings: [] },
    }))
    clearDrawingSet.mockImplementation(
      async (request: { expectedRevision: number }) => {
        if (request.expectedRevision !== drawingServerRevision.current) {
          return {
            success: false,
            error: "changed",
            code: "DRAWING_SET_CONFLICT",
          }
        }

        drawingServerRevision.current += 1
        return {
          success: true,
          data: { revision: drawingServerRevision.current },
        }
      }
    )

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
          workspaceId={7}
        />
      </LocalizationProvider>
    )

    await waitFor(() =>
      expect(screen.getByTestId("chart-saved-drawings")).toHaveTextContent(
        saved.id
      )
    )
    await waitFor(() =>
      expect(screen.getByTestId("chart-rest-candles")).toHaveTextContent(
        "2026-08-23T00:00:00.000Z"
      )
    )
    await waitFor(() =>
      expect(screen.getByTestId("chart-annotations")).toHaveTextContent(
        "annotation-1"
      )
    )
    const candles = screen.getByTestId("chart-rest-candles").textContent
    const annotations = screen.getByTestId("chart-annotations").textContent
    expect(annotations).toContain('"annotationType":"WARM_EPISODE"')
    expect(annotations).toContain("period-annotation-1")
    await waitFor(() => expect(FakeEventSource.drawingCurrent).not.toBeNull())
    const stream = FakeEventSource.drawingCurrent
    if (!stream) throw new Error("Drawing stream is unavailable")
    const initialLoadCount = getDrawingSet.mock.calls.length

    await user.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.drawings.clearAll,
      })
    )
    await screen.findByRole("alertdialog")

    drawingServerRevision.current = 2
    act(() =>
      stream.emit("drawing-changed", {
        workspaceId: 7,
        assetId: 101,
        timeframe: "1m",
        revision: 2,
      })
    )

    await waitFor(() => {
      expect(getDrawingSet).toHaveBeenCalledTimes(initialLoadCount + 1)
      expect(screen.getByTestId("chart-saved-drawings")).toHaveAttribute(
        "data-drawings",
        JSON.stringify([updated])
      )
    })

    await user.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.drawings.clearAllConfirm,
      })
    )

    await screen.findByText(
      viDictionary.marketCharts.drawings.clearConflictTitle
    )
    expect(clearDrawingSet).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ expectedRevision: 1 })
    )
    expect(getDrawingSet).toHaveBeenCalledTimes(initialLoadCount + 2)
    expect(screen.getByTestId("chart-saved-drawings")).toHaveAttribute(
      "data-drawings",
      JSON.stringify([updated])
    )

    await user.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.drawings.clearAllConfirm,
      })
    )

    await waitFor(() =>
      expect(screen.getByTestId("chart-saved-drawings")).toHaveAttribute(
        "data-drawings",
        "[]"
      )
    )
    expect(clearDrawingSet).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ expectedRevision: 2 })
    )
    expect(screen.getByTestId("chart-rest-candles").textContent).toBe(candles)
    expect(screen.getByTestId("chart-annotations").textContent).toBe(
      annotations
    )
    expect(getCandles).toHaveBeenCalledOnce()
    expect(getAnnotations).toHaveBeenCalledOnce()

    drawingServerRevision.current = 4
    act(() =>
      stream.emit("drawing-changed", {
        workspaceId: 7,
        assetId: 101,
        timeframe: "1m",
        revision: 4,
      })
    )
    await waitFor(() =>
      expect(screen.getByTestId("chart-saved-drawings")).toHaveAttribute(
        "data-drawings",
        JSON.stringify([remoteAfterClear])
      )
    )

    drawingServerRevision.current = 5
    act(() =>
      stream.emit("drawing-changed", {
        workspaceId: 7,
        assetId: 101,
        timeframe: "1m",
        revision: 5,
      })
    )
    await waitFor(() =>
      expect(screen.getByTestId("chart-saved-drawings")).toHaveAttribute(
        "data-drawings",
        "[]"
      )
    )
    expect(screen.getByTestId("chart-rest-candles").textContent).toBe(candles)
    expect(screen.getByTestId("chart-annotations").textContent).toBe(
      annotations
    )
  })

  it("ignores a drawing event from a chart after switching to another asset", async () => {
    const user = userEvent.setup()
    const oldDrawing = createDrawingResponse(
      "00000000-0000-4000-8000-000000000013",
      100
    )
    const currentDrawing = createDrawingResponse(
      "00000000-0000-4000-8000-000000000014",
      200
    )
    const staleDrawing = createDrawingResponse(
      "00000000-0000-4000-8000-000000000015",
      300
    )
    getCandles.mockImplementation(async ({ assetId, timeframe }) => ({
      success: true,
      data: createCandleResponse(assetId, timeframe),
    }))
    getDrawingSet.mockImplementation(async ({ assetId }) => ({
      success: true,
      data:
        assetId === 101
          ? { revision: 1, drawings: [oldDrawing] }
          : { revision: 1, drawings: [currentDrawing] },
    }))

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
          workspaceId={7}
        />
      </LocalizationProvider>
    )

    await waitFor(() =>
      expect(screen.getByTestId("chart-saved-drawings")).toHaveTextContent(
        oldDrawing.id
      )
    )
    await waitFor(() =>
      expect(FakeEventSource.drawingInstances).toHaveLength(1)
    )
    const oldStream = FakeEventSource.drawingCurrent!

    await user.click(
      screen.getByRole("combobox", {
        name: viDictionary.marketCharts.controls.assetLabel,
      })
    )
    await user.click(
      await screen.findByRole("option", { name: "XAUUSD - Gold" })
    )

    await waitFor(() =>
      expect(screen.getByTestId("chart-saved-drawings")).toHaveTextContent(
        currentDrawing.id
      )
    )
    await waitFor(() =>
      expect(FakeEventSource.drawingInstances).toHaveLength(2)
    )
    expect(oldStream.close).toHaveBeenCalledOnce()
    const currentDrawingLoadCount = getDrawingSet.mock.calls.length

    act(() =>
      oldStream.emit("drawing-created", {
        workspaceId: 7,
        assetId: 101,
        timeframe: "1m",
        revision: 99,
        drawing: staleDrawing,
      })
    )
    act(() =>
      oldStream.emit("drawing-changed", {
        workspaceId: 7,
        assetId: 101,
        timeframe: "1m",
        revision: 99,
      })
    )

    expect(screen.getByTestId("chart-saved-drawings")).toHaveTextContent(
      currentDrawing.id
    )
    expect(screen.getByTestId("chart-saved-drawings")).not.toHaveTextContent(
      staleDrawing.id
    )
    expect(getDrawingSet).toHaveBeenCalledTimes(currentDrawingLoadCount)
  })

  it("ignores a drawing-set response from the previous chart when it resolves after a switch", async () => {
    const user = userEvent.setup()
    const oldDrawing = createDrawingResponse(
      "00000000-0000-4000-8000-000000000024",
      100
    )
    const currentDrawing = createDrawingResponse(
      "00000000-0000-4000-8000-000000000025",
      200
    )
    const oldLoad = createDeferred<{
      success: true
      data: MarketChartDrawingSetResponse
    }>()
    getCandles.mockImplementation(async ({ assetId, timeframe }) => ({
      success: true,
      data: createCandleResponse(assetId, timeframe),
    }))
    getDrawingSet.mockImplementation(async ({ assetId }) =>
      assetId === 101
        ? oldLoad.promise
        : {
            success: true as const,
            data: { revision: 1, drawings: [currentDrawing] },
          }
    )

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
          workspaceId={7}
        />
      </LocalizationProvider>
    )

    await screen.findByTestId("chart-rest-candles")
    await waitFor(() =>
      expect(FakeEventSource.drawingInstances).toHaveLength(1)
    )
    expect(getDrawingSet).toHaveBeenCalledWith(
      expect.objectContaining({ assetId: 101 })
    )

    await user.click(
      screen.getByRole("combobox", {
        name: viDictionary.marketCharts.controls.assetLabel,
      })
    )
    await user.click(
      await screen.findByRole("option", { name: "XAUUSD - Gold" })
    )

    await waitFor(() =>
      expect(screen.getByTestId("chart-saved-drawings")).toHaveTextContent(
        currentDrawing.id
      )
    )
    await act(async () => {
      oldLoad.resolve({
        success: true,
        data: { revision: 90, drawings: [oldDrawing] },
      })
      await oldLoad.promise
    })

    expect(screen.getByTestId("chart-saved-drawings")).toHaveAttribute(
      "data-drawings",
      JSON.stringify([currentDrawing])
    )
    expect(screen.getByTestId("chart-saved-drawings")).not.toHaveTextContent(
      oldDrawing.id
    )
  })

  it("guards removal of the active watchlist asset while drawings are dirty", async () => {
    const user = userEvent.setup()
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
          workspaceId={7}
        />
      </LocalizationProvider>
    )

    await screen.findByTestId("chart-rest-candles")
    await makeChartDrawingUnsaved()

    const stay = vi.fn()
    const stayRequest = new CustomEvent(
      WORKSPACE_WATCHLIST_ASSET_REMOVAL_REQUESTED_EVENT,
      {
        cancelable: true,
        detail: { workspaceId: 7, assetIds: [101], proceed: stay },
      }
    )
    act(() => expect(window.dispatchEvent(stayRequest)).toBe(false))
    expect(stayRequest.defaultPrevented).toBe(true)
    await screen.findByRole("alertdialog")
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.drawings.stay,
      })
    )
    expect(stay).not.toHaveBeenCalled()
    expect(
      screen.getByText(viDictionary.marketCharts.drawings.notSaved)
    ).toBeVisible()
    expect(screen.getByTestId("chart-rest-candles")).toBeInTheDocument()

    const leave = vi.fn()
    const leaveRequest = new CustomEvent(
      WORKSPACE_WATCHLIST_ASSET_REMOVAL_REQUESTED_EVENT,
      {
        cancelable: true,
        detail: { workspaceId: 7, assetIds: [101], proceed: leave },
      }
    )
    act(() => expect(window.dispatchEvent(leaveRequest)).toBe(false))
    await screen.findByRole("alertdialog")
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.drawings.leaveAndDiscard,
      })
    )
    expect(leave).toHaveBeenCalledOnce()
  })

  it("does not block removal of a different watchlist asset", async () => {
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
          workspaceId={7}
        />
      </LocalizationProvider>
    )

    await screen.findByTestId("chart-rest-candles")
    await makeChartDrawingUnsaved()

    const proceed = vi.fn()
    const request = new CustomEvent(
      WORKSPACE_WATCHLIST_ASSET_REMOVAL_REQUESTED_EVENT,
      {
        cancelable: true,
        detail: { workspaceId: 7, assetIds: [102], proceed },
      }
    )
    act(() => expect(window.dispatchEvent(request)).toBe(true))
    expect(request.defaultPrevented).toBe(false)
    expect(proceed).not.toHaveBeenCalled()
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })

  it("confirms before switching workspaces with unsaved drawings", async () => {
    const user = userEvent.setup()
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
          workspaceId={7}
        />
      </LocalizationProvider>
    )

    await screen.findByTestId("chart-rest-candles")
    await makeChartDrawingUnsaved()
    const stay = vi.fn()
    const stayRequest = new CustomEvent(WORKSPACE_CHANGE_REQUESTED_EVENT, {
      cancelable: true,
      detail: { workspaceId: 8, proceed: stay },
    })

    act(() => expect(window.dispatchEvent(stayRequest)).toBe(false))
    await screen.findByRole("alertdialog")
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.drawings.stay,
      })
    )
    expect(stay).not.toHaveBeenCalled()
    expect(
      screen.getByText(viDictionary.marketCharts.drawings.notSaved)
    ).toBeVisible()

    const leave = vi.fn()
    const leaveRequest = new CustomEvent(WORKSPACE_CHANGE_REQUESTED_EVENT, {
      cancelable: true,
      detail: { workspaceId: 8, proceed: leave },
    })
    act(() => expect(window.dispatchEvent(leaveRequest)).toBe(false))
    await screen.findByRole("alertdialog")
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.drawings.leaveAndDiscard,
      })
    )
    expect(leave).toHaveBeenCalledOnce()
  })

  it("guards internal route clicks and proceeds only after leaving", async () => {
    const user = userEvent.setup()
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })
    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
          workspaceId={7}
        />
      </LocalizationProvider>
    )
    await screen.findByTestId("chart-rest-candles")
    await makeChartDrawingUnsaved()

    const link = document.createElement("a")
    link.id = "market-chart-leave-test-link"
    link.href = "/vi/overview"
    link.textContent = "Overview"
    document.body.append(link)

    await user.click(link)
    await screen.findByRole("alertdialog")
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.drawings.stay,
      })
    )
    expect(routerPush).not.toHaveBeenCalled()
    expect(
      screen.getByText(viDictionary.marketCharts.drawings.notSaved)
    ).toBeVisible()

    await user.click(link)
    await screen.findByRole("alertdialog")
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.drawings.leaveAndDiscard,
      })
    )
    expect(routerPush).toHaveBeenCalledOnce()
    expect(routerPush).toHaveBeenCalledWith("/vi/overview")
    link.remove()
  })

  it("guards browser Back and returns to the prior route only after confirmation", async () => {
    const user = userEvent.setup()
    window.history.replaceState(
      null,
      "",
      "/vi/market-charts?assetId=101&timeframe=1m"
    )
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })
    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
          workspaceId={7}
        />
      </LocalizationProvider>
    )
    await screen.findByTestId("chart-rest-candles")
    await makeChartDrawingUnsaved()

    window.history.pushState(null, "", "/vi/overview")
    act(() => window.dispatchEvent(new PopStateEvent("popstate")))
    await screen.findByRole("alertdialog")
    expect(window.location.pathname).toBe("/vi/market-charts")
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.drawings.stay,
      })
    )
    expect(
      screen.getByText(viDictionary.marketCharts.drawings.notSaved)
    ).toBeVisible()
    expect(window.location.pathname).toBe("/vi/market-charts")

    window.history.pushState(null, "", "/vi/overview")
    act(() => window.dispatchEvent(new PopStateEvent("popstate")))
    await screen.findByRole("alertdialog")
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.drawings.leaveAndDiscard,
      })
    )
    await waitFor(() => expect(window.location.pathname).toBe("/vi/overview"))
  })

  it("retains failed drawing changes when the watchlist refresh adds another asset", async () => {
    const assetsWithAnotherItem = [
      ...watchlistAssets,
      {
        id: 3,
        assetId: 103,
        assetName: "Ethereum",
        assetSymbol: "ETH/USDT",
        assetType: "CRYPTO",
        createdDate: "2026-01-03T00:00:00.000Z",
      },
    ] satisfies WorkspaceWatchlistAssetListItemResponse[]
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              success: true,
              data: createCandleResponse(101, "1m"),
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }
          )
      )
    )
    const client = (assets: WorkspaceWatchlistAssetListItemResponse[]) => (
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbenchClient
          watchlistAssets={assets}
          watchlistError={null}
          workspaceId={7}
        />
      </LocalizationProvider>
    )
    const view = render(client(watchlistAssets))
    await screen.findByTestId("chart-rest-candles")
    await makeChartDrawingUnsaved()
    const drawingLoadsBeforeRefresh = getDrawingSet.mock.calls.length

    view.rerender(client(assetsWithAnotherItem))

    await waitFor(() =>
      expect(getDrawingSet).toHaveBeenCalledTimes(drawingLoadsBeforeRefresh)
    )
    expect(
      screen.getByText(viDictionary.marketCharts.drawings.notSaved)
    ).toBeVisible()
  })

  it("only offers Signal Engine to permitted users and restarts when switched back on", async () => {
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })
    const view = render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <PermissionProvider permissions={[]}>
          <MarketChartWorkbench
            watchlistAssets={watchlistAssets}
            watchlistError={null}
          />
        </PermissionProvider>
      </LocalizationProvider>
    )
    expect(
      screen.queryByRole("switch", { name: "Signal Engine" })
    ).not.toBeInTheDocument()
    expect(getSignalEngine).not.toHaveBeenCalled()
    view.rerender(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <PermissionProvider permissions={["signal-engine:use"]}>
          <MarketChartWorkbench
            watchlistAssets={watchlistAssets}
            watchlistError={null}
          />
        </PermissionProvider>
      </LocalizationProvider>
    )
    const toggle = screen.getByRole("switch", { name: "Signal Engine" })
    fireEvent.click(toggle)
    await waitFor(() =>
      expect(getSignalEngine).toHaveBeenCalledWith(
        {
          assetId: 101,
          timeframe: "1m",
          opening: true,
        },
        expect.any(AbortSignal)
      )
    )
    expect(
      await screen.findByRole("region", { name: "Buy" })
    ).toBeInTheDocument()
    fireEvent.click(toggle)
    expect(
      screen.queryByRole("region", { name: "Buy" })
    ).not.toBeInTheDocument()
    getSignalEngine.mockClear()
    fireEvent.click(toggle)
    await waitFor(() =>
      expect(getSignalEngine).toHaveBeenCalledWith(
        { assetId: 101, timeframe: "1m", opening: true },
        expect.any(AbortSignal)
      )
    )
  })

  it("keeps an in-flight send locked across the actual Engine switch", async () => {
    const pending = createDeferred<{
      outcome: "SENT"
      destination: { id: number; name: string }
      scoredAt: string
    }>()
    sendSignalEngineScenario.mockReturnValueOnce(pending.promise)
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })
    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <PermissionProvider permissions={["signal-engine:use"]}>
          <MarketChartWorkbench
            watchlistAssets={watchlistAssets}
            watchlistError={null}
            workspaceId={7}
          />
        </PermissionProvider>
      </LocalizationProvider>
    )
    await screen.findByTestId("chart-rest-candles")
    const toggle = screen.getByRole("switch", { name: "Signal Engine" })
    fireEvent.click(toggle)
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /^Gửi kịch bản Buy/ })
      ).toBeEnabled()
    )
    fireEvent.click(screen.getByRole("button", { name: /^Gửi kịch bản Buy/ }))
    expect(sendSignalEngineScenario).toHaveBeenCalledTimes(1)
    fireEvent.click(toggle)
    expect(
      screen.queryByRole("button", { name: /^Gửi kịch bản Buy/ })
    ).not.toBeInTheDocument()
    fireEvent.click(toggle)
    const remountedBuy = await screen.findByRole("button", {
      name: /^Gửi kịch bản Buy/,
    })
    expect(remountedBuy).toBeDisabled()
    fireEvent.click(remountedBuy)
    expect(sendSignalEngineScenario).toHaveBeenCalledTimes(1)
    await act(async () =>
      pending.resolve({
        outcome: "SENT",
        destination: { id: 12, name: "Alerts" },
        scoredAt: "2026-12-01T12:00:00Z",
      })
    )
    await waitFor(() => expect(remountedBuy).toBeEnabled())
  })

  it.each([
    ["SENT", "Đã gửi tới Alerts."],
    ["FAILED", "Không gửi được tín hiệu. Hãy thử lại."],
    [
      "UNKNOWN",
      "Chưa xác nhận được kết quả. Hãy kiểm tra Telegram trước khi gửi lại.",
    ],
  ] as const)(
    "handles %s after the Engine is turned off",
    async (outcome, message) => {
      const pending = createDeferred<{
        outcome: typeof outcome
        destination: { id: number; name: string }
        scoredAt: string
      }>()
      sendSignalEngineScenario.mockReturnValueOnce(pending.promise)
      getCandles.mockResolvedValue({
        success: true,
        data: createCandleResponse(101, "1m"),
      })
      render(
        <LocalizationProvider locale="vi" dictionary={viDictionary}>
          <PermissionProvider permissions={["signal-engine:use"]}>
            <MarketChartWorkbench
              watchlistAssets={watchlistAssets}
              watchlistError={null}
              workspaceId={7}
            />
          </PermissionProvider>
        </LocalizationProvider>
      )
      await screen.findByTestId("chart-rest-candles")
      const toggle = screen.getByRole("switch", { name: "Signal Engine" })
      fireEvent.click(toggle)
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: /^Gửi kịch bản Buy/ })
        ).toBeEnabled()
      )
      fireEvent.click(screen.getByRole("button", { name: /^Gửi kịch bản Buy/ }))
      fireEvent.click(toggle)
      await act(async () =>
        pending.resolve({
          outcome,
          destination: { id: 12, name: "Alerts" },
          scoredAt: "2026-12-01T12:00:00Z",
        })
      )
      if (outcome === "SENT") {
        expect(
          screen.queryByText(message, { exact: false })
        ).not.toBeInTheDocument()
      } else {
        const status = screen.getByText(message, { exact: false })
        expect(status).toBeVisible()
        expect(status).toHaveAttribute("role", "alert")
      }
      expect(
        screen.queryByRole("button", { name: /^Gửi kịch bản Buy/ })
      ).not.toBeInTheDocument()
      expect(sendSignalEngineScenario).toHaveBeenCalledTimes(1)
    }
  )

  it("keeps the original workspace send locked after switching away and back", async () => {
    const pending = createDeferred<{
      outcome: "SENT"
      destination: { id: number; name: string }
      scoredAt: string
    }>()
    sendSignalEngineScenario.mockReturnValueOnce(pending.promise)
    const candles = createCandleResponse(101, "1m")
    getCandles.mockResolvedValue({ success: true, data: candles })
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ success: true, data: candles }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
      )
    )
    const client = (workspaceId: number) => (
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <PermissionProvider permissions={["signal-engine:use"]}>
          <MarketChartWorkbenchClient
            watchlistAssets={watchlistAssets}
            watchlistError={null}
            workspaceId={workspaceId}
          />
        </PermissionProvider>
      </LocalizationProvider>
    )
    const view = render(client(7))
    await screen.findByTestId("chart-rest-candles")
    fireEvent.click(screen.getByRole("switch", { name: "Signal Engine" }))
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /^Gửi kịch bản Buy/ })
      ).toBeEnabled()
    )
    fireEvent.click(screen.getByRole("button", { name: /^Gửi kịch bản Buy/ }))
    act(() =>
      window.dispatchEvent(
        new CustomEvent(CURRENT_WORKSPACE_CHANGED_EVENT, {
          detail: { workspaceId: 8 },
        })
      )
    )
    view.rerender(client(8))
    await screen.findByTestId("chart-rest-candles")
    act(() =>
      window.dispatchEvent(
        new CustomEvent(CURRENT_WORKSPACE_CHANGED_EVENT, {
          detail: { workspaceId: 7 },
        })
      )
    )
    view.rerender(client(7))
    await screen.findByTestId("chart-rest-candles")
    fireEvent.click(screen.getByRole("switch", { name: "Signal Engine" }))
    const buy = await screen.findByRole("button", { name: /^Gửi kịch bản Buy/ })
    await screen.findByText("Telegram · Alerts")
    expect(buy).toBeDisabled()
    fireEvent.click(buy)
    expect(sendSignalEngineScenario).toHaveBeenCalledTimes(1)
    await act(async () =>
      pending.resolve({
        outcome: "SENT",
        destination: { id: 12, name: "Alerts" },
        scoredAt: "2026-12-01T12:00:00Z",
      })
    )
  })

  it("opens a new Signal Engine request on asset and timeframe changes and ignores the previous response", async () => {
    const old = createDeferred<ReturnType<typeof signalEngineResponse>>()
    getSignalEngine.mockImplementation(({ assetId, timeframe }) =>
      assetId === 101
        ? old.promise
        : Promise.resolve(signalEngineResponse(assetId, timeframe))
    )
    getCandles.mockImplementation(async ({ assetId, timeframe }) => ({
      success: true,
      data: createCandleResponse(assetId, timeframe),
    }))
    const chart = () => (
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <PermissionProvider permissions={["signal-engine:use"]}>
          <MarketChartWorkbench
            watchlistAssets={watchlistAssets}
            watchlistError={null}
          />
        </PermissionProvider>
      </LocalizationProvider>
    )
    const view = render(chart())
    fireEvent.click(screen.getByRole("switch", { name: "Signal Engine" }))
    await waitFor(() =>
      expect(getSignalEngine).toHaveBeenCalledWith(
        {
          assetId: 101,
          timeframe: "1m",
          opening: true,
        },
        expect.any(AbortSignal)
      )
    )
    routeSearchParams.current = new URLSearchParams("assetId=102&timeframe=1m")
    view.rerender(chart())
    await waitFor(() =>
      expect(getSignalEngine).toHaveBeenCalledWith(
        {
          assetId: 102,
          timeframe: "1m",
          opening: true,
        },
        expect.any(AbortSignal)
      )
    )
    expect(await screen.findByText(/XAUUSD.*1m/)).toBeInTheDocument()
    await act(async () => {
      old.resolve(signalEngineResponse())
    })
    expect(screen.queryByText(/BTC\/USDT.*Chấm lúc/)).not.toBeInTheDocument()
    routeSearchParams.current = new URLSearchParams("assetId=102&timeframe=5m")
    view.rerender(chart())
    await waitFor(() =>
      expect(getSignalEngine).toHaveBeenCalledWith(
        {
          assetId: 102,
          timeframe: "5m",
          opening: true,
        },
        expect.any(AbortSignal)
      )
    )
    expect(await screen.findByText(/XAUUSD.*5m/)).toBeInTheDocument()
  })

  it.each(["1m", "1w", "1mo"] as const)(
    "updates the native live candle while preserving REST history at the %s boundary",
    async (timeframe: keyof typeof candlesForBoundary) => {
      routeSearchParams.current = new URLSearchParams(
        `assetId=101&timeframe=${timeframe}`
      )
      const restCandles = createRestCandles(candlesForBoundary[timeframe])
      const receivedAt = candlesForBoundary[timeframe][1]
      const candleResponse = {
        provider: "fixture",
        symbol: "BTC/USDT",
        asset: {
          id: 101,
          name: "Bitcoin",
          symbol: "BTC/USDT",
          type: "CRYPTO",
          pricePrecision: 2,
        },
        timeframe,
        from: restCandles[0].time,
        to: "2026-10-13T00:00:00.000Z",
        candles: restCandles,
      }
      getCandles.mockResolvedValue({ success: true, data: candleResponse })

      render(
        <LocalizationProvider locale="vi" dictionary={viDictionary}>
          <MarketChartWorkbench
            watchlistAssets={watchlistAssets}
            watchlistError={null}
          />
        </LocalizationProvider>
      )

      const candlesOnChart = await screen.findByTestId("chart-rest-candles")
      await waitFor(() =>
        expect(candlesOnChart).toHaveTextContent(JSON.stringify(restCandles))
      )
      const liveCandleOnChart = () => screen.getByTestId("chart-live-candle")
      const accessibleQuote = () => screen.getByTestId("chart-accessible-quote")
      expect(JSON.parse(liveCandleOnChart().textContent || "null")).toBeNull()
      expect(accessibleQuote()).toHaveAttribute("data-price", "none")
      expect(accessibleQuote()).toHaveAttribute("data-tone", "none")
      await waitFor(() => {
        expect(FakeEventSource.current).not.toBeNull()
        expect(
          new URL(FakeEventSource.current!.url).searchParams.get("timeframe")
        ).toBe(timeframe)
      })
      const source = FakeEventSource.current!
      const sourceCount = FakeEventSource.instances.length
      expect(
        FakeEventSource.instances
          .slice(0, -1)
          .every((instance) => instance.close.mock.calls.length === 1)
      ).toBe(true)

      await act(async () => {
        source.emit("snapshot", {
          asset: candleResponse.asset,
          symbol: "BTC/USDT",
          timeframe,
          quote: {
            assetId: 101,
            symbol: "BTC/USDT",
            price: 4261.5,
            receivedAt,
            stale: false,
          },
          status: {
            assetId: 101,
            symbol: "BTC/USDT",
            state: "SUBSCRIBED",
            message: null,
            stale: false,
            observedAt: receivedAt,
          },
        })
      })
      await waitFor(() =>
        expect(
          JSON.parse(liveCandleOnChart().textContent || "null")
        ).toMatchObject({
          time: restCandles[1].time,
          open: restCandles[1].open,
          high: 4261.5,
          low: restCandles[1].low,
          close: 4261.5,
          volume: restCandles[1].volume,
        })
      )
      expect(accessibleQuote()).toHaveAttribute("data-price", "4261.5")
      expect(accessibleQuote()).toHaveAttribute("data-tone", "live")
      expect(
        screen.getByText(viDictionary.marketCharts.live.live)
      ).toBeVisible()
      expect(screen.queryByText(/Giá hiện tại:/)).not.toBeInTheDocument()
      expect(candlesOnChart).toHaveTextContent(JSON.stringify(restCandles))
      expect(restCandles[1].close).toBe(4245)

      await act(async () => {
        source.emit("price", {
          assetId: 101,
          symbol: "BTC/USDT",
          price: 4234,
          receivedAt,
          stale: false,
        })
      })

      await waitFor(() =>
        expect(
          JSON.parse(liveCandleOnChart().textContent || "null")
        ).toMatchObject({
          time: restCandles[1].time,
          open: restCandles[1].open,
          high: 4261.5,
          low: 4234,
          close: 4234,
          volume: restCandles[1].volume,
        })
      )
      expect(accessibleQuote()).toHaveAttribute("data-price", "4234")
      expect(accessibleQuote()).toHaveAttribute("data-tone", "live")
      expect(candlesOnChart).toHaveTextContent(JSON.stringify(restCandles))

      await act(async () => {
        source.emit("status", {
          assetId: 101,
          symbol: "BTC/USDT",
          state: "STALE",
          message: null,
          stale: true,
          observedAt: receivedAt,
        })
      })
      expect(accessibleQuote()).toHaveAttribute("data-price", "4234")
      expect(accessibleQuote()).toHaveAttribute("data-tone", "neutral")
      expect(
        screen.getByText(viDictionary.marketCharts.live.stale)
      ).toBeVisible()

      await act(async () => {
        source.emit("snapshot", {
          asset: candleResponse.asset,
          symbol: "BTC/USDT",
          timeframe,
          quote: null,
          status: {
            assetId: 101,
            symbol: "BTC/USDT",
            state: "RECONNECTING",
            message: null,
            stale: true,
            observedAt: receivedAt,
          },
        })
      })
      expect(accessibleQuote()).toHaveAttribute("data-price", "4234")
      expect(accessibleQuote()).toHaveAttribute("data-tone", "neutral")
      expect(
        JSON.parse(liveCandleOnChart().textContent || "null")
      ).toMatchObject({ close: 4234, volume: restCandles[1].volume })

      await act(async () => {
        source.readyState = FakeEventSource.CONNECTING
        source.emit("error")
      })
      expect(accessibleQuote()).toHaveAttribute("data-price", "4234")
      expect(accessibleQuote()).toHaveAttribute("data-tone", "neutral")
      expect(
        screen.getByText(viDictionary.marketCharts.live.reconnecting)
      ).toBeVisible()

      await act(async () => {
        source.emit("error", {
          assetId: 101,
          symbol: "BTC/USDT",
          message: "Dịch vụ dữ liệu tạm thời không khả dụng.",
          observedAt: receivedAt,
        })
      })
      expect(accessibleQuote()).toHaveAttribute("data-price", "4234")
      expect(accessibleQuote()).toHaveAttribute("data-tone", "neutral")
      expect(
        screen.getByText(viDictionary.marketCharts.live.error)
      ).toBeVisible()

      await act(async () => {
        source.emit("status", {
          assetId: 101,
          symbol: "BTC/USDT",
          state: "MARKET_CLOSED",
          message: null,
          stale: false,
          observedAt: receivedAt,
        })
      })
      expect(accessibleQuote()).toHaveAttribute("data-price", "4234")
      expect(accessibleQuote()).toHaveAttribute("data-tone", "neutral")
      expect(
        screen.getByText(viDictionary.marketCharts.live.marketClosed)
      ).toBeVisible()
      expect(FakeEventSource.instances).toHaveLength(sourceCount)
    }
  )

  it("shows valid candles while annotations and historical events are pending", async () => {
    const annotationRequest = createDeferred<{
      success: boolean
      data: []
    }>()
    const calendarRequest = createDeferred<{
      success: boolean
      data: []
    }>()
    let historicalCalendarRequested = false
    let candleResponseAt = 0
    let candlePaintAt = 0
    let annotationSettled = false
    let calendarSettled = false
    getCandles.mockImplementation(async () => {
      candleResponseAt = performance.now()
      return { success: true, data: createCandleResponse(101, "1m") }
    })
    getAnnotations.mockImplementation(() => annotationRequest.promise)
    getCalendarEvents.mockImplementation((request) => {
      if (Date.parse(request.to) > Date.now()) {
        return Promise.resolve({ success: true, data: [] })
      }

      historicalCalendarRequested = true
      return calendarRequest.promise
    })

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    const mobileStatusRegion = await screen.findByTestId(
      "market-chart-marker-status"
    )
    expect(mobileStatusRegion).toHaveAttribute("role", "status")
    expect(mobileStatusRegion).toHaveAttribute("aria-live", "polite")
    expect(mobileStatusRegion).toHaveAttribute("aria-atomic", "true")
    expect(mobileStatusRegion).toHaveTextContent(
      viDictionary.marketCharts.annotations.loadingEvents
    )
    expect(mobileStatusRegion).toHaveTextContent(
      viDictionary.marketCharts.calendar.loadingEvents
    )

    await waitFor(() => {
      expect(getAnnotations).toHaveBeenCalledOnce()
      expect(historicalCalendarRequested).toBe(true)
    })

    const expectedRestCandles = createRestCandles([
      "2026-08-23T00:00:00.000Z",
      "2026-08-23T00:01:00.000Z",
    ])
    const expectedCandles = JSON.stringify(expectedRestCandles)
    const expectedReadout = JSON.stringify(
      expectedNativeCandleReadout(expectedRestCandles[1], "1m")
    )
    const candlesAreVisible = () => {
      const element = screen.queryByTestId("chart-rest-candles")
      const readout = screen.queryByTestId("chart-candle-readout")

      return Boolean(
        element?.textContent === expectedCandles &&
        element.parentElement?.classList.contains("visible") &&
        readout?.getAttribute("data-readout") === expectedReadout
      )
    }
    let visibleWhileSupplementsPending = false
    try {
      await waitFor(
        () => {
          expect(candlesAreVisible()).toBe(true)
          candlePaintAt ||= performance.now()
        },
        { interval: 5, timeout: 120 }
      )
      visibleWhileSupplementsPending = true
    } catch {
      // Resolve the controlled requests below so the baseline can be timed.
    }
    const supplementsPendingAtCandlePaint =
      !annotationSettled && !calendarSettled

    annotationSettled = true
    calendarSettled = true
    await act(async () => {
      annotationRequest.resolve({ success: true, data: [] })
      calendarRequest.resolve({ success: true, data: [] })
    })
    await waitFor(() => {
      const candlesOnChart = screen.getByTestId("chart-rest-candles")
      expect(candlesOnChart).toHaveTextContent(expectedCandles)
      expect(candlesOnChart.parentElement).toHaveClass("visible")
      expect(screen.getByTestId("chart-candle-readout")).toHaveAttribute(
        "data-readout",
        expectedReadout
      )
      expect(mobileStatusRegion).toHaveTextContent(
        viDictionary.marketCharts.annotations.noEvents
      )
      expect(mobileStatusRegion).toHaveTextContent(
        viDictionary.marketCharts.calendar.noEvents
      )
      candlePaintAt ||= performance.now()
    })

    const firstCandleAfterResponseMs = candlePaintAt - candleResponseAt
    console.info(
      `MARKET_CHART_FIRST_CANDLE_MS=${firstCandleAfterResponseMs.toFixed(1)}; supplements_pending_at_paint=${supplementsPendingAtCandlePaint}`
    )

    expect(visibleWhileSupplementsPending).toBe(true)
  })

  it("keeps event counts scoped to a selection with a known candle range", async () => {
    const firstCandleRequest = createDeferred<{
      success: true
      data: ReturnType<typeof createCandleResponse>
    }>()
    const nextCandleRequest = createDeferred<{
      success: true
      data: ReturnType<typeof createCandleResponse>
    }>()
    const priorEventTime = "2026-08-23T00:01:00.000Z"
    const priorEvent: MarketChartEconomicCalendarEventResponse = {
      id: 101,
      assetId: 101,
      time: priorEventTime,
      scheduledAt: priorEventTime,
      title: "Prior selection event",
      impact: "HIGH",
      status: "AVAILABLE",
    }

    window.localStorage.setItem(
      "signapse:market-charts:calendar-layer:v1",
      "true"
    )
    getCandles
      .mockImplementationOnce(() => firstCandleRequest.promise)
      .mockImplementationOnce(() => nextCandleRequest.promise)
    getAnnotations.mockResolvedValueOnce({
      success: true,
      data: [createHotAnnotation("prior-selection", priorEventTime)],
    })
    getCalendarEvents.mockImplementation(async (request) =>
      Date.parse(request.to) > Date.now()
        ? { success: true, data: [] }
        : request.assetId === 101
          ? { success: true, data: [priorEvent] }
          : { success: true, data: [] }
    )

    const view = render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    const annotationLoading =
      viDictionary.marketCharts.annotations.loadingEvents
    const calendarLoading = viDictionary.marketCharts.calendar.loadingEvents
    expect(await screen.findByText(annotationLoading)).toBeVisible()
    expect(
      screen
        .getAllByText(calendarLoading)
        .some(
          (element) =>
            element.getAttribute("role") === "status" &&
            !element.classList.contains("sr-only")
        )
    ).toBe(true)
    expect(
      screen.queryByText(viDictionary.marketCharts.annotations.noEvents)
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText(viDictionary.marketCharts.calendar.noEvents)
    ).not.toBeInTheDocument()

    await act(async () => {
      firstCandleRequest.resolve({
        success: true,
        data: createCandleResponse(101, "1m"),
      })
    })
    expect(await screen.findAllByText(/1 mốc sự kiện/)).not.toHaveLength(0)
    expect(
      await screen.findAllByText(/1 sự kiện lịch kinh tế/)
    ).not.toHaveLength(0)

    routeSearchParams.current = new URLSearchParams("assetId=102&timeframe=5m")
    view.rerender(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    await waitFor(() => expect(getCandles).toHaveBeenCalledTimes(2))
    expect(screen.getByText(annotationLoading)).toBeVisible()
    expect(
      screen
        .getAllByText(calendarLoading)
        .some(
          (element) =>
            element.getAttribute("role") === "status" &&
            !element.classList.contains("sr-only")
        )
    ).toBe(true)
    expect(screen.queryByText(/1 mốc sự kiện/)).not.toBeInTheDocument()
    expect(screen.queryByText(/1 sự kiện lịch kinh tế/)).not.toBeInTheDocument()
    expect(
      screen.queryByText(viDictionary.marketCharts.annotations.noEvents)
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText(viDictionary.marketCharts.calendar.noEvents)
    ).not.toBeInTheDocument()

    await act(async () => {
      nextCandleRequest.resolve({
        success: true,
        data: createCandleResponse(102, "5m"),
      })
    })
    expect(
      await screen.findAllByText(viDictionary.marketCharts.annotations.noEvents)
    ).not.toHaveLength(0)
    expect(
      await screen.findAllByText(viDictionary.marketCharts.calendar.noEvents)
    ).not.toHaveLength(0)
  })

  it("keeps candles when each supplemental source fails and retries independently", async () => {
    const annotationRequest = createDeferred<{
      success: boolean
      error?: string | null
      data?: []
    }>()
    const calendarRequest = createDeferred<{
      success: boolean
      error?: string | null
      data?: []
    }>()
    let historicalCalendarRequested = false
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })
    getAnnotations.mockImplementation(() => annotationRequest.promise)
    getCalendarEvents.mockImplementation((request) => {
      if (Date.parse(request.to) > Date.now()) {
        return Promise.resolve({ success: true, data: [] })
      }

      historicalCalendarRequested = true
      return calendarRequest.promise
    })

    window.localStorage.setItem(
      "signapse:market-charts:calendar-layer:v1",
      "true"
    )
    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    await waitFor(() => {
      expect(getAnnotations).toHaveBeenCalledOnce()
      expect(historicalCalendarRequested).toBe(true)
      expect(screen.getByTestId("chart-rest-candles")).toHaveTextContent(
        "2026-08-23T00:00:00.000Z"
      )
    })

    await act(async () => {
      annotationRequest.resolve({ success: false, error: "annotation error" })
      calendarRequest.resolve({ success: false, error: "calendar error" })
    })

    const annotationError = viDictionary.marketCharts.annotations.loadError
    const calendarError = viDictionary.marketCharts.calendar.loadError
    const refreshLabel = viDictionary.marketCharts.controls.refreshLatestData
    const annotationRetry = await screen.findByRole("button", {
      name: `${annotationError} ${refreshLabel}`,
    })
    const calendarRetry = await screen.findByRole("button", {
      name: `${calendarError} ${refreshLabel}`,
    })
    const mobileStatusRegion = screen.getByTestId("market-chart-marker-status")
    expect(mobileStatusRegion).toHaveAttribute("aria-hidden", "true")
    const candles = screen.getByTestId("chart-rest-candles")
    const originalCandles = candles.textContent

    getAnnotations.mockResolvedValue({ success: true, data: [] })
    fireEvent.click(annotationRetry)
    await waitFor(() => {
      expect(getAnnotations).toHaveBeenCalledTimes(2)
      expect(
        screen.queryByRole("button", {
          name: `${annotationError} ${refreshLabel}`,
        })
      ).not.toBeInTheDocument()
      expect(
        screen.getByRole("button", {
          name: `${calendarError} ${refreshLabel}`,
        })
      ).toBeInTheDocument()
      expect(candles).toHaveTextContent(originalCandles || "")
    })

    getCalendarEvents.mockResolvedValue({ success: true, data: [] })
    fireEvent.click(calendarRetry)
    await waitFor(() => {
      expect(
        screen.queryByRole("button", {
          name: `${calendarError} ${refreshLabel}`,
        })
      ).not.toBeInTheDocument()
      expect(candles).toHaveTextContent(originalCandles || "")
    })
  })

  it("ignores supplemental responses from a previous asset and timeframe", async () => {
    const staleAnnotationRequest = createDeferred<{
      success: boolean
      error?: string | null
      data?: MarketChartAnnotationResponse[]
    }>()
    const staleCalendarRequest = createDeferred<{
      success: boolean
      error?: string | null
      data?: MarketChartEconomicCalendarEventResponse[]
    }>()
    const currentAnnotation = createHotAnnotation(
      "current-selection",
      "2026-08-23T00:05:00.000Z",
      102
    )
    const currentEvent: MarketChartEconomicCalendarEventResponse = {
      id: 202,
      assetId: 102,
      time: "2026-08-23T00:05:00.000Z",
      scheduledAt: "2026-08-23T00:05:00.000Z",
      title: "Current selection event",
      impact: "HIGH",
      status: "AVAILABLE",
    }
    const staleAnnotation = createHotAnnotation(
      "stale-selection",
      "2026-08-23T00:01:00.000Z"
    )
    const staleEvent: MarketChartEconomicCalendarEventResponse = {
      id: 101,
      assetId: 101,
      time: "2026-08-23T00:01:00.000Z",
      scheduledAt: "2026-08-23T00:01:00.000Z",
      title: "Stale selection event",
      impact: "HIGH",
      status: "AVAILABLE",
    }
    let currentHistoricalCalendarRequested = false
    getCandles.mockImplementation(async () => ({
      success: true,
      data:
        getCandles.mock.calls.length === 1
          ? createCandleResponse(101, "1m")
          : createCandleResponse(102, "5m"),
    }))
    getAnnotations.mockImplementation((request) =>
      request.assetId === 101
        ? staleAnnotationRequest.promise
        : Promise.resolve({ success: true, data: [currentAnnotation] })
    )
    getCalendarEvents.mockImplementation((request) => {
      if (Date.parse(request.to) > Date.now()) {
        return Promise.resolve({ success: true, data: [] })
      }

      if (request.assetId === 101) {
        return staleCalendarRequest.promise
      }

      currentHistoricalCalendarRequested = true
      return Promise.resolve({ success: true, data: [currentEvent] })
    })

    const view = render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    await waitFor(() => {
      expect(getAnnotations).toHaveBeenCalledOnce()
      expect(staleCalendarRequest.promise).toBeDefined()
    })
    routeSearchParams.current = new URLSearchParams("assetId=102&timeframe=5m")
    view.rerender(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    await waitFor(() => {
      expect(getCandles).toHaveBeenCalledTimes(2)
      expect(getAnnotations).toHaveBeenCalledTimes(2)
      expect(currentHistoricalCalendarRequested).toBe(true)
      expect(screen.getByTestId("chart-rest-candles")).toHaveTextContent(
        JSON.stringify(
          createRestCandles([
            "2026-08-23T00:00:00.000Z",
            "2026-08-23T00:05:00.000Z",
          ])
        )
      )
    })

    await act(async () => {
      staleAnnotationRequest.resolve({ success: true, data: [staleAnnotation] })
      staleCalendarRequest.resolve({ success: true, data: [staleEvent] })
    })

    await waitFor(() => {
      expect(screen.getByTestId("chart-annotations")).toHaveTextContent(
        "current-selection"
      )
      expect(screen.getByTestId("chart-annotations")).not.toHaveTextContent(
        "stale-selection"
      )
      expect(screen.getByTestId("chart-calendar-events")).toHaveTextContent(
        "Current selection event"
      )
      expect(screen.getByTestId("chart-calendar-events")).not.toHaveTextContent(
        "Stale selection event"
      )
      expect(
        screen.queryByRole("alert", {
          name: viDictionary.marketCharts.annotations.loadError,
        })
      ).not.toBeInTheDocument()
    })
  })

  it("shows the selected candle readout and ignores the previous candle response", async () => {
    const previousCandleRequest = createDeferred<{
      success: true
      data: ReturnType<typeof createCandleResponse>
    }>()
    const selectedCandleRequest = createDeferred<{
      success: true
      data: ReturnType<typeof createCandleResponse>
    }>()
    const previousResponse = createCandleResponse(101, "1m")
    previousResponse.candles = [
      previousResponse.candles[0],
      {
        ...previousResponse.candles[1],
        open: 107,
        high: 112,
        low: 105,
        close: 110,
        volume: 1002,
      },
    ]
    const selectedResponse = createCandleResponse(101, "5m")
    selectedResponse.candles = [
      selectedResponse.candles[0],
      {
        ...selectedResponse.candles[1],
        open: 207,
        high: 212,
        low: 205,
        close: 210,
        volume: 2002,
      },
    ]
    const selectedLatestCandle = selectedResponse.candles[1]
    getCandles
      .mockImplementationOnce(() => previousCandleRequest.promise)
      .mockImplementationOnce(() => selectedCandleRequest.promise)

    const view = render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    await waitFor(() => expect(getCandles).toHaveBeenCalledTimes(1))
    const busyRegion = () =>
      screen.getByTestId("market-chart-toolbar").parentElement?.parentElement
    expect(busyRegion()).toHaveAttribute("aria-busy", "true")
    expect(screen.getByTestId("chart-candle-readout")).toHaveAttribute(
      "data-readout",
      "[]"
    )

    fireEvent.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.timeframes["5m"],
      })
    )
    await waitFor(() => expect(getCandles).toHaveBeenCalledTimes(2))

    routeSearchParams.current = new URLSearchParams("assetId=101&timeframe=5m")
    view.rerender(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 1))
    })
    expect(busyRegion()).toHaveAttribute("aria-busy", "true")
    expect(screen.getByTestId("chart-candle-readout")).toHaveAttribute(
      "data-readout",
      "[]"
    )

    const selectedResponseResolvedAt = performance.now()
    await act(async () => {
      selectedCandleRequest.resolve({
        success: true,
        data: selectedResponse,
      })
    })

    const candles = screen.getByTestId("chart-rest-candles")
    const selectedCandles = JSON.stringify(selectedResponse.candles)
    const selectedReadout = JSON.stringify(
      expectedNativeCandleReadout(selectedLatestCandle, "5m")
    )
    await waitFor(() => {
      expect(candles).toHaveTextContent(selectedCandles)
      expect(candles.parentElement).toHaveClass("visible")
      expect(screen.getByTestId("chart-candle-readout")).toHaveAttribute(
        "data-context",
        "101:5m"
      )
      expect(screen.getByTestId("chart-candle-readout")).toHaveAttribute(
        "data-readout",
        selectedReadout
      )
      expect(busyRegion()).toHaveAttribute("aria-busy", "false")
    })
    console.info(
      `MARKET_CHART_LOADING_EXIT_AFTER_RESPONSE_MS=${(performance.now() - selectedResponseResolvedAt).toFixed(1)}; context=101:5m`
    )

    await act(async () => {
      previousCandleRequest.resolve({
        success: true,
        data: previousResponse,
      })
    })
    expect(candles).toHaveTextContent(selectedCandles)
    expect(candles.parentElement).toHaveClass("visible")
    expect(screen.getByTestId("chart-candle-readout")).toHaveAttribute(
      "data-context",
      "101:5m"
    )
    expect(screen.getByTestId("chart-candle-readout")).toHaveAttribute(
      "data-readout",
      selectedReadout
    )
  })

  it.each(["empty", "error"] as const)(
    "exits initial loading into the %s state without a candle readout",
    async (outcome) => {
      const candleRequest = createDeferred<
        | { success: true; data: ReturnType<typeof createCandleResponse> }
        | { success: false; error: string }
      >()
      getCandles.mockReturnValue(candleRequest.promise)

      render(
        <LocalizationProvider locale="vi" dictionary={viDictionary}>
          <MarketChartWorkbench
            watchlistAssets={watchlistAssets}
            watchlistError={null}
          />
        </LocalizationProvider>
      )

      await waitFor(() => expect(getCandles).toHaveBeenCalledOnce())
      const busyRegion = () =>
        screen.getByTestId("market-chart-toolbar").parentElement?.parentElement
      expect(busyRegion()).toHaveAttribute("aria-busy", "true")
      expect(screen.getByTestId("chart-candle-readout")).toHaveAttribute(
        "data-readout",
        "[]"
      )

      const responseResolvedAt = performance.now()
      await act(async () => {
        if (outcome === "empty") {
          const request = getCandles.mock
            .calls[0]?.[0] as MarketChartCandleRequest
          const emptyResponse = createCandleResponse(101, "1m")
          emptyResponse.from = request.to
          emptyResponse.to = request.to
          emptyResponse.candles = []
          candleRequest.resolve({ success: true, data: emptyResponse })
        } else {
          candleRequest.resolve({
            success: false,
            error: "Fixture candle request failed",
          })
        }
      })

      await waitFor(() =>
        expect(busyRegion()).toHaveAttribute("aria-busy", "false")
      )
      const loadingExitMs = performance.now() - responseResolvedAt
      expect(screen.getByTestId("chart-candle-readout")).toHaveAttribute(
        "data-readout",
        "[]"
      )
      if (outcome === "empty") {
        expect(
          screen.getByText(viDictionary.marketCharts.empty.noCandlesTitle)
        ).toBeVisible()
      } else {
        expect(
          screen.getAllByText("Fixture candle request failed")[0]
        ).toBeVisible()
      }
      console.info(
        `MARKET_CHART_${outcome.toUpperCase()}_LOADING_EXIT_AFTER_RESPONSE_MS=${loadingExitMs.toFixed(1)}; readout=[]`
      )
    }
  )

  it("loads backfill candles and supplemental ranges through the page gap", async () => {
    routeSearchParams.current = new URLSearchParams("assetId=101&timeframe=1h")
    const joinAnnotation = createHotAnnotation(
      "join-10",
      "2026-08-19T10:00:00.000Z"
    )
    const gapAnnotation = createHotAnnotation(
      "gap-09",
      "2026-08-19T09:00:00.000Z"
    )
    const olderAnnotations = createDeferred<{
      success: boolean
      data: MarketChartAnnotationResponse[]
    }>()
    const olderCalendar = createDeferred<{
      success: boolean
      data: MarketChartEconomicCalendarEventResponse[]
    }>()
    const initialResponse = {
      ...createCandleResponse(101, "1h"),
      from: "2026-08-19T10:00:00.000Z",
      to: "2026-08-19T11:00:00.000Z",
      candles: createRestCandles([
        "2026-08-19T10:00:00.000Z",
        "2026-08-19T11:00:00.000Z",
      ]),
    }
    const olderResponse = {
      ...initialResponse,
      from: "2026-08-19T07:00:00.000Z",
      to: "2026-08-19T10:00:00.000Z",
      candles: [
        {
          time: "2026-08-19T07:00:00.000Z",
          open: 4200,
          high: 4210,
          low: 4190,
          close: 4205,
        },
      ],
    }
    getCandles.mockImplementation(async () =>
      getCandles.mock.calls.length === 1
        ? { success: true, data: initialResponse }
        : { success: true, data: olderResponse }
    )
    getAnnotations.mockImplementation((request) =>
      request.from === "2026-08-19T07:00:00.000Z"
        ? olderAnnotations.promise
        : Promise.resolve({ success: true, data: [joinAnnotation] })
    )
    getCalendarEvents.mockImplementation((request) => {
      if (Date.parse(request.to) > Date.now()) {
        return Promise.resolve({ success: true, data: [] })
      }

      return request.from === "2026-08-19T07:00:00.000Z"
        ? olderCalendar.promise
        : Promise.resolve({ success: true, data: [] })
    })

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    await screen.findByText("Load older fixture")
    await waitFor(() => {
      expect(getAnnotations).toHaveBeenCalledOnce()
      expect(
        screen.getByTestId("chart-rest-candles").parentElement
      ).toHaveClass("visible")
    })
    const expectedAnnotationRange = {
      assetId: 101,
      from: "2026-08-19T07:00:00.000Z",
      to: "2026-08-19T10:00:00.000Z",
    }
    const expectedCalendarRange = {
      ...expectedAnnotationRange,
      to: "2026-08-19T08:00:00.000Z",
    }
    const olderPageComplete = new Promise<void>((resolve) => {
      window.addEventListener(
        "market-chart-fixture-older-page-complete",
        () => resolve(),
        { once: true }
      )
    })
    await act(async () => {
      fireEvent.click(screen.getByText("Load older fixture"))
      await olderPageComplete
    })
    await waitFor(() => {
      expect(getCandles).toHaveBeenCalledTimes(2)
      expect(getAnnotations).toHaveBeenCalledWith(expectedAnnotationRange)
      expect(getCalendarEvents).toHaveBeenCalledWith({
        ...expectedCalendarRange,
        impact: ["HIGH"],
      })
      expect(screen.getByTestId("chart-rest-candles")).toHaveTextContent(
        "2026-08-19T07:00:00.000Z"
      )
      expect(screen.getByTestId("chart-rest-candles")).toHaveTextContent(
        "2026-08-19T10:00:00.000Z"
      )
    })

    await act(async () => {
      olderAnnotations.resolve({
        success: true,
        data: [gapAnnotation, joinAnnotation],
      })
      olderCalendar.resolve({ success: true, data: [] })
    })

    await waitFor(() => {
      const annotations = JSON.parse(
        screen.getByTestId("chart-annotations").textContent || "[]"
      ) as Array<{ id: string; time: string }>
      expect(annotations.map(({ id }) => id)).toEqual(["gap-09", "join-10"])
      expect(annotations.find(({ id }) => id === "gap-09")?.time).toBe(
        "2026-08-19T09:00:00.000Z"
      )
      expect(annotations.filter(({ id }) => id === "join-10")).toHaveLength(1)
      expect(annotations.find(({ id }) => id === "join-10")?.time).toBe(
        "2026-08-19T10:00:00.000Z"
      )
    })
  })

  it("reloads all selected calendar impacts after rapid filter changes", async () => {
    const initialHigh = createDeferred<{
      success: true
      data: MarketChartEconomicCalendarEventResponse[]
    }>()
    const highAndMedium = createDeferred<{
      success: true
      data: MarketChartEconomicCalendarEventResponse[]
    }>()
    const mediumOnly = createDeferred<{
      success: true
      data: MarketChartEconomicCalendarEventResponse[]
    }>()
    const historicalEvent = (
      id: number,
      title: string,
      impact: "HIGH" | "MEDIUM"
    ): MarketChartEconomicCalendarEventResponse => ({
      id,
      assetId: 101,
      impact,
      scheduledAt: "2026-08-23T00:00:30.000Z",
      status: "AVAILABLE",
      time: "2026-08-23T00:00:30.000Z",
      title,
    })
    const currentMedium = historicalEvent(701, "Current medium", "MEDIUM")
    const staleMedium = historicalEvent(702, "Stale medium", "MEDIUM")
    const staleHigh = historicalEvent(703, "Stale high", "HIGH")

    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })
    getCalendarEvents.mockImplementation((request) => {
      if (Date.parse(request.to) > Date.now()) {
        return Promise.resolve({ success: true, data: [] })
      }

      switch (request.impact.join(",")) {
        case "HIGH":
          return initialHigh.promise
        case "HIGH,MEDIUM":
          return highAndMedium.promise
        case "MEDIUM":
          return mediumOnly.promise
        default:
          throw new Error(`Unexpected impact filter: ${request.impact}`)
      }
    })

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    const historicalRequests = () =>
      getCalendarEvents.mock.calls
        .map(([request]) => request)
        .filter((request) => Date.parse(request.to) <= Date.now())

    await waitFor(() => {
      expect(
        historicalRequests().some(
          (request) => request.impact.join(",") === "HIGH"
        )
      ).toBe(true)
    })

    fireEvent.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.controls.eventSettingsAria,
      })
    )
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: viDictionary.marketCharts.controls.impactOptionLabels.MEDIUM,
      })
    )

    await waitFor(() => {
      expect(
        historicalRequests().some(
          (request) => request.impact.join(",") === "HIGH,MEDIUM"
        )
      ).toBe(true)
    })

    fireEvent.click(
      screen.getByRole("checkbox", {
        name: viDictionary.marketCharts.controls.impactOptionLabels.HIGH,
      })
    )

    await waitFor(() => {
      expect(
        historicalRequests().some(
          (request) => request.impact.join(",") === "MEDIUM"
        )
      ).toBe(true)
    })

    await act(async () => {
      mediumOnly.resolve({ success: true, data: [currentMedium] })
    })

    await waitFor(() => {
      expect(screen.getByTestId("chart-calendar-events")).toHaveTextContent(
        "Current medium"
      )
    })

    await act(async () => {
      highAndMedium.resolve({ success: true, data: [staleMedium, staleHigh] })
      initialHigh.resolve({ success: true, data: [staleHigh] })
    })

    await waitFor(() => {
      const events = JSON.parse(
        screen.getByTestId("chart-calendar-events").textContent || "[]"
      ) as MarketChartEconomicCalendarEventResponse[]
      expect(events.map((event) => event.title)).toEqual(["Current medium"])
    })
  })

  it("loads the Next event independently while candle history is pending", async () => {
    const event = createNextEvent(151, "US Natural Gas Storage")
    let resolveCandleRequest!: () => void
    getCandles.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCandleRequest = () =>
            resolve({
              success: true,
              data: createCandleResponse(101, "1m"),
            })
        })
    )
    getCalendarEvents.mockImplementation(async (request) =>
      Date.parse(request.to) > Date.now()
        ? { success: true, data: [event] }
        : { success: true, data: [] }
    )

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    const nextBadge = await screen.findByRole("button", {
      name: /US Natural Gas Storage/,
    })
    const plot = screen.getByTestId("market-chart-plot")
    const badge = screen.getByTestId("market-chart-next-event-badge")
    expect(plot).toContainElement(badge)
    expect(nextBadge).toHaveTextContent(
      viDictionary.marketCharts.calendar.nextEvent
    )
    expect(nextBadge).toHaveTextContent(
      viDictionary.marketCharts.calendar.remainingLabel
    )
    expect(plot.previousElementSibling).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByTestId("market-chart-toolbar")).not.toContainElement(
      badge
    )
    fireEvent.click(nextBadge)
    expect(
      await screen.findByTestId("calendar-event-detail")
    ).toHaveTextContent("151:US Natural Gas Storage")

    await act(async () => resolveCandleRequest())
    expect(plot.previousElementSibling).toHaveAttribute(
      "aria-label",
      viDictionary.marketCharts.drawings.toolbarLabel
    )

    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Escape",
    })
    fireEvent.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.controls.eventSettingsAria,
      })
    )
    const calendarToggle = screen.getByRole("switch", {
      name: viDictionary.marketCharts.calendar.showOnChart,
    })
    fireEvent.click(calendarToggle)
    expect(
      screen.queryByTestId("market-chart-next-event-badge")
    ).not.toBeInTheDocument()
    fireEvent.click(calendarToggle)
    fireEvent.click(
      screen.getByRole("button", { name: /US Natural Gas Storage/ })
    )
    expect(
      await screen.findByTestId("calendar-event-detail")
    ).toHaveTextContent("151:US Natural Gas Storage")
    expect(
      screen.getByTestId("market-chart-next-event-badge")
    ).toBeInTheDocument()
  })

  it.each([
    ["vi", viDictionary],
    ["en", enDictionary],
  ] as const)(
    "anchors Next detail without opening or replacing the list (%s)",
    async (locale, dictionary) => {
      getCandles.mockResolvedValue({
        success: true,
        data: createCandleResponse(101, "1m"),
      })

      const description =
        "Synthetic, non-personal economic calendar detail for regression coverage. "
          .repeat(12)
          .slice(0, 445)
      expect(description).toHaveLength(445)
      const eventWithoutId = {
        ...createNextEvent(undefined, "US CPI"),
        description,
      }
      getCalendarEvents.mockImplementation(async (request) =>
        Date.parse(request.to) > Date.now()
          ? { success: true, data: [eventWithoutId] }
          : { success: true, data: [] }
      )

      render(
        <LocalizationProvider locale={locale} dictionary={dictionary}>
          <MarketChartWorkbench
            watchlistAssets={watchlistAssets}
            watchlistError={null}
          />
        </LocalizationProvider>
      )

      const user = userEvent.setup()
      const nextBadge = await screen.findByRole("button", { name: /US CPI/ })
      expect(nextBadge).toBeEnabled()
      const chartContext = routeSearchParams.current.toString()
      await user.click(nextBadge)

      expect(screen.queryByTestId("market-chart-calendar-panel")).toBeNull()
      const detail = await screen.findByTestId("calendar-event-detail")
      expect(detail).toHaveTextContent("US CPI")
      expect(detail).toHaveTextContent(description)

      await user.keyboard("{Escape}")
      await waitFor(() => expect(detail).not.toBeInTheDocument())
      await user.click(
        screen.getByTestId("market-chart-calendar-desktop-toggle")
      )
      const calendarPanel = await screen.findByTestId(
        "market-chart-calendar-panel"
      )
      expect(
        screen.getByRole("tab", {
          name: dictionary.marketCharts.calendar.allEvents,
        })
      ).toBeVisible()

      await user.click(nextBadge)
      const reopenedDetail = await screen.findByTestId("calendar-event-detail")
      expect(reopenedDetail).toHaveTextContent("US CPI")
      expect(
        within(calendarPanel).getByTestId("market-chart-calendar-event-row")
      ).toHaveAttribute("aria-pressed", "true")
      await user.keyboard("{Escape}")
      const closePanel = within(calendarPanel).getByRole("button", {
        name: dictionary.common.close,
      })
      await user.click(closePanel)
      await waitFor(() => expect(calendarPanel).not.toBeInTheDocument())
      const calendarToggle = screen.getByTestId(
        "market-chart-calendar-desktop-toggle"
      )
      await waitFor(() => expect(calendarToggle).toHaveFocus())
      expect(routeSearchParams.current.toString()).toBe(chartContext)
    }
  )

  it("opens the calendar without Next and reads historical rows in chart context", async () => {
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })

    const historyEvent: MarketChartEconomicCalendarEventResponse = {
      id: 250,
      assetId: 101,
      currencyCode: "USD",
      impact: "HIGH",
      scheduledAt: "2026-08-23T00:00:30.000Z",
      status: "PENDING",
      time: "2026-08-23T00:00:30.000Z",
      title: "Past chart publication",
    }
    const eventTime = Date.parse(historyEvent.scheduledAt!)
    getCalendarEvents.mockImplementation(async (request) =>
      Date.parse(request.from) <= eventTime &&
      eventTime < Date.parse(request.to)
        ? { success: true, data: [historyEvent] }
        : { success: true, data: [] }
    )

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    await screen.findByTestId("chart-rest-candles")
    expect(
      screen.queryByRole("button", {
        name: /Past chart publication/,
        pressed: false,
      })
    ).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId("market-chart-calendar-desktop-toggle"))
    const row = await screen.findByRole("button", {
      name: /Past chart publication/,
      pressed: false,
    })
    fireEvent.click(row)
    expect(row).toHaveAttribute("aria-pressed", "true")
    expect(screen.queryByTestId("calendar-event-detail")).toBeNull()
    fireEvent.click(row)
    expect(row).toHaveAttribute("aria-pressed", "false")
    fireEvent.click(
      screen.getByRole("tab", {
        name: viDictionary.marketCharts.calendar.upcoming,
      })
    )
    expect(screen.queryByTestId("market-chart-calendar-event-row")).toBeNull()
    expect(
      screen.getByText(viDictionary.marketCharts.calendar.noUpcomingEvents)
    ).toBeVisible()

    fireEvent.click(
      screen.getByRole("tab", {
        name: viDictionary.marketCharts.calendar.allEvents,
      })
    )
    expect(
      await screen.findByRole("button", {
        name: /Past chart publication/,
        pressed: false,
      })
    ).toBeVisible()
    fireEvent.click(
      within(screen.getByTestId("market-chart-calendar-panel")).getByRole(
        "button",
        { name: viDictionary.common.close }
      )
    )
    expect(
      screen.queryByTestId("market-chart-calendar-panel")
    ).not.toBeInTheDocument()
    expect(screen.getByTestId("chart-rest-candles")).toBeInTheDocument()
  })

  it("distinguishes loading, an empty calendar, and no selected impacts", async () => {
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })

    let resolveCalendarRequest!: (result: {
      success: true
      data: ReturnType<typeof createNextEvent>[]
    }) => void
    const futureCalendarResult = new Promise<{
      success: true
      data: ReturnType<typeof createNextEvent>[]
    }>((resolve) => {
      resolveCalendarRequest = resolve
    })
    getCalendarEvents.mockImplementation(async (request) =>
      Date.parse(request.to) > Date.now()
        ? futureCalendarResult
        : { success: true, data: [] }
    )

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    const loadingButton = await screen.findByRole("button", {
      name: new RegExp(viDictionary.marketCharts.calendar.loadingEvents),
    })
    expect(loadingButton).toBeDisabled()
    const nextStatus = screen.getByTestId("market-chart-next-event-status")
    expect(nextStatus).toHaveAttribute("role", "status")
    expect(nextStatus).toHaveAttribute("aria-live", "polite")
    expect(nextStatus).toHaveTextContent(
      viDictionary.marketCharts.calendar.loadingEvents
    )

    await act(async () => {
      resolveCalendarRequest({ success: true, data: [] })
    })

    const emptyButton = await screen.findByRole("button", {
      name: new RegExp(viDictionary.marketCharts.calendar.noNextEvent),
    })
    expect(emptyButton).toBeDisabled()
    expect(emptyButton).not.toHaveTextContent(
      viDictionary.marketCharts.calendar.loadingEvents
    )
    expect(screen.getByTestId("market-chart-next-event-status")).toBe(
      nextStatus
    )
    expect(nextStatus).toHaveTextContent(
      viDictionary.marketCharts.calendar.noNextEvent
    )

    fireEvent.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.controls.eventSettingsAria,
      })
    )
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: viDictionary.marketCharts.controls.impactOptionLabels.HIGH,
      })
    )

    const noImpactButton = await screen.findByRole("button", {
      name: new RegExp(viDictionary.marketCharts.calendar.noSelectedImpacts),
    })
    expect(noImpactButton).toBeDisabled()
    expect(noImpactButton).not.toHaveTextContent(
      viDictionary.marketCharts.calendar.noNextEvent
    )
    expect(screen.getByTestId("market-chart-next-event-status")).toBe(
      nextStatus
    )
    expect(nextStatus).toHaveTextContent(
      viDictionary.marketCharts.calendar.noSelectedImpacts
    )
  })

  it("shows a localized error when the calendar request rejects", async () => {
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })
    getCalendarEvents.mockImplementation(async (request) =>
      Date.parse(request.to) > Date.now()
        ? Promise.reject(new Error("Failed to fetch"))
        : { success: true, data: [] }
    )

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    await waitFor(() =>
      expect(
        screen.getByTestId("market-chart-next-event-status")
      ).toHaveTextContent(viDictionary.marketCharts.calendar.loadError)
    )
    expect(screen.queryByText("Failed to fetch")).not.toBeInTheDocument()
    expect(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.controls.refreshLatestData,
      })
    ).toBeEnabled()
  })

  it("keeps the clicked Next event open when refresh selects another event", async () => {
    const intervalSpy = vi.spyOn(window, "setInterval")
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })

    const [eventA, eventB] = [
      createNextEvent(201, "US Natural Gas Storage"),
      createNextEvent(202, "US Crude Oil Inventories", "HIGH", 120),
    ]
    const eventC = createNextEvent(203, "US CPI", "HIGH", 180)
    const refreshResponses = [eventA, eventB, eventC]
    getCalendarEvents.mockImplementation(async (request) => {
      if (Date.parse(request.to) > Date.now()) {
        return {
          success: true,
          data: [refreshResponses.shift()].filter(Boolean),
        }
      }

      return { success: true, data: [] }
    })

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    const nextBadge = await screen.findByRole("button", {
      name: /US Natural Gas Storage/,
    })
    fireEvent.click(nextBadge)

    expect(
      await screen.findByTestId("calendar-event-detail")
    ).toHaveTextContent("201:US Natural Gas Storage")

    expect(intervalSpy).toHaveBeenCalledWith(expect.any(Function), 60_000)
    const countdownTick = intervalSpy.mock.calls.find(
      ([, delay]) => delay === 1_000
    )?.[0]
    const calendarRefresh = intervalSpy.mock.calls.find(
      ([, delay]) => delay === 60_000
    )?.[0]
    const futureCallCount = () =>
      getCalendarEvents.mock.calls.filter(
        ([request]) => Date.parse(request.to) > Date.now()
      ).length
    const historyCallCount = () =>
      getCalendarEvents.mock.calls.filter(
        ([request]) => Date.parse(request.to) <= Date.now()
      ).length
    await waitFor(() => expect(historyCallCount()).toBeGreaterThan(0))
    const initialFutureCallCount = futureCallCount()
    const initialHistoryCallCount = historyCallCount()

    await act(async () => {
      if (typeof countdownTick === "function") {
        countdownTick()
        countdownTick()
        countdownTick()
      }
    })
    expect(futureCallCount()).toBe(initialFutureCallCount)

    await act(async () => {
      if (typeof calendarRefresh === "function") {
        calendarRefresh()
      }
    })
    await waitFor(() =>
      expect(historyCallCount()).toBeGreaterThan(initialHistoryCallCount)
    )
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /US Crude Oil Inventories/ })
      ).toBeInTheDocument()
    )

    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"))
    })

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /US CPI/ })).toBeInTheDocument()
    )
    expect(screen.getByTestId("calendar-event-detail")).toHaveTextContent(
      "201:US Natural Gas Storage"
    )
  })

  it("retains a matching Next cache on refresh failure and retries it", async () => {
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })

    const eventA = createNextEvent(301, "US Natural Gas Storage")
    const eventB = createNextEvent(302, "US Crude Oil Inventories", "HIGH", 120)
    let futureRequestCount = 0
    getCalendarEvents.mockImplementation(async (request) => {
      if (Date.parse(request.to) > Date.now()) {
        futureRequestCount += 1
        if (futureRequestCount === 1) {
          return { success: true, data: [eventA] }
        }
        if (futureRequestCount === 2) {
          return { success: false, error: "Calendar refresh failed" }
        }
        return { success: true, data: [eventB] }
      }

      return { success: true, data: [] }
    })

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    await screen.findByRole("button", { name: /US Natural Gas Storage/ })

    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"))
    })

    expect(
      await screen.findByText(viDictionary.marketCharts.calendar.stale)
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: /US Natural Gas Storage/ })
    ).toBeEnabled()

    fireEvent.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.controls.refreshLatestData,
      })
    )

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /US Crude Oil Inventories/ })
      ).toBeInTheDocument()
    )
    expect(futureRequestCount).toBe(3)
  })

  it("clears the previous Next title when the refreshed context has no event", async () => {
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })

    let futureRequestCount = 0
    getCalendarEvents.mockImplementation(async (request) => {
      if (Date.parse(request.to) > Date.now()) {
        futureRequestCount += 1
        return {
          success: true,
          data:
            futureRequestCount === 1
              ? [createNextEvent(401, "US Natural Gas Storage")]
              : [],
        }
      }

      return { success: true, data: [] }
    })

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    await screen.findByRole("button", { name: /US Natural Gas Storage/ })
    const nextStatus = screen.getByTestId("market-chart-next-event-status")
    const eventSettings = screen.getByRole("button", {
      name: viDictionary.marketCharts.controls.eventSettingsAria,
    })
    eventSettings.focus()
    expect(eventSettings).toHaveFocus()

    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"))
    })

    await waitFor(() => expect(futureRequestCount).toBe(2))

    const emptyNextButton = await screen.findByRole("button", {
      name: new RegExp(viDictionary.marketCharts.calendar.noNextEvent),
    })
    expect(emptyNextButton).toBeDisabled()
    expect(emptyNextButton).not.toHaveTextContent("US Natural Gas Storage")
    expect(screen.getByTestId("market-chart-next-event-status")).toBe(
      nextStatus
    )
    expect(nextStatus).toHaveTextContent(
      viDictionary.marketCharts.calendar.noNextEvent
    )
    expect(eventSettings).toHaveFocus()
  })

  it("keeps Upcoming active while Next is hidden and restores the filtered badge", async () => {
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })
    const high = createNextEvent(501, "High release", "HIGH")
    const medium = createNextEvent(502, "Medium release", "MEDIUM")
    getCalendarEvents.mockResolvedValue({ success: true, data: [high, medium] })
    render(
      <LocalizationProvider locale="en" dictionary={enDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )
    await screen.findByRole("button", { name: /High release/ })
    fireEvent.click(screen.getByTestId("market-chart-calendar-desktop-toggle"))
    fireEvent.click(
      screen.getByRole("tab", {
        name: enDictionary.marketCharts.calendar.upcoming,
      })
    )
    fireEvent.click(
      screen.getByRole("button", {
        name: enDictionary.marketCharts.controls.eventSettingsAria,
      })
    )
    const layer = screen.getByRole("switch", {
      name: enDictionary.marketCharts.calendar.showOnChart,
    })
    if (layer.getAttribute("aria-checked") === "true") fireEvent.click(layer)
    expect(layer).not.toBeChecked()
    expect(
      screen.queryByTestId("market-chart-next-event-badge")
    ).not.toBeInTheDocument()
    expect(
      screen.getByTestId("market-chart-calendar-event-row")
    ).toHaveTextContent("High release")
    fireEvent.click(screen.getByRole("checkbox", { name: "Medium" }))
    fireEvent.click(screen.getByRole("checkbox", { name: "High" }))
    await waitFor(() =>
      expect(
        screen.getByTestId("market-chart-calendar-event-row")
      ).toHaveTextContent("Medium release")
    )
    fireEvent.click(layer)
    await waitFor(() =>
      expect(
        screen.getByTestId("market-chart-next-event-badge")
      ).toHaveTextContent("Medium release")
    )
    expect(
      screen.getByTestId("market-chart-calendar-event-row")
    ).toHaveTextContent("Medium release")
  })

  it("does not show a cached Next event after the impact selection changes", async () => {
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })

    const eventA = createNextEvent(501, "US Natural Gas Storage", "HIGH")
    let futureRequestCount = 0
    getCalendarEvents.mockImplementation(async (request) => {
      if (Date.parse(request.to) > Date.now()) {
        futureRequestCount += 1
        return futureRequestCount === 1
          ? { success: true, data: [eventA] }
          : { success: false, error: "Calendar refresh failed" }
      }

      return { success: true, data: [] }
    })

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    await screen.findByRole("button", { name: /US Natural Gas Storage/ })
    fireEvent.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.controls.eventSettingsAria,
      })
    )
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: viDictionary.marketCharts.controls.impactOptionLabels.MEDIUM,
      })
    )

    await waitFor(() => expect(futureRequestCount).toBe(2))
    expect(
      screen.queryByRole("button", { name: /US Natural Gas Storage/ })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole("button", {
        name: `${viDictionary.marketCharts.calendar.nextEvent}: ${viDictionary.marketCharts.calendar.loadError}`,
      })
    ).toBeDisabled()
    expect(
      screen.queryByText("Calendar refresh failed")
    ).not.toBeInTheDocument()
  })

  it("clears quote state when the asset or timeframe changes", async () => {
    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(101, "1m"),
    })

    const view = render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    const quote = () => screen.getByTestId("chart-accessible-quote")
    const candleOnChart = () => screen.getByTestId("chart-live-candle")
    await waitFor(() => {
      expect(FakeEventSource.current).not.toBeNull()
      expect(
        new URL(FakeEventSource.current!.url).searchParams.get("timeframe")
      ).toBe("1m")
    })

    const bitcoinSource = FakeEventSource.current!
    await act(async () => {
      bitcoinSource.emit("price", {
        assetId: 101,
        symbol: "BTC/USDT",
        price: 4234,
        receivedAt: "2026-08-23T00:01:15.000Z",
        stale: false,
      })
    })
    await waitFor(() => expect(quote()).toHaveAttribute("data-price", "4234"))
    expect(JSON.parse(candleOnChart().textContent || "null")).toMatchObject({
      close: 4234,
    })

    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(102, "1m"),
    })
    routeSearchParams.current = new URLSearchParams("assetId=102&timeframe=1m")
    view.rerender(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    await waitFor(() => {
      expect(getCandles).toHaveBeenLastCalledWith(
        expect.objectContaining({ assetId: 102, timeframe: "1m" }),
        expect.any(Object)
      )
      expect(FakeEventSource.current).not.toBe(bitcoinSource)
      expect(
        new URL(FakeEventSource.current!.url).searchParams.get("assetId")
      ).toBe("102")
      expect(quote()).toHaveAttribute("data-price", "none")
      expect(JSON.parse(candleOnChart().textContent || "null")).toBeNull()
    })
    expect(bitcoinSource.close).toHaveBeenCalledTimes(1)

    const goldSource = FakeEventSource.current!
    await act(async () => {
      bitcoinSource.emit("price", {
        assetId: 101,
        symbol: "BTC/USDT",
        price: 9999,
        receivedAt: "2026-08-23T00:01:30.000Z",
        stale: false,
      })
    })
    expect(quote()).toHaveAttribute("data-price", "none")

    await act(async () => {
      goldSource.emit("price", {
        assetId: 102,
        symbol: "XAUUSD",
        price: 2300,
        receivedAt: "2026-08-23T00:01:30.000Z",
        stale: false,
      })
    })
    await waitFor(() => expect(quote()).toHaveAttribute("data-price", "2300"))

    getCandles.mockResolvedValue({
      success: true,
      data: createCandleResponse(102, "5m"),
    })
    routeSearchParams.current = new URLSearchParams("assetId=102&timeframe=5m")
    view.rerender(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
        />
      </LocalizationProvider>
    )

    await waitFor(() => {
      expect(getCandles).toHaveBeenLastCalledWith(
        expect.objectContaining({ assetId: 102, timeframe: "5m" }),
        expect.any(Object)
      )
      expect(FakeEventSource.current).not.toBe(goldSource)
      expect(
        new URL(FakeEventSource.current!.url).searchParams.get("timeframe")
      ).toBe("5m")
      expect(quote()).toHaveAttribute("data-price", "none")
      expect(JSON.parse(candleOnChart().textContent || "null")).toBeNull()
    })
    expect(goldSource.close).toHaveBeenCalledTimes(1)
  })

  it("uses the preloaded candle result without issuing a second request", async () => {
    routeSearchParams.current = new URLSearchParams("timeframe=1m")
    const candleResponse = createCandleResponse(101, "1m")
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(JSON.stringify({ success: true, data: candleResponse }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
    )
    vi.stubGlobal("fetch", fetchMock)

    const initialLoadObserver = createMarketChartInitialLoadObserver()
    initialLoadObserver.start(0)
    const initialCandleLoad = createInitialMarketChartCandleLoad({
      workspaceId: 7,
      assetId: 101,
      timeframe: "1m",
    })
    expect(initialCandleLoad).not.toBeNull()
    initialCandleLoad!.start({
      loadError: "Candle request failed",
      responseInvalid: "Candle response invalid",
    })
    await initialCandleLoad!.promise

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartWorkbench
          watchlistAssets={watchlistAssets}
          watchlistError={null}
          workspaceId={7}
          initialCandleLoad={initialCandleLoad}
          initialLoadObserver={initialLoadObserver}
        />
      </LocalizationProvider>
    )

    const candlesOnChart = await screen.findByTestId("chart-rest-candles")
    await waitFor(() =>
      expect(candlesOnChart).toHaveTextContent(
        JSON.stringify(candleResponse.candles)
      )
    )
    await waitFor(() =>
      expect(routerReplace).toHaveBeenCalledWith(
        expect.stringContaining("assetId=101"),
        { scroll: false }
      )
    )
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(getCandles).not.toHaveBeenCalled()
  })
})
