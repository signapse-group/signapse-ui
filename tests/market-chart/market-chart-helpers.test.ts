import { describe, expect, it, vi } from "vitest"

vi.mock("klinecharts", () => ({
  registerOverlay: vi.fn(),
}))

import type {
  MarketChartAnnotationResponse,
  MarketChartCandleItemResponse,
  MarketChartCandleResponse,
  MarketChartEconomicCalendarEventResponse,
} from "@/app/lib/market-charts/definitions"
import {
  getMarketChartCandleEndBoundary,
  isMarketChartCandleBoundary,
} from "@/app/lib/market-charts/candle-boundaries"
import {
  createMarketChartAnnotationGroups,
  createMarketChartEconomicCalendarEventGroups,
  createMarketChartWarmAnnotationGroups,
  mergeMarketChartEconomicCalendarEvents,
  toMarketChartEpochMillis,
} from "@/app/[lang]/(main)/market-charts/market-chart-annotations"
import {
  createKLineData,
  deriveLiveCandleItemFromQuote,
  getMarketChartWarmBandPriceRange,
  mergeCandleItems,
  mergeLiveCandleItem,
  normalizeCandleItems,
} from "@/app/[lang]/(main)/market-charts/market-chart-candle-helpers"
import {
  createChartStyles,
  getMarketChartCalendarMarkerColor,
  formatMarketChartVolume,
  formatMarketChartPrice,
  getMarketChartCandleTimeFormatOptions,
  getMarketChartLegendFontSize,
  getMarketChartThemePalette,
} from "@/app/[lang]/(main)/market-charts/market-chart-theme"
import {
  INITIAL_COUNT_BACK,
  OLDER_COUNT_BACK,
  classifyMarketChartCandlePage,
  createLatestHistoryRequest,
  createOlderHistoryRequest,
  deriveMarketChartDisplayedCandleInterval,
  getNewOlderCandles,
} from "@/app/[lang]/(main)/market-charts/market-chart-history-helpers"
import {
  DEFAULT_MARKET_CHART_DRAWING_PALETTE_TOOLS,
  MARKET_CHART_DRAWING_TOOL_OVERLAYS,
  getMarketChartDrawingToolPalette,
  isMarketChartDrawingTool,
} from "@/app/[lang]/(main)/market-charts/market-chart-drawing"
import {
  MARKET_CHART_CALENDAR_WAITING_WINDOW_MS,
  createMarketChartFutureCalendarRequest,
  getMarketChartCalendarEventKey,
  getMarketChartCalendarActualDirection,
  getAwaitingMarketChartCalendarEvents,
  getMarketChartCalendarEventState,
  getMarketChartCalendarEventTimestamp,
  getNextMarketChartCalendarEvent,
  getUpcomingMarketChartCalendarEvents,
  groupMarketChartCalendarEventsByLocalDay,
  sortMarketChartCalendarEvents,
} from "@/app/[lang]/(main)/market-charts/market-chart-calendar-helpers"

const candle = (
  time: string,
  close: number,
  volume?: number
): MarketChartCandleItemResponse => ({
  time,
  open: close - 1,
  high: close + 2,
  low: close - 2,
  close,
  ...(volume === undefined ? {} : { volume }),
})

const hotAnnotation = (
  id: string,
  time: string,
  direction: "BULLISH" | "BEARISH",
  severity = "HIGH"
): MarketChartAnnotationResponse => ({
  id,
  annotationType: "HOT_EVENT",
  assetId: 1,
  time,
  hotEvent: {
    eventId: 1,
    severity,
    direction,
    title: null,
    summary: null,
    confidence: null,
    topMarketReaction: null,
    marketReactions: [],
    evidence: [],
    links: { eventDetail: "/events/1" },
  },
  warmEpisode: null,
})

const warmAnnotation = (
  periodStart: string,
  periodEnd: string
): MarketChartAnnotationResponse => ({
  id: "warm-annotation",
  annotationType: "WARM_EPISODE",
  assetId: 1,
  time: periodStart,
  hotEvent: null,
  warmEpisode: {
    warmEpisodeId: 1,
    periodStart,
    periodEnd,
    direction: null,
    summary: null,
    outcome: null,
    events: [],
  },
})

