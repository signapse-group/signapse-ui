import {
  registerFigure,
  registerOverlay,
  type Coordinate,
  type OverlayCreate,
} from "klinecharts"

import type { MarketChartAnnotationDirection } from "@/app/lib/market-charts/definitions"

import type {
  MarketChartAnnotationGroup,
  MarketChartEconomicCalendarEventGroup,
} from "./market-chart-annotations"
import { getMarketChartCalendarMarkerColor } from "./market-chart-theme"

export const MARKET_CHART_ANNOTATION_OVERLAY = "signapseEventMarkers"
const MARKER_FIGURE = "signapseEventMarkerBatch"
const MARKER_OFFSET = 18
const CALENDAR_MARKER_BOTTOM_OFFSET = 16
const MARKER_HIT_RADIUS = 12
const COUNT_MARKER_RADIUS = 9
const COUNT_LABEL_WIDTH = COUNT_MARKER_RADIUS * 2 - 2
const LABEL_SAMPLE_SCALE = 4

export type MarketChartMarker = { countLabel: string | null } & (
  | { kind: "annotation"; group: MarketChartAnnotationGroup }
  | { kind: "calendar"; group: MarketChartEconomicCalendarEventGroup }
)

export type MarketChartAnnotationMarkerPosition = MarketChartMarker & {
  x: number
  y: number
}

export function getMarketChartCalendarGuideX(
  positions: MarketChartAnnotationMarkerPosition[],
  markerIds: (string | null | undefined)[]
) {
  for (const markerId of markerIds) {
    const marker = positions.find(
      ({ kind, group }) => kind === "calendar" && group.id === markerId
    )
    if (marker) return marker.x
  }
}

type MarkerPalette = Record<
  MarketChartAnnotationDirection | "UNKNOWN" | "CALENDAR" | "SEPARATOR",
  string
>

interface AnnotationOverlayData {
  markers: MarketChartMarker[]
  palette: MarkerPalette
  selectedId?: string | null
  focusedId: string | null
  hoveredCalendarId: string | null
  interactive: boolean
  onDraw: (positions: MarketChartAnnotationMarkerPosition[]) => void
  onSelect: (marker: MarketChartMarker) => void
  onHoverCalendar: (id: string | null) => void
}

interface MarkerFigureAttributes {
  positions: MarketChartAnnotationMarkerPosition[]
  palette: MarkerPalette
  labelFont: string
  selectedId?: string | null
  focusedId: string | null
  calendarGuideX?: number
  paneHeight: number
  interactive: boolean
}

export function getMarketChartAnnotationMarkerPalette(
  container: HTMLElement,
  isDark: boolean
): MarkerPalette {
  const styles = getComputedStyle(container)
  const color = (token: string, fallback: string) =>
    styles.getPropertyValue(token).trim() || fallback

  return {
    BULLISH: color("--color-emerald-500", "#00bb7f"),
    BEARISH: color("--destructive", isDark ? "#ff6467" : "#e7000b"),
    NEUTRAL: color("--color-amber-500", "#f99c00"),
    MIXED: color("--color-orange-500", "#fe6e00"),
    UNKNOWN: color("--muted-foreground", isDark ? "#a3a3a3" : "#737373"),
    CALENDAR: getMarketChartCalendarMarkerColor(),
    SEPARATOR: isDark ? "#000000" : "#ffffff",
  }
}

function findHitMarker(
  positions: MarketChartAnnotationMarkerPosition[],
  { x, y }: Coordinate
) {
  return positions.findLast(
    (point) =>
      Math.abs(x - point.x) <= MARKER_HIT_RADIUS &&
      Math.abs(y - point.y) <= MARKER_HIT_RADIUS
  )
}

