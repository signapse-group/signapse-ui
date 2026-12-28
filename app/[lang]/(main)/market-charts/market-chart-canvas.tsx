"use client"

import {
  useCallback,
  Fragment,
  forwardRef,
  useEffect,
  useEffectEvent,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react"
import { createPortal } from "react-dom"
import { ArrowDown, ArrowUp, CalendarClock } from "lucide-react"
import {
  dispose,
  init,
  type Bounding,
  type Chart,
  type DataLoaderGetBarsParams,
  type DataLoaderSubscribeBarParams,
  type Indicator,
  type IndicatorStyle,
  type KLineData,
  type Overlay,
  type OverlayCreate,
  type OverlayFigure,
  type Point,
} from "klinecharts"
import { useTheme } from "@/components/preference-theme"

import type { ActionResult } from "@/app/lib/definitions"
import {
  getEconomicCalendarImpactBadgeProps,
  getEconomicCalendarImpactLabel,
  getEconomicCalendarStatusVariant,
} from "@/app/lib/economic-calendar/definitions"
import { useLocalization } from "@/app/lib/i18n/provider"
import type {
  MarketConversationDrawingReference,
  MarketConversationDrawingSnapshot,
} from "@/app/lib/market-query/definitions"
import { getMarketChartCandleEndBoundary } from "@/app/lib/market-charts/candle-boundaries"
import type {
  MarketChartAnnotationDirection,
  MarketChartAnnotationResponse,
  MarketChartCandleItemResponse,
  MarketChartCandleRequest,
  MarketChartDrawingData,
  MarketChartDrawingResponse,
  MarketChartEconomicCalendarEventResponse,
  MarketChartLiveQuoteResponse,
  MarketChartTimeframe,
} from "@/app/lib/market-charts/definitions"
import { AppTimeMetadata } from "@/components/app-time-metadata"
import { CurrencyFlag } from "../economic-calendar/currency-flag"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DrawerTrigger } from "@/components/ui/drawer"
import { DrawerInOverlay } from "@/components/ui/drawer-content-in-overlay"
import { Popover, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { PopoverContentInOverlay } from "@/components/ui/popover-content-in-overlay"
import { Spinner } from "@/components/ui/spinner"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"

import {
  createMarketChartAnnotationOverlay,
  getMarketChartAnnotationMarkerPalette,
  registerMarketChartAnnotationOverlay,
  type MarketChartAnnotationMarkerPosition,
  type MarketChartMarker,
} from "./market-chart-annotation-overlay"
import {
  getMarketChartAnnotationColorClassNames,
  mergeMarketChartAnnotations,
  mergeMarketChartEconomicCalendarEvents,
  type MarketChartAnnotationGroup,
  type MarketChartAnnotationMarkerPoint,
  type MarketChartEconomicCalendarEventGroup,
} from "./market-chart-annotations"
import {
  getMarketChartCalendarActualDirection,
  getMarketChartCalendarEventKey,
  getMarketChartCalendarEventTimestamp,
} from "./market-chart-calendar-helpers"
import {
  createMarketChartDrawingGroupId,
  createMarketChartDrawingMode,
  createMarketChartDrawingOverlay,
  getMarketChartDrawingPersistenceMetadata,
  getMarketChartDrawingMetadataStyle,
  getMarketChartDrawingMetadataTool,
  getMarketChartDrawingToolFromOverlayName,
  mergeMarketChartDrawingMetadata,
  registerMarketChartDrawingOverlays,
  restoreMarketChartDrawingOverlayData,
  serializeMarketChartDrawingData,
  type MarketChartDrawingMetadata,
  type MarketChartDrawingTool,
} from "./market-chart-drawing"
import type { MarketChartDrawingPersistenceMetadata } from "./market-chart-drawing-persistence"
import {
  DEFAULT_MARKET_CHART_DRAWING_STYLE,
  mergeMarketChartDrawingStyle,
  type MarketChartDrawingStyle,
} from "./market-chart-drawing-style"
import {
  createChartStyles,
  createDrawingOverlayStyles,
  formatMarketChartPrice,
  formatMarketChartVolume,
  getMarketChartCandleTimeFormatOptions,
  getMarketChartLegendSize,
  getMarketChartThemePalette,
  resolveChartThemeMode,
} from "./market-chart-theme"
import {
  createKLinePeriod,
  resolveKLineChartLocale,
} from "./market-chart-period"
import { clearMarketChartCrosshair } from "./market-chart-inspection"
import {
  createKLineData,
  getMarketChartWarmBandPriceRange,
  mergeCandleItems,
  mergeLiveCandleItem,
  normalizeCandleItems,
} from "./market-chart-candle-helpers"
import {
  createOlderHistoryRequest,
  getNewOlderCandles,
  getOldestLoadedTimestamp,
} from "./market-chart-history-helpers"
import {
  mainPane,
  indicatorStyles,
  type IndicatorConfig,
} from "./market-chart-indicators"
import { registerMarketChartAtr } from "./market-chart-atr"
import {
  ICHIMOKU_DISPLACEMENT,
  registerMarketChartIchimoku,
} from "./market-chart-ichimoku"

export interface MarketChartLoadedData {
  annotations: MarketChartAnnotationResponse[]
  candles: MarketChartCandleItemResponse[]
  economicCalendarEvents: MarketChartEconomicCalendarEventResponse[]
  from: string | null
}

interface FormattedMarketChartCandleReadout {
  close: string
  high: string
  low: string
  open: string
  text: string
  time: string
  volume: string
}

export type IndicatorEditorData = {
  theme: IndicatorStyle
  indicator: Indicator
}

export interface MarketChartCanvasHandle {
  clearDrawings: () => boolean
  captureScreenshot: () => string | null
  deleteSelectedDrawing: () => boolean
  syncSavedDrawings: (drawings: MarketChartDrawingResponse[]) => boolean
  replaceDrawing: (
    overlayId: string,
    drawing: MarketChartDrawingResponse | null
  ) => boolean
  resize: () => void
  setDrawingPersistenceMetadata: (
    overlayId: string,
    metadata: MarketChartDrawingPersistenceMetadata
  ) => boolean
  setDrawingMagnet: (enabled: boolean) => boolean
  setDrawingsLocked: (locked: boolean) => boolean
  setDrawingsVisible: (visible: boolean) => boolean
  setDrawingTool: (tool: MarketChartDrawingTool | null) => boolean
  getIndicatorEditorData: (id: string) => IndicatorEditorData | null
  setIndicators: (indicators: IndicatorConfig[]) => boolean
  getVisibleTimeRange: () => { visibleFrom: string; visibleTo: string } | null
  getDrawingContextSnapshot: (
    savedDrawings: readonly MarketChartDrawingResponse[]
  ) => MarketConversationDrawingSnapshot | null
  updateSelectedDrawingStyle: (
    patch: Partial<MarketChartDrawingStyle>
  ) => boolean
}

export interface MarketChartDrawingSelection {
  anchor: MarketChartAnnotationMarkerPoint | null
  id: string
  style: MarketChartDrawingStyle
}

export interface MarketChartDrawingChange {
  contextKey: string
  overlayId: string
  data: MarketChartDrawingData
  metadata: MarketChartDrawingPersistenceMetadata | null
}

export interface MarketChartOutcomeHoverRange {
  anchorTime: string
  evaluationTime: string
}

import { syncAlertCrosshair } from "./alerts/crosshair"
import { LiveChartAlerts, type ChartAlerts } from "./alerts/live-chart"
interface MarketChartCanvasProps {
  chartAlerts?: ChartAlerts
  assetId: number
  workspaceId: number | null
  candles: MarketChartCandleItemResponse[]
  dataVersion: number
  liveQuote: MarketChartLiveQuoteResponse | null
  liveQuoteIsLive: boolean
  liveCandle?: MarketChartCandleItemResponse | null
  timeframe: MarketChartTimeframe
  symbol?: string
  pricePrecision?: number | null
  annotations?: MarketChartAnnotationResponse[]
  annotationGroups?: MarketChartAnnotationGroup[]
  calendarEventGroups?: MarketChartEconomicCalendarEventGroup[]
  calendarEvents?: MarketChartEconomicCalendarEventResponse[]
  selectedCalendarEventKey?: string | null
  calendarPopoverEnabled?: boolean
  calendarLayerEnabled: boolean
  warmAnnotationGroups?: MarketChartAnnotationGroup[]
  annotationLayerEnabled: boolean
  selectedAnnotationGroupId?: string | null
  annotationDetailSuspended?: boolean
  activeOutcomeHoverRange?: MarketChartOutcomeHoverRange | null
  onIndicatorAction?: (id: string, action: "hide" | "edit" | "remove") => void
  activeIndicators?: IndicatorConfig[]
  className?: string
  drawingToolActive?: boolean
  drawingStatus?: React.ReactNode
  nextEventBadge?: React.ReactNode
  onCandlePaneLayoutChange?: (layout: CandlePaneLayout) => void
  savedDrawings?: MarketChartDrawingResponse[]
  savedDrawingsContextKey?: string | null
  savedDrawingsVersion?: number
  onAnnotationSelect?: (groupId: string) => void
  onAnnotationClose?: () => void
  onCalendarEventSelect?: (
    event: MarketChartEconomicCalendarEventResponse,
    groupEvents: MarketChartEconomicCalendarEventResponse[]
  ) => void
  onCalendarDetailClose?: () => void
  renderAnnotationDetail?: (
    group: MarketChartAnnotationGroup,
    isMobile: boolean
  ) => React.ReactNode
  onDrawingSelectionChange?: (
    selection: MarketChartDrawingSelection | null
  ) => void
  onDrawingToolComplete?: () => void
  onDrawingChange?: (change: MarketChartDrawingChange) => void
  onDrawingRemoved?: (change: MarketChartDrawingChange) => void
  onLoadedDataChange?: (data: MarketChartLoadedData) => void
  onVisibleRangeChange?: (
    range: { visibleFrom: string; visibleTo: string } | null
  ) => void
  onLoadOlderCandles: (
    request: MarketChartCandleRequest
  ) => Promise<ActionResult<MarketChartLoadedData>>
}

export interface CandlePaneLayout {
  element: HTMLElement
  rightInset: number
  height: number
}

export function MarketChartCalendarEventList({
  events,
}: {
  events: MarketChartEconomicCalendarEventResponse[]
}) {
  const { dictionary, formatDateTime } = useLocalization()
  function getEventTitle(event: MarketChartEconomicCalendarEventResponse) {
    return (
      event.title?.trim() ||
      event.type?.trim() ||
      dictionary.marketCharts.calendar.eventFallback
    )
  }

  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={dictionary.marketCharts.calendar.legendLabel}
      className="max-h-[min(40dvh,var(--available-height,50dvh))] [scrollbar-width:thin] divide-y overflow-y-auto overscroll-contain wrap-anywhere outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      onWheel={(event) => event.stopPropagation()}
      onTouchMove={(event) => event.stopPropagation()}
    >
      {events.map((event) => {
        const eventTimestamp = getMarketChartCalendarEventTimestamp(event)
        const releaseValues = [
          {
            key: "actualValue",
            label: dictionary.marketCharts.calendar.actual,
            value: event.actualValue?.trim() || "—",
          },
          {
            key: "forecastValue",
            label: dictionary.marketCharts.calendar.forecast,
            value: event.forecastValue?.trim() || "—",
          },
          {
            key: "previousValue",
            label: dictionary.marketCharts.calendar.previous,
            value: event.previousValue?.trim() || "—",
          },
        ]
        const actualDirection = getMarketChartCalendarActualDirection(
          event.actualValue,
          event.forecastValue
        )

        return (
          <article
            key={getMarketChartCalendarEventKey(event)}
            className="flex flex-col gap-2 p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <AppTimeMetadata icon={CalendarClock}>
                {formatDateTime(
                  eventTimestamp ?? event.time,
                  {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  },
                  dictionary.marketCharts.format.notAvailable
                )}
              </AppTimeMetadata>
              {event.impact?.trim() ? (
                <Badge {...getEconomicCalendarImpactBadgeProps(event.impact)}>
                  {getEconomicCalendarImpactLabel(event.impact, dictionary)}
                </Badge>
              ) : null}
            </div>
            <h3 className="text-sm font-semibold break-words text-foreground">
              {getEventTitle(event)}
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              {event.currencyCode?.trim() ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                  <CurrencyFlag compact code={event.currencyCode} />{" "}
                  {event.currencyCode.trim()}
                </span>
              ) : null}
              <Badge variant={getEconomicCalendarStatusVariant(event.status)}>
                {event.status
                  ? dictionary.marketCharts.calendar.statusLabels[event.status]
                  : dictionary.common.notAvailable}
              </Badge>
            </div>
            {releaseValues.length > 0 ? (
              <dl className="grid grid-cols-3 gap-2">
                {releaseValues.map((item) => (
                  <div key={item.key} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">
                      {item.label}
                    </dt>
                    <dd
                      className={cn(
                        "flex min-w-0 items-start gap-1 break-words tabular-nums",
                        item.key === "actualValue"
                          ? cn(
                              "text-base font-semibold",
                              actualDirection === "higher"
                                ? "text-green-600 dark:text-green-400"
                                : actualDirection === "lower"
                                  ? "text-red-600 dark:text-red-400"
                                  : "text-foreground"
                            )
                          : "text-sm font-medium text-foreground"
                      )}
                    >
                      {item.key === "actualValue" &&
                      actualDirection === "higher" ? (
                        <ArrowUp
                          aria-hidden="true"
                          className="mt-0.5 size-3.5 shrink-0"
                        />
                      ) : item.key === "actualValue" &&
                        actualDirection === "lower" ? (
                        <ArrowDown
                          aria-hidden="true"
                          className="mt-0.5 size-3.5 shrink-0"
                        />
                      ) : null}
                      <span className="break-words">{item.value}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {event.revision?.trim() ? (
              <p className="text-xs text-muted-foreground">
                {dictionary.marketCharts.calendar.revision}:{" "}
                <span className="tabular-nums">{event.revision.trim()}</span>
              </p>
            ) : null}
            {event.description?.trim() ? (
              <p className="text-xs leading-relaxed break-words whitespace-pre-wrap text-muted-foreground">
                {event.description}
              </p>
            ) : null}
          </article>
        )
      })}
    </div>
  )
}

interface WarmBandPosition extends OutcomeHoverBand {
  group: MarketChartAnnotationGroup
}

interface OutcomeHoverBand {
  height: number
  left: number
  top: number
  width: number
}

type LazyHistoryState = "idle" | "loading" | "error"

interface LazyHistoryFeedback {
  error: string | null
  loadId: number
  state: LazyHistoryState
}

const CANDLE_PANE_ID = "candle_pane"
const EMPTY_ANNOTATION_GROUPS: MarketChartAnnotationGroup[] = []
const EMPTY_CALENDAR_GROUPS: MarketChartEconomicCalendarEventGroup[] = []
const VOLUME_PANE_ID = "market-chart-volume"
const DEFAULT_MARKET_CHART_RIGHT_OFFSET = 24
const MARKER_DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
}

function isFiniteCoordinate(
  coordinate: Partial<MarketChartAnnotationMarkerPoint>
): coordinate is MarketChartAnnotationMarkerPoint {
  return (
    typeof coordinate.x === "number" &&
    Number.isFinite(coordinate.x) &&
    typeof coordinate.y === "number" &&
    Number.isFinite(coordinate.y)
  )
}

function getFiniteXCoordinate(coordinate: unknown): number | null {
  if (
    !coordinate ||
    Array.isArray(coordinate) ||
    typeof coordinate !== "object"
  ) {
    return null
  }

  const x = (coordinate as { x?: unknown }).x

  return typeof x === "number" && Number.isFinite(x) ? x : null
}

function getFiniteYCoordinate(coordinate: unknown): number | null {
  if (
    !coordinate ||
    Array.isArray(coordinate) ||
    typeof coordinate !== "object"
  ) {
    return null
  }

  const y = (coordinate as { y?: unknown }).y

  return typeof y === "number" && Number.isFinite(y) ? y : null
}

function getTimeRangeBand({
  chart,
  container,
  endTime,
  priceRange,
  startTime,
}: {
  chart: Chart
  container: HTMLElement
  endTime: string
  priceRange?: { high: number; low: number }
  startTime: string
}): OutcomeHoverBand | null {
  const anchorTimestamp = Date.parse(startTime)
  const evaluationTimestamp = Date.parse(endTime)

  if (
    !Number.isFinite(anchorTimestamp) ||
    !Number.isFinite(evaluationTimestamp)
  ) {
    return null
  }

  const anchorCoordinate = chart.convertToPixel(
    { timestamp: anchorTimestamp },
    { absolute: true, paneId: CANDLE_PANE_ID }
  )
  const evaluationCoordinate = chart.convertToPixel(
    { timestamp: evaluationTimestamp },
    { absolute: true, paneId: CANDLE_PANE_ID }
  )
  const anchorX = getFiniteXCoordinate(anchorCoordinate)
  const evaluationX = getFiniteXCoordinate(evaluationCoordinate)

  if (anchorX === null || evaluationX === null) {
    return null
  }

  const pane = chart.getDom(CANDLE_PANE_ID, "main")

  if (!(pane instanceof HTMLElement)) {
    return null
  }

  const paneRect = pane.getBoundingClientRect()
  const containerRect = container.getBoundingClientRect()
  const paneLeft = paneRect.left - containerRect.left
  const paneRight = paneLeft + paneRect.width
  const left = Math.max(paneLeft, Math.min(anchorX, evaluationX))
  const right = Math.min(paneRight, Math.max(anchorX, evaluationX))
  let top = paneRect.top - containerRect.top
  let height = paneRect.height

  if (priceRange) {
    const timestamp = Math.min(anchorTimestamp, evaluationTimestamp)
    const highY = getFiniteYCoordinate(
      chart.convertToPixel(
        { timestamp, value: priceRange.high },
        { absolute: true, paneId: CANDLE_PANE_ID }
      )
    )
    const lowY = getFiniteYCoordinate(
      chart.convertToPixel(
        { timestamp, value: priceRange.low },
        { absolute: true, paneId: CANDLE_PANE_ID }
      )
    )

    if (highY === null || lowY === null) {
      return null
    }

    const paneTop = paneRect.top - containerRect.top
    const paneBottom = paneTop + paneRect.height
    top = Math.max(paneTop, Math.min(highY, lowY))
    const bottom = Math.min(paneBottom, Math.max(highY, lowY))
    height = Math.max(10, bottom - top)
  }

  if (
    !Number.isFinite(left) ||
    !Number.isFinite(right) ||
    right <= left ||
    height <= 0
  ) {
    return null
  }

  return {
    height,
    left,
    top,
    width: right - left,
  }
}

function getOutcomeHoverBand({
  chart,
  container,
  range,
}: {
  chart: Chart
  container: HTMLElement
  range: MarketChartOutcomeHoverRange | null
}): OutcomeHoverBand | null {
  return range
    ? getTimeRangeBand({
        chart,
        container,
        endTime: range.evaluationTime,
        startTime: range.anchorTime,
      })
    : null
}

function getWarmBandClassName(
  direction: MarketChartAnnotationDirection | null
) {
  switch (direction) {
    case "BULLISH":
      return "bg-emerald-500/10 ring-emerald-500/30 hover:bg-emerald-500/15"
    case "BEARISH":
      return "bg-destructive/10 ring-destructive/30 hover:bg-destructive/15"
    case "NEUTRAL":
      return "bg-amber-500/10 ring-amber-500/30 hover:bg-amber-500/15"
    case "MIXED":
      return "bg-orange-500/10 ring-orange-500/30 hover:bg-orange-500/15"
    default:
      return "bg-muted-foreground/10 ring-muted-foreground/25 hover:bg-muted-foreground/15"
  }
}

function hasDrawingPointCoordinate(
  point: Partial<Point>
): point is Pick<Point, "timestamp" | "value"> {
  return (
    typeof point.timestamp === "number" &&
    Number.isFinite(point.timestamp) &&
    typeof point.value === "number" &&
    Number.isFinite(point.value)
  )
}

interface DrawingViewportBounds {
  left: number
  top: number
  right: number
  bottom: number
}

function isPointInDrawingBounds(
  point: MarketChartAnnotationMarkerPoint,
  bounds: DrawingViewportBounds
) {
  return (
    point.x >= bounds.left &&
    point.x <= bounds.right &&
    point.y >= bounds.top &&
    point.y <= bounds.bottom
  )
}

function doesSegmentIntersectDrawingBounds(
  start: MarketChartAnnotationMarkerPoint,
  end: MarketChartAnnotationMarkerPoint,
  bounds: DrawingViewportBounds
) {
  const deltaX = end.x - start.x
  const deltaY = end.y - start.y
  let near = 0
  let far = 1
  const clips: [number, number][] = [
    [-deltaX, start.x - bounds.left],
    [deltaX, bounds.right - start.x],
    [-deltaY, start.y - bounds.top],
    [deltaY, bounds.bottom - start.y],
  ]

  for (const [direction, distance] of clips) {
    if (direction === 0) {
      if (distance < 0) return false
      continue
    }

    const ratio = distance / direction
    if (direction < 0) near = Math.max(near, ratio)
    else far = Math.min(far, ratio)
    if (near > far) return false
  }

  return true
}

function isPointInPolygon(
  point: MarketChartAnnotationMarkerPoint,
  polygon: MarketChartAnnotationMarkerPoint[]
) {
  let inside = false

  for (
    let current = 0, previous = polygon.length - 1;
    current < polygon.length;
    previous = current++
  ) {
    const currentPoint = polygon[current]!
    const previousPoint = polygon[previous]!
    const crosses =
      currentPoint.y > point.y !== previousPoint.y > point.y &&
      point.x <
        ((previousPoint.x - currentPoint.x) * (point.y - currentPoint.y)) /
          (previousPoint.y - currentPoint.y) +
          currentPoint.x
    if (crosses) inside = !inside
  }

  return inside
}

function doesPolygonIntersectDrawingBounds(
  polygon: MarketChartAnnotationMarkerPoint[],
  bounds: DrawingViewportBounds
) {
  if (polygon.some((point) => isPointInDrawingBounds(point, bounds))) {
    return true
  }

  for (let index = 0; index < polygon.length; index += 1) {
    const start = polygon[index]!
    const end = polygon[(index + 1) % polygon.length]!
    if (doesSegmentIntersectDrawingBounds(start, end, bounds)) return true
  }

  const viewportCorners = [
    { x: bounds.left, y: bounds.top },
    { x: bounds.right, y: bounds.top },
    { x: bounds.right, y: bounds.bottom },
    { x: bounds.left, y: bounds.bottom },
  ]
  return viewportCorners.some((corner) => isPointInPolygon(corner, polygon))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function getFiniteDrawingCoordinate(
  value: unknown
): MarketChartAnnotationMarkerPoint | null {
  if (!isRecord(value)) return null
  return isFiniteCoordinate(value) ? { x: value.x, y: value.y } : null
}

function getFigureAttributeIntersection(
  type: string,
  attributes: unknown,
  bounds: DrawingViewportBounds
): boolean | null {
  if (!isRecord(attributes)) return null

  if (type === "line" || type === "polygon") {
    const rawCoordinates = attributes.coordinates
    if (!Array.isArray(rawCoordinates) || rawCoordinates.length === 0) {
      return null
    }

    const coordinates = rawCoordinates.map(getFiniteDrawingCoordinate)
    if (coordinates.some((point) => point === null)) return null
    const points = coordinates as MarketChartAnnotationMarkerPoint[]

    if (type === "polygon" && points.length > 2) {
      return doesPolygonIntersectDrawingBounds(points, bounds)
    }

    if (points.some((point) => isPointInDrawingBounds(point, bounds))) {
      return true
    }
    for (let index = 1; index < points.length; index += 1) {
      if (
        doesSegmentIntersectDrawingBounds(
          points[index - 1]!,
          points[index]!,
          bounds
        )
      ) {
        return true
      }
    }
    return false
  }

  if (type === "rect") {
    const { x, y, width, height } = attributes
    if (
      typeof x !== "number" ||
      typeof y !== "number" ||
      typeof width !== "number" ||
      typeof height !== "number" ||
      ![x, y, width, height].every(Number.isFinite)
    ) {
      return null
    }
    return !(
      Math.max(x, x + width) < bounds.left ||
      Math.min(x, x + width) > bounds.right ||
      Math.max(y, y + height) < bounds.top ||
      Math.min(y, y + height) > bounds.bottom
    )
  }

  if (type === "circle") {
    const { x, y, r } = attributes
    if (
      typeof x !== "number" ||
      typeof y !== "number" ||
      typeof r !== "number" ||
      ![x, y, r].every(Number.isFinite)
    ) {
      return null
    }
    const nearestX = Math.max(bounds.left, Math.min(x, bounds.right))
    const nearestY = Math.max(bounds.top, Math.min(y, bounds.bottom))
    return (x - nearestX) ** 2 + (y - nearestY) ** 2 <= r ** 2
  }

  if (type === "text") {
    const { x, y } = attributes
    if (
      typeof x !== "number" ||
      typeof y !== "number" ||
      !Number.isFinite(x) ||
      !Number.isFinite(y)
    ) {
      return null
    }
    return (
      x >= bounds.left - 24 &&
      x <= bounds.right + 24 &&
      y >= bounds.top - 16 &&
      y <= bounds.bottom + 16
    )
  }

  return null
}

function doDrawingFiguresIntersectBounds(
  figures: OverlayFigure[],
  bounds: DrawingViewportBounds
): boolean | null {
  let hasUnknownFigure = false

  for (const figure of figures) {
    const attributes = Array.isArray(figure.attrs)
      ? figure.attrs
      : [figure.attrs]
    for (const item of attributes) {
      const intersects = getFigureAttributeIntersection(
        figure.type,
        item,
        bounds
      )
      if (intersects === true) return true
      if (intersects === null) hasUnknownFigure = true
    }
  }

  return hasUnknownFigure ? null : false
}

function getInfiniteLineViewportPoints(
  first: MarketChartAnnotationMarkerPoint,
  second: MarketChartAnnotationMarkerPoint,
  bounds: DrawingViewportBounds
) {
  const deltaX = second.x - first.x
  const deltaY = second.y - first.y
  if (deltaX === 0 && deltaY === 0) return [first]

  const points: MarketChartAnnotationMarkerPoint[] = []
  const add = (point: MarketChartAnnotationMarkerPoint) => {
    if (
      point.x < bounds.left - 0.001 ||
      point.x > bounds.right + 0.001 ||
      point.y < bounds.top - 0.001 ||
      point.y > bounds.bottom + 0.001 ||
      points.some(
        (current) =>
          Math.abs(current.x - point.x) < 0.001 &&
          Math.abs(current.y - point.y) < 0.001
      )
    ) {
      return
    }
    points.push(point)
  }

  if (deltaX !== 0) {
    for (const x of [bounds.left, bounds.right]) {
      const progress = (x - first.x) / deltaX
      add({ x, y: first.y + progress * deltaY })
    }
  }
  if (deltaY !== 0) {
    for (const y of [bounds.top, bounds.bottom]) {
      const progress = (y - first.y) / deltaY
      add({ x: first.x + progress * deltaX, y })
    }
  }

  return points.length > 2 ? points.slice(0, 2) : points
}

function getFallbackDrawingFigures(
  tool: MarketChartDrawingTool,
  coordinates: MarketChartAnnotationMarkerPoint[],
  bounds: DrawingViewportBounds
): OverlayFigure[] {
  const first = coordinates[0]
  if (!first) return []

  if (tool === "horizontal-line") {
    return [
      {
        type: "line",
        attrs: {
          coordinates: [
            { x: bounds.left, y: first.y },
            { x: bounds.right, y: first.y },
          ],
        },
      },
    ]
  }

  if (tool === "price-line" || tool === "horizontal-ray") {
    const directionLeft =
      tool === "horizontal-ray" &&
      coordinates[1] !== undefined &&
      coordinates[1].x < first.x
    return [
      {
        type: "line",
        attrs: {
          coordinates: [
            first,
            { x: directionLeft ? bounds.left : bounds.right, y: first.y },
          ],
        },
      },
    ]
  }

  if (tool === "vertical-line") {
    return [
      {
        type: "line",
        attrs: {
          coordinates: [
            { x: first.x, y: bounds.top },
            { x: first.x, y: bounds.bottom },
          ],
        },
      },
    ]
  }

  if (tool === "vertical-ray") {
    const directionUp =
      coordinates[1] !== undefined && coordinates[1].y < first.y
    return [
      {
        type: "line",
        attrs: {
          coordinates: [
            first,
            {
              x: first.x,
              y: directionUp ? bounds.top : bounds.bottom,
            },
          ],
        },
      },
    ]
  }

  if (tool === "trend-line" && coordinates.length >= 2) {
    return [
      {
        type: "line",
        attrs: {
          coordinates: getInfiniteLineViewportPoints(
            coordinates[0]!,
            coordinates[1]!,
            bounds
          ),
        },
      },
    ]
  }

  return coordinates.length > 1
    ? [
        {
          type: "line",
          attrs: { coordinates },
        },
      ]
    : []
}

function getDrawingToolForOverlay(
  overlay: Overlay<MarketChartDrawingMetadata>
): MarketChartDrawingTool | null {
  return getMarketChartDrawingMetadataTool(
    overlay.extendData,
    getMarketChartDrawingToolFromOverlayName(overlay.name)
  )
}

function isDrawingVisibleInViewport({
  bounds,
  chart,
  overlay,
  size,
}: {
  bounds: DrawingViewportBounds
  chart: Chart
  overlay: Overlay<MarketChartDrawingMetadata>
  size: Bounding
}): boolean | null {
  const points = overlay.points.filter(hasDrawingPointCoordinate)
  if (points.length === 0 || points.length !== overlay.points.length) {
    return null
  }

  const pixels = chart.convertToPixel(points, {
    paneId: overlay.paneId || CANDLE_PANE_ID,
  })
  const pixelList = Array.isArray(pixels) ? pixels : [pixels]
  if (pixelList.length !== points.length) return null

  const coordinates = pixelList.map(getFiniteDrawingCoordinate)
  if (coordinates.some((coordinate) => coordinate === null)) return null
  const finiteCoordinates = coordinates as MarketChartAnnotationMarkerPoint[]
  const tool = getDrawingToolForOverlay(overlay)
  if (!tool) return null

  let figures: OverlayFigure[]
  if (tool === "price-line" || !overlay.createPointFigures) {
    figures = getFallbackDrawingFigures(tool, finiteCoordinates, bounds)
  } else {
    const paneId = overlay.paneId || CANDLE_PANE_ID
    const yAxis = chart.getYAxes({ paneId })[0] ?? null
    try {
      const result = overlay.createPointFigures({
        chart,
        overlay,
        coordinates: finiteCoordinates,
        bounding: {
          width: size.width,
          height: size.height,
          left: 0,
          right: size.width,
          top: 0,
          bottom: size.height,
        },
        xAxis: null,
        yAxis,
      })
      figures = result ? (Array.isArray(result) ? result : [result]) : []
    } catch {
      return null
    }
  }

  return doDrawingFiguresIntersectBounds(figures, bounds)
}

function getDrawingSelectionAnchor({
  chart,
  container,
  overlay,
}: {
  chart: Chart
  container: HTMLElement
  overlay: Overlay<MarketChartDrawingMetadata>
}): MarketChartAnnotationMarkerPoint | null {
  const overlayPoints = overlay.points.filter(hasDrawingPointCoordinate)

  if (overlayPoints.length === 0) {
    return null
  }

  const coordinates = chart.convertToPixel(overlayPoints, {
    absolute: true,
    paneId: overlay.paneId || CANDLE_PANE_ID,
  })
  const coordinateList = Array.isArray(coordinates)
    ? coordinates
    : [coordinates]
  const finiteCoordinates = coordinateList.filter(isFiniteCoordinate)

  if (finiteCoordinates.length === 0) {
    return null
  }

  const xs = finiteCoordinates.map((coordinate) => coordinate.x)
  const ys = finiteCoordinates.map((coordinate) => coordinate.y)
  const centerX = (Math.min(...xs) + Math.max(...xs)) / 2
  const topY = Math.min(...ys)

  return {
    x: Math.max(96, Math.min(container.clientWidth - 96, centerX)),
    y: Math.max(44, Math.min(container.clientHeight - 72, topY - 12)),
  }
}

function createDrawingSelection({
  chart,
  container,
  overlay,
}: {
  chart: Chart
  container: HTMLElement
  overlay: Overlay<MarketChartDrawingMetadata>
}): MarketChartDrawingSelection {
  return {
    anchor: getDrawingSelectionAnchor({ chart, container, overlay }),
    id: overlay.id,
    style: getMarketChartDrawingMetadataStyle(overlay.extendData),
  }
}

function fitIndicatorPanes(chart: Chart) {
  const panes = new Set(chart.getIndicators().map(({ paneId }) => paneId))
  panes.delete(CANDLE_PANE_ID)
  const height = chart.getSize()?.height
  if (!height) return

  // KLineChart gives the candle pane only the space left by fixed panes.
  const axis = chart.getSize("x_axis_pane")?.height || 24
  const available =
    height - axis - panes.size * chart.getStyles().separator.size
  const candleMin = Math.ceil(available * 0.45)
  const limit = Math.max(
    1,
    Math.floor((available - candleMin) / Math.max(1, panes.size))
  )
  // Keep labels off the plots when panels shrink below their usual minimum.
  const showRule = panes.size && limit < 64 ? "follow_cross" : "always"
  if (chart.getStyles().indicator.tooltip.showRule !== showRule) {
    chart.setStyles({ indicator: { tooltip: { showRule } } })
  }
  if (!panes.size) return
  chart.setPaneOptions({
    id: CANDLE_PANE_ID,
    minHeight: Math.max(1, candleMin),
  })
  for (const id of panes) {
    const volume = id.startsWith(VOLUME_PANE_ID)
    chart.setPaneOptions({
      id,
      height: Math.min(volume ? 92 : 96, limit),
      minHeight: Math.min(64, limit),
      dragEnabled: !volume,
    })
  }
}

function displacement(chart: Chart) {
  return Math.max(
    0,
    ...chart
      .getIndicators({ name: "ICHIMOKU" })
      .filter((i) => i.visible)
      .map((i) => Number(i.calcParams[3] ?? ICHIMOKU_DISPLACEMENT))
  )
}
function ichimokuOffset(chart: Chart) {
  return Math.min(
    chart.getBarSpace().bar * displacement(chart),
    Math.floor((chart.getSize()?.width ?? 0) * 0.3)
  )
}

function resizeChart(chart: Chart) {
  chart.resize()
  fitIndicatorPanes(chart)
  if (displacement(chart)) {
    const offset = ichimokuOffset(chart)
    if (chart.getOffsetRightDistance() > offset)
      chart.setOffsetRightDistance(offset)
  }
}

function syncChartIndicators(chart: Chart, configs: IndicatorConfig[]) {
  // KLineChart 10.1.1 keeps the title and pane when visible=false.
  // Keep hidden configurations in the workbench only.
  const activeIndicators = configs.filter((item) => item.visible)
  const previous = displacement(chart)
  const existing = chart.getIndicators()
  let panesChanged = false
  let success = true
  for (const { id, paneId, name } of existing) {
    if (
      !activeIndicators.some((item) => item.id === id && item.name === name)
    ) {
      chart.removeIndicator({ id })
      if (paneId !== CANDLE_PANE_ID) panesChanged = true
    }
  }
  for (const [index, item] of activeIndicators.entries()) {
    const { id, name, visible, calcParams } = item
    const current = existing.find((i) => i.id === id && i.name === name)
    const main = mainPane.has(name)
    const paneId = main
      ? CANDLE_PANE_ID
      : name === "VOL"
        ? VOLUME_PANE_ID + "-" + id
        : "market-chart-indicator-" + id
    const zLevel = index + 1
    const styles =
      item.lines || item.colors || current?.styles
        ? indicatorStyles(item, chart.getStyles().indicator)
        : undefined
    if (!current) {
      if (
        !chart.createIndicator(
          { id, name, paneId, visible, calcParams, styles, zLevel },
          main
        )
      )
        success = false
      if (!main) panesChanged = true
    } else {
      const paramsChanged =
        JSON.stringify(current.calcParams) !== JSON.stringify(calcParams)
      const stylesChanged =
        JSON.stringify(current.styles ?? undefined) !== JSON.stringify(styles)
      if (
        paramsChanged ||
        stylesChanged ||
        current.visible !== visible ||
        current.zLevel !== zLevel
      ) {
        const updated = chart.overrideIndicator({
          zLevel,
          id,
          name,
          visible,
          calcParams: paramsChanged ? calcParams : undefined,
          styles,
        })
        // 10.1.1 does not invalidate the canvas for style-only overrides.
        if (stylesChanged && !paramsChanged && !updated) chart.resize()
      }
    }
    if (!main && current?.zLevel !== zLevel)
      chart.setPaneOptions({ id: paneId, order: zLevel })
  }
  if (panesChanged) fitIndicatorPanes(chart)
  const next = displacement(chart)
  if (previous !== next)
    chart.setOffsetRightDistance(
      next ? ichimokuOffset(chart) : DEFAULT_MARKET_CHART_RIGHT_OFFSET
    )
  return success
}

export const MarketChartCanvas = forwardRef<
  MarketChartCanvasHandle,
  MarketChartCanvasProps
>(function MarketChartCanvas(
  {
    chartAlerts,
    annotations = [],
    annotationGroups = EMPTY_ANNOTATION_GROUPS,
    calendarEventGroups = EMPTY_CALENDAR_GROUPS,
    calendarEvents = [],
    selectedCalendarEventKey = null,
    calendarPopoverEnabled = true,
    calendarLayerEnabled,
    warmAnnotationGroups = [],
    annotationLayerEnabled,
    assetId,
    workspaceId,
    activeOutcomeHoverRange = null,
    activeIndicators = [],
    onIndicatorAction,
    candles,
    dataVersion = 0,
    liveQuote,
    liveQuoteIsLive,
    liveCandle = null,
    className,
    drawingToolActive = false,
    drawingStatus,
    nextEventBadge,
    onCandlePaneLayoutChange,
    savedDrawings = [],
    savedDrawingsContextKey = null,
    savedDrawingsVersion = 0,
    onAnnotationClose,
    onAnnotationSelect,
    onCalendarEventSelect,
    onCalendarDetailClose,
    onDrawingSelectionChange,
    onDrawingToolComplete,
    onDrawingChange,
    onDrawingRemoved,
    onLoadedDataChange,
    onVisibleRangeChange,
    onLoadOlderCandles,
    renderAnnotationDetail,
    selectedAnnotationGroupId,
    annotationDetailSuspended,
    symbol = "MARKET",
    pricePrecision,
    timeframe,
  },
  ref
) {
  const {
    dictionary,
    formatDateTime,
    formatMessage,
    formatNumber,
    intlLocale,
  } = useLocalization()
  const isMobile = useIsMobile()
  const chartRegionId = useId()
  const drawingContextKey = `${workspaceId ?? "none"}:${assetId}:${timeframe}`
  const containerRef = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<Chart | null>(null)
  const dispatchIndicatorAction = useEffectEvent((event: unknown) => {
    const payload = event as
      { feature?: { id?: unknown }; indicator?: { id?: unknown } } | undefined
    const action = payload?.feature?.id
    const id = payload?.indicator?.id
    if (
      typeof id === "string" &&
      (action === "hide" || action === "edit" || action === "remove")
    )
      onIndicatorAction?.(id, action)
  })
  const keyboardInspectionIndexRef = useRef<number | null>(null)
  const keyboardInspectingRef = useRef(false)
  const touchInspectionActiveRef = useRef(false)
  const touchSelectionPointRef = useRef<{ x: number; y: number } | null>(null)
  const touchMouseGuardUntilRef = useRef(0)
  const touchGestureRef = useRef<{
    start: { x: number; y: number }
    last: { x: number; y: number }
    inspectingAtStart: boolean
    exitsInspection: boolean
    sawCrosshair: boolean
  } | null>(null)
  const mousePanRef = useRef<{
    start: { x: number; y: number }
    moved: boolean
  } | null>(null)
  const chartContextReadyRef = useRef(false)
  const panResetRequestRef = useRef<number | null>(null)
  const readoutContextKey = `${assetId}:${timeframe}:${dataVersion}`
  const readoutContextKeyRef = useRef(readoutContextKey)
  const [chartReadoutState, setChartReadoutState] = useState<{
    contextKey: string
    readout: FormattedMarketChartCandleReadout | null
  }>({
    contextKey: "",
    readout: null,
  })
  const currentReadout =
    chartReadoutState.contextKey === readoutContextKey
      ? chartReadoutState.readout
      : null
  const chartReadout = currentReadout?.text ?? ""
  useEffect(() => {
    readoutContextKeyRef.current = readoutContextKey
  }, [readoutContextKey])
  const setChartReadout = useCallback(
    (readout: FormattedMarketChartCandleReadout | null) => {
      setChartReadoutState({
        contextKey: readoutContextKeyRef.current,
        readout,
      })
    },
    []
  )
  const readoutFormatterRef = useRef<
    (candle: KLineData) => FormattedMarketChartCandleReadout
  >(() => {
    throw new Error("Market chart readout formatter is not ready")
  })
  const formatCandleReadout = useCallback(
    (candle: KLineData): FormattedMarketChartCandleReadout => {
      const timeOptions = getMarketChartCandleTimeFormatOptions(timeframe)
      const time = formatDateTime(
        candle.timestamp,
        timeOptions,
        dictionary.marketCharts.format.notAvailable
      )
      const volume =
        typeof candle.volume === "number" && Number.isFinite(candle.volume)
          ? formatMarketChartVolume(candle.volume, formatNumber)
          : dictionary.marketCharts.format.notAvailable
      const open = formatMarketChartPrice(
        candle.open,
        pricePrecision,
        formatNumber
      )
      const high = formatMarketChartPrice(
        candle.high,
        pricePrecision,
        formatNumber
      )
      const low = formatMarketChartPrice(
        candle.low,
        pricePrecision,
        formatNumber
      )
      const close = formatMarketChartPrice(
        candle.close,
        pricePrecision,
        formatNumber
      )

      return {
        close,
        high,
        low,
        open,
        text: formatMessage(dictionary.marketCharts.inspection.candleReadout, {
          time,
          open,
          high,
          low,
          close,
          volume,
        }),
        time,
        volume,
      }
    },
    [
      dictionary.marketCharts.format.notAvailable,
      dictionary.marketCharts.inspection.candleReadout,
      formatDateTime,
      formatMessage,
      formatNumber,
      pricePrecision,
      timeframe,
    ]
  )
  const setFormattedCandleReadout = useCallback(
    (candle: KLineData | null) => {
      setChartReadout(candle ? readoutFormatterRef.current(candle) : null)
    },
    [setChartReadout]
  )
  useEffect(() => {
    readoutFormatterRef.current = formatCandleReadout
  }, [formatCandleReadout])
  const chartLegendFormatters = useMemo(
    () => ({
      formatDateTime,
      formatNumber,
      notAvailable: dictionary.marketCharts.format.notAvailable,
      pricePrecision: pricePrecision ?? 4,
      timeframe,
      getReadoutCandle: (crosshairCandle: KLineData | null) => {
        if (keyboardInspectionIndexRef.current !== null) return crosshairCandle

        const candles = chartRef.current?.getDataList()
        return candles?.[candles.length - 1] ?? crosshairCandle
      },
    }),
    [
      dictionary.marketCharts.format.notAvailable,
      formatDateTime,
      formatNumber,
      pricePrecision,
      timeframe,
    ]
  )
  const [chartLoadId, setChartLoadId] = useState(0)
  const chartLoadIdRef = useRef(0)
  const activeDrawingDraftIdRef = useRef<string | null>(null)
  const activeDrawingToolRef = useRef<MarketChartDrawingTool | null>(null)
  const pendingHandDrawnOverlayIdsRef = useRef(new Set<string>())
  const mostRecentHandDrawnDrawingIdRef = useRef<string | null>(null)
  const annotationLayerEnabledRef = useRef(annotationLayerEnabled)
  const annotationsRef = useRef(annotations)
  const calendarEventsRef = useRef(calendarEvents)
  const warmAnnotationGroupsRef = useRef(warmAnnotationGroups)
  const activeOutcomeHoverRangeRef =
    useRef<MarketChartOutcomeHoverRange | null>(activeOutcomeHoverRange)
  const candlesRef = useRef(candles)
  const drawingGroupIdRef = useRef(
    createMarketChartDrawingGroupId({ assetId, timeframe, workspaceId })
  )
  const drawingLockedRef = useRef(false)
  const drawingMagnetRef = useRef(false)
  const drawingVisibleRef = useRef(true)
  const loadedAnnotationsRef = useRef<MarketChartAnnotationResponse[]>([])
  const loadedCalendarEventsRef = useRef<
    MarketChartEconomicCalendarEventResponse[]
  >([])
  const loadedCandlesRef = useRef<MarketChartCandleItemResponse[]>([])
  const liveCandleRef = useRef<MarketChartCandleItemResponse | null>(liveCandle)
  const liveCandleSubscriberRef = useRef<
    DataLoaderSubscribeBarParams["callback"] | null
  >(null)
  const liveCandleSubscriberLoadIdRef = useRef<number | null>(null)
  const historyExhaustedRef = useRef(false)
  const retryHistoryRef = useRef<(() => Promise<void>) | "loading" | null>(null)
  const onDrawingSelectionChangeRef = useRef(onDrawingSelectionChange)
  const onDrawingToolCompleteRef = useRef(onDrawingToolComplete)
  const onDrawingChangeRef = useRef(onDrawingChange)
  const onDrawingRemovedRef = useRef(onDrawingRemoved)
  const onLoadedDataChangeRef = useRef(onLoadedDataChange)
  const onVisibleRangeChangeRef = useRef(onVisibleRangeChange)
  const onLoadOlderCandlesRef = useRef(onLoadOlderCandles)
  const suppressDrawingPersistenceRef = useRef(false)
  const savedDrawingsRef = useRef(savedDrawings)
  const syncSavedDrawingsRef = useRef<
    (drawings: MarketChartDrawingResponse[]) => boolean
  >(() => false)
  const scheduleMarkerPositionUpdateRef = useRef<() => void>(() => {})
  const selectedDrawingIdRef = useRef<string | null>(null)
  const activeSavedDrawingMoveOverlayIdRef = useRef<string | null>(null)
  const [historyFeedback, setHistoryFeedback] = useState<LazyHistoryFeedback>({
    error: null,
    loadId: 0,
    state: "idle",
  })
  const [alertChart, setAlertChart] = useState<Chart | null>(null)
  const [candlePane, setCandlePane] = useState<HTMLElement | null>(null)
  const markerPositionsRef = useRef<MarketChartAnnotationMarkerPosition[]>([])
  const markerDetailPositionRef =
    useRef<MarketChartAnnotationMarkerPosition | null>(null)
  const markerOverlayIdRef = useRef<string | null>(null)
  const markerAnchorRef = useRef<HTMLSpanElement>(null)
  const annotationCallbacksRef = useRef({
    onAnnotationSelect,
    onAnnotationClose,
  })
  const calendarCallbacksRef = useRef({
    onCalendarEventSelect,
    onCalendarDetailClose,
  })
  const [hasVisibleMarkers, setHasVisibleMarkers] = useState(false)
  const [markerDetailPosition, setMarkerDetailPosition] =
    useState<MarketChartAnnotationMarkerPosition | null>(null)
  const [keyboardMarkerId, setKeyboardMarkerId] = useState<string | null>(null)
  const [keyboardMarkersFocused, setKeyboardMarkersFocused] = useState(false)
  const [hoveredCalendarMarkerId, setHoveredCalendarMarkerId] = useState<
    string | null
  >(null)
  const [canvasCalendarSelection, setCanvasCalendarSelection] = useState<
    string | null
  >(null)
  const activeCalendarEventKey = onCalendarEventSelect
    ? selectedCalendarEventKey
    : canvasCalendarSelection
  const selectedCalendarMarkerId = activeCalendarEventKey
    ? (calendarEventGroups.find(({ events }) =>
        events.some(
          (event) =>
            getMarketChartCalendarEventKey(event) === activeCalendarEventKey
        )
      )?.id ?? null)
    : null
  const selectedMarkerId = selectedCalendarMarkerId ?? selectedAnnotationGroupId
  const detailMarkerId = calendarPopoverEnabled
    ? selectedMarkerId
    : selectedAnnotationGroupId
  const markerData = useMemo(() => {
    const markers: MarketChartMarker[] = annotationGroups.map((group) => ({
      kind: "annotation",
      group,
      countLabel:
        group.annotations.length > 1
          ? formatNumber(group.annotations.length)
          : null,
    }))
    if (calendarLayerEnabled) {
      for (const group of calendarEventGroups) {
        markers.push({
          kind: "calendar",
          group,
          countLabel:
            group.events.length > 1 ? formatNumber(group.events.length) : null,
        })
      }
    }
    return markers.sort((a, b) => a.group.time - b.group.time)
  }, [
    annotationGroups,
    calendarEventGroups,
    calendarLayerEnabled,
    formatNumber,
  ])
  const [warmBandPositions, setWarmBandPositions] = useState<
    WarmBandPosition[]
  >([])
  const [outcomeHoverBand, setOutcomeHoverBand] =
    useState<OutcomeHoverBand | null>(null)
  const { resolvedTheme } = useTheme()
  const chartThemeMode = resolveChartThemeMode(resolvedTheme)
  const chartThemePalette = getMarketChartThemePalette(chartThemeMode)
  const neutralizeLastPrice = Boolean(liveQuote && !liveQuoteIsLive)
  const historyState =
    historyFeedback.loadId === chartLoadId ? historyFeedback.state : "idle"
  const [historyRetryAvailable, setHistoryRetryAvailable] = useState(false)
  const historyError =
    historyFeedback.loadId === chartLoadId ? historyFeedback.error : null

  const selectMarker = useCallback((marker: MarketChartMarker) => {
    const { onAnnotationSelect, onAnnotationClose } =
      annotationCallbacksRef.current
    if (marker.kind === "calendar") {
      onAnnotationClose?.()
      const selectedEvent = marker.group.events[0]
      if (selectedEvent) {
        if (calendarCallbacksRef.current.onCalendarEventSelect) {
          calendarCallbacksRef.current.onCalendarEventSelect(
            selectedEvent,
            marker.group.events
          )
        } else {
          setCanvasCalendarSelection(
            getMarketChartCalendarEventKey(selectedEvent)
          )
        }
      }
    } else {
      onAnnotationSelect?.(marker.group.id)
    }
  }, [])

  const setLatestChartReadout = useCallback(
    (chart: Chart | null = chartRef.current) => {
      if (!chartContextReadyRef.current || !chart) {
        setChartReadout(null)
        return
      }

      const candles = chart.getDataList()
      const latest = candles[candles.length - 1]
      setFormattedCandleReadout(latest ?? null)
    },
    [setFormattedCandleReadout, setChartReadout]
  )

  function resetChartInspection() {
    const chart = chartRef.current
    keyboardInspectionIndexRef.current = null
    keyboardInspectingRef.current = false
    touchInspectionActiveRef.current = false
    touchSelectionPointRef.current = null
    touchMouseGuardUntilRef.current = 0
    touchGestureRef.current = null
    clearMarketChartCrosshair(chart)
    setLatestChartReadout(chart)
  }

  function inspectChartCandle(dataIndex: number) {
    const chart = chartRef.current
    const candles = chart?.getDataList()
    const candle = candles?.[dataIndex]

    if (!chart || !candle) return

    keyboardInspectionIndexRef.current = dataIndex
    keyboardInspectingRef.current = true
    setFormattedCandleReadout(candle)
    chart.scrollToDataIndex(dataIndex, 0)

    window.requestAnimationFrame(() => {
      if (chartRef.current !== chart) return

      const main = chart.getDom(CANDLE_PANE_ID, "main")
      const currentCandle = chart.getDataList()[dataIndex]

      if (!main || !currentCandle) return

      const point = chart.convertToPixel(
        {
          dataIndex,
          timestamp: currentCandle.timestamp,
          value: currentCandle.close,
        },
        { paneId: CANDLE_PANE_ID }
      )

      if (
        Array.isArray(point) ||
        typeof point.x !== "number" ||
        typeof point.y !== "number"
      ) {
        return
      }

      chart.executeAction("onCrosshairChange", {
        paneId: CANDLE_PANE_ID,
        x: point.x,
        y: point.y,
      })
    })
  }

  useEffect(() => {
    annotationLayerEnabledRef.current = annotationLayerEnabled
    annotationsRef.current = annotations
    loadedAnnotationsRef.current = annotationLayerEnabled ? annotations : []
  }, [annotations, annotationLayerEnabled])

  useEffect(() => {
    calendarEventsRef.current = calendarEvents
    loadedCalendarEventsRef.current = calendarEvents
  }, [calendarEvents])

  useEffect(() => {
    candlesRef.current = candles
  }, [candles])

  useEffect(() => {
    chartContextReadyRef.current = false
    keyboardInspectionIndexRef.current = null
    keyboardInspectingRef.current = false
    touchInspectionActiveRef.current = false
    touchSelectionPointRef.current = null
    touchMouseGuardUntilRef.current = 0
    touchGestureRef.current = null
    loadedCandlesRef.current = normalizeCandleItems(candlesRef.current)

    const chart = chartRef.current
    if (chart && dataVersion > 0) {
      chart.resetData()
    }
  }, [dataVersion])

  useEffect(() => {
    annotationCallbacksRef.current = { onAnnotationSelect, onAnnotationClose }
  }, [onAnnotationSelect, onAnnotationClose])

  useEffect(() => {
    calendarCallbacksRef.current = {
      onCalendarEventSelect,
      onCalendarDetailClose,
    }
  }, [onCalendarDetailClose, onCalendarEventSelect])

  useEffect(() => {
    warmAnnotationGroupsRef.current = warmAnnotationGroups
    scheduleMarkerPositionUpdateRef.current()
  }, [warmAnnotationGroups])

  useEffect(() => {
    activeOutcomeHoverRangeRef.current = activeOutcomeHoverRange
    scheduleMarkerPositionUpdateRef.current()
  }, [activeOutcomeHoverRange])

  useEffect(() => {
    liveCandleRef.current = liveCandle

    if (
      liveCandle &&
      liveCandleSubscriberLoadIdRef.current === chartLoadIdRef.current &&
      liveCandleSubscriberRef.current
    ) {
      const [liveData] = createKLineData([liveCandle])

      if (liveData) {
        liveCandleSubscriberRef.current(liveData)
        window.requestAnimationFrame(() => {
          const chart = chartRef.current
          const candles = chart?.getDataList() ?? []
          const latestIndex = candles.length - 1
          const inspectedIndex = keyboardInspectionIndexRef.current

          if (
            latestIndex >= 0 &&
            (inspectedIndex === null || inspectedIndex === latestIndex)
          ) {
            setChartReadout(
              readoutFormatterRef.current(candles[latestIndex] as KLineData)
            )
          }
        })
      }
    }

    scheduleMarkerPositionUpdateRef.current()
  }, [liveCandle, setChartReadout])

  useEffect(() => {
    onLoadedDataChangeRef.current = onLoadedDataChange
  }, [onLoadedDataChange])

  useEffect(() => {
    onVisibleRangeChangeRef.current = onVisibleRangeChange
  }, [onVisibleRangeChange])

  useEffect(() => {
    onDrawingSelectionChangeRef.current = onDrawingSelectionChange
  }, [onDrawingSelectionChange])

  useEffect(() => {
    onDrawingToolCompleteRef.current = onDrawingToolComplete
  }, [onDrawingToolComplete])

  useEffect(() => {
    onDrawingChangeRef.current = onDrawingChange
  }, [onDrawingChange])

  useEffect(() => {
    onDrawingRemovedRef.current = onDrawingRemoved
  }, [onDrawingRemoved])

  useEffect(() => {
    savedDrawingsRef.current = savedDrawings
  }, [savedDrawings])

  useEffect(() => {
    onLoadOlderCandlesRef.current = onLoadOlderCandles
  }, [onLoadOlderCandles])

  function getOverlayById(
    id: string
  ): Overlay<MarketChartDrawingMetadata> | null {
    const chart = chartRef.current

    if (!chart) {
      return null
    }

    return (
      (chart.getOverlays({ id })[0] as
        Overlay<MarketChartDrawingMetadata> | undefined) ?? null
    )
  }

  function createDrawingChange(
    overlay: Overlay<MarketChartDrawingMetadata>
  ): MarketChartDrawingChange | null {
    const data = serializeMarketChartDrawingData({
      extendData: overlay.extendData,
      name: overlay.name,
      points: overlay.points,
    })

    return data
      ? {
          contextKey: drawingContextKey,
          overlayId: overlay.id,
          data,
          metadata: getMarketChartDrawingPersistenceMetadata(
            overlay.extendData
          ),
        }
      : null
  }

  function emitDrawingChange(overlay: Overlay<MarketChartDrawingMetadata>) {
    const change = createDrawingChange(overlay)
    if (change) onDrawingChangeRef.current?.(change)
  }

  function emitDrawingRemoved(overlay: Overlay<MarketChartDrawingMetadata>) {
    const change = createDrawingChange(overlay)
    if (change) onDrawingRemovedRef.current?.(change)
  }

  function createDrawingOverlayConfig({
    drawing,
    isDraft = false,
    tool,
    style,
    points,
  }: {
    drawing?: MarketChartDrawingResponse
    isDraft?: boolean
    tool: MarketChartDrawingTool
    style: MarketChartDrawingStyle
    points?: OverlayCreate["points"]
  }): OverlayCreate {
    let markerPointsBeforeMove: OverlayCreate["points"]

    return createMarketChartDrawingOverlay({
      groupId: drawingGroupIdRef.current,
      drawingId: drawing?.id,
      version: drawing?.version,
      isLocked: isDraft ? false : drawingLockedRef.current,
      isMagnetEnabled: drawingMagnetRef.current,
      isVisible: drawingVisibleRef.current,
      onClick(event) {
        // A label click clears our selection outside KLineChart's canvas.
        // Clicking the same overlay again may not emit another onSelected.
        if (!selectedDrawingIdRef.current)
          emitDrawingSelection(event.overlay.id)
      },
      onDeselected(event) {
        if (selectedDrawingIdRef.current === event.overlay.id) {
          clearDrawingSelection()
        }
      },
      onDrawEnd(event) {
        const change = createDrawingChange(
          event.overlay as Overlay<MarketChartDrawingMetadata>
        )
        if (tool === "arrow-marker" && !change) {
          cancelActiveDrawingDraft()
          onDrawingToolCompleteRef.current?.()
          return
        }

        pendingHandDrawnOverlayIdsRef.current.add(event.overlay.id)
        activeDrawingDraftIdRef.current = null
        activeDrawingToolRef.current = null
        if (drawingLockedRef.current) {
          event.chart.overrideOverlay({
            id: event.overlay.id,
            lock: true,
          })
        }
        emitDrawingSelection(event.overlay.id)
        if (change) onDrawingChangeRef.current?.(change)
        onDrawingToolCompleteRef.current?.()
      },
      onPressedMoveStart(event) {
        if (tool === "arrow-marker") {
          markerPointsBeforeMove = event.overlay.points.map((point) => ({
            ...point,
          }))
        }
        if (
          getMarketChartDrawingPersistenceMetadata(event.overlay.extendData)
        ) {
          activeSavedDrawingMoveOverlayIdRef.current = event.overlay.id
        }
      },
      onPressedMoveEnd(event) {
        if (activeSavedDrawingMoveOverlayIdRef.current === event.overlay.id) {
          activeSavedDrawingMoveOverlayIdRef.current = null
        }
        if (activeDrawingDraftIdRef.current !== event.overlay.id) {
          const change = createDrawingChange(
            event.overlay as Overlay<MarketChartDrawingMetadata>
          )
          if (change) {
            onDrawingChangeRef.current?.(change)
          } else if (markerPointsBeforeMove) {
            event.chart.overrideOverlay({
              id: event.overlay.id,
              points: markerPointsBeforeMove,
            })
          }
        }
        markerPointsBeforeMove = undefined
      },
      onRemoved(event) {
        const wasDraft = activeDrawingDraftIdRef.current === event.overlay.id
        pendingHandDrawnOverlayIdsRef.current.delete(event.overlay.id)
        if (wasDraft) {
          activeDrawingDraftIdRef.current = null
          activeDrawingToolRef.current = null
        }
        if (activeSavedDrawingMoveOverlayIdRef.current === event.overlay.id) {
          activeSavedDrawingMoveOverlayIdRef.current = null
        }

        if (selectedDrawingIdRef.current === event.overlay.id) {
          clearDrawingSelection()
        }

        const removedMetadata = getMarketChartDrawingPersistenceMetadata(
          event.overlay.extendData
        )
        if (
          !suppressDrawingPersistenceRef.current &&
          removedMetadata?.drawingId === mostRecentHandDrawnDrawingIdRef.current
        ) {
          mostRecentHandDrawnDrawingIdRef.current = null
        }

        if (!wasDraft && !suppressDrawingPersistenceRef.current) {
          emitDrawingRemoved(
            event.overlay as Overlay<MarketChartDrawingMetadata>
          )
        }
      },
      onSelected(event) {
        emitDrawingSelection(event.overlay.id)
      },
      paneId: CANDLE_PANE_ID,
      style,
      points,
      styles: createDrawingOverlayStyles(chartThemePalette, style),
      tool,
    })
  }

  function emitDrawingSelection(id: string | null) {
    const chart = chartRef.current
    const container = containerRef.current

    if (!id || !chart || !container) {
      selectedDrawingIdRef.current = null
      onDrawingSelectionChangeRef.current?.(null)
      return
    }

    const overlay = getOverlayById(id)

    if (!overlay) {
      selectedDrawingIdRef.current = null
      onDrawingSelectionChangeRef.current?.(null)
      return
    }

    selectedDrawingIdRef.current = overlay.id
    onDrawingSelectionChangeRef.current?.(
      createDrawingSelection({ chart, container, overlay })
    )
  }

  function clearDrawingSelection() {
    emitDrawingSelection(null)
  }

  function cancelActiveDrawingDraft() {
    const chart = chartRef.current
    const draftId = activeDrawingDraftIdRef.current

    if (chart && draftId) {
      chart.removeOverlay({ id: draftId })
    }

    activeDrawingDraftIdRef.current = null
    activeDrawingToolRef.current = null
  }

  function setActiveDrawingTool(tool: MarketChartDrawingTool | null) {
    const chart = chartRef.current

    if (!chart) {
      return false
    }

    cancelActiveDrawingDraft()

    if (!tool) {
      return true
    }

    const overlayId = chart.createOverlay(
      createDrawingOverlayConfig({
        isDraft: true,
        style: DEFAULT_MARKET_CHART_DRAWING_STYLE,
        tool,
      })
    )

    if (!overlayId || Array.isArray(overlayId)) {
      return false
    }

    activeDrawingDraftIdRef.current = overlayId
    activeDrawingToolRef.current = tool
    return true
  }

  function setDrawingGroupLock(locked: boolean) {
    const chart = chartRef.current

    drawingLockedRef.current = locked

    if (!chart) {
      return false
    }

    const overlays = chart.getOverlays({ groupId: drawingGroupIdRef.current })

    if (overlays.length > 0) {
      chart.overrideOverlay({
        groupId: drawingGroupIdRef.current,
        lock: locked,
      })
    }

    return true
  }

  function setDrawingGroupVisibility(visible: boolean) {
    const chart = chartRef.current

    drawingVisibleRef.current = visible

    if (!chart) {
      return false
    }

    const overlays = chart.getOverlays({ groupId: drawingGroupIdRef.current })

    if (overlays.length > 0) {
      chart.overrideOverlay({
        groupId: drawingGroupIdRef.current,
        visible,
      })
    }

    return true
  }

  function setDrawingGroupMagnet(enabled: boolean) {
    const chart = chartRef.current

    drawingMagnetRef.current = enabled

    if (!chart) {
      return false
    }

    const overlays = chart.getOverlays({ groupId: drawingGroupIdRef.current })

    if (overlays.length > 0) {
      chart.overrideOverlay({
        groupId: drawingGroupIdRef.current,
        mode: createMarketChartDrawingMode(enabled),
      })
    }

    return true
  }

  function deleteSelectedDrawing() {
    const chart = chartRef.current
    const selectedDrawingId = selectedDrawingIdRef.current

    if (!chart || !selectedDrawingId) {
      return false
    }

    const removed = chart.removeOverlay({ id: selectedDrawingId })

    if (removed) {
      clearDrawingSelection()
    }

    return removed
  }

  function updateSelectedDrawingStyle(patch: Partial<MarketChartDrawingStyle>) {
    const chart = chartRef.current
    const selectedDrawingId = selectedDrawingIdRef.current

    if (!chart || !selectedDrawingId) {
      return false
    }

    const overlay = getOverlayById(selectedDrawingId)
    const tool = overlay ? getDrawingToolForOverlay(overlay) : null

    if (!overlay || !tool) {
      return false
    }

    const style = mergeMarketChartDrawingStyle(overlay.extendData?.style, patch)
    const updated = chart.overrideOverlay({
      extendData: mergeMarketChartDrawingMetadata(overlay.extendData, {
        style,
        tool,
      }),
      id: overlay.id,
      styles: createDrawingOverlayStyles(chartThemePalette, style),
    })

    if (updated) {
      emitDrawingSelection(overlay.id)
      emitDrawingChange(getOverlayById(overlay.id) ?? overlay)
    }

    return updated
  }

  function clearDrawings() {
    const chart = chartRef.current

    if (!chart) {
      return false
    }

    cancelActiveDrawingDraft()
    clearDrawingSelection()
    pendingHandDrawnOverlayIdsRef.current.clear()
    mostRecentHandDrawnDrawingIdRef.current = null
    suppressDrawingPersistenceRef.current = true
    chart.removeOverlay({ groupId: drawingGroupIdRef.current })
    suppressDrawingPersistenceRef.current = false
    return true
  }

  function setDrawingPersistenceMetadata(
    overlayId: string,
    metadata: MarketChartDrawingPersistenceMetadata
  ) {
    const chart = chartRef.current
    const overlay = getOverlayById(overlayId)
    const tool = overlay ? getDrawingToolForOverlay(overlay) : null

    if (!chart || !overlay || !tool) return false

    const updated = chart.overrideOverlay({
      id: overlayId,
      extendData: mergeMarketChartDrawingMetadata(overlay.extendData, {
        drawingId: metadata.drawingId,
        style: getMarketChartDrawingMetadataStyle(overlay.extendData),
        tool,
        version: metadata.version,
      }),
    })
    if (updated && pendingHandDrawnOverlayIdsRef.current.delete(overlayId)) {
      mostRecentHandDrawnDrawingIdRef.current = metadata.drawingId
    }
    return updated
  }

  function replaceDrawing(
    overlayId: string,
    drawing: MarketChartDrawingResponse | null
  ) {
    const chart = chartRef.current

    if (!chart) return false

    if (!drawing) {
      suppressDrawingPersistenceRef.current = true
      chart.removeOverlay({ id: overlayId })
      suppressDrawingPersistenceRef.current = false
      return true
    }

    const overlay = getOverlayById(overlayId)
    if (!overlay) return false

    const restored = restoreMarketChartDrawingOverlayData(drawing)
    const updated = chart.overrideOverlay({
      id: overlayId,
      name: restored.name,
      points: restored.points,
      extendData: restored.extendData,
      styles: createDrawingOverlayStyles(chartThemePalette, restored.style),
      lock: drawingLockedRef.current,
      mode: createMarketChartDrawingMode(drawingMagnetRef.current),
      visible: drawingVisibleRef.current,
    })

    if (updated && selectedDrawingIdRef.current === overlayId) {
      emitDrawingSelection(overlayId)
    }
    return updated
  }

  function syncSavedDrawings(drawings: MarketChartDrawingResponse[]) {
    const chart = chartRef.current
    if (!chart) return false

    const drawingsById = new Map(
      drawings.map((drawing) => [drawing.id, drawing])
    )
    const overlaysById = new Map<string, Overlay<MarketChartDrawingMetadata>>()
    suppressDrawingPersistenceRef.current = true
    try {
      const overlays = chart.getOverlays({
        groupId: drawingGroupIdRef.current,
      }) as Overlay<MarketChartDrawingMetadata>[]
      const activeMoveOverlayId = activeSavedDrawingMoveOverlayIdRef.current

      overlays.forEach((overlay) => {
        const metadata = getMarketChartDrawingPersistenceMetadata(
          overlay.extendData
        )
        if (!metadata) return

        if (
          overlaysById.has(metadata.drawingId) ||
          (!drawingsById.has(metadata.drawingId) &&
            overlay.id !== activeMoveOverlayId)
        ) {
          chart.removeOverlay({ id: overlay.id })
          return
        }

        overlaysById.set(metadata.drawingId, overlay)
      })

      drawings.forEach((drawing) => {
        const overlay = overlaysById.get(drawing.id)

        if (overlay) {
          if (overlay.id === activeMoveOverlayId) return

          const currentData = serializeMarketChartDrawingData({
            extendData: overlay.extendData,
            name: overlay.name,
            points: overlay.points,
          })
          const metadata = getMarketChartDrawingPersistenceMetadata(
            overlay.extendData
          )

          if (
            metadata?.version !== drawing.version ||
            JSON.stringify(currentData) !== JSON.stringify(drawing.data)
          ) {
            replaceDrawing(overlay.id, drawing)
          }
          return
        }

        const restored = restoreMarketChartDrawingOverlayData(drawing)
        chart.createOverlay(
          createDrawingOverlayConfig({
            drawing,
            tool: drawing.data.tool,
            style: restored.style,
            points: restored.points,
          })
        )
      })
    } finally {
      suppressDrawingPersistenceRef.current = false
    }

    return true
  }

  function getVisibleTimeRange() {
    const chart = chartRef.current
    if (!chart) return null

    const data = chart.getDataList()
    if (data.length === 0) return null

    const range = chart.getVisibleRange()
    if (range.realTo <= range.realFrom) return null
    const firstIndex = Math.min(
      data.length - 1,
      Math.max(0, Math.floor(range.realFrom))
    )
    const lastIndex = Math.min(
      data.length - 1,
      Math.max(0, Math.ceil(range.realTo) - 1)
    )
    if (lastIndex < firstIndex) return null

    const firstTimestamp = data[firstIndex]?.timestamp
    const lastTimestamp = data[lastIndex]?.timestamp
    if (!Number.isFinite(firstTimestamp) || !Number.isFinite(lastTimestamp)) {
      return null
    }
    // Include the rightmost visible candle through its closing boundary.
    const visibleTo = getMarketChartCandleEndBoundary(timeframe, lastTimestamp)
    if (!visibleTo) return null

    return {
      visibleFrom: new Date(firstTimestamp).toISOString(),
      visibleTo,
    }
  }

  function getDrawingContextSnapshot(
    savedDrawings: readonly MarketChartDrawingResponse[]
  ): MarketConversationDrawingSnapshot | null {
    const chart = chartRef.current
    if (!chart) return null

    const paneId = CANDLE_PANE_ID
    const size = chart.getSize(paneId, "main")
    if (
      !size ||
      !Number.isFinite(size.width) ||
      !Number.isFinite(size.height) ||
      size.width <= 0 ||
      size.height <= 0
    ) {
      return null
    }

    const expectedByDrawingId = new Map(
      savedDrawings.map((drawing) => [drawing.id, drawing.version])
    )
    if (expectedByDrawingId.size !== savedDrawings.length) return null

    const overlaysByDrawingId = new Map<
      string,
      Overlay<MarketChartDrawingMetadata>
    >()
    const overlaysByOverlayId = new Map<
      string,
      Overlay<MarketChartDrawingMetadata>
    >()
    const overlays = chart.getOverlays({
      groupId: drawingGroupIdRef.current,
    }) as Overlay<MarketChartDrawingMetadata>[]

    for (const overlay of overlays) {
      const metadata = getMarketChartDrawingPersistenceMetadata(
        overlay.extendData
      )
      if (!metadata) continue

      if (
        expectedByDrawingId.get(metadata.drawingId) !== metadata.version ||
        overlaysByDrawingId.has(metadata.drawingId)
      ) {
        return null
      }
      overlaysByDrawingId.set(metadata.drawingId, overlay)
      overlaysByOverlayId.set(overlay.id, overlay)
    }

    if (overlaysByDrawingId.size !== expectedByDrawingId.size) return null
    for (const drawingId of expectedByDrawingId.keys()) {
      if (!overlaysByDrawingId.has(drawingId)) return null
    }

    let visibleDrawingReferences: MarketConversationDrawingReference[] | null =
      null
    if (!drawingVisibleRef.current) {
      visibleDrawingReferences = []
    } else {
      const bounds = {
        left: 0,
        top: 0,
        right: size.width,
        bottom: size.height,
      }
      const visibleReferences: MarketConversationDrawingReference[] = []
      let visibilityKnown = true

      for (const [drawingId, overlay] of overlaysByDrawingId) {
        if (!overlay.visible) continue

        const visible = isDrawingVisibleInViewport({
          bounds,
          chart,
          overlay,
          size,
        })
        if (visible === null) {
          visibilityKnown = false
          break
        }
        if (visible) {
          const metadata = getMarketChartDrawingPersistenceMetadata(
            overlay.extendData
          )
          if (!metadata) return null
          visibleReferences.push({
            drawingId,
            version: metadata.version,
          })
        }
      }

      if (visibilityKnown && visibleReferences.length <= 200) {
        visibleDrawingReferences = visibleReferences
      }
    }

    const selectedOverlayId = selectedDrawingIdRef.current
    const selectedOverlay = selectedOverlayId
      ? overlaysByOverlayId.get(selectedOverlayId)
      : undefined
    const selectedMetadata = selectedOverlay
      ? getMarketChartDrawingPersistenceMetadata(selectedOverlay.extendData)
      : null
    const mostRecentHandDrawnId = mostRecentHandDrawnDrawingIdRef.current
    const mostRecentHandDrawnOverlay = mostRecentHandDrawnId
      ? overlaysByDrawingId.get(mostRecentHandDrawnId)
      : undefined
    const mostRecentHandDrawnMetadata = mostRecentHandDrawnOverlay
      ? getMarketChartDrawingPersistenceMetadata(
          mostRecentHandDrawnOverlay.extendData
        )
      : null

    return {
      ...(visibleDrawingReferences !== null
        ? { visibleDrawingReferences }
        : {}),
      ...(selectedMetadata
        ? {
            selectedDrawingReference: {
              drawingId: selectedMetadata.drawingId,
              version: selectedMetadata.version,
            },
          }
        : {}),
      ...(mostRecentHandDrawnMetadata
        ? {
            mostRecentHandDrawnReference: {
              drawingId: mostRecentHandDrawnMetadata.drawingId,
              version: mostRecentHandDrawnMetadata.version,
            },
          }
        : {}),
    }
  }

  useEffect(() => {
    syncSavedDrawingsRef.current = syncSavedDrawings
  })

  useImperativeHandle(ref, () => ({
    clearDrawings,
    captureScreenshot() {
      return chartRef.current?.getConvertPictureUrl(true, "png") ?? null
    },
    deleteSelectedDrawing,
    getDrawingContextSnapshot,
    getVisibleTimeRange,
    replaceDrawing,
    syncSavedDrawings,
    resize() {
      if (chartRef.current) resizeChart(chartRef.current)
    },
    setDrawingMagnet: setDrawingGroupMagnet,
    setDrawingsLocked: setDrawingGroupLock,
    setDrawingsVisible: setDrawingGroupVisibility,
    setDrawingTool: setActiveDrawingTool,
    setDrawingPersistenceMetadata,
    getIndicatorEditorData(id) {
      const chart = chartRef.current
      const indicator = chart?.getIndicators({ id })[0]
      return chart && indicator
        ? { indicator, theme: chart.getStyles().indicator }
        : null
    },
    setIndicators(indicators) {
      const chart = chartRef.current

      if (!chart) {
        return false
      }

      return syncChartIndicators(chart, indicators)
    },
    updateSelectedDrawingStyle,
  }))

  // ── Mount effect: init chart once, plus stable subscriptions ──
  useEffect(() => {
    const container = containerRef.current

    if (!container) {
      return
    }

    registerMarketChartDrawingOverlays()
    registerMarketChartAnnotationOverlay()
    registerMarketChartAtr()
    registerMarketChartIchimoku()

    const chart = init(container, {
      layout: {
        yAxis: {
          gap: { bottom: 0.22, top: 0.08 },
        },
      },
      locale: resolveKLineChartLocale(intlLocale),
      styles: createChartStyles(chartThemePalette, chartLegendFormatters),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      zoomAnchor: "cursor",
    })

    if (!chart) {
      return
    }

    chartRef.current = chart
    const mainCandlePane = chart.getDom(CANDLE_PANE_ID, "main")
    mainCandlePane?.classList.add("dark:bg-background")
    setCandlePane(mainCandlePane)
    setAlertChart(chart)
    chart.setOffsetRightDistance(DEFAULT_MARKET_CHART_RIGHT_OFFSET)
    chart.setLeftMinVisibleBarCount(8)
    chart.setRightMinVisibleBarCount(8)

    const chartRoot = chart.getDom()
    const handleCrosshairChange = (value?: unknown) => {
      if (
        !chartContextReadyRef.current ||
        !value ||
        typeof value !== "object"
      ) {
        return
      }

      const crosshair = value as { dataIndex?: unknown; x?: unknown }
      const candles = chart.getDataList()
      const converted =
        typeof crosshair.x === "number"
          ? chart.convertFromPixel([{ x: crosshair.x }], {
              paneId: CANDLE_PANE_ID,
            })
          : null
      const point = Array.isArray(converted) ? converted[0] : converted
      const rawIndex =
        typeof crosshair.dataIndex === "number"
          ? crosshair.dataIndex
          : point?.dataIndex

      if (typeof rawIndex !== "number" || candles.length === 0) return

      const dataIndex = Math.max(
        0,
        Math.min(candles.length - 1, Math.round(rawIndex))
      )
      const candle = candles[dataIndex]

      if (!candle) return
      if (mousePanRef.current?.moved) return

      const touchGesture = touchGestureRef.current
      if (touchGesture) {
        touchGesture.sawCrosshair = true
        touchInspectionActiveRef.current = true
        touchSelectionPointRef.current = touchGesture.last
      } else {
        touchInspectionActiveRef.current = false
        touchSelectionPointRef.current = null
      }

      keyboardInspectionIndexRef.current = dataIndex
      keyboardInspectingRef.current = false
      setChartReadout(readoutFormatterRef.current(candle))
    }
    const isPlotTarget = (target: EventTarget | null) => {
      if (!(target instanceof Node)) return false

      const paneIds = new Set([
        CANDLE_PANE_ID,
        ...chart.getIndicators().map((indicator) => indicator.paneId),
      ])

      return [...paneIds].some((paneId) =>
        chart.getDom(paneId, "main")?.contains(target)
      )
    }
    const handleChartMouseDown = (event: MouseEvent) => {
      const sourceCapabilities = (
        event as MouseEvent & {
          sourceCapabilities?: { firesTouchEvents?: boolean } | null
        }
      ).sourceCapabilities
      if (
        event.button !== 0 ||
        sourceCapabilities?.firesTouchEvents ||
        performance.now() < touchMouseGuardUntilRef.current ||
        activeDrawingToolRef.current !== null ||
        selectedDrawingIdRef.current !== null ||
        !isPlotTarget(event.target)
      ) {
        return
      }

      mousePanRef.current = {
        start: { x: event.clientX, y: event.clientY },
        moved: false,
      }
    }
    const handleChartMouseMove = (event: MouseEvent) => {
      const sourceCapabilities = (
        event as MouseEvent & {
          sourceCapabilities?: { firesTouchEvents?: boolean } | null
        }
      ).sourceCapabilities
      const mousePan = mousePanRef.current
      if (mousePan && event.buttons === 1) {
        mousePan.moved ||=
          Math.hypot(
            event.clientX - mousePan.start.x,
            event.clientY - mousePan.start.y
          ) >= 10
      }
      if (mousePan?.moved) return

      if (
        !chartContextReadyRef.current ||
        sourceCapabilities?.firesTouchEvents ||
        performance.now() < touchMouseGuardUntilRef.current ||
        isPlotTarget(event.target)
      ) {
        return
      }

      keyboardInspectionIndexRef.current = null
      keyboardInspectingRef.current = false
      touchInspectionActiveRef.current = false
      touchSelectionPointRef.current = null
      clearMarketChartCrosshair(chart)
      setLatestChartReadout(chart)
    }
    const handleChartMouseUp = () => {
      const mousePan = mousePanRef.current
      mousePanRef.current = null
      if (mousePan?.moved) resetChartInspection()
    }
    const handleChartMouseLeave = () => {
      if (
        keyboardInspectingRef.current ||
        touchInspectionActiveRef.current ||
        performance.now() < touchMouseGuardUntilRef.current
      ) {
        return
      }

      resetChartInspection()
    }
    const handleChartTouchStart = (event: TouchEvent) => {
      const touch = event.changedTouches[0]
      if (!touch || !isPlotTarget(event.target)) return
      touchMouseGuardUntilRef.current = performance.now() + 500

      const start = { x: touch.clientX, y: touch.clientY }
      const selectedPoint = touchSelectionPointRef.current
      const exitsInspection =
        touchInspectionActiveRef.current &&
        selectedPoint !== null &&
        Math.hypot(start.x - selectedPoint.x, start.y - selectedPoint.y) >= 10

      touchGestureRef.current = {
        start,
        last: start,
        inspectingAtStart: touchInspectionActiveRef.current,
        exitsInspection,
        sawCrosshair: false,
      }

      if (exitsInspection) {
        keyboardInspectionIndexRef.current = null
        keyboardInspectingRef.current = false
        touchInspectionActiveRef.current = false
        touchSelectionPointRef.current = null
        clearMarketChartCrosshair(chart)
        setLatestChartReadout(chart)
      }
    }
    const handleChartTouchMove = (event: TouchEvent) => {
      const touch = event.changedTouches[0]
      const gesture = touchGestureRef.current
      if (!touch || !gesture) return
      touchMouseGuardUntilRef.current = performance.now() + 500

      gesture.last = { x: touch.clientX, y: touch.clientY }
      if (touchInspectionActiveRef.current) {
        touchSelectionPointRef.current = gesture.last
      }
    }
    const handleChartTouchEnd = (event: TouchEvent) => {
      const gesture = touchGestureRef.current
      if (!gesture) return
      touchMouseGuardUntilRef.current = performance.now() + 500

      const touch = event.changedTouches[0]
      const end = touch ? { x: touch.clientX, y: touch.clientY } : gesture.last
      const movedDistance =
        Math.abs(end.x - gesture.start.x) + Math.abs(end.y - gesture.start.y)

      if (gesture.exitsInspection) {
        keyboardInspectionIndexRef.current = null
        keyboardInspectingRef.current = false
        touchInspectionActiveRef.current = false
        touchSelectionPointRef.current = null
        clearMarketChartCrosshair(chart)
        setLatestChartReadout(chart)
      } else if (
        gesture.inspectingAtStart ||
        gesture.sawCrosshair ||
        movedDistance < 10
      ) {
        touchInspectionActiveRef.current = true
        touchSelectionPointRef.current = end
      } else {
        keyboardInspectionIndexRef.current = null
        keyboardInspectingRef.current = false
        touchInspectionActiveRef.current = false
        touchSelectionPointRef.current = null
        clearMarketChartCrosshair(chart)
        setLatestChartReadout(chart)
      }

      touchGestureRef.current = null
    }
    const handleViewportInteraction = () => {
      if (keyboardInspectingRef.current || touchInspectionActiveRef.current)
        return

      if (panResetRequestRef.current !== null) {
        window.cancelAnimationFrame(panResetRequestRef.current)
      }

      panResetRequestRef.current = window.requestAnimationFrame(() => {
        panResetRequestRef.current = null
        if (keyboardInspectingRef.current || touchInspectionActiveRef.current)
          return
        resetChartInspection()
      })
    }

    // KLineChart emits on press. Wait for release so the opening click
    // cannot dismiss the settings dialog or trigger removal during a drag.
    let press: PointerEvent | null = null
    let feature: unknown
    let frame = 0
    const clearPress = () => {
      press = null
      feature = undefined
    }
    const beginPress = (event: PointerEvent) => {
      clearPress()
      if (event.isPrimary && event.button === 0) press = event
    }
    const onFeature = (event: unknown) => {
      if (press) feature = event
    }
    const endPress = (event: PointerEvent) => {
      const selected = feature
      if (
        press &&
        selected &&
        event.pointerId === press.pointerId &&
        Math.hypot(
          event.clientX - press.clientX,
          event.clientY - press.clientY
        ) < 8
      ) {
        frame = requestAnimationFrame(() => dispatchIndicatorAction(selected))
      }
      clearPress()
    }
    chartRoot?.addEventListener("pointerdown", beginPress, true)
    window.addEventListener("pointerup", endPress, true)
    window.addEventListener("pointercancel", clearPress, true)
    chart.subscribeAction("onIndicatorTooltipFeatureClick", onFeature)
    chart.subscribeAction("onCrosshairChange", handleCrosshairChange)
    // Only scroll and zoom indicate viewport interaction.
    chart.subscribeAction("onScroll", handleViewportInteraction)
    chart.subscribeAction("onZoom", handleViewportInteraction)
    chartRoot?.addEventListener("mousemove", handleChartMouseMove)
    chartRoot?.addEventListener("mouseleave", handleChartMouseLeave)
    chartRoot?.addEventListener("mousedown", handleChartMouseDown)
    chartRoot?.addEventListener("touchstart", handleChartTouchStart, true)
    chartRoot?.addEventListener("touchmove", handleChartTouchMove, true)
    window.addEventListener("mouseup", handleChartMouseUp)
    window.addEventListener("touchend", handleChartTouchEnd)

    const updateMarkerPositions = () => {
      const currentChart = chartRef.current
      const currentContainer = containerRef.current

      if (!currentChart || !currentContainer) {
        return
      }

      const nextWarmBandPositions = warmAnnotationGroupsRef.current.flatMap(
        (group) => {
          const annotation = group.annotations[0]
          const warmEpisode = annotation?.warmEpisode

          if (!warmEpisode?.periodStart || !warmEpisode.periodEnd) {
            return []
          }

          const priceRange = getMarketChartWarmBandPriceRange({
            candles: loadedCandlesRef.current,
            endTime: warmEpisode.periodEnd,
            startTime: warmEpisode.periodStart,
          })

          if (!priceRange) {
            return []
          }

          const band = getTimeRangeBand({
            chart: currentChart,
            container: currentContainer,
            endTime: warmEpisode.periodEnd,
            priceRange,
            startTime: warmEpisode.periodStart,
          })

          return band ? [{ ...band, group }] : []
        }
      )

      setWarmBandPositions((previous) =>
        previous.length || nextWarmBandPositions.length
          ? nextWarmBandPositions
          : previous
      )
      setOutcomeHoverBand(
        getOutcomeHoverBand({
          chart: currentChart,
          container: currentContainer,
          range: activeOutcomeHoverRangeRef.current,
        })
      )

      if (selectedDrawingIdRef.current) {
        emitDrawingSelection(selectedDrawingIdRef.current)
      }
    }

    let markerFrameId: number | null = null
    const scheduleMarkerPositionUpdate = () => {
      if (markerFrameId !== null) return
      markerFrameId = window.requestAnimationFrame(() => {
        markerFrameId = null
        updateMarkerPositions()
        onVisibleRangeChangeRef.current?.(getVisibleTimeRange())
      })
    }

    scheduleMarkerPositionUpdateRef.current = scheduleMarkerPositionUpdate

    chart.subscribeAction("onVisibleRangeChange", scheduleMarkerPositionUpdate)
    chart.subscribeAction("onScroll", scheduleMarkerPositionUpdate)
    chart.subscribeAction("onZoom", scheduleMarkerPositionUpdate)

    scheduleMarkerPositionUpdate()
    let legendSize = getMarketChartLegendSize()
    const resizeObserver = new ResizeObserver(() => {
      resizeChart(chart)
      const nextLegendSize = getMarketChartLegendSize()
      if (nextLegendSize !== legendSize) {
        chart.setStyles({
          candle: { tooltip: { legend: { size: nextLegendSize } } },
        })
        legendSize = nextLegendSize
      }
      scheduleMarkerPositionUpdate()
    })

    resizeObserver.observe(container)

    return () => {
      if (markerFrameId !== null) window.cancelAnimationFrame(markerFrameId)
      chart.unsubscribeAction(
        "onVisibleRangeChange",
        scheduleMarkerPositionUpdate
      )
      chart.unsubscribeAction("onScroll", scheduleMarkerPositionUpdate)
      chart.unsubscribeAction("onZoom", scheduleMarkerPositionUpdate)
      chartRoot?.removeEventListener("pointerdown", beginPress, true)
      window.removeEventListener("pointerup", endPress, true)
      window.removeEventListener("pointercancel", clearPress, true)
      if (frame) cancelAnimationFrame(frame)
      chart.unsubscribeAction("onIndicatorTooltipFeatureClick", onFeature)
      chart.unsubscribeAction("onCrosshairChange", handleCrosshairChange)
      chart.unsubscribeAction("onScroll", handleViewportInteraction)
      chart.unsubscribeAction("onZoom", handleViewportInteraction)
      chartRoot?.removeEventListener("mousemove", handleChartMouseMove)
      chartRoot?.removeEventListener("mouseleave", handleChartMouseLeave)
      chartRoot?.removeEventListener("mousedown", handleChartMouseDown)
      chartRoot?.removeEventListener("touchstart", handleChartTouchStart, true)
      chartRoot?.removeEventListener("touchmove", handleChartTouchMove, true)
      window.removeEventListener("mouseup", handleChartMouseUp)
      window.removeEventListener("touchend", handleChartTouchEnd)
      if (panResetRequestRef.current !== null) {
        window.cancelAnimationFrame(panResetRequestRef.current)
        panResetRequestRef.current = null
      }
      resizeObserver.disconnect()
      scheduleMarkerPositionUpdateRef.current = () => {}
      liveCandleSubscriberRef.current = null
      liveCandleSubscriberLoadIdRef.current = null
      activeDrawingDraftIdRef.current = null
      activeDrawingToolRef.current = null
      activeSavedDrawingMoveOverlayIdRef.current = null
      selectedDrawingIdRef.current = null
      chartRef.current = null
      onDrawingSelectionChangeRef.current?.(null)
      markerOverlayIdRef.current = null
      markerPositionsRef.current = []
      markerDetailPositionRef.current = null
      setHasVisibleMarkers(false)
      setMarkerDetailPosition(null)
      setHoveredCalendarMarkerId(null)
      setWarmBandPositions([])
      setOutcomeHoverBand(null)
      dispose(chart)
    }
  }, [])

  useEffect(() => {
    const chart = chartRef.current
    const container = containerRef.current
    if (!chart || !container) return

    const id = markerOverlayIdRef.current
    if (!id && !markerData.length) return

    const overlay = createMarketChartAnnotationOverlay(CANDLE_PANE_ID, {
      markers: markerData,
      palette: getMarketChartAnnotationMarkerPalette(
        container,
        chartThemeMode === "dark"
      ),
      selectedId: selectedMarkerId,
      focusedId: keyboardMarkersFocused ? keyboardMarkerId : null,
      hoveredCalendarId: hoveredCalendarMarkerId,
      interactive: !drawingToolActive,
      onDraw(positions) {
        const hasMarkers = positions.length > 0
        if (hasMarkers !== markerPositionsRef.current.length > 0) {
          setHasVisibleMarkers(hasMarkers)
        }
        markerPositionsRef.current = positions

        const next = detailMarkerId
          ? (positions.find(({ group }) => group.id === detailMarkerId) ?? null)
          : null
        const previous = markerDetailPositionRef.current
        if (
          previous?.group !== next?.group ||
          previous?.x !== next?.x ||
          previous?.y !== next?.y
        ) {
          markerDetailPositionRef.current = next
          setMarkerDetailPosition(next)
        }
      },
      onSelect: selectMarker,
      onHoverCalendar: setHoveredCalendarMarkerId,
    })

    if (id) {
      chart.overrideOverlay({ id, extendData: overlay.extendData })
    } else {
      const newId = chart.createOverlay(overlay)
      if (typeof newId === "string") markerOverlayIdRef.current = newId
    }
  }, [
    chartThemeMode,
    drawingToolActive,
    hoveredCalendarMarkerId,
    keyboardMarkerId,
    keyboardMarkersFocused,
    markerData,
    selectedMarkerId,
    detailMarkerId,
    selectMarker,
  ])

  useEffect(() => {
    const container = containerRef.current
    if (!container || !candlePane) return

    let previousLayout: CandlePaneLayout | undefined
    const publishLayout = () => {
      const paneBounds = candlePane.getBoundingClientRect()
      if (!paneBounds.width || !paneBounds.height) return

      const layout = {
        element: candlePane,
        rightInset: Math.max(
          0,
          Math.ceil(container.getBoundingClientRect().right - paneBounds.right)
        ),
        height: Math.floor(paneBounds.height),
      }
      if (
        layout.rightInset === previousLayout?.rightInset &&
        layout.height === previousLayout.height
      ) {
        return
      }

      previousLayout = layout
      onCandlePaneLayoutChange?.(layout)
    }

    const observer = new ResizeObserver(() => {
      publishLayout()
      scheduleMarkerPositionUpdateRef.current()
    })
    observer.observe(candlePane)
    observer.observe(container)
    publishLayout()
    return () => observer.disconnect()
  }, [candlePane, onCandlePaneLayoutChange])

  const canCreateAtCrosshair = Boolean(
    chartAlerts?.create &&
    !chartAlerts.draft &&
    !drawingToolActive &&
    candles.length
  )
  useEffect(() => {
    if (alertChart)
      syncAlertCrosshair(alertChart, canCreateAtCrosshair, chartThemePalette)
  }, [alertChart, canCreateAtCrosshair, chartThemePalette])

  // ── Sync: theme styles — klinecharts native ──
  useEffect(() => {
    const chart = chartRef.current

    if (!chart) {
      return
    }

    chart.setStyles(
      createChartStyles(
        chartThemePalette,
        chartLegendFormatters,
        neutralizeLastPrice
      )
    )

    chart
      .getOverlays({ groupId: drawingGroupIdRef.current })
      .forEach((overlay) => {
        const drawingOverlay = overlay as Overlay<MarketChartDrawingMetadata>
        const tool = getDrawingToolForOverlay(drawingOverlay)

        if (!tool) {
          return
        }

        const style = getMarketChartDrawingMetadataStyle(
          drawingOverlay.extendData
        )

        chart.overrideOverlay({
          extendData: mergeMarketChartDrawingMetadata(
            drawingOverlay.extendData,
            { style, tool }
          ),
          id: drawingOverlay.id,
          styles: createDrawingOverlayStyles(chartThemePalette, style),
        })
      })

    scheduleMarkerPositionUpdateRef.current()
  }, [chartLegendFormatters, chartThemePalette, neutralizeLastPrice])

  // ── Sync: locale ──
  useEffect(() => {
    chartRef.current?.setLocale(resolveKLineChartLocale(intlLocale))
  }, [intlLocale])

  // ── Sync: symbol ──
  useEffect(() => {
    chartRef.current?.setSymbol({
      ticker: symbol,
      pricePrecision: pricePrecision ?? 4,
      volumePrecision: 2,
    })
  }, [pricePrecision, symbol])

  // ── Sync: timeframe ──
  useEffect(() => {
    chartRef.current?.setPeriod(createKLinePeriod(timeframe))
  }, [timeframe])

  // ── Sync effect 2: data source change — reset DataLoader ──
  useEffect(() => {
    chartContextReadyRef.current = false
    keyboardInspectionIndexRef.current = null
    keyboardInspectingRef.current = false
    touchInspectionActiveRef.current = false
    touchSelectionPointRef.current = null
    touchMouseGuardUntilRef.current = 0
    touchGestureRef.current = null
    const chart = chartRef.current

    if (!chart) {
      return
    }

    const oldKey = drawingGroupIdRef.current
    const newKey = createMarketChartDrawingGroupId({
      assetId,
      timeframe,
      workspaceId,
    })

    if (oldKey !== newKey) {
      // Clear the previous context without persisting its removals.
      const hadDraft = !!activeDrawingToolRef.current
      pendingHandDrawnOverlayIdsRef.current.clear()
      mostRecentHandDrawnDrawingIdRef.current = null
      suppressDrawingPersistenceRef.current = true
      chart.removeOverlay({ groupId: oldKey })
      suppressDrawingPersistenceRef.current = false
      drawingGroupIdRef.current = newKey
      if (hadDraft) onDrawingToolCompleteRef.current?.()
    }

    // Sync data refs and increment load ID (invalidates stale history requests)
    const loadId = chartLoadIdRef.current + 1
    chartLoadIdRef.current = loadId
    setChartLoadId(loadId)
    historyExhaustedRef.current = false
    retryHistoryRef.current = null
    setHistoryRetryAvailable(false)
    clearDrawingSelection()
    loadedAnnotationsRef.current = annotationLayerEnabledRef.current
      ? annotationsRef.current
      : []
    loadedCalendarEventsRef.current = calendarEventsRef.current
    loadedCandlesRef.current = normalizeCandleItems(candlesRef.current)

    async function loadBars({
      callback,
      timestamp,
      type,
    }: DataLoaderGetBarsParams) {
      if (type === "init") {
        const displayedCandles = mergeLiveCandleItem(
          loadedCandlesRef.current,
          liveCandleRef.current
        )
        const initialData = createKLineData(displayedCandles)
        callback(initialData, {
          backward: false,
          forward: displayedCandles.length > 0,
        })
        const latest = initialData[initialData.length - 1]
        chartContextReadyRef.current = !!latest
        setChartReadout(
          latest ? readoutFormatterRef.current(latest as KLineData) : null
        )
        scheduleMarkerPositionUpdateRef.current()
        return
      }

      if (type !== "forward") {
        callback([], { backward: false, forward: !historyExhaustedRef.current })
        return
      }

      if (historyExhaustedRef.current || retryHistoryRef.current) {
        callback([], { backward: false, forward: false })
        return
      }

      const oldestTimestamp =
        timestamp ?? getOldestLoadedTimestamp(loadedCandlesRef.current)
      const request =
        oldestTimestamp !== null
          ? createOlderHistoryRequest({ assetId, oldestTimestamp, timeframe })
          : null

      if (oldestTimestamp === null || !request) {
        setHistoryFeedback({
          error: dictionary.marketCharts.responseInvalid,
          loadId,
          state: "error",
        })
        callback([], { backward: false, forward: false })
        return
      }

      // Pause engine pagination on failure and reuse its prepend callback for retry.
      const fetchHistory = async () => {
        retryHistoryRef.current = "loading"
        setHistoryFeedback({ error: null, loadId, state: "loading" })
        const result = await onLoadOlderCandlesRef
          .current(request)
          .catch(() => ({
            success: false as const,
            error: null,
          }))

        if (chartLoadIdRef.current !== loadId) return

        if (!result.success) {
          setHistoryFeedback({ error: result.error, loadId, state: "error" })
          retryHistoryRef.current = fetchHistory
          setHistoryRetryAvailable(true)
          callback([], { backward: false, forward: false })
          return
        }

        if (result.data.candles.length === 0) {
          historyExhaustedRef.current = true
          retryHistoryRef.current = null
          setHistoryRetryAvailable(false)
          setHistoryFeedback({ error: null, loadId, state: "idle" })
          callback([], { backward: false, forward: false })
          return
        }

        const olderCandles = getNewOlderCandles(
          loadedCandlesRef.current,
          result.data.candles,
          oldestTimestamp
        )
        const olderData = createKLineData(olderCandles)

        if (!olderData.length) {
          setHistoryFeedback({
            error: dictionary.marketCharts.responseInvalid,
            loadId,
            state: "error",
          })
          retryHistoryRef.current = fetchHistory
          setHistoryRetryAvailable(true)
          callback([], { backward: false, forward: false })
          return
        }

        loadedCandlesRef.current = mergeCandleItems(
          loadedCandlesRef.current,
          olderCandles
        )

        if (annotationLayerEnabledRef.current) {
          loadedAnnotationsRef.current = mergeMarketChartAnnotations(
            loadedAnnotationsRef.current,
            result.data.annotations
          )
        }

        loadedCalendarEventsRef.current =
          mergeMarketChartEconomicCalendarEvents(
            loadedCalendarEventsRef.current,
            result.data.economicCalendarEvents
          )

        onLoadedDataChangeRef.current?.({
          annotations: loadedAnnotationsRef.current,
          candles: loadedCandlesRef.current,
          economicCalendarEvents: loadedCalendarEventsRef.current,
          from: loadedCandlesRef.current[0]?.time ?? result.data.from,
        })
        setHistoryRetryAvailable(false)
        setHistoryFeedback({ error: null, loadId, state: "idle" })
        retryHistoryRef.current = null
        callback(olderData, { backward: false, forward: true })
        scheduleMarkerPositionUpdateRef.current()
      }

      await fetchHistory()
    }

    chart.setDataLoader({
      getBars(params) {
        void loadBars(params)
      },
      subscribeBar(params) {
        liveCandleSubscriberRef.current = params.callback
        liveCandleSubscriberLoadIdRef.current = loadId
        const [liveData] = createKLineData(
          liveCandleRef.current ? [liveCandleRef.current] : []
        )
        if (liveData) params.callback(liveData)
      },
      unsubscribeBar() {
        liveCandleSubscriberRef.current = null
        liveCandleSubscriberLoadIdRef.current = null
      },
    })
  }, [
    assetId,
    dataVersion,
    dictionary.marketCharts.responseInvalid,
    timeframe,
    workspaceId,
  ])

  useEffect(() => {
    if (
      savedDrawingsVersion === 0 ||
      savedDrawingsContextKey !== drawingContextKey
    ) {
      return
    }

    syncSavedDrawingsRef.current(savedDrawingsRef.current)
  }, [drawingContextKey, savedDrawingsContextKey, savedDrawingsVersion])

  useEffect(() => {
    const chart = chartRef.current

    if (!chart) {
      return
    }

    syncChartIndicators(chart, activeIndicators)
  }, [activeIndicators])

  useEffect(() => {
    if (!drawingToolActive) {
      return
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        cancelActiveDrawingDraft()
        onDrawingToolCompleteRef.current?.()
      }
    }

    window.addEventListener("keydown", handleKeyDown)

    return () => {
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [drawingToolActive])

  function renderAnnotationMarker(
    group: MarketChartAnnotationGroup,
    marker: React.ReactElement,
    side: "right" | "top"
  ) {
    const selected = selectedAnnotationGroupId === group.id
    const open = selected && !annotationDetailSuspended
    const onOpenChange = (nextOpen: boolean) => {
      if (nextOpen) {
        onAnnotationSelect?.(group.id)
      } else if (open) {
        onAnnotationClose?.()
      }
    }

    if (isMobile) {
      return (
        <DrawerInOverlay
          key={group.id}
          open={open}
          onOpenChange={onOpenChange}
          showSwipeHandle
        >
          <DrawerTrigger render={marker} />
          {!annotationDetailSuspended && renderAnnotationDetail?.(group, true)}
        </DrawerInOverlay>
      )
    }

    return (
      <Popover key={group.id} open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger render={marker} />
        {!annotationDetailSuspended && (
          <PopoverContentInOverlay
            align="start"
            side={side}
            className="w-[min(22rem,calc(100vw_-_1.5rem))] gap-1"
          >
            {renderAnnotationDetail?.(group, false)}
          </PopoverContentInOverlay>
        )}
      </Popover>
    )
  }

  const markerDetail =
    markerDetailPosition?.group.id === detailMarkerId
      ? markerDetailPosition
      : null
  const markerDetailOpen = Boolean(
    markerDetail &&
    (markerDetail.kind === "calendar"
      ? calendarPopoverEnabled
      : !annotationDetailSuspended)
  )
  const dismissCalendar = useCallback(() => {
    const close = calendarCallbacksRef.current.onCalendarDetailClose
    if (close) close()
    else setCanvasCalendarSelection(null)
  }, [])
  useEffect(() => {
    if (!markerDetailOpen || markerDetail?.kind !== "calendar") return
    window.addEventListener("blur", dismissCalendar)
    return () => window.removeEventListener("blur", dismissCalendar)
  }, [markerDetailOpen, markerDetail?.kind, dismissCalendar])
  const keyboardMarkerLabel = useMemo(() => {
    const marker = markerData.find(({ group }) => group.id === keyboardMarkerId)
    if (!marker) return dictionary.marketCharts.annotations.browseMarkers

    if (marker.kind === "calendar") {
      const { events } = marker.group
      const firstEvent = events[0]
      return marker.countLabel
        ? formatMessage(dictionary.marketCharts.calendar.openMany, {
            count: marker.countLabel,
          })
        : formatMessage(dictionary.marketCharts.calendar.openOne, {
            title:
              firstEvent?.title?.trim() ||
              firstEvent?.type?.trim() ||
              dictionary.marketCharts.calendar.eventFallback,
          })
    }

    const { group, countLabel } = marker
    return countLabel
      ? formatMessage(dictionary.marketCharts.annotations.openMany, {
          count: countLabel,
          time: formatDateTime(
            group.annotations[0]?.time,
            MARKER_DATE_TIME_OPTIONS,
            dictionary.marketCharts.format.notAvailable
          ),
        })
      : formatMessage(dictionary.marketCharts.annotations.openOne, {
          title:
            group.annotations[0]?.hotEvent?.title ||
            group.annotations[0]?.hotEvent?.summary ||
            dictionary.marketCharts.annotations.eventLabel,
        })
  }, [dictionary, formatDateTime, formatMessage, keyboardMarkerId, markerData])

  function pickKeyboardMarker() {
    const positions = markerPositionsRef.current
    return (
      positions.find(({ group }) => group.id === keyboardMarkerId) ??
      positions.find(({ group }) => group.id === selectedMarkerId) ??
      positions[0]
    )
  }

  function handleMarkerDetailOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      const marker = pickKeyboardMarker()
      if (marker) selectMarker(marker)
    } else if (markerDetailOpen) {
      if (markerDetail?.kind === "calendar") {
        dismissCalendar()
      } else {
        onAnnotationClose?.()
      }
    }
  }

  const markerTriggerRef = useRef<HTMLButtonElement>(null)
  const markerKeyboardTrigger = hasVisibleMarkers && (
    <button
      type="button"
      ref={markerTriggerRef}
      aria-label={keyboardMarkerLabel}
      aria-describedby={`${chartRegionId}-event-marker-keys`}
      disabled={drawingToolActive}
      className="sr-only z-10 max-w-[calc(100%-1.5rem)] rounded-md border bg-popover px-3 py-2 text-start text-sm text-popover-foreground focus-visible:not-sr-only focus-visible:absolute focus-visible:bottom-10 focus-visible:left-3 focus-visible:outline-2 focus-visible:outline-ring"
      onFocus={() => {
        const marker = pickKeyboardMarker()
        if (marker) setKeyboardMarkerId(marker.group.id)
        setKeyboardMarkersFocused(true)
      }}
      onBlur={() => setKeyboardMarkersFocused(false)}
      onKeyDown={(event) => {
        const positions = markerPositionsRef.current
        const index = positions.findIndex(
          ({ group }) => group.id === keyboardMarkerId
        )
        let nextIndex: number
        switch (event.key) {
          case "ArrowLeft":
            nextIndex = Math.max(0, index - 1)
            break
          case "ArrowRight":
            nextIndex = Math.min(positions.length - 1, index + 1)
            break
          case "Home":
            nextIndex = 0
            break
          case "End":
            nextIndex = positions.length - 1
            break
          default:
            return
        }
        event.preventDefault()
        setKeyboardMarkerId(positions[nextIndex]?.group.id ?? null)
      }}
    >
      <span className="block font-medium">{keyboardMarkerLabel}</span>
      <span
        id={`${chartRegionId}-event-marker-keys`}
        className="block text-xs text-muted-foreground"
      >
        {dictionary.marketCharts.annotations.markerKeys}
      </span>
    </button>
  )

  const mobileAnnotation = isMobile && markerDetail?.kind === "annotation"
  const markerDetails = (
    <>
      {isMobile && (
        <DrawerInOverlay
          open={mobileAnnotation && markerDetailOpen}
          onOpenChange={handleMarkerDetailOpenChange}
          showSwipeHandle
        >
          {markerKeyboardTrigger && (
            <DrawerTrigger render={markerKeyboardTrigger} />
          )}
          {markerDetailOpen &&
            mobileAnnotation &&
            renderAnnotationDetail?.(markerDetail.group, true)}
        </DrawerInOverlay>
      )}
      <Popover
        open={!mobileAnnotation && markerDetailOpen}
        onOpenChange={handleMarkerDetailOpenChange}
      >
        {!isMobile && markerKeyboardTrigger && (
          <PopoverTrigger render={markerKeyboardTrigger} />
        )}
        {!mobileAnnotation &&
          markerDetailOpen &&
          markerDetail &&
          candlePane && (
            <>
              {createPortal(
                <span
                  aria-hidden="true"
                  ref={markerAnchorRef}
                  className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2"
                  style={{ left: markerDetail.x, top: markerDetail.y }}
                />,
                candlePane
              )}
              <PopoverContentInOverlay
                anchor={markerAnchorRef}
                collisionBoundary={
                  markerDetail.kind === "calendar" ? candlePane : undefined
                }
                onBlur={(event) => {
                  if (
                    markerDetail.kind === "calendar" &&
                    !event.currentTarget.contains(event.relatedTarget)
                  )
                    handleMarkerDetailOpenChange(false)
                }}
                finalFocus={isMobile ? markerTriggerRef : undefined}
                align={markerDetail.kind === "calendar" ? "center" : "start"}
                side={markerDetail.kind === "calendar" ? "top" : "right"}
                className={
                  markerDetail.kind === "calendar"
                    ? "w-[min(24rem,calc(100vw_-_1.5rem))] max-w-[var(--available-width)] gap-0 overflow-hidden p-0"
                    : "w-[min(22rem,calc(100vw_-_1.5rem))] gap-1"
                }
              >
                {markerDetail.kind === "calendar" ? (
                  <>
                    <PopoverTitle className="sr-only">
                      {dictionary.marketCharts.calendar.legendLabel}
                    </PopoverTitle>
                    <MarketChartCalendarEventList
                      key={markerDetail.group.id}
                      events={markerDetail.group.events}
                    />
                  </>
                ) : (
                  renderAnnotationDetail?.(markerDetail.group, false)
                )}
              </PopoverContentInOverlay>
            </>
          )}
      </Popover>
    </>
  )

  const liveQuoteAccessibleDescription =
    liveQuote?.assetId === assetId && Number.isFinite(liveQuote.price)
      ? formatMessage(dictionary.marketCharts.live.accessibleQuote, {
          price: formatMarketChartPrice(
            liveQuote.price,
            pricePrecision,
            formatNumber
          ),
        })
      : null

  return (
    <div
      id={chartRegionId}
      role="application"
      tabIndex={0}
      aria-label={dictionary.marketCharts.inspection.chartLabel}
      aria-describedby={
        liveQuoteAccessibleDescription
          ? `${chartRegionId}-instructions ${chartRegionId}-live-quote`
          : `${chartRegionId}-instructions`
      }
      className={cn(
        "relative h-full min-h-0 w-full rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
        className
      )}
      onFocus={(event) => {
        if (event.target !== event.currentTarget) return
        resetChartInspection()
      }}
      onBlur={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(event.relatedTarget)
        ) {
          return
        }

        resetChartInspection()
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || drawingToolActive) return

        if (event.key === "Escape") {
          event.preventDefault()
          resetChartInspection()
          return
        }

        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return

        const chart = chartRef.current
        const candles = chart?.getDataList() ?? []

        if (!chart || candles.length === 0) return

        event.preventDefault()
        const currentIndex =
          keyboardInspectionIndexRef.current ?? candles.length - 1
        const nextIndex = Math.max(
          0,
          Math.min(
            candles.length - 1,
            currentIndex + (event.key === "ArrowLeft" ? -1 : 1)
          )
        )
        inspectChartCandle(nextIndex)
      }}
    >
      <span id={`${chartRegionId}-instructions`} className="sr-only">
        {dictionary.marketCharts.inspection.keyboardInstructions}
      </span>
      {liveQuoteAccessibleDescription ? (
        <span id={`${chartRegionId}-live-quote`} className="sr-only">
          {liveQuoteAccessibleDescription}
        </span>
      ) : null}
      <span
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {chartReadout}
      </span>
      <div ref={containerRef} className="absolute inset-0" />
      {candlePane &&
        alertChart &&
        chartAlerts &&
        !drawingToolActive &&
        createPortal(
          <LiveChartAlerts
            key={chartLoadId + ":" + (chartAlerts.pick?.field ?? "view")}
            pane={candlePane}
            chart={alertChart}
            drawingSelected={() => !!selectedDrawingIdRef.current}
            alerts={{
              ...chartAlerts,
              focus(row) {
                if (selectedDrawingIdRef.current) clearDrawingSelection()
                chartAlerts.focus(row)
              },
            }}
            precision={pricePrecision ?? 4}
            ready={() => chartContextReadyRef.current}
          />,
          candlePane
        )}
      {outcomeHoverBand ? (
        <div
          className="pointer-events-none absolute z-[2] bg-primary/15 ring-1 ring-primary/30"
          style={{
            height: outcomeHoverBand.height,
            left: outcomeHoverBand.left,
            top: outcomeHoverBand.top,
            width: outcomeHoverBand.width,
          }}
        />
      ) : null}
      {candlePane && (nextEventBadge || drawingStatus)
        ? createPortal(
            <div
              className={cn(
                "pointer-events-none absolute inset-x-2 z-20 flex items-end gap-2",
                nextEventBadge &&
                  calendarLayerEnabled &&
                  calendarEventGroups.length
                  ? "bottom-10"
                  : "bottom-2"
              )}
            >
              {nextEventBadge ? (
                <div className="visible min-w-0 flex-1">{nextEventBadge}</div>
              ) : null}
              {drawingStatus ? (
                <div className="ml-auto shrink-0">{drawingStatus}</div>
              ) : null}
            </div>,
            candlePane
          )
        : null}
      {warmBandPositions.map(({ group, height, left, top, width }) => {
        const selected = selectedAnnotationGroupId === group.id
        const annotation = group.annotations[0]
        const colorClassNames = getMarketChartAnnotationColorClassNames(
          group.direction
        )

        return (
          <Fragment key={group.id}>
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute z-[1] rounded-sm ring-1 transition-colors",
                getWarmBandClassName(group.direction),
                selected ? "ring-2" : null
              )}
              style={{ height, left, top, width }}
            />
            {renderAnnotationMarker(
              group,
              <button
                type="button"
                aria-label={formatMessage(
                  dictionary.marketCharts.annotations.openOne,
                  { title: annotation?.warmEpisode?.summary || "" }
                )}
                aria-pressed={selected}
                disabled={drawingToolActive}
                className={cn(
                  "absolute z-[2] flex size-11 items-center justify-center rounded-full border-2 border-background shadow-sm transition-transform outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:size-6",
                  drawingToolActive ? "pointer-events-none" : null,
                  colorClassNames.dot,
                  colorClassNames.ring,
                  selected ? "ring-4" : "ring-1"
                )}
                style={{ left: left + 4, top: top + 4 }}
              />,
              "top"
            )}
          </Fragment>
        )
      })}
      {historyState !== "idle" ? (
        <div
          className={cn(
            "pointer-events-none absolute top-16 left-3 z-20 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-2 rounded-lg border bg-background/95 px-3 py-1.5 text-xs font-medium shadow-sm backdrop-blur",
            historyState === "error"
              ? "border-destructive/30 text-destructive"
              : "text-muted-foreground"
          )}
        >
          {historyState === "loading" ? (
            <>
              <Spinner className="size-3" />
              <div role="status">{dictionary.marketCharts.history.loading}</div>
            </>
          ) : (
            <div role="status">
              {historyError || dictionary.marketCharts.history.errorFallback}
            </div>
          )}
          {historyRetryAvailable ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="pointer-events-auto"
              aria-disabled={historyState === "loading"}
              onClick={() => {
                const retry = retryHistoryRef.current
                if (typeof retry === "function") void retry()
              }}
            >
              {dictionary.common.retry}
            </Button>
          ) : null}
        </div>
      ) : null}
      {markerDetails}
      <span aria-live="polite" className="sr-only">
        {keyboardMarkersFocused ? keyboardMarkerLabel : ""}
      </span>
    </div>
  )
})
