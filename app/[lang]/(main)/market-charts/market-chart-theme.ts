import type {
  TooltipFeatureStyle,
  CandleTooltipLegendsCustomCallback,
  KLineData,
  LineType,
  PolygonType,
} from "klinecharts"

import type { MarketChartTimeframe } from "@/app/lib/market-charts/definitions"

import {
  resolveMarketChartDrawingColor,
  type MarketChartDrawingStyle,
} from "./market-chart-drawing-style"

function indicatorFeatures(
  palette: MarketChartThemePalette
): TooltipFeatureStyle[] {
  const paths = {
    hide: "M3 11 C7 3 15 3 19 11 C15 19 7 19 3 11 Z M8.5 11 C8.5 7.5 13.5 7.5 13.5 11 C13.5 14.5 8.5 14.5 8.5 11 Z",
    edit: "M4 7 L9 7 M13 7 L18 7 M9 5 L13 5 L13 9 L9 9 Z M4 15 L11 15 M15 15 L18 15 M11 13 L15 13 L15 17 L11 17 Z",
    remove: "M6 6 L16 16 M16 6 L6 16",
  }
  return Object.entries(paths).map(([id, path]) => ({
    id,
    position: "middle",
    type: "path",
    size: 22,
    marginLeft: 2,
    marginRight: 2,
    marginTop: 0,
    marginBottom: 0,
    paddingLeft: 0,
    paddingRight: 0,
    paddingTop: 0,
    paddingBottom: 0,
    backgroundColor: "transparent",
    activeBackgroundColor: palette.grid,
    borderRadius: 4,
    color: palette.axis,
    activeColor: id === "remove" ? palette.down : palette.legend.price,
    content: { path, style: "stroke", lineWidth: 1.5 },
  }))
}

export type ChartThemeMode = "light" | "dark"

export type MarketChartThemePalette = {
  axis: string
  crosshairBackground: string
  crosshairText: string
  down: string
  drawing: string
  drawingMuted: string
  drawingSelected: string
  grid: string
  legend: { down: string; price: string; up: string; volume: string }
  noChange: string
  up: string
  volumeDown: string
  volumeNoChange: string
  volumeUp: string
}

export const MARKET_CHART_THEME_PALETTES: Record<
  ChartThemeMode,
  MarketChartThemePalette
> = {
  light: {
    axis: "#737373",
    crosshairBackground: "#171717",
    crosshairText: "#ffffff",
    down: "#dc2626",
    drawing: "#2563eb",
    drawingMuted: "rgba(37, 99, 235, 0.55)",
    drawingSelected: "#1d4ed8",
    grid: "rgba(115, 115, 115, 0.18)",
    legend: {
      down: "#b91c1c",
      price: "#171717",
      up: "#0f766e",
      volume: "#075985",
    },
    noChange: "#737373",
    up: "#14947e",
    volumeDown: "rgba(220, 38, 38, 0.32)",
    volumeNoChange: "rgba(115, 115, 115, 0.28)",
    volumeUp: "rgba(20, 148, 126, 0.35)",
  },
  dark: {
    axis: "#a1a1aa",
    crosshairBackground: "#fafafa",
    crosshairText: "#171717",
    down: "#ef4444",
    drawing: "#60a5fa",
    drawingMuted: "rgba(96, 165, 250, 0.6)",
    drawingSelected: "#93c5fd",
    grid: "rgba(250, 250, 250, 0.1)",
    legend: {
      down: "#f87171",
      price: "#fafafa",
      up: "#2dd4bf",
      volume: "#7dd3fc",
    },
    noChange: "#a1a1aa",
    up: "#14b8a6",
    volumeDown: "rgba(239, 68, 68, 0.32)",
    volumeNoChange: "rgba(161, 161, 170, 0.24)",
    volumeUp: "rgba(20, 184, 166, 0.34)",
  },
}

export function getMarketChartThemePalette(
  mode: ChartThemeMode
): MarketChartThemePalette {
  return MARKET_CHART_THEME_PALETTES[mode]
}

export function resolveChartThemeMode(
  theme: string | undefined
): ChartThemeMode {
  return theme === "dark" ? "dark" : "light"
}

export function getMarketChartLegendFontSize(
  outerWidth: number,
  innerWidth: number
) {
  const zoomFactor = Math.max(1, outerWidth / Math.max(innerWidth, 1))

  return Math.max(8, 12 / zoomFactor)
}

export function getMarketChartLegendSize() {
  if (typeof window === "undefined") return 12

  return getMarketChartLegendFontSize(window.outerWidth, window.innerWidth)
}

function getCssTextVariable(name: string, fallback: string) {
  if (typeof window === "undefined") {
    return fallback
  }

  return (
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() ||
    fallback
  )
}