describe("market-chart candle and history helpers", () => {
  it("normalizes and merges valid candles by timestamp", () => {
    const first = candle("2026-07-29T00:00:00.000Z", 100)
    const replacement = candle("2026-07-29T01:00:00.000Z", 102, 20)

    expect(
      normalizeCandleItems([
        replacement,
        { ...first, open: Number.NaN },
        first,
        { ...replacement, close: 103 },
      ])
    ).toEqual([first, { ...replacement, close: 103 }])
    expect(
      mergeCandleItems([first], [replacement]).map(({ time }) => time)
    ).toEqual([first.time, replacement.time])
    expect(createKLineData([replacement])[0]).toMatchObject({
      timestamp: Date.parse(replacement.time),
      volume: 20,
    })
  })

  it("preserves missing Volume separately from an explicit zero", () => {
    const missingVolume = createKLineData([
      candle("2026-07-29T00:00:00.000Z", 100),
    ])[0]
    const zeroVolume = createKLineData([
      candle("2026-07-29T00:00:00.000Z", 100, 0),
    ])[0]

    expect(missingVolume).not.toHaveProperty("volume")
    expect(zeroVolume).toHaveProperty("volume", 0)
  })

  it("creates bounded older-history requests and filters already loaded candles", () => {
    const oldestTimestamp = Date.parse("2026-07-29T12:00:00.000Z")
    const request = createOlderHistoryRequest({
      assetId: 7,
      oldestTimestamp,
      timeframe: "1h",
    })

    expect(request).toEqual({
      assetId: 7,
      timeframe: "1h",
      to: "2026-07-29T12:00:00.000Z",
      countBack: OLDER_COUNT_BACK["1h"],
    })
    expect(
      getNewOlderCandles(
        [candle("2026-07-29T10:00:00.000Z", 1)],
        [
          candle("2026-07-29T09:00:00.000Z", 2),
          candle("2026-07-29T10:00:00.000Z", 3),
          candle("2026-07-29T11:00:00.000Z", 4),
        ],
        Date.parse("2026-07-29T10:00:00.000Z")
      ).map(({ time }) => time)
    ).toEqual(["2026-07-29T09:00:00.000Z"])
  })

  it("maps every timeframe to bounded initial and older pages", () => {
    expect(INITIAL_COUNT_BACK).toEqual({
      "1m": 1000,
      "5m": 288,
      "15m": 192,
      "30m": 192,
      "1h": 720,
      "4h": 180,
      "1d": 150,
      "1w": 110,
      "1mo": 120,
    })
    expect(OLDER_COUNT_BACK).toEqual({
      "1m": 1000,
      "5m": 288,
      "15m": 96,
      "30m": 96,
      "1h": 336,
      "4h": 84,
      "1d": 75,
      "1w": 55,
      "1mo": 60,
    })

    for (const [timeframe, countBack] of Object.entries(INITIAL_COUNT_BACK)) {
      expect(
        createLatestHistoryRequest({
          assetId: 7,
          currentTimestamp: Date.parse("2026-08-19T10:32:15.000Z"),
          timeframe: timeframe as keyof typeof INITIAL_COUNT_BACK,
        })?.countBack
      ).toBe(countBack)
    }
  })

  it("creates UTC end boundaries including ISO Monday weeks", () => {
    const current = Date.parse("2026-08-19T10:32:15.000Z")

    expect(getMarketChartCandleEndBoundary("1h", current)).toBe(
      "2026-08-19T11:00:00.000Z"
    )
    expect(
      getMarketChartCandleEndBoundary("1h", Date.parse("2026-08-19T11:00:00Z"))
    ).toBe("2026-08-19T12:00:00.000Z")
    expect(getMarketChartCandleEndBoundary("4h", current)).toBe(
      "2026-08-19T12:00:00.000Z"
    )
    expect(getMarketChartCandleEndBoundary("1w", current)).toBe(
      "2026-08-24T00:00:00.000Z"
    )
    expect(getMarketChartCandleEndBoundary("1mo", current)).toBe(
      "2026-09-01T00:00:00.000Z"
    )
    expect(getMarketChartCandleEndBoundary("1m", current)).toBe(
      "2026-08-19T10:33:00.000Z"
    )
    expect(getMarketChartCandleEndBoundary("5m", current)).toBe(
      "2026-08-19T10:35:00.000Z"
    )
    expect(getMarketChartCandleEndBoundary("15m", current)).toBe(
      "2026-08-19T10:45:00.000Z"
    )
    expect(getMarketChartCandleEndBoundary("30m", current)).toBe(
      "2026-08-19T11:00:00.000Z"
    )
    expect(getMarketChartCandleEndBoundary("1d", current)).toBe(
      "2026-08-20T00:00:00.000Z"
    )
    expect(isMarketChartCandleBoundary("1h", "2026-08-19T11:00:00Z")).toBe(true)
    expect(isMarketChartCandleBoundary("1h", "2026-08-19T11:15:00Z")).toBe(
      false
    )
  })

  it("derives displayed intervals from actual sparse candles and preserves partial", () => {
    const partial = {
      ...candle("2026-08-19T10:00:00.000Z", 105),
      partial: true,
    }

    expect(normalizeCandleItems([partial])[0]).toEqual(partial)
    expect(
      deriveMarketChartDisplayedCandleInterval(
        [candle("2026-08-19T08:00:00.000Z", 100), partial],
        "1h",
        "2026-08-19T11:00:00Z"
      )
    ).toEqual({
      from: "2026-08-19T08:00:00.000Z",
      to: "2026-08-19T11:00:00.000Z",
    })
  })

  it("distinguishes terminal empty pages, short pages, duplicates, and retryable pages", () => {
    const current = [candle("2026-08-19T10:00:00.000Z", 100)]
    const baseResponse = (
      candles: MarketChartCandleItemResponse[]
    ): MarketChartCandleResponse => ({
      asset: {
        id: 7,
        name: "Gold",
        symbol: "XAUUSD",
        type: "COMMODITY",
      },
      timeframe: "1h",
      from: "2026-08-19T09:00:00.000Z",
      to: "2026-08-19T11:00:00.000Z",
      candles,
    })

    expect(
      classifyMarketChartCandlePage({
        current,
        requestedAnchor: "2026-08-19T09:00:00Z",
        response: {
          ...baseResponse([]),
          from: "2026-08-19T09:00:00Z",
          to: "2026-08-19T09:00:00Z",
        },
      })
    ).toBe("exhausted")
    expect(
      classifyMarketChartCandlePage({
        current,
        requestedAnchor: "2026-08-19T09:00:00Z",
        response: baseResponse([]),
      })
    ).toBe("retryable")
    expect(
      classifyMarketChartCandlePage({
        current,
        requestedAnchor: "2026-08-19T09:00:00Z",
        response: baseResponse([candle("2026-08-19T08:00:00.000Z", 99)]),
      })
    ).toBe("loaded")
    expect(
      classifyMarketChartCandlePage({
        current,
        requestedAnchor: "2026-08-19T09:00:00Z",
        response: baseResponse([current[0]!]),
      })
    ).toBe("retryable")
    expect(
      classifyMarketChartCandlePage({
        current,
        requestedAnchor: "2026-08-19T09:00:00Z",
        response: null,
      })
    ).toBe("retryable")
  })
})