function measureCountLabelOffset(
  ctx: CanvasRenderingContext2D,
  sample: CanvasRenderingContext2D | null,
  label: string
): Coordinate {
  const metrics = ctx.measureText(label)
  const scale = Math.min(1, COUNT_LABEL_WIDTH / metrics.width)
  const x =
    ((metrics.actualBoundingBoxLeft - metrics.actualBoundingBoxRight) * scale) /
    2
  const y =
    (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2
  if (!sample) return { x, y }

  const width = COUNT_LABEL_WIDTH + 4
  const height =
    Math.ceil(
      metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent
    ) + 4
  sample.canvas.width = width * LABEL_SAMPLE_SCALE
  sample.canvas.height = height * LABEL_SAMPLE_SCALE
  sample.scale(LABEL_SAMPLE_SCALE, LABEL_SAMPLE_SCALE)
  sample.font = ctx.font
  sample.textAlign = "center"
  sample.textBaseline = "alphabetic"
  sample.fillText(label, width / 2 + x, height / 2 + y, COUNT_LABEL_WIDTH)

  const {
    data,
    width: pixelsWide,
    height: pixelsHigh,
  } = sample.getImageData(0, 0, sample.canvas.width, sample.canvas.height)
  let alphaSum = 0
  let weightedX = 0
  let weightedY = 0
  for (let row = 0; row < pixelsHigh; row++) {
    for (let column = 0; column < pixelsWide; column++) {
      const alpha = data[(row * pixelsWide + column) * 4 + 3]
      alphaSum += alpha
      weightedX += (column + 0.5) * alpha
      weightedY += (row + 0.5) * alpha
    }
  }
  if (!alphaSum) return { x, y }

  // Balance the visible ink and the space around the glyphs.
  return {
    x: x + (width / 2 - weightedX / alphaSum / LABEL_SAMPLE_SCALE) / 2,
    y: y + (height / 2 - weightedY / alphaSum / LABEL_SAMPLE_SCALE) / 2,
  }
}

export function createMarketChartAnnotationOverlay(
  paneId: string,
  data: AnnotationOverlayData
): OverlayCreate {
  return {
    name: MARKET_CHART_ANNOTATION_OVERLAY,
    paneId,
    // KLineChart requires a point to mark the overlay as complete.
    points: [{ dataIndex: 0 }],
    extendData: () => data,
  }
}

export function registerMarketChartAnnotationOverlay() {
  const labelOffsets = new Map<string, Coordinate>()
  let measuredFont = ""
  let sampleContext: CanvasRenderingContext2D | null | undefined

  registerFigure<MarkerFigureAttributes>({
    name: MARKER_FIGURE,
    checkEventOn: (coordinate, { positions, interactive }) =>
      interactive && Boolean(findHitMarker(positions, coordinate)),
    draw(
      ctx,
      {
        positions,
        palette,
        labelFont,
        selectedId,
        focusedId,
        calendarGuideX,
        paneHeight,
      }
    ) {
      ctx.save()
      ctx.setLineDash([])
      ctx.font = labelFont
      ctx.textAlign = "center"
      ctx.textBaseline = "alphabetic"
      const fontsReady = document.fonts.status === "loaded"
      if (measuredFont !== ctx.font || !fontsReady) {
        measuredFont = ctx.font
        labelOffsets.clear()
      }

      if (calendarGuideX !== undefined) {
        // Snap to one physical pixel so fractional marker positions stay crisp.
        const ratio = window.devicePixelRatio
        ctx.fillStyle = palette.CALENDAR
        ctx.globalAlpha = 1
        ctx.fillRect(
          Math.floor(calendarGuideX * ratio) / ratio,
          0,
          1 / ratio,
          paneHeight
        )
      }

      for (const { kind, group, x, y, countLabel } of positions) {
        const highlighted = group.id === selectedId || group.id === focusedId
        const color =
          kind === "calendar"
            ? palette.CALENDAR
            : palette[group.direction ?? "UNKNOWN"]
        const radius = countLabel ? COUNT_MARKER_RADIUS : 6
        const separatorRadius = radius + 2
        const ringWidth = highlighted ? 5 : 3
        ctx.beginPath()
        ctx.arc(x, y, separatorRadius, 0, Math.PI * 2)
        ctx.fillStyle = palette.SEPARATOR
        ctx.fill()

        ctx.beginPath()
        ctx.arc(x, y, radius, 0, Math.PI * 2)
        ctx.fillStyle = color
        ctx.fill()

        ctx.beginPath()
        ctx.arc(x, y, separatorRadius + ringWidth / 2, 0, Math.PI * 2)
        ctx.lineWidth = ringWidth
        ctx.strokeStyle = color
        ctx.globalAlpha = 0.3
        ctx.stroke()
        ctx.globalAlpha = 1

        if (countLabel) {
          let offset = labelOffsets.get(countLabel)
          if (!offset) {
            const canCache =
              fontsReady && document.fonts.check(ctx.font, countLabel)
            if (canCache && sampleContext === undefined) {
              sampleContext = document
                .createElement("canvas")
                .getContext("2d", { willReadFrequently: true })
            }
            offset = measureCountLabelOffset(
              ctx,
              canCache ? (sampleContext ?? null) : null,
              countLabel
            )
            if (canCache) labelOffsets.set(countLabel, offset)
          }
          ctx.fillStyle = "#ffffff"
          ctx.fillText(
            countLabel,
            x + offset.x,
            y + offset.y,
            COUNT_LABEL_WIDTH
          )
        }
      }

      ctx.restore()
    },
  })

  registerOverlay<() => AnnotationOverlayData>({
    name: MARKET_CHART_ANNOTATION_OVERLAY,
    totalStep: 2,
    lock: true,
    zLevel: 10,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures({ chart, overlay, xAxis, yAxis, bounding }) {
      const data = overlay.extendData?.()
      if (!data || !xAxis || !yAxis) return []

      const candles = chart.getDataList()
      const { realFrom, realTo } = chart.getVisibleRange()
      const firstTime = candles[Math.max(0, realFrom - 1)]?.timestamp
      const lastTime = candles[Math.min(candles.length - 1, realTo)]?.timestamp
      const positions: MarketChartAnnotationMarkerPosition[] = []

      for (const marker of data.markers) {
        const { time, anchorPrice } = marker.group
        if (marker.kind === "annotation") {
          if (
            firstTime === undefined ||
            lastTime === undefined ||
            time < firstTime ||
            time > lastTime
          )
            continue
          const anchorY = yAxis.convertToPixel(anchorPrice)
          if (anchorY >= 0 && anchorY <= bounding.height) {
            const x = xAxis.convertTimestampToPixel(time)
            if (x >= 0 && x <= bounding.width)
              positions.push({ ...marker, x, y: anchorY - MARKER_OFFSET })
          }
        } else {
          const x = xAxis.convertTimestampToPixel(time)
          if (x >= 0 && x <= bounding.width)
            positions.push({
              ...marker,
              x,
              y: bounding.height - CALENDAR_MARKER_BOTTOM_OFFSET,
            })
        }
      }

      data.onDraw(positions)
      if (!positions.length) return []

      const { family, size } = chart.getStyles().yAxis.tickText
      const attrs: MarkerFigureAttributes = {
        positions,
        palette: data.palette,
        labelFont: `500 ${size}px ${family}`,
        selectedId: data.selectedId,
        focusedId: data.focusedId,
        calendarGuideX: getMarketChartCalendarGuideX(positions, [
          data.hoveredCalendarId,
          data.selectedId,
          data.focusedId,
        ]),
        paneHeight: bounding.height,
        interactive: data.interactive,
      }
      return {
        type: MARKER_FIGURE,
        attrs,
        ignoreEvent: ["onRightClick", "onDoubleClick"],
      }
    },
    onClick({ figure, overlay, x, y }) {
      const data = overlay.extendData?.()
      if (
        !data?.interactive ||
        figure?.type !== MARKER_FIGURE ||
        x == null ||
        y == null
      ) {
        return
      }

      const { positions } = figure.attrs as MarkerFigureAttributes
      const hit = findHitMarker(positions, { x, y })
      if (hit) data.onSelect(hit)
    },
    onMouseMove({ figure, overlay, x, y }) {
      const data = overlay.extendData?.()
      if (
        !data?.interactive ||
        figure?.type !== MARKER_FIGURE ||
        x == null ||
        y == null
      )
        return

      const { positions } = figure.attrs as MarkerFigureAttributes
      const hit = findHitMarker(positions, { x, y })
      data.onHoverCalendar(hit?.kind === "calendar" ? hit.group.id : null)
    },
    onMouseLeave({ overlay }) {
      overlay.extendData?.().onHoverCalendar(null)
    },
  })
}