export interface CreateChartStylesResult {
  grid: {
    horizontal: {
      color: string
      dashedValue: number[]
      show: boolean
      size: number
      style: LineType
    }
    vertical: {
      color: string
      dashedValue: number[]
      show: boolean
      size: number
      style: LineType
    }
  }
  candle: {
    bar: Record<string, string>
    priceMark: {
      high: { show: boolean }
      low: { show: boolean }
      last: {
        downColor: string
        line: { size: number }
        noChangeColor: string
        text: { family: string; size: number }
        upColor: string
      }
    }
    tooltip: {
      showRule: "always"
      legend: {
        color: string
        defaultValue: string
        family: string
        marginBottom: number
        marginLeft: number
        marginRight: number
        marginTop: number
        size: number
        template: CandleTooltipLegendsCustomCallback
      }
      title: { family: string; show: boolean }
    }
  }
  indicator: {
    ohlc: Record<string, string>
    tooltip: {
      features: TooltipFeatureStyle[]
      legend: { family: string }
      title: { family: string }
    }
    lastValueMark: { text: { family: string } }
  }
  separator: { color: string; size: number }
  xAxis: {
    axisLine: { color: string; size: number }
    tickText: { color: string; family: string; size: number }
  }
  yAxis: {
    axisLine: { color: string; size: number }
    tickText: { color: string; family: string; size: number }
  }
  crosshair: {
    horizontal: {
      line: { color: string }
      text: {
        backgroundColor: string
        color: string
        family: string
        size: number
      }
    }
    vertical: {
      line: { color: string }
      text: {
        backgroundColor: string
        color: string
        family: string
        size: number
      }
    }
  }
  overlay: { text: { family: string; size: number } }
}

export interface MarketChartLegendFormatters {
  formatDateTime: (
    value: number,
    options?: Intl.DateTimeFormatOptions,
    fallback?: string
  ) => string
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string
  notAvailable: string
  pricePrecision: number
  timeframe: MarketChartTimeframe
  getReadoutCandle?: (crosshairCandle: KLineData | null) => KLineData | null
}

export function formatMarketChartPrice(
  value: number,
  pricePrecision: number | null | undefined,
  formatNumber: MarketChartLegendFormatters["formatNumber"]
) {
  const precision = pricePrecision ?? 4

  return formatNumber(value, {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  })
}

export function getMarketChartCandleTimeFormatOptions(
  timeframe: MarketChartTimeframe
): Intl.DateTimeFormatOptions {
  if (timeframe === "1mo") {
    return { year: "numeric", month: "short" }
  }

  if (timeframe === "1d" || timeframe === "1w") {
    return { month: "short", day: "numeric" }
  }

  return {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }
}

export function formatMarketChartVolume(
  value: number,
  formatNumber: MarketChartLegendFormatters["formatNumber"]
) {
  let divisor = 1
  let suffix = ""

  if (value >= 1_000_000_000) {
    divisor = 1_000_000_000
    suffix = "B"
  } else if (value >= 1_000_000) {
    divisor = 1_000_000
    suffix = "M"
  } else if (value >= 1_000) {
    divisor = 1_000
    suffix = "K"
  }

  const formatted = formatNumber(value / divisor, {
    minimumFractionDigits: suffix ? 0 : 2,
    maximumFractionDigits: suffix ? 3 : 2,
  })

  return `${formatted}${suffix}`
}