describe("market-chart live candle derivation", () => {
  const quote = (price: number, receivedAt: string) => ({
    assetId: 7,
    symbol: "BTC/USD",
    price,
    receivedAt,
    stale: false,
  })

  it("keeps the candle open and volume while quotes update close, high, and low", () => {
    const current = candle("2026-08-23T00:01:00.000Z", 4245, 100)
    const highQuote = deriveLiveCandleItemFromQuote({
      current: [current],
      quote: quote(4252, "2026-08-23T00:01:15.000Z"),
      timeframe: "1m",
    })!

    expect(highQuote).toMatchObject({
      time: current.time,
      open: current.open,
      high: 4252,
      low: current.low,
      close: 4252,
      volume: 100,
    })

    const lowQuote = deriveLiveCandleItemFromQuote({
      current: [highQuote],
      quote: quote(4230, "2026-08-23T00:01:45.000Z"),
      timeframe: "1m",
    })

    expect(lowQuote).toMatchObject({
      time: current.time,
      open: current.open,
      high: 4252,
      low: 4230,
      close: 4230,
      volume: 100,
    })
  })

  it.each([
    ["1w", "2026-08-17T00:00:00.000Z", "2026-08-24T00:00:00.000Z"],
    ["1mo", "2026-08-01T00:00:00.000Z", "2026-09-01T00:00:00.000Z"],
  ] as const)(
    "starts the next %s candle at its UTC boundary",
    (timeframe, currentTime, quoteTime) => {
      const nextCandle = deriveLiveCandleItemFromQuote({
        current: [candle(currentTime, 100, 20)],
        quote: quote(101, quoteTime),
        timeframe,
      })

      expect(nextCandle).toEqual({
        time: quoteTime,
        open: 101,
        high: 101,
        low: 101,
        close: 101,
      })
      expect(nextCandle).not.toHaveProperty("volume")
    }
  )

  it("starts a new intraday candle without inventing volume and ignores older quotes", () => {
    const current = candle("2026-08-23T00:01:00.000Z", 4245, 100)
    const nextCandle = deriveLiveCandleItemFromQuote({
      current: [current],
      quote: quote(4248, "2026-08-23T00:02:00.000Z"),
      timeframe: "1m",
    })!

    expect(nextCandle).toEqual({
      time: "2026-08-23T00:02:00.000Z",
      open: 4248,
      high: 4248,
      low: 4248,
      close: 4248,
    })
    expect(
      deriveLiveCandleItemFromQuote({
        current: [nextCandle],
        quote: quote(4300, "2026-08-23T00:01:45.000Z"),
        timeframe: "1m",
      })
    ).toBeNull()
    expect(mergeLiveCandleItem([current], null)).toEqual([current])
  })
})