export function createChartStyles(
  palette: MarketChartThemePalette,
  legendFormatters: MarketChartLegendFormatters,
  neutralizeLastPrice = false
): CreateChartStylesResult {
  const fontFamily = getCssTextVariable("--font-sans", "Geist, sans-serif")
  const axisLabelSize = 10
  const priceLabelFont = { family: fontFamily, size: axisLabelSize }
  const tickText = {
    color: palette.axis,
    family: fontFamily,
    size: axisLabelSize,
  }
  const timeOptions = getMarketChartCandleTimeFormatOptions(
    legendFormatters.timeframe
  )

  const candleLegendTemplate: CandleTooltipLegendsCustomCallback = ({
    current,
  }) => {
    const candle =
      legendFormatters.getReadoutCandle?.(current ?? null) ?? current
    if (!candle) return []

    const formatPrice = (price: number, color: string) => ({
      text: formatMarketChartPrice(
        price,
        legendFormatters.pricePrecision,
        legendFormatters.formatNumber
      ),
      color,
    })
    const closeColor =
      candle.close > candle.open
        ? palette.legend.up
        : candle.close < candle.open
          ? palette.legend.down
          : palette.legend.price

    return [
      {
        title: "",
        value: legendFormatters.formatDateTime(
          candle.timestamp,
          timeOptions,
          legendFormatters.notAvailable
        ),
      },
      {
        title: "· Vol ",
        value:
          typeof candle.volume === "number" && Number.isFinite(candle.volume)
            ? {
                text: formatMarketChartVolume(
                  candle.volume,
                  legendFormatters.formatNumber
                ),
                color: palette.legend.volume,
              }
            : legendFormatters.notAvailable,
      },
      {
        title: "O ",
        value: formatPrice(candle.open, palette.legend.price),
      },
      {
        title: "H ",
        value: formatPrice(candle.high, palette.legend.up),
      },
      {
        title: "L ",
        value: formatPrice(candle.low, palette.legend.down),
      },
      {
        title: "C ",
        value: formatPrice(candle.close, closeColor),
      },
    ]
  }

  return {
    grid: {
      horizontal: {
        color: palette.grid,
        dashedValue: [4, 4],
        show: true,
        size: 1,
        style: "dashed",
      },
      vertical: {
        color: palette.grid,
        dashedValue: [4, 4],
        show: true,
        size: 1,
        style: "dashed",
      },
    },
    candle: {
      bar: {
        compareRule: "current_open",
        downBorderColor: palette.down,
        downColor: palette.down,
        downWickColor: palette.down,
        noChangeBorderColor: palette.noChange,
        noChangeColor: palette.noChange,
        noChangeWickColor: palette.noChange,
        upBorderColor: palette.up,
        upColor: palette.up,
        upWickColor: palette.up,
      },
      priceMark: {
        high: { show: false },
        low: { show: false },
        last: {
          downColor: neutralizeLastPrice ? palette.axis : palette.down,
          line: { size: 1 },
          noChangeColor: neutralizeLastPrice ? palette.axis : palette.noChange,
          text: priceLabelFont,
          upColor: neutralizeLastPrice ? palette.axis : palette.up,
        },
      },
      tooltip: {
        showRule: "always",
        legend: {
          color: palette.axis,
          defaultValue: legendFormatters.notAvailable,
          family: fontFamily,
          marginBottom: 0,
          marginLeft: 0,
          marginRight: 4,
          marginTop: 0,
          size: getMarketChartLegendSize(),
          template: candleLegendTemplate,
        },
        title: { family: fontFamily, show: false },
      },
    },
    indicator: {
      ohlc: {
        compareRule: "current_open",
        downColor: palette.volumeDown,
        noChangeColor: palette.volumeNoChange,
        upColor: palette.volumeUp,
      },
      tooltip: {
        features: indicatorFeatures(palette),
        legend: { family: fontFamily },
        title: { family: fontFamily },
      },
      lastValueMark: {
        text: { family: fontFamily },
      },
    },
    separator: { color: palette.grid, size: 1 },
    xAxis: {
      axisLine: { color: palette.grid, size: 1 },
      tickText,
    },
    yAxis: {
      axisLine: { color: palette.grid, size: 1 },
      tickText,
    },
    crosshair: {
      horizontal: {
        line: { color: palette.axis },
        text: {
          backgroundColor: palette.crosshairBackground,
          color: palette.crosshairText,
          ...priceLabelFont,
        },
      },
      vertical: {
        line: { color: palette.axis },
        text: {
          backgroundColor: palette.crosshairBackground,
          color: palette.crosshairText,
          ...priceLabelFont,
        },
      },
    },
    overlay: {
      text: { family: fontFamily, size: 12 },
    },
  }
}

export interface CreateDrawingOverlayStylesResult {
  [key: string]: unknown
  circle: {
    borderColor: string
    borderSize: number
    color: string
    style: PolygonType
  }
  line: { color: string; size: number; style: LineType }
  point: {
    activeBorderColor: string
    activeBorderSize: number
    activeColor: string
    activeRadius: number
    borderColor: string
    borderSize: number
    color: string
    radius: number
  }
  rect: {
    borderColor: string
    borderSize: number
    color: string
    style: PolygonType
  }
  polygon: {
    style: PolygonType
    color: string
    borderColor: string
    borderSize: number
  }
  text: { color: string }
}

export function createDrawingOverlayStyles(
  palette: MarketChartThemePalette,
  style?: MarketChartDrawingStyle
): CreateDrawingOverlayStylesResult {
  const drawingColor = style
    ? resolveMarketChartDrawingColor(style.color)
    : palette.drawing
  const drawingFillColor = `${drawingColor}33`
  const drawingSize = style?.size ?? 1

  return {
    arc: {
      color: drawingColor,
      size: drawingSize,
      style: "solid",
    },
    circle: {
      borderColor: drawingColor,
      borderSize: drawingSize,
      color: drawingFillColor,
      style: "stroke_fill",
    },
    line: {
      color: drawingColor,
      size: drawingSize,
      style: "solid",
    },
    point: {
      activeBorderColor: palette.drawingSelected,
      activeBorderSize: 2,
      activeColor: palette.drawingSelected,
      activeRadius: 4,
      borderColor: palette.drawingMuted,
      borderSize: 1,
      color: drawingColor,
      radius: 3,
    },
    rect: {
      borderColor: drawingColor,
      borderSize: drawingSize,
      color: drawingFillColor,
      style: "stroke_fill",
    },
    polygon: {
      style: "stroke_fill",
      color: drawingFillColor,
      borderColor: drawingColor,
      borderSize: drawingSize,
    },
    text: {
      color: palette.crosshairText,
    },
  }
}