describe("market-chart price formatting", () => {
  it("uses configured asset precision or four digits when it is missing", () => {
    const formatNumber = vi.fn(
      (value: number, options?: Intl.NumberFormatOptions) =>
        new Intl.NumberFormat("en-US", options).format(value)
    )

    expect(formatMarketChartPrice(110.5, undefined, formatNumber)).toBe(
      "110.5000"
    )
    expect(formatNumber).toHaveBeenCalledWith(110.5, {
      minimumFractionDigits: 4,
      maximumFractionDigits: 4,
    })
    expect(formatMarketChartPrice(110.5, 2, formatNumber)).toBe("110.50")
  })
})

describe("market-chart compact readout formatting", () => {
  const formatEnglishNumber = (
    value: number,
    options?: Intl.NumberFormatOptions
  ) => new Intl.NumberFormat("en-US", options).format(value)

  it("uses shorter timeframe-aware time options", () => {
    expect(getMarketChartCandleTimeFormatOptions("1h")).toEqual({
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
    expect(getMarketChartCandleTimeFormatOptions("1d")).toEqual({
      month: "short",
      day: "numeric",
    })
    expect(getMarketChartCandleTimeFormatOptions("1mo")).toEqual({
      year: "numeric",
      month: "short",
    })
  })

  it("formats volume as localized K/M/B values and preserves zero", () => {
    expect(formatMarketChartVolume(0, formatEnglishNumber)).toBe("0.00")
    expect(formatMarketChartVolume(1_000, formatEnglishNumber)).toBe("1K")
    expect(formatMarketChartVolume(14_400, formatEnglishNumber)).toBe("14.4K")
    expect(formatMarketChartVolume(1_000_000, formatEnglishNumber)).toBe("1M")
    expect(formatMarketChartVolume(2_000_000_000, formatEnglishNumber)).toBe(
      "2B"
    )
    expect(
      formatMarketChartVolume(14_400, (value, options) =>
        new Intl.NumberFormat("vi-VN", options).format(value)
      )
    ).toBe("14,4K")
  })
})

describe("native market-chart last-price marker", () => {
  it("uses candle direction colors while live and a neutral color when stale", () => {
    const palette = getMarketChartThemePalette("light")
    const legendFormatters = {
      formatDateTime: (value: number) => String(value),
      formatNumber: (value: number) => String(value),
      notAvailable: "N/A",
      pricePrecision: 2,
      timeframe: "1m" as const,
    }
    const liveMark = createChartStyles(palette, legendFormatters).candle
      .priceMark.last
    const staleMark = createChartStyles(palette, legendFormatters, true).candle
      .priceMark.last

    expect(liveMark).toMatchObject({
      downColor: palette.down,
      noChangeColor: palette.noChange,
      upColor: palette.up,
    })
    expect(staleMark).toMatchObject({
      downColor: palette.axis,
      noChangeColor: palette.axis,
      upColor: palette.axis,
    })
  })

  it.each(["light", "dark"] as const)(
    "matches crosshair and live price typography in %s mode",
    (mode) => {
      const palette = getMarketChartThemePalette(mode)
      const styles = createChartStyles(palette, {
        formatDateTime: (value) => String(value),
        formatNumber: (value) => String(value),
        notAvailable: "N/A",
        pricePrecision: 2,
        timeframe: "1m",
      })

      expect(styles.crosshair.vertical.line.color).toBe(
        getMarketChartCalendarMarkerColor()
      )
      expect(styles.crosshair.horizontal.line.color).toBe(palette.axis)
      for (const { text } of Object.values(styles.crosshair)) {
        expect(text).toMatchObject({
          ...styles.candle.priceMark.last.text,
          color: palette.crosshairText,
          backgroundColor: palette.crosshairBackground,
        })
      }
    }
  )
})

describe("native market-chart readout", () => {
  it("keeps the full native legend readable under browser zoom", () => {
    expect(getMarketChartLegendFontSize(1520, 1520)).toBe(12)
    expect(getMarketChartLegendFontSize(1520, 760)).toBe(8)
    expect(getMarketChartLegendFontSize(1520, 0)).toBe(8)
  })

  it("uses the latest loaded candle when inspection has been cleared", () => {
    const latestCandle = {
      close: 5.5,
      high: 6,
      low: 4,
      open: 5,
      timestamp: 200,
      volume: 7,
    }
    const palette = getMarketChartThemePalette("light")
    const styles = createChartStyles(palette, {
      formatDateTime: (value) => `time-${value}`,
      formatNumber: (value) => String(value),
      getReadoutCandle: () => latestCandle,
      notAvailable: "N/A",
      pricePrecision: 2,
      timeframe: "1m",
    })
    expect(styles.candle.tooltip.showRule).toBe("always")
    const template = styles.candle.tooltip.legend.template

    if (typeof template !== "function") {
      throw new Error("Expected the native candle legend template")
    }

    const legends = template(
      {
        current: {
          close: 1,
          high: 2,
          low: 0,
          open: 1,
          timestamp: 100,
          volume: 3,
        },
        next: null,
        prev: null,
      },
      {} as never
    )

    expect(legends.map(({ title, value }) => [title, value])).toEqual([
      ["", "time-200"],
      ["· Vol ", { text: "7", color: palette.legend.volume }],
      ["O ", { text: "5", color: palette.legend.price }],
      ["H ", { text: "6", color: palette.legend.up }],
      ["L ", { text: "4", color: palette.legend.down }],
      ["C ", { text: "5.5", color: palette.legend.up }],
    ])
  })

  it("distinguishes zero volume from missing volume in the same candle", () => {
    const palette = getMarketChartThemePalette("light")
    const createLegends = (volume?: number) => {
      const styles = createChartStyles(palette, {
        formatDateTime: (value) => `time-${value}`,
        formatNumber: (value, options) =>
          new Intl.NumberFormat("en-US", options).format(value),
        notAvailable: "N/A",
        pricePrecision: 2,
        timeframe: "1m",
      })
      const template = styles.candle.tooltip.legend.template
      if (typeof template !== "function") {
        throw new Error("Expected the native candle legend template")
      }
      return template(
        {
          current: {
            close: 5.5,
            high: 6,
            low: 4,
            open: 5,
            timestamp: 200,
            ...(volume === undefined ? {} : { volume }),
          },
          next: null,
          prev: null,
        },
        {} as never
      )
    }

    expect(createLegends(0)[1]).toEqual({
      title: "· Vol ",
      value: { text: "0.00", color: palette.legend.volume },
    })
    expect(createLegends()[1]).toEqual({ title: "· Vol ", value: "N/A" })
  })
})

describe("market-chart annotation and drawing mappings", () => {
  it("groups nearby annotations by candle and preserves dominant priority", () => {
    const candles = [
      candle("2026-07-29T00:00:00.000Z", 100),
      candle("2026-07-29T01:00:00.000Z", 110),
    ]
    const groups = createMarketChartAnnotationGroups(
      [
        hotAnnotation("a", "2026-07-29T00:10:00.000Z", "BULLISH"),
        hotAnnotation("b", "2026-07-29T00:20:00.000Z", "BEARISH", "LOW"),
        hotAnnotation("outside", "2026-07-29T02:00:00.000Z", "BULLISH"),
      ],
      candles,
      "1h"
    )

    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({
      id: `annotation-${Date.parse(candles[0].time)}`,
      time: Date.parse(candles[0].time),
      anchorPrice: 102,
      direction: "MIXED",
      priority: "high",
    })
    expect(groups[0]?.annotations.map(({ id }) => id)).toEqual(["a", "b"])
    expect(toMarketChartEpochMillis("invalid")).toBeNull()
  })

  it("keeps every annotation in the final candle interval grouped on that candle", () => {
    const candles = [
      candle("2026-07-29T00:00:00.000Z", 100),
      candle("2026-07-29T01:00:00.000Z", 110),
    ]
    const finalIntervalTime = "2026-07-29T01:59:59.999Z"
    const annotations = Array.from({ length: 125 }, (_, index) =>
      hotAnnotation(`annotation-${index + 1}`, finalIntervalTime, "BULLISH")
    )

    const groups = createMarketChartAnnotationGroups(
      [
        ...annotations,
        hotAnnotation(
          "at-exclusive-end",
          "2026-07-29T02:00:00.000Z",
          "BEARISH"
        ),
      ],
      candles,
      "1h"
    )

    expect(groups).toHaveLength(1)
    expect(groups[0]?.time).toBe(Date.parse(candles[1]!.time))
    expect(groups[0]?.annotations.map(({ id }) => id)).toEqual(
      annotations.map(({ id }) => id)
    )
    expect(groups[0]?.annotations.at(-1)?.time).toBe(finalIntervalTime)

    const monthlyCandle = candle("2026-03-01T00:00:00.000Z", 120)
    const monthlyGroups = createMarketChartAnnotationGroups(
      [
        hotAnnotation(
          "monthly-final-interval",
          "2026-03-31T23:59:59.999Z",
          "BULLISH"
        ),
      ],
      [monthlyCandle],
      "1mo"
    )

    expect(monthlyGroups[0]?.time).toBe(Date.parse(monthlyCandle.time))
  })

  it("keeps a warm episode that starts inside the final candle interval", () => {
    const candles = [
      candle("2026-07-28T00:00:00.000Z", 100),
      candle("2026-07-29T00:00:00.000Z", 110),
    ]
    const periodStart = "2026-07-29T12:00:00.000Z"

    const groups = createMarketChartWarmAnnotationGroups(
      [warmAnnotation(periodStart, "2026-07-30T12:00:00.000Z")],
      candles,
      "1d"
    )

    expect(groups).toHaveLength(1)
    expect(groups[0]?.time).toBe(Date.parse(periodStart))
    expect(groups[0]?.annotations[0]?.warmEpisode?.periodStart).toBe(
      periodStart
    )
  })

  it("includes warm episodes by start time in the loaded half-open range", () => {
    const candles = [
      candle("2026-07-29T00:00:00.000Z", 100),
      candle("2026-07-30T00:00:00.000Z", 110),
    ]
    const loadedRangeEnd = "2026-07-31T00:00:00.000Z"

    expect(
      createMarketChartWarmAnnotationGroups(
        [warmAnnotation(candles[0]!.time, candles[1]!.time)],
        candles,
        "1d"
      )
    ).toHaveLength(1)
    expect(
      createMarketChartWarmAnnotationGroups(
        [warmAnnotation(loadedRangeEnd, "2026-08-01T00:00:00.000Z")],
        candles,
        "1d"
      )
    ).toHaveLength(0)
    expect(
      createMarketChartWarmAnnotationGroups(
        [
          warmAnnotation(
            "2026-07-28T12:00:00.000Z",
            "2026-07-29T12:00:00.000Z"
          ),
        ],
        candles,
        "1d"
      )
    ).toHaveLength(0)
  })

  it("uses loaded candles in a half-open Warm period price range", () => {
    const candles = [
      candle("2026-07-29T00:00:00.000Z", 100),
      candle("2026-07-29T01:00:00.000Z", 110),
      candle("2026-07-29T02:00:00.000Z", 1_000),
    ]

    expect(
      getMarketChartWarmBandPriceRange({
        candles,
        startTime: "2026-07-29T00:00:00.000Z",
        endTime: "2026-07-29T02:00:00.000Z",
      })
    ).toEqual({ high: 112, low: 98 })
    expect(
      getMarketChartWarmBandPriceRange({
        candles: [],
        startTime: "2026-07-29T00:00:00.000Z",
        endTime: "2026-07-29T02:00:00.000Z",
      })
    ).toBeNull()
    expect(
      getMarketChartWarmBandPriceRange({
        candles: [candles[2]!],
        startTime: "2026-07-29T00:00:00.000Z",
        endTime: "2026-07-29T02:00:00.000Z",
      })
    ).toBeNull()
  })

  it("groups high-impact calendar events against the nearest candle", () => {
    const event = (
      id: number,
      impact: string
    ): MarketChartEconomicCalendarEventResponse => ({
      id,
      assetId: 1,
      time: "2026-07-29T00:30:00.000Z",
      impact,
      status: "AVAILABLE",
    })
    const groups = createMarketChartEconomicCalendarEventGroups(
      [event(1, "HIGH"), event(2, "LOW")],
      [
        candle("2026-07-29T00:00:00.000Z", 100),
        candle("2026-07-29T01:00:00.000Z", 110),
      ]
    )

    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({ priority: "high", anchorPrice: 102 })
  })

  it("keeps a future marker at its scheduled time without a synthetic candle", () => {
    const futureEvent: MarketChartEconomicCalendarEventResponse = {
      id: 9,
      assetId: 1,
      time: "2026-07-29T00:30:00.000Z",
      scheduledAt: "2026-07-30T00:00:00.000Z",
      impact: "HIGH",
      status: "PENDING",
    }
    const groups = createMarketChartEconomicCalendarEventGroups(
      [futureEvent],
      [candle("2026-07-29T00:00:00.000Z", 100)]
    )

    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({
      time: Date.parse(futureEvent.scheduledAt!),
      anchorPrice: 0,
    })
  })

  it("keeps and updates events without optional identity fields", () => {
    const pending = {
      scheduledAt: "2026-07-30T00:00:00.000Z",
      title: "Employment report",
      status: "PENDING" as const,
    }
    const available = { ...pending, status: "AVAILABLE" as const }

    expect(
      mergeMarketChartEconomicCalendarEvents([pending], [available])
    ).toEqual([available])
    expect(
      createMarketChartEconomicCalendarEventGroups(
        [pending],
        [candle("2026-07-29T00:00:00.000Z", 100)]
      )
    ).toMatchObject([
      { events: [pending], time: Date.parse(pending.scheduledAt) },
    ])
  })

  it("keeps drawing tool mappings vendor-independent", () => {
    expect(MARKET_CHART_DRAWING_TOOL_OVERLAYS["horizontal-line"]).toBe(
      "horizontalStraightLine"
    )
    expect(isMarketChartDrawingTool("triangle")).toBe(true)
    expect(isMarketChartDrawingTool("not-a-tool")).toBe(false)
    expect(getMarketChartDrawingToolPalette("fibonacci-line")).toBe("fibonacci")
    expect(DEFAULT_MARKET_CHART_DRAWING_PALETTE_TOOLS.pattern).toBe(
      "xabcd-pattern"
    )
  })
})

describe("market-chart calendar lookahead helpers", () => {
  const currentTimestamp = Date.parse("2026-09-08T10:00:00.000Z")
  const event = (
    id: number,
    time: string,
    status: "PENDING" | "AVAILABLE" = "PENDING",
    scheduledAt?: string | null
  ): MarketChartEconomicCalendarEventResponse => ({
    id,
    assetId: 1,
    time,
    status,
    scheduledAt,
    impact: "HIGH",
  })

  it("builds a seven-day upcoming request with the waiting overlap", () => {
    expect(
      createMarketChartFutureCalendarRequest({
        assetId: 7,
        currentTimestamp,
        impacts: ["HIGH", "MEDIUM"],
      })
    ).toEqual({
      assetId: 7,
      from: "2026-09-08T09:00:00.000Z",
      to: "2026-09-15T10:00:00.000Z",
      impact: ["HIGH", "MEDIUM"],
    })
  })

  it("prefers scheduledAt and falls back to the existing time field", () => {
    const scheduled = event(
      1,
      "2026-09-08T12:00:00.000Z",
      "PENDING",
      "2026-09-08T11:00:00.000Z"
    )

    expect(getMarketChartCalendarEventTimestamp(scheduled)).toBe(
      Date.parse("2026-09-08T11:00:00.000Z")
    )
    expect(
      getMarketChartCalendarEventTimestamp(
        event(2, "2026-09-08T12:00:00.000Z", "PENDING", "invalid")
      )
    ).toBe(Date.parse("2026-09-08T12:00:00.000Z"))
  })

  it("classifies upcoming, awaiting, published, expired, and invalid events", () => {
    const eventAtSchedule = event(6, new Date(currentTimestamp).toISOString())

    expect(
      getMarketChartCalendarEventState(
        event(1, "2026-09-08T11:00:00.000Z"),
        currentTimestamp
      )
    ).toBe("UPCOMING")
    expect(
      getMarketChartCalendarEventState(eventAtSchedule, currentTimestamp)
    ).toBe("AWAITING_PUBLICATION")
    expect(
      getAwaitingMarketChartCalendarEvents({
        currentTimestamp,
        events: [eventAtSchedule],
      })
    ).toEqual([eventAtSchedule])
    expect(
      getMarketChartCalendarEventState(
        eventAtSchedule,
        currentTimestamp + MARKET_CHART_CALENDAR_WAITING_WINDOW_MS - 1
      )
    ).toBe("AWAITING_PUBLICATION")
    expect(
      getMarketChartCalendarEventState(
        eventAtSchedule,
        currentTimestamp + MARKET_CHART_CALENDAR_WAITING_WINDOW_MS
      )
    ).toBe("EXPIRED")
    expect(
      getMarketChartCalendarEventState(
        event(2, "2026-09-08T09:30:00.000Z"),
        currentTimestamp
      )
    ).toBe("AWAITING_PUBLICATION")
    expect(
      getMarketChartCalendarEventState(
        event(3, "2026-09-08T09:00:00.000Z", "AVAILABLE"),
        currentTimestamp
      )
    ).toBe("PUBLISHED")
    expect(
      getMarketChartCalendarEventState(
        event(
          4,
          new Date(
            currentTimestamp - MARKET_CHART_CALENDAR_WAITING_WINDOW_MS
          ).toISOString()
        ),
        currentTimestamp
      )
    ).toBe("EXPIRED")
    expect(
      getMarketChartCalendarEventState(event(5, "invalid"), currentTimestamp)
    ).toBe("INVALID")
    expect(
      getMarketChartCalendarEventState(
        { scheduledAt: eventAtSchedule.time },
        currentTimestamp
      )
    ).toBe("INVALID")
    expect(
      getAwaitingMarketChartCalendarEvents({
        currentTimestamp,
        events: [{ scheduledAt: eventAtSchedule.time }],
      })
    ).toEqual([])
  })

  it("selects and orders upcoming and awaiting events", () => {
    const events = [
      event(3, "2026-09-09T10:00:00.000Z"),
      event(1, "2026-09-08T11:00:00.000Z"),
      event(2, "2026-09-08T09:30:00.000Z"),
      event(4, "2026-09-20T10:00:00.000Z"),
    ]

    expect(
      getUpcomingMarketChartCalendarEvents({
        currentTimestamp,
        events,
        lookaheadDays: 7,
      }).map(({ id }) => id)
    ).toEqual([1, 3])
    expect(
      getNextMarketChartCalendarEvent({
        currentTimestamp,
        events,
        lookaheadDays: 1,
      })?.id
    ).toBe(1)
    expect(
      getAwaitingMarketChartCalendarEvents({
        currentTimestamp,
        events,
      }).map(({ id }) => id)
    ).toEqual([2])
  })

  it("uses the exclusive rolling 7-day end for Upcoming and Next", () => {
    const endOfWindow = currentTimestamp + 7 * 24 * 60 * 60 * 1000
    const events = [
      event(10, new Date(endOfWindow - 1).toISOString()),
      event(11, new Date(endOfWindow).toISOString()),
      event(12, new Date(endOfWindow + 1).toISOString()),
    ]

    expect(
      getUpcomingMarketChartCalendarEvents({
        currentTimestamp,
        events,
        lookaheadDays: 7,
      }).map(({ id }) => id)
    ).toEqual([10])
    expect(
      getNextMarketChartCalendarEvent({
        currentTimestamp,
        events,
        lookaheadDays: 7,
      })?.id
    ).toBe(10)
    expect(events.map(({ status }) => status)).toEqual([
      "PENDING",
      "PENDING",
      "PENDING",
    ])
  })

  it("orders all events by scheduled time and leaves unscheduled entries last", () => {
    const events = [
      event(3, "2026-09-09T10:00:00.000Z"),
      event(1, "2026-09-08T11:00:00.000Z"),
      event(2, "2026-09-08T09:30:00.000Z"),
      { id: 4, title: "Unscheduled release" },
    ]

    expect(sortMarketChartCalendarEvents(events).map(({ id }) => id)).toEqual([
      2, 1, 3, 4,
    ])
  })

  it("groups releases by browser-local day and uses stable anonymous keys", () => {
    const firstTime = new Date(2026, 8, 8, 23, 30).toISOString()
    const nextDayTime = new Date(2026, 8, 9, 0, 5).toISOString()
    const first = { ...event(1, firstTime), id: undefined }
    const second = { ...event(2, nextDayTime), id: undefined }
    const groups = groupMarketChartCalendarEventsByLocalDay([second, first])

    expect(groups.map(({ events: releases }) => releases)).toEqual([
      [first],
      [second],
    ])
    expect(getMarketChartCalendarEventKey(first)).toBe(
      getMarketChartCalendarEventKey({ ...first })
    )
    expect(getMarketChartCalendarEventKey(first)).not.toBe(
      getMarketChartCalendarEventKey(second)
    )
  })
})

describe("market-chart calendar actual comparison", () => {
  it.each([
    ["compares negative values numerically", "-1.2M", "-1.8M", "higher"],
    ["compares values below forecast", "54.6", "55.2", "lower"],
    ["treats zero as a value", "0", "-0.1", "higher"],
    ["keeps equal values neutral", "3.0", "3.0", null],
    ["keeps missing values neutral", null, "3.0", null],
    ["keeps unparseable values neutral", "—", "3.0", null],
    ["keeps different units neutral", "0.8M", "-1.5K", null],
    ["keeps unit casing differences neutral", "1M", "2m", null],
  ] as const)("%s", (_name, actual, forecast, expected) => {
    expect(getMarketChartCalendarActualDirection(actual, forecast)).toBe(
      expected
    )
  })
})
