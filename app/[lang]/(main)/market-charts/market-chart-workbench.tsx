"use client"

import { preferenceStore, onPreferenceGrant } from "@/lib/consent"
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type RefObject,
} from "react"
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CalendarCog,
  CalendarDays,
  Camera,
  ChartCandlestick,
  ChartSpline,
  DatabaseZap,
  Ellipsis,
  Info,
  Maximize,
  Minimize,
  RefreshCw,
  Sparkles,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react"
import dynamic from "next/dynamic"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"

import {
  clearMarketChartDrawings,
  createMarketChartDrawing,
  getMarketChartAnnotations,
  getMarketChartDrawingSet,
  getMarketChartEconomicCalendarEvents,
  deleteMarketChartDrawing,
  updateMarketChartDrawing,
} from "@/app/api/market-charts/action"
import type { ActionResult } from "@/app/lib/definitions"
import {
  dispatchMarketChartAskContext,
  MARKET_CONVERSATION_DRAWING_RESULT_EVENT,
} from "@/app/lib/market-query/chart-context-events"
import { marketConversationDrawingResultSchema } from "@/app/lib/market-query/definitions"
import {
  ECONOMIC_CALENDAR_IMPACT_LEVELS,
  isEconomicCalendarImpactSelected,
  type EconomicCalendarImpactLevel,
} from "@/app/lib/economic-calendar/definitions"
import { useLocalization } from "@/app/lib/i18n/provider"
import {
  WORKSPACE_WATCHLIST_ASSET_REMOVAL_REQUESTED_EVENT,
  type WorkspaceWatchlistAssetRemovalRequest,
} from "@/app/lib/watchlists/events"
import {
  CURRENT_WORKSPACE_CHANGED_EVENT,
  WORKSPACE_CHANGE_REQUESTED_EVENT,
  type WorkspaceChangeRequest,
} from "@/app/lib/workspaces/events"
import {
  DEFAULT_MARKET_CHART_TIMEFRAME,
  MARKET_CHART_TIMEFRAMES,
  type MarketChartAnnotationRequest,
  type MarketChartAnnotationDirection,
  type MarketChartAnnotationReactionResponse,
  type MarketChartAnnotationResponse,
  type MarketChartCandleItemResponse,
  type MarketChartDrawingData,
  MarketChartCandleRequest,
  MarketChartCandleResponse,
  MarketChartEconomicCalendarEventRequest,
  MarketChartEconomicCalendarEventResponse,
  type MarketChartLiveQuoteResponse,
  type MarketChartLiveStatusResponse,
  type MarketChartLiveStreamState,
  MarketChartTimeframe,
  getMarketChartTimeframeLabels,
  isMarketChartWarmBandTimeframe,
  isMarketChartTimeframe,
} from "@/app/lib/market-charts/definitions"
import { EVENT_READ_PERMISSIONS } from "@/app/lib/events/permissions"
import {
  requestMarketChartCandles,
  type MarketChartInitialCandleLoad,
} from "./market-chart-candle-client"
import { MarketChartDrawingErrors } from "./market-chart-drawing-errors"
import { MARKET_QUERY_EXECUTE_PERMISSIONS } from "@/app/lib/market-query/permissions"
import { WorkspaceWatchlistAssetListItemResponse } from "@/app/lib/watchlists/definitions"
import { AppTimeMetadata } from "@/components/app-time-metadata"
import {
  useHasAnyPermission,
  useHasPermission,
} from "@/components/permission-provider"
import { SIGNAL_ENGINE_USE_PERMISSION } from "@/app/lib/signal-engine/permissions"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { AlertDialogContentInOverlay } from "@/components/ui/alert-dialog-content-in-overlay"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DrawerClose, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import { DrawerContentInOverlay } from "@/components/ui/drawer-content-in-overlay"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field"
import { Item } from "@/components/ui/item"
import { SelectContentInOverlay } from "@/components/ui/select-content-in-overlay"
import {
  Select,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip"
import { TooltipContentInOverlay } from "@/components/ui/tooltip-content-in-overlay"
import {
  Popover,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { PopoverContentInOverlay } from "@/components/ui/popover-content-in-overlay"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"

const MARKET_CHART_CALENDAR_VISIBILITY_STORAGE_KEY =
  "signapse:market-charts:calendar-layer:v1"
const MARKET_CHART_COMPACT_WIDTH_PX = 768
const MARKET_CHART_COMPACT_HEIGHT_PX = 720

function readStoredMarketChartCalendarVisibility(): boolean | null {
  if (typeof window === "undefined") {
    return null
  }

  try {
    const value = preferenceStore("localStorage")?.getItem(
      MARKET_CHART_CALENDAR_VISIBILITY_STORAGE_KEY
    )

    return value === "true" ? true : value === "false" ? false : null
  } catch {
    return null
  }
}

function getAdaptiveMarketChartCalendarVisibility() {
  if (typeof window === "undefined") {
    return true
  }

  return (
    window.innerWidth >= MARKET_CHART_COMPACT_WIDTH_PX &&
    window.innerHeight >= MARKET_CHART_COMPACT_HEIGHT_PX
  )
}

function getInitialMarketChartCalendarVisibility() {
  return (
    readStoredMarketChartCalendarVisibility() ??
    getAdaptiveMarketChartCalendarVisibility()
  )
}

function writeStoredMarketChartCalendarVisibility(checked: boolean) {
  try {
    preferenceStore("localStorage")?.setItem(
      MARKET_CHART_CALENDAR_VISIBILITY_STORAGE_KEY,
      String(checked)
    )
  } catch {
    // Storage can be unavailable in privacy-restricted browser contexts.
  }
}

import {
  MARKET_CHART_CALENDAR_MARKER_FILL,
  createMarketChartAnnotationGroups,
  createMarketChartEconomicCalendarEventGroups,
  createMarketChartWarmAnnotationGroups,
  getMarketChartAnnotationColorClassNames,
  mergeMarketChartAnnotations,
  mergeMarketChartEconomicCalendarEvents,
  type MarketChartAnnotationGroup,
  type MarketChartEconomicCalendarEventGroup,
} from "./market-chart-annotations"
import {
  MARKET_CHART_CALENDAR_LOOKAHEAD_DAYS,
  MARKET_CHART_CALENDAR_REFRESH_INTERVAL_MS,
  createMarketChartFutureCalendarRequest,
  getMarketChartCalendarEventKey,
  getMarketChartCalendarEventTimestamp,
  getNextMarketChartCalendarEvent,
  getUpcomingMarketChartCalendarEvents,
} from "./market-chart-calendar-helpers"
import {
  LocalEntityQuickDetailDrawer,
  type LocalQuickDetailEntity,
} from "../local-entity-quick-detail-drawer"
import {
  useIndicatorPresets,
  type PresetController,
} from "./market-chart-presets"
import { IndicatorDialog } from "./market-chart-indicator-dialog"
import {
  loadIndicators,
  hasStoredIndicators,
  unavailable,
  type IndicatorConfig,
} from "./market-chart-indicators"
import { OverlayPortalContainerProvider } from "@/components/ui/overlay-portal-container"
import {
  MarketChartCalendarEventList,
  MarketChartCanvas,
  type CandlePaneLayout,
  type MarketChartCanvasHandle,
  type MarketChartDrawingSelection,
  type IndicatorEditorData,
  type MarketChartLoadedData,
  type MarketChartOutcomeHoverRange,
} from "./market-chart-canvas"
import {
  MarketChartCalendarPane,
  MarketChartCalendarPanel,
} from "./market-chart-calendar-panel"
import { MarketChartDrawingToolbar } from "./market-chart-drawing-toolbar"
import { MarketChartDrawingConflictPreview } from "./market-chart-drawing-conflict-preview"
import { formatMarketChartPrice } from "./market-chart-theme"
import {
  createMarketChartDrawingContextKey,
  MarketChartDrawingPersistenceQueue,
} from "./market-chart-drawing-persistence"
import {
  DEFAULT_MARKET_CHART_DRAWING_PALETTE_TOOLS,
  getMarketChartDrawingToolPalette,
  type MarketChartDrawingPaletteSelection,
  type MarketChartDrawingState,
  type MarketChartDrawingTool,
} from "./market-chart-drawing"
import {
  MARKET_CHART_DRAWING_COLOR_PRESETS,
  MARKET_CHART_DRAWING_SIZES,
  type MarketChartDrawingColor,
  type MarketChartDrawingSize,
  resolveMarketChartDrawingColor,
  type MarketChartDrawingStyle,
} from "./market-chart-drawing-style"
import {
  deriveLiveCandleItemFromQuote,
  hasUsableVolumeData,
  mergeCandleItems,
  normalizeCandleItems,
} from "./market-chart-candle-helpers"
import {
  createLatestHistoryRequest,
  deriveMarketChartDisplayedCandleInterval,
} from "./market-chart-history-helpers"
import { openMarketChartLiveStream } from "./market-chart-live-stream"
import { openMarketChartDrawingLiveStream } from "./market-chart-drawing-live-stream"
import {
  createMarketChartInitialLoadObserver,
  type MarketChartInitialLoadObserver,
} from "./market-chart-initial-load-observability"
import { MarketChartSurfaceSkeleton } from "./market-chart-skeleton"
import { SignalEnginePanel } from "./signal-engine-panel"
import {
  SignalEngineSendProvider,
  SignalEngineSendStatus,
} from "./signal-engine-send-context"

type WorkbenchPhase = "idle" | "loading" | "success" | "error"

type PendingSupplementalRequests = {
  contextKey: string
  count: number
}

function updatePendingSupplementalRequests(
  current: PendingSupplementalRequests,
  contextKey: string,
  delta: 1 | -1
): PendingSupplementalRequests {
  if (delta === 1) {
    return {
      contextKey,
      count: current.contextKey === contextKey ? current.count + 1 : 1,
    }
  }

  if (current.contextKey !== contextKey) {
    return current
  }

  return { contextKey, count: Math.max(0, current.count - 1) }
}

type MarketChartSelectionState = {
  assetId: string
  timeframe: MarketChartTimeframe
}

type FormErrors = Partial<Record<keyof MarketChartSelectionState, string>> & {
  form?: string
}

type MarketChartLiveTransportState = "CONNECTING" | "RECONNECTING" | "ERROR"

type MarketChartLiveRuntimeState = {
  assetId: number | null
  candle: MarketChartCandleItemResponse | null
  error: string | null
  quote: MarketChartLiveQuoteResponse | null
  status: MarketChartLiveStatusResponse | null
  timeframe: MarketChartTimeframe | null
  transportState: MarketChartLiveTransportState | null
}

type MarketChartDisplayData = MarketChartCandleResponse & {
  annotations: MarketChartAnnotationResponse[]
  economicCalendarEvents: MarketChartEconomicCalendarEventResponse[]
}

type MarketChartFutureCalendarState = {
  contextKey: string
  events: MarketChartEconomicCalendarEventResponse[]
  error: string | null
  loadedAt: string | null
  loading: boolean
}

const MARKET_CHART_ANNOTATION_LEGEND_DIRECTIONS = [
  "BULLISH",
  "BEARISH",
  "NEUTRAL",
  "MIXED",
] as const satisfies readonly MarketChartAnnotationDirection[]

import { AlertSession } from "./alerts/session"
import { alertCopy } from "./alerts/copy"
import { ResizableChartPane } from "./resizable-chart-pane"
const DevAlertSession =
  process.env.SIGNAPSE_ALERT_REVIEW === "enabled"
    ? dynamic(() => import("./alerts/review").then((m) => m.ReviewSession), {
        ssr: false,
      })
    : null

export interface MarketChartWorkbenchProps {
  workspaceName?: string
  watchlistAssets: WorkspaceWatchlistAssetListItemResponse[]
  watchlistError: string | null
  indicatorUserId?: number
  workspaceId?: number | null
  initialCandleLoad?: MarketChartInitialCandleLoad | null
  initialLoadObserver?: MarketChartInitialLoadObserver
}

const MARKET_CHART_CALENDAR_MAX_RANGE_DAYS = 366
const MARKET_CHART_DAY_MS = 24 * 60 * 60 * 1000
const MARKET_CHART_DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
}
const MARKET_CHART_DRAWING_POSITION_DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions =
  {
    ...MARKET_CHART_DATE_TIME_OPTIONS,
    second: "2-digit",
    hourCycle: "h23",
  }
const MARKET_CHART_TIMEFRAME_SHORT_LABELS: Record<
  MarketChartTimeframe,
  string
> = {
  "1m": "1M",
  "5m": "5M",
  "15m": "15M",
  "30m": "30M",
  "1h": "1H",
  "4h": "4H",
  "1d": "1D",
  "1w": "1W",
  "1mo": "1MO",
}
const DEFAULT_MARKET_CHART_DRAWING_STATE: MarketChartDrawingState = {
  activeTool: null,
  hasSelectedDrawing: false,
  isLocked: false,
  isMagnetEnabled: false,
  isVisible: true,
  selectedTools: DEFAULT_MARKET_CHART_DRAWING_PALETTE_TOOLS,
}
const DEFAULT_MARKET_CHART_LIVE_STATE: MarketChartLiveRuntimeState = {
  assetId: null,
  candle: null,
  error: null,
  quote: null,
  status: null,
  timeframe: null,
  transportState: null,
}

function getLiveStateForContext(
  liveState: MarketChartLiveRuntimeState,
  assetId: number,
  timeframe: MarketChartTimeframe
) {
  return liveState.assetId === assetId && liveState.timeframe === timeframe
    ? liveState
    : { ...DEFAULT_MARKET_CHART_LIVE_STATE, assetId, timeframe }
}

function deriveLiveCandleUpdate({
  assetId,
  chartData,
  current,
  quote,
  timeframe,
}: {
  assetId: number
  chartData: MarketChartDisplayData | null
  current: MarketChartLiveRuntimeState
  quote: MarketChartLiveQuoteResponse
  timeframe: MarketChartTimeframe
}) {
  const currentCandles = current.candle
    ? [current.candle]
    : chartData?.asset.id === assetId && chartData.timeframe === timeframe
      ? chartData.candles
      : []
  const candle = deriveLiveCandleItemFromQuote({
    current: currentCandles,
    quote,
    timeframe,
  })

  return {
    accepted: currentCandles.length === 0 || candle !== null,
    candle,
  }
}
const MARKET_CHART_ANNOTATION_BADGE_TONE_CLASS_NAMES = {
  blue: "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  green: "bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300",
  purple:
    "bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300",
  red: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
  sky: "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
}

const MARKET_CHART_MOVEMENT_CLASS_NAMES = {
  down: "text-red-600 dark:text-red-400",
  up: "text-green-600 dark:text-green-400",
}

type MarketChartMovementDirection =
  keyof typeof MARKET_CHART_MOVEMENT_CLASS_NAMES

type LocalizationContext = ReturnType<typeof useLocalization>

function getSingleParam(
  searchParams: URLSearchParams,
  key: string
): string | null {
  const value = searchParams.get(key)
  return value?.trim() || null
}

function getTimeframeFromSearchParams(searchParams: URLSearchParams) {
  const value = getSingleParam(searchParams, "timeframe")
  return value && isMarketChartTimeframe(value)
    ? value
    : DEFAULT_MARKET_CHART_TIMEFRAME
}

function createDefaultSelection(
  assets: WorkspaceWatchlistAssetListItemResponse[]
): MarketChartSelectionState {
  return {
    assetId: assets[0]?.assetId ? String(assets[0].assetId) : "",
    timeframe: DEFAULT_MARKET_CHART_TIMEFRAME,
  }
}

function createQueryString(selection: MarketChartSelectionState) {
  const query = new URLSearchParams()

  query.set("assetId", selection.assetId)
  query.set("timeframe", selection.timeframe)

  return query.toString()
}

function findWatchlistAsset(
  assets: WorkspaceWatchlistAssetListItemResponse[],
  assetId: string
) {
  return assets.find((asset) => String(asset.assetId) === assetId) ?? null
}

function getDisplayAssetSymbol(
  data: MarketChartCandleResponse | null,
  selectedAsset: WorkspaceWatchlistAssetListItemResponse | null,
  dictionary: LocalizationContext["dictionary"]
) {
  return (
    data?.asset.symbol ||
    selectedAsset?.assetSymbol ||
    data?.symbol ||
    dictionary.marketCharts.format.selectedFallback
  )
}

function createMarketChartDisplayData(
  data: MarketChartCandleResponse,
  annotations: MarketChartAnnotationResponse[] = [],
  economicCalendarEvents: MarketChartEconomicCalendarEventResponse[] = []
): MarketChartDisplayData {
  return {
    ...data,
    annotations,
    economicCalendarEvents,
  }
}

function createMarketChartEconomicCalendarEventRequests(
  request: Pick<MarketChartAnnotationRequest, "assetId" | "from" | "to">,
  impacts: readonly EconomicCalendarImpactLevel[]
): MarketChartEconomicCalendarEventRequest[] {
  const requestFrom = Date.parse(request.from)
  const requestTo = Date.parse(request.to)

  if (
    !impacts.length ||
    !Number.isFinite(requestFrom) ||
    !Number.isFinite(requestTo)
  ) {
    return []
  }

  const maxRangeMs = MARKET_CHART_CALENDAR_MAX_RANGE_DAYS * MARKET_CHART_DAY_MS
  const requests: MarketChartEconomicCalendarEventRequest[] = []

  for (let start = requestFrom; start < requestTo; start += maxRangeMs) {
    const end = Math.min(requestTo, start + maxRangeMs)

    if (start < end) {
      requests.push({
        assetId: request.assetId,
        from: new Date(start).toISOString(),
        to: new Date(end).toISOString(),
        impact: [...impacts],
      })
    }
  }

  return requests
}

function formatMarketChartDateTime(
  value: string | null | undefined,
  localization: LocalizationContext
) {
  return localization.formatDateTime(
    value,
    MARKET_CHART_DATE_TIME_OPTIONS,
    localization.dictionary.marketCharts.format.notAvailable
  )
}

function getDirectionLabel(
  direction: string | null | undefined,
  dictionary: LocalizationContext["dictionary"]
) {
  if (direction === "BULLISH") {
    return dictionary.marketCharts.directions.BULLISH
  }

  if (direction === "BEARISH") {
    return dictionary.marketCharts.directions.BEARISH
  }

  if (direction === "MIXED") {
    return dictionary.marketCharts.directions.MIXED
  }

  return dictionary.marketCharts.directions.NEUTRAL
}

function getPredictionBadgeClassName(direction: string | null | undefined) {
  switch (direction) {
    case "BULLISH":
      return MARKET_CHART_ANNOTATION_BADGE_TONE_CLASS_NAMES.green
    case "BEARISH":
      return MARKET_CHART_ANNOTATION_BADGE_TONE_CLASS_NAMES.red
    case "MIXED":
      return MARKET_CHART_ANNOTATION_BADGE_TONE_CLASS_NAMES.purple
    case "NEUTRAL":
      return MARKET_CHART_ANNOTATION_BADGE_TONE_CLASS_NAMES.sky
    default:
      return MARKET_CHART_ANNOTATION_BADGE_TONE_CLASS_NAMES.blue
  }
}

function formatOutcomeReturn(
  value: number | null | undefined,
  localization: LocalizationContext
) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null
  }

  const normalizedValue = Math.abs(value) <= 1 ? value : value / 100

  return localization.formatPercent(normalizedValue, {
    maximumFractionDigits: 2,
  })
}

function formatOutcomePrice(
  value: number | null | undefined,
  localization: LocalizationContext
) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null
  }

  return localization.formatNumber(value, {
    maximumFractionDigits: 4,
  })
}

function formatOptionalMarketChartDateTime(
  value: string | null | undefined,
  localization: LocalizationContext
) {
  if (!value) {
    return null
  }

  const fallback = localization.dictionary.marketCharts.format.notAvailable
  const formatted = localization.formatDateTime(
    value,
    MARKET_CHART_DATE_TIME_OPTIONS,
    fallback
  )

  return formatted === fallback ? null : formatted
}

function formatMarketChartValueRange(start: string | null, end: string | null) {
  return start && end ? `${start} -> ${end}` : (start ?? end)
}

function getMarketChartPriceMovementDirection(
  anchorPrice: number | null | undefined,
  evaluationPrice: number | null | undefined
) {
  if (
    typeof anchorPrice !== "number" ||
    typeof evaluationPrice !== "number" ||
    !Number.isFinite(anchorPrice) ||
    !Number.isFinite(evaluationPrice) ||
    anchorPrice === evaluationPrice
  ) {
    return null
  }

  return evaluationPrice > anchorPrice ? "up" : "down"
}

function getAnnotationEventId(annotation: MarketChartAnnotationResponse) {
  const hotEvent = annotation.hotEvent
  const eventId = hotEvent?.eventId

  if (typeof eventId === "number" && Number.isInteger(eventId) && eventId > 0) {
    return eventId
  }

  const eventDetail = hotEvent?.links?.eventDetail?.trim()
  const match = eventDetail?.match(/^\/events\/([1-9]\d*)\/?(?:[?#].*)?$/)

  return match ? Number(match[1]) : null
}

function getFreshnessMetadata(
  liveState: MarketChartLiveRuntimeState,
  localization: LocalizationContext
) {
  const timestamp = liveState.quote?.receivedAt

  if (!timestamp) {
    return null
  }

  const updatedAt = formatMarketChartDateTime(timestamp, localization)

  if (!updatedAt) {
    return null
  }

  return {
    label: localization.formatMessage(
      liveState.quote?.stale ||
        liveState.status?.stale ||
        liveState.status?.state === "STALE"
        ? localization.dictionary.marketCharts.format.updatedAtStale
        : localization.dictionary.marketCharts.format.updatedAt,
      { time: updatedAt }
    ),
    time: localization.formatDateTime(timestamp, {
      hour: "2-digit",
      minute: "2-digit",
    }),
  }
}

function getLiveStatusState(
  liveState: MarketChartLiveRuntimeState
): MarketChartLiveStreamState | null {
  if (liveState.transportState) {
    return liveState.transportState
  }

  const status = liveState.status

  if (!status) {
    return liveState.quote
      ? liveState.quote.stale
        ? "STALE"
        : "SUBSCRIBED"
      : null
  }

  if (
    status.state === "SUBSCRIBED" &&
    (status.stale || liveState.quote?.stale)
  ) {
    return "STALE"
  }

  return status.state
}

function getLiveStatusLabel(
  liveState: MarketChartLiveRuntimeState,
  localization: LocalizationContext
) {
  const live = localization.dictionary.marketCharts.live

  if (liveState.error) {
    return live.error
  }

  const state = getLiveStatusState(liveState)

  switch (state) {
    case "CONNECTING":
      return live.connecting
    case "SUBSCRIBED":
      return live.live
    case "RECONNECTING":
      return live.reconnecting
    case "STALE":
      return live.stale
    case "MARKET_CLOSED":
      return live.marketClosed
    case "ERROR":
      return live.error
    default:
      return null
  }
}

function getLiveStatusTone(liveState: MarketChartLiveRuntimeState) {
  if (liveState.error) {
    return "error" as const
  }

  const state = getLiveStatusState(liveState)

  if (state === "SUBSCRIBED") {
    return "live" as const
  }

  if (
    state === "STALE" ||
    state === "RECONNECTING" ||
    state === "MARKET_CLOSED"
  ) {
    return "stale" as const
  }

  if (state === "ERROR") {
    return "error" as const
  }

  return "pending" as const
}

function createScreenshotFileName(
  symbol: string,
  timeframe: MarketChartTimeframe
) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-")
  const safeSymbol = symbol.replace(/[^a-z0-9-]+/gi, "-").replace(/^-|-$/g, "")

  return `${safeSymbol || "market-chart"}-${timeframe}-${timestamp}.png`
}

function downloadDataUrl(url: string, fileName: string) {
  const link = document.createElement("a")

  link.href = url
  link.download = fileName
  link.rel = "noopener"
  document.body.appendChild(link)
  link.click()
  link.remove()
}

function createMarketChartDrawingState(
  selectedTools: MarketChartDrawingPaletteSelection = DEFAULT_MARKET_CHART_DRAWING_PALETTE_TOOLS
): MarketChartDrawingState {
  return {
    ...DEFAULT_MARKET_CHART_DRAWING_STATE,
    selectedTools: { ...selectedTools },
  }
}

function getAnnotationGroupsSummaryDirection(
  groups: MarketChartAnnotationGroup[]
): MarketChartAnnotationDirection | null {
  const directions = groups
    .map((group) => group.direction)
    .filter(
      (direction): direction is MarketChartAnnotationDirection => !!direction
    )
  const [firstDirection] = directions

  if (!firstDirection) {
    return null
  }

  return directions.every((direction) => direction === firstDirection)
    ? firstDirection
    : "MIXED"
}

function SignalEngineSwitch({
  id,
  checked,
  disabled,
  onChange,
}: {
  id: string
  checked: boolean
  disabled: boolean
  onChange: (checked: boolean) => void
}) {
  const { dictionary } = useLocalization()
  return (
    <Field
      orientation="horizontal"
      className="w-auto gap-2 rounded-md border px-2 py-1"
    >
      <FieldLabel htmlFor={id}>
        {dictionary.marketCharts.signalEngine.toggle}
      </FieldLabel>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    </Field>
  )
}

function MarketChartTopToolbar({
  presets,
  editorRef,
  activeIndicators,
  annotationLayerEnabled,
  calendarPanelOpen,
  calendarPanelId,
  alertToggle,
  mobileCalendarButtonRef,
  calendarLayerEnabled,
  selectedCalendarImpacts,
  errors,
  hasCandles,
  hasWatchlistAssets,
  isBusy,
  isFullscreen,
  phase,
  canUseSignalEngine,
  signalEngineEnabled,
  volumeAvailable,
  selection,
  selectedAsset,
  timeframeLabels,
  watchlistAssets,
  watchlistError,
  onAnnotationLayerChange,
  onCalendarPanelToggle,
  onCalendarLayerChange,
  onCalendarImpactChange,
  onAssetChange,
  onAskAboutChart,
  onFullscreenToggle,
  getIndicatorEditorData,
  onIndicatorChange,
  onScreenshot,
  onTimeframeChange,
  onSignalEngineChange,
}: {
  presets?: PresetController
  editorRef: React.Ref<(id: string) => void>
  activeIndicators: IndicatorConfig[]
  annotationLayerEnabled: boolean
  calendarPanelOpen: boolean
  alertToggle?: React.ReactNode
  calendarPanelId: string
  mobileCalendarButtonRef: RefObject<HTMLButtonElement | null>
  calendarLayerEnabled: boolean
  selectedCalendarImpacts: EconomicCalendarImpactLevel[]
  errors: FormErrors
  hasCandles: boolean
  hasWatchlistAssets: boolean
  isBusy: boolean
  isFullscreen: boolean
  phase: WorkbenchPhase
  canUseSignalEngine: boolean
  signalEngineEnabled: boolean
  volumeAvailable: boolean
  selection: MarketChartSelectionState
  selectedAsset: WorkspaceWatchlistAssetListItemResponse | null
  timeframeLabels: Record<MarketChartTimeframe, string>
  watchlistAssets: WorkspaceWatchlistAssetListItemResponse[]
  watchlistError: string | null
  onAnnotationLayerChange: (checked: boolean) => void
  onCalendarPanelToggle: () => void
  onCalendarLayerChange: (checked: boolean) => void
  onCalendarImpactChange: (
    impact: EconomicCalendarImpactLevel,
    checked: boolean
  ) => void
  onAssetChange: (value: string) => void
  onAskAboutChart?: () => void
  onFullscreenToggle: () => void
  getIndicatorEditorData: (id: string) => IndicatorEditorData | null
  onIndicatorChange: (indicators: IndicatorConfig[]) => void
  onScreenshot: () => void
  onTimeframeChange: (value: MarketChartTimeframe) => void
  onSignalEngineChange: (checked: boolean) => void
}) {
  const { dictionary } = useLocalization()
  const [mobileActionsOpen, setMobileActionsOpen] = useState(false)
  const [eventSettingsOpen, setEventSettingsOpen] = useState(false)
  const [indicatorSettingsOpen, setIndicatorSettingsOpen] = useState(false)
  const [mobileSubmenu, setMobileSubmenu] = useState<
    "events" | "indicators" | null
  >(null)
  const [mobileActionsAnchor, setMobileActionsAnchor] =
    useState<HTMLButtonElement | null>(null)
  const mobileSubmenuFocusReturnRef = useRef(false)
  const hasChartData = phase === "success" && hasCandles
  const controlsDisabled = !!watchlistError || !hasWatchlistAssets
  const chartCommandsDisabled = isBusy || !!watchlistError || !hasChartData
  const indicatorLabels = dictionary.marketCharts.indicators
  const indicatorButtonContent = (
    <>
      <ChartSpline className="size-4" data-icon="inline-start" />
      {dictionary.marketCharts.controls.indicatorLabel}
      {activeIndicators.length > 0 && (
        <Badge
          variant="info"
          className="ml-0.5 h-4.5 min-w-4.5 rounded-full px-1 text-[11px] leading-none font-semibold tabular-nums"
        >
          {activeIndicators.length}
        </Badge>
      )}
    </>
  )

  function openMobileSubmenu(submenu: "events" | "indicators") {
    mobileSubmenuFocusReturnRef.current = true
    setMobileActionsOpen(false)
    setMobileSubmenu(submenu)

    if (submenu === "events") setEventSettingsOpen(true)
    if (submenu === "indicators") setIndicatorSettingsOpen(true)
  }

  function getMobileSubmenuFinalFocus() {
    if (!mobileSubmenuFocusReturnRef.current) return true

    mobileSubmenuFocusReturnRef.current = false
    return mobileActionsAnchor ?? true
  }

  return (
    <div
      data-testid="market-chart-toolbar"
      className="@container/toolbar border-b bg-card p-2"
    >
      <div className="flex items-center gap-1">
        <Field
          className="min-w-0 flex-auto gap-1 md:max-w-72 min-[90rem]:max-w-80"
          data-invalid={!!errors.assetId}
        >
          <FieldLabel htmlFor="market-chart-asset" className="sr-only">
            {dictionary.marketCharts.controls.assetLabel}
          </FieldLabel>
          <Select
            items={watchlistAssets.map((asset) => ({
              value: String(asset.assetId),
              label: `${asset.assetSymbol} - ${asset.assetName}`,
            }))}
            value={selection.assetId}
            onValueChange={(value) => {
              if (value !== null) {
                onAssetChange(value)
              }
            }}
            disabled={controlsDisabled}
          >
            <SelectTrigger
              id="market-chart-asset"
              aria-invalid={errors.assetId ? true : undefined}
              className="w-full"
              size="sm"
            >
              <SelectValue
                placeholder={dictionary.marketCharts.controls.assetPlaceholder}
              />
            </SelectTrigger>
            <SelectContentInOverlay>
              <SelectGroup>
                {watchlistAssets.map((asset) => (
                  <SelectItem key={asset.assetId} value={String(asset.assetId)}>
                    {asset.assetSymbol} - {asset.assetName}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContentInOverlay>
          </Select>
          <FieldError>{errors.assetId}</FieldError>
        </Field>

        <Separator
          orientation="vertical"
          className="hidden min-[1440px]:@min-[70rem]/toolbar:block"
        />

        <div className="flex shrink-0 grow items-center gap-1">
          <Field
            className="w-20 shrink-0 gap-1 min-[1440px]:@min-[70rem]/toolbar:w-fit"
            data-invalid={!!errors.timeframe}
          >
            <FieldLabel id="market-chart-timeframe-label" className="sr-only">
              {dictionary.marketCharts.controls.timeframeLabel}
            </FieldLabel>
            <Select
              items={MARKET_CHART_TIMEFRAMES.map((timeframe) => ({
                value: timeframe,
                label: MARKET_CHART_TIMEFRAME_SHORT_LABELS[timeframe],
              }))}
              value={selection.timeframe}
              onValueChange={(value) => {
                if (value !== null && isMarketChartTimeframe(value)) {
                  onTimeframeChange(value)
                }
              }}
              disabled={controlsDisabled}
            >
              <SelectTrigger
                id="market-chart-timeframe-selector"
                aria-labelledby="market-chart-timeframe-label"
                className="w-full min-[1440px]:@min-[70rem]/toolbar:hidden"
                size="sm"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContentInOverlay>
                <SelectGroup>
                  {MARKET_CHART_TIMEFRAMES.map((timeframe) => (
                    <SelectItem
                      key={timeframe}
                      value={timeframe}
                      aria-label={timeframeLabels[timeframe]}
                    >
                      {MARKET_CHART_TIMEFRAME_SHORT_LABELS[timeframe]}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContentInOverlay>
            </Select>
            <ToggleGroup
              multiple={false}
              variant="outline"
              size="sm"
              spacing={1}
              value={[selection.timeframe]}
              aria-labelledby="market-chart-timeframe-label"
              className="hidden min-[1440px]:@min-[70rem]/toolbar:flex"
              onValueChange={(values) => {
                const value = values[0]

                if (isMarketChartTimeframe(value)) {
                  onTimeframeChange(value)
                }
              }}
            >
              {MARKET_CHART_TIMEFRAMES.map((timeframe) => (
                <ToggleGroupItem
                  key={timeframe}
                  value={timeframe}
                  disabled={controlsDisabled}
                  aria-label={timeframeLabels[timeframe]}
                >
                  {MARKET_CHART_TIMEFRAME_SHORT_LABELS[timeframe]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <FieldError>{errors.timeframe}</FieldError>
          </Field>

          <Button
            ref={mobileCalendarButtonRef}
            type="button"
            variant={calendarPanelOpen ? "secondary" : "outline"}
            size="icon-sm"
            className="ml-auto min-[768px]:hidden"
            aria-label={dictionary.marketCharts.calendar.legendLabel}
            aria-expanded={calendarPanelOpen}
            aria-controls={calendarPanelId}
            onClick={onCalendarPanelToggle}
          >
            <CalendarDays aria-hidden="true" />
          </Button>
          {alertToggle && <div className="md:hidden">{alertToggle}</div>}

          <Separator
            orientation="vertical"
            className="hidden min-[1440px]:@min-[70rem]/toolbar:block"
          />

          <div className="hidden items-center gap-1 whitespace-nowrap md:@min-[42rem]/toolbar:flex">
            <Popover
              open={eventSettingsOpen}
              onOpenChange={(open) => {
                setEventSettingsOpen(open)
                if (!open) setMobileSubmenu(null)
              }}
            >
              <PopoverTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBusy || !!watchlistError || !selectedAsset}
                    aria-label={
                      dictionary.marketCharts.controls.eventSettingsAria
                    }
                  />
                }
              >
                <CalendarCog data-icon="inline-start" />
                {dictionary.marketCharts.controls.annotationsLabel}
              </PopoverTrigger>
              <PopoverContentInOverlay
                align="start"
                anchor={
                  mobileSubmenu === "events" ? mobileActionsAnchor : undefined
                }
                className="w-[min(18rem,calc(100vw_-_1.5rem))]"
                finalFocus={getMobileSubmenuFinalFocus}
              >
                <PopoverHeader>
                  <PopoverTitle>
                    {dictionary.marketCharts.controls.eventSettingsTitle}
                  </PopoverTitle>
                  <PopoverDescription>
                    {dictionary.marketCharts.controls.eventSettingsDescription}
                  </PopoverDescription>
                </PopoverHeader>

                <Item variant="muted" size="sm">
                  <FieldSet className="w-full">
                    <FieldLegend variant="label" className="sr-only">
                      {dictionary.marketCharts.controls.annotationsLabel}
                    </FieldLegend>
                    <Field orientation="horizontal">
                      <FieldLabel htmlFor="market-chart-event-settings-annotations">
                        {dictionary.marketCharts.controls.annotationsLabel}
                      </FieldLabel>
                      <Switch
                        id="market-chart-event-settings-annotations"
                        checked={annotationLayerEnabled}
                        onCheckedChange={onAnnotationLayerChange}
                      />
                    </Field>
                  </FieldSet>
                </Item>

                <Item variant="muted" size="sm">
                  <FieldSet className="w-full gap-4">
                    <FieldLegend variant="label" className="sr-only">
                      {dictionary.marketCharts.calendar.showOnChart}
                    </FieldLegend>
                    <Field orientation="horizontal">
                      <FieldLabel htmlFor="market-chart-event-settings-calendar">
                        {dictionary.marketCharts.calendar.showOnChart}
                      </FieldLabel>
                      <Switch
                        id="market-chart-event-settings-calendar"
                        checked={calendarLayerEnabled}
                        onCheckedChange={onCalendarLayerChange}
                      />
                    </Field>

                    <div>
                      <div className="border-l pl-3">
                        <FieldSet className="gap-3">
                          <FieldLegend className="sr-only">
                            {dictionary.marketCharts.controls.impactFilterLabel}
                          </FieldLegend>
                          <FieldDescription>
                            {dictionary.marketCharts.controls.impactFilterLabel}
                          </FieldDescription>
                          <FieldGroup data-slot="checkbox-group">
                            {ECONOMIC_CALENDAR_IMPACT_LEVELS.map((impact) => {
                              const id = `market-chart-event-settings-impact-${impact.toLowerCase()}`

                              return (
                                <Field
                                  key={impact}
                                  orientation="horizontal"
                                  className="w-fit"
                                >
                                  <Checkbox
                                    id={id}
                                    checked={selectedCalendarImpacts.includes(
                                      impact
                                    )}
                                    onCheckedChange={(checked) =>
                                      onCalendarImpactChange(
                                        impact,
                                        checked === true
                                      )
                                    }
                                  />
                                  <FieldLabel htmlFor={id}>
                                    {
                                      dictionary.marketCharts.controls
                                        .impactOptionLabels[impact]
                                    }
                                  </FieldLabel>
                                </Field>
                              )
                            })}
                          </FieldGroup>
                        </FieldSet>
                      </div>
                    </div>
                  </FieldSet>
                </Item>
              </PopoverContentInOverlay>
            </Popover>

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-haspopup="dialog"
                    disabled={chartCommandsDisabled}
                    onClick={() => setIndicatorSettingsOpen(true)}
                  />
                }
              >
                {indicatorButtonContent}
              </TooltipTrigger>
              <TooltipContentInOverlay side="bottom" className="max-w-xs">
                {activeIndicators.length === 0 ? (
                  dictionary.marketCharts.controls.indicatorAria
                ) : (
                  <>
                    <p className="font-medium">{indicatorLabels.activeTitle}</p>
                    <ul className="mt-1 max-h-[40dvh] space-y-0.5 overflow-y-auto tabular-nums">
                      {activeIndicators.map(
                        ({ id, name, calcParams, visible }) => {
                          const reason = unavailable(name, volumeAvailable)
                          return (
                            <li key={id}>
                              {name}
                              {calcParams.length > 0 &&
                                ` (${calcParams.join(", ")})`}
                              {reason
                                ? ` · ${indicatorLabels[reason]}`
                                : !visible && ` · ${indicatorLabels.hidden}`}
                            </li>
                          )
                        }
                      )}
                    </ul>
                  </>
                )}
              </TooltipContentInOverlay>
            </Tooltip>
            <IndicatorDialog
              presets={presets}
              editorRef={editorRef}
              open={indicatorSettingsOpen}
              onOpenChange={(open) => {
                setIndicatorSettingsOpen(open)
                if (!open) setMobileSubmenu(null)
              }}
              finalFocus={getMobileSubmenuFinalFocus}
              items={activeIndicators}
              volume={volumeAvailable}
              onChange={onIndicatorChange}
              getEditor={getIndicatorEditorData}
            />

            {canUseSignalEngine ? (
              <SignalEngineSwitch
                id="market-chart-signal-engine"
                checked={signalEngineEnabled}
                disabled={!selectedAsset}
                onChange={onSignalEngineChange}
              />
            ) : null}

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon-sm"
                    disabled={chartCommandsDisabled}
                    onClick={onScreenshot}
                    aria-label={dictionary.marketCharts.controls.screenshotAria}
                  />
                }
              >
                <Camera />
              </TooltipTrigger>
              <TooltipContentInOverlay>
                {dictionary.marketCharts.controls.screenshotLabel}
              </TooltipContentInOverlay>
            </Tooltip>

            {onAskAboutChart ? (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      disabled={chartCommandsDisabled}
                      onClick={onAskAboutChart}
                      aria-label={
                        dictionary.marketCharts.controls.askAboutChart
                      }
                    />
                  }
                >
                  <Sparkles aria-hidden="true" />
                </TooltipTrigger>
                <TooltipContentInOverlay>
                  {dictionary.marketCharts.controls.askAboutChart}
                </TooltipContentInOverlay>
              </Tooltip>
            ) : null}

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon-sm"
                    onClick={onFullscreenToggle}
                    disabled={!!watchlistError}
                    aria-label={
                      isFullscreen
                        ? dictionary.marketCharts.controls.exitFullscreenAria
                        : dictionary.marketCharts.controls.fullscreenAria
                    }
                  />
                }
              >
                {isFullscreen ? <Minimize /> : <Maximize />}
              </TooltipTrigger>
              <TooltipContentInOverlay>
                {isFullscreen
                  ? dictionary.marketCharts.controls.exitFullscreenLabel
                  : dictionary.marketCharts.controls.fullscreenLabel}
              </TooltipContentInOverlay>
            </Tooltip>
          </div>

          <Popover open={mobileActionsOpen} onOpenChange={setMobileActionsOpen}>
            <PopoverTrigger
              render={
                <Button
                  ref={setMobileActionsAnchor}
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label={dictionary.marketCharts.controls.moreActions}
                  className="md:ml-auto md:@min-[42rem]/toolbar:hidden"
                />
              }
            >
              <Ellipsis />
            </PopoverTrigger>
            <PopoverContentInOverlay
              align="end"
              className="w-[min(18rem,calc(100vw_-_1.5rem))]"
            >
              <PopoverHeader>
                <PopoverTitle>
                  {dictionary.marketCharts.controls.moreActions}
                </PopoverTitle>
              </PopoverHeader>
              <div className="flex flex-col gap-1">
                {onAskAboutChart ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="justify-start"
                    disabled={chartCommandsDisabled}
                    aria-label={dictionary.marketCharts.controls.askAboutChart}
                    onClick={() => {
                      setMobileActionsOpen(false)
                      onAskAboutChart()
                    }}
                  >
                    <Sparkles data-icon="inline-start" aria-hidden="true" />
                    {dictionary.marketCharts.controls.askAboutChart}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="justify-start"
                  disabled={isBusy || !!watchlistError || !selectedAsset}
                  aria-label={
                    dictionary.marketCharts.controls.eventSettingsAria
                  }
                  onClick={() => openMobileSubmenu("events")}
                >
                  <CalendarCog data-icon="inline-start" />
                  {dictionary.marketCharts.controls.annotationsLabel}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="justify-start"
                  disabled={chartCommandsDisabled}
                  aria-haspopup="dialog"
                  aria-label={dictionary.marketCharts.controls.indicatorAria}
                  aria-description={
                    activeIndicators.length
                      ? `${indicatorLabels.activeTitle} (${activeIndicators.length})`
                      : undefined
                  }
                  onClick={() => openMobileSubmenu("indicators")}
                >
                  {indicatorButtonContent}
                </Button>
                {canUseSignalEngine ? (
                  <SignalEngineSwitch
                    id="market-chart-signal-engine-mobile"
                    checked={signalEngineEnabled}
                    disabled={!selectedAsset}
                    onChange={onSignalEngineChange}
                  />
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="justify-start"
                  disabled={chartCommandsDisabled}
                  aria-label={dictionary.marketCharts.controls.screenshotAria}
                  onClick={() => {
                    setMobileActionsOpen(false)
                    onScreenshot()
                  }}
                >
                  <Camera data-icon="inline-start" />
                  {dictionary.marketCharts.controls.screenshotLabel}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="justify-start"
                  disabled={!!watchlistError}
                  aria-label={
                    isFullscreen
                      ? dictionary.marketCharts.controls.exitFullscreenAria
                      : dictionary.marketCharts.controls.fullscreenAria
                  }
                  onClick={() => {
                    setMobileActionsOpen(false)
                    onFullscreenToggle()
                  }}
                >
                  {isFullscreen ? (
                    <Minimize data-icon="inline-start" />
                  ) : (
                    <Maximize data-icon="inline-start" />
                  )}
                  {isFullscreen
                    ? dictionary.marketCharts.controls.exitFullscreenLabel
                    : dictionary.marketCharts.controls.fullscreenLabel}
                </Button>
              </div>
            </PopoverContentInOverlay>
          </Popover>
        </div>
      </div>
    </div>
  )
}

export interface ChartAlertSlot {
  drawingGuard?: (guard: ((proceed: () => void) => void) | null) => void
  live?: import("./alerts/live-chart").ChartAlerts
  toggle: React.ReactNode
  panel: React.ReactNode
  formOpen?: boolean
  overlay?: React.ReactNode
  calendarOpen: boolean
  onCalendarChange: (open: boolean) => void
  onClearFocus: () => void
}

function ChartSurface({
  alerts,
  annotationLayerEnabled,
  annotationLoadError,
  annotationLoading,
  annotationGroups,
  calendarEventGroups,
  calendarEvents,
  nextCalendarEvents,
  calendarMarkerEvents,
  calendarLayerEnabled,
  selectedCalendarImpacts,
  calendarHistoryLoadError,
  calendarHistoryLoading,
  hasCurrentRange,
  futureCalendarLoadError,
  calendarLoadedAt,
  calendarLoading,
  currentCalendarTimestamp,
  warmAnnotationGroups,
  data,
  error,
  errors,
  freshness,
  liveCandle,
  liveQuote,
  liveQuoteIsLive,
  isBusy,
  liveStatusLabel,
  liveStatusTone,
  phase,
  dataVersion,
  selection,
  selectedAsset,
  quickDetailEntity,
  onAnnotationEventOpen,
  selectedAnnotationGroup,
  onAnnotationRetry,
  timeframeLabels,
  watchlistAssets,
  watchlistError,
  indicatorUserId,
  workspaceId,
  hasWatchlistAssets,
  onAnnotationClose,
  onAnnotationLayerChange,
  onAnnotationSelect,
  onQuickDetailClose,
  onCalendarLayerChange,
  onCalendarImpactChange,
  onCalendarHistoryRetry,
  onCalendarRetry,
  onAssetChange,
  onLoadedDataChange,
  onLoadOlderCandles,
  onRetry,
  onTimeframeChange,
}: {
  alerts?: ChartAlertSlot
  annotationLayerEnabled: boolean
  annotationLoadError: string | null
  annotationLoading: boolean
  annotationGroups: MarketChartAnnotationGroup[]
  calendarEventGroups: MarketChartEconomicCalendarEventGroup[]
  calendarEvents: MarketChartEconomicCalendarEventResponse[]
  nextCalendarEvents: MarketChartEconomicCalendarEventResponse[]
  calendarMarkerEvents: MarketChartEconomicCalendarEventResponse[]
  calendarLayerEnabled: boolean
  selectedCalendarImpacts: EconomicCalendarImpactLevel[]
  calendarHistoryLoadError: string | null
  calendarHistoryLoading: boolean
  hasCurrentRange: boolean
  futureCalendarLoadError: string | null
  calendarLoadedAt: string | null
  calendarLoading: boolean
  currentCalendarTimestamp: number
  warmAnnotationGroups: MarketChartAnnotationGroup[]
  dataVersion: number
  data: MarketChartDisplayData | null
  error: string | null
  errors: FormErrors
  freshness: ReturnType<typeof getFreshnessMetadata>
  liveCandle: MarketChartCandleItemResponse | null
  liveQuote: MarketChartLiveQuoteResponse | null
  liveQuoteIsLive: boolean
  isBusy: boolean
  liveStatusLabel: string | null
  liveStatusTone: "error" | "live" | "pending" | "stale"
  phase: WorkbenchPhase
  selection: MarketChartSelectionState
  selectedAsset: WorkspaceWatchlistAssetListItemResponse | null
  quickDetailEntity: LocalQuickDetailEntity | null
  onAnnotationEventOpen: (eventId: number, triggerKey: string) => void
  selectedAnnotationGroup: MarketChartAnnotationGroup | null
  onAnnotationRetry: () => void
  timeframeLabels: Record<MarketChartTimeframe, string>
  watchlistAssets: WorkspaceWatchlistAssetListItemResponse[]
  watchlistError: string | null
  indicatorUserId?: number
  workspaceId?: number | null
  hasWatchlistAssets: boolean
  onAnnotationClose: () => void
  onAnnotationLayerChange: (checked: boolean) => void
  onAnnotationSelect: (groupId: string) => void
  onQuickDetailClose: () => void
  onCalendarLayerChange: (checked: boolean) => void
  onCalendarImpactChange: (
    impact: EconomicCalendarImpactLevel,
    checked: boolean
  ) => void
  onCalendarHistoryRetry: () => void
  onCalendarRetry: () => void
  onAssetChange: (value: string) => void
  onLoadedDataChange: (data: MarketChartLoadedData) => void
  onLoadOlderCandles: (
    request: MarketChartCandleRequest
  ) => Promise<ActionResult<MarketChartLoadedData>>
  onRetry: () => void
  onTimeframeChange: (value: MarketChartTimeframe) => void
}) {
  const localization = useLocalization()
  const { dictionary, formatMessage } = localization
  const router = useRouter()
  const isMobile = useIsMobile()
  const canExecuteMarketQuery = useHasAnyPermission(
    MARKET_QUERY_EXECUTE_PERMISSIONS
  )
  const canUseSignalEngine = useHasPermission(SIGNAL_ENGINE_USE_PERMISSION)
  const [signalEngineEnabled, setSignalEngineEnabled] = useState(false)
  const [localCalendarOpen, setLocalCalendarOpen] = useState(false)
  const calendarPanelOpen = alerts?.calendarOpen ?? localCalendarOpen
  const setCalendarPanelOpen = alerts?.onCalendarChange ?? setLocalCalendarOpen
  const [calendarSelection, setCalendarSelection] = useState<{
    event: MarketChartEconomicCalendarEventResponse
    source: "list" | "marker" | "next"
  } | null>(null)
  const mobileCalendarButtonRef = useRef<HTMLButtonElement | null>(null)
  const desktopCalendarButtonRef = useRef<HTMLButtonElement | null>(null)
  const previousCalendarAssetIdRef = useRef(selectedAsset?.assetId ?? null)
  const [candlePaneLayout, setCandlePaneLayout] = useState<CandlePaneLayout>()
  const chartCanvasRef = useRef<MarketChartCanvasHandle | null>(null)
  const sourceTabIdRef = useRef<string | null>(null)
  const drawingContext = useMemo(
    () => ({
      workspaceId: workspaceId ?? 0,
      assetId: selectedAsset?.assetId ?? 0,
      timeframe: selection.timeframe,
    }),
    [selectedAsset?.assetId, selection.timeframe, workspaceId]
  )
  const drawingQueue = useMemo(
    () =>
      new MarketChartDrawingPersistenceQueue(drawingContext, {
        load: getMarketChartDrawingSet,
        create: createMarketChartDrawing,
        update: updateMarketChartDrawing,
        delete: deleteMarketChartDrawing,
        clear: clearMarketChartDrawings,
      }),
    [drawingContext]
  )
  const drawingSnapshot = useSyncExternalStore(
    drawingQueue.subscribe,
    drawingQueue.getSnapshot,
    drawingQueue.getSnapshot
  )
  const drawingContextKey =
    workspaceId && selectedAsset
      ? createMarketChartDrawingContextKey({
          workspaceId,
          assetId: selectedAsset.assetId,
          timeframe: selection.timeframe,
        })
      : null
  let drawingStatus: React.ReactNode
  if (drawingContextKey && drawingSnapshot.loadState === "loading") {
    drawingStatus = (
      <Badge variant="secondary">
        {dictionary.marketCharts.drawings.loading}
      </Badge>
    )
  } else if (drawingSnapshot.isSaving) {
    drawingStatus = (
      <Badge variant="secondary">
        {dictionary.marketCharts.drawings.saving}
      </Badge>
    )
  } else if (
    drawingSnapshot.loadState === "ready" &&
    drawingSnapshot.hasSavedChanges &&
    !drawingSnapshot.hasUnsavedChanges
  ) {
    drawingStatus = (
      <Badge variant="success">{dictionary.marketCharts.drawings.saved}</Badge>
    )
  }
  const lastAskContextKeyRef = useRef<string | null>(null)
  const hasCurrentAskChart =
    !!workspaceId &&
    !!selectedAsset &&
    phase === "success" &&
    data?.asset.id === selectedAsset.assetId &&
    data.timeframe === selection.timeframe &&
    data.candles.length > 0

  const publishAskChartContext = useCallback(
    (action: "open" | "update") => {
      if (!hasCurrentAskChart || !workspaceId || !selectedAsset) return

      const getVisibleTimeRange = () =>
        chartCanvasRef.current?.getVisibleTimeRange() ?? null
      if (!sourceTabIdRef.current) {
        sourceTabIdRef.current = crypto.randomUUID()
      }
      const getDrawingContext = () => {
        const snapshot = drawingQueue.getSnapshot()
        if (
          !drawingContextKey ||
          snapshot.contextKey !== drawingContextKey ||
          snapshot.loadState !== "ready"
        ) {
          return null
        }

        const drawingContext =
          chartCanvasRef.current?.getDrawingContextSnapshot(
            snapshot.drawings
          ) ?? null

        return {
          ...(drawingContext ?? {}),
          ...(snapshot.revision !== null
            ? { drawingSetRevision: snapshot.revision }
            : {}),
        }
      }
      const visibleRange = getVisibleTimeRange()
      dispatchMarketChartAskContext({
        action,
        context: {
          workspaceId,
          assetId: selectedAsset.assetId,
          assetSymbol: selectedAsset.assetSymbol,
          timeframe: selection.timeframe,
          sourceTabId: sourceTabIdRef.current,
          ...(visibleRange ?? {}),
        },
        getVisibleTimeRange,
        getDrawingContext,
      })
    },
    [
      drawingContextKey,
      drawingQueue,
      hasCurrentAskChart,
      selectedAsset,
      selection.timeframe,
      workspaceId,
    ]
  )
  const handleVisibleRangeChange = useCallback(() => {
    publishAskChartContext("update")
  }, [publishAskChartContext])
  const handleAskAboutChart = useCallback(() => {
    publishAskChartContext("open")
  }, [publishAskChartContext])

  useEffect(() => {
    return () => {
      if (sourceTabIdRef.current) {
        dispatchMarketChartAskContext({
          action: "close",
          sourceTabId: sourceTabIdRef.current,
        })
      }
    }
  }, [])

  useEffect(() => {
    const contextKey =
      workspaceId && selectedAsset
        ? `${workspaceId}:${selectedAsset.assetId}:${selection.timeframe}`
        : null

    const sourceTabId = sourceTabIdRef.current
    if (
      contextKey &&
      (contextKey !== lastAskContextKeyRef.current || !hasCurrentAskChart)
    ) {
      lastAskContextKeyRef.current = contextKey
      if (sourceTabId) {
        dispatchMarketChartAskContext({ action: "pending", sourceTabId })
      }
    }

    if (hasCurrentAskChart) {
      publishAskChartContext("update")
    }
  }, [
    hasCurrentAskChart,
    publishAskChartContext,
    selectedAsset,
    selection.timeframe,
    workspaceId,
  ])

  const canLoadDrawingSet = !!workspaceId && !!selectedAsset
  const [isDrawingLeaveDialogOpen, setIsDrawingLeaveDialogOpen] =
    useState(false)
  const [pendingDrawingLeave, setPendingDrawingLeave] = useState<
    (() => void) | null
  >(null)
  const skipDrawingPopNavigationRef = useRef(false)
  const [dismissedDrawingConflictKey, setDismissedDrawingConflictKey] =
    useState<string | null>(null)
  const drawingConflictKey = drawingSnapshot.conflict
    ? `${drawingSnapshot.conflict.overlayId}:${drawingSnapshot.conflict.latestDrawing?.version ?? (drawingSnapshot.conflict.latestLoaded ? "deleted" : "loading")}:${JSON.stringify(drawingSnapshot.conflict.localData)}`
    : null
  const isDrawingConflictDialogOpen =
    !!drawingConflictKey && drawingConflictKey !== dismissedDrawingConflictKey
  const renderDrawingConflictPreview = (
    drawing: MarketChartDrawingData,
    compareTo: MarketChartDrawingData | null
  ) => {
    const drawingLabels = dictionary.marketCharts.drawings
    const anchors = drawing.points
      .map((point, index) =>
        formatMessage(drawingLabels.anchorPosition, {
          index: localization.formatNumber(index + 1),
          price: formatMarketChartPrice(
            point.price,
            data?.asset.pricePrecision,
            localization.formatNumber
          ),
          time: localization.formatDateTime(
            point.timestamp,
            MARKET_CHART_DRAWING_POSITION_DATE_TIME_OPTIONS,
            dictionary.marketCharts.format.notAvailable
          ),
        })
      )
      .join("; ")

    return (
      <MarketChartDrawingConflictPreview
        compareTo={compareTo}
        data={drawing}
        labels={{
          anchorCount: formatMessage(drawingLabels.anchorCount, {
            count: drawing.points.length,
          }),
          color: `${drawingLabels.colorLabel}: ${drawingLabels.colors[drawing.style.color]}`,
          geometryDescription: formatMessage(
            drawingLabels.geometryDescription,
            { anchors }
          ),
          size: formatMessage(drawingLabels.selectedSize, {
            size: drawing.style.size,
          }),
          tool: drawingLabels.tools[drawing.tool],
        }}
      />
    )
  }

  const requestDrawingLeave = useCallback(
    (proceed: () => void) => {
      if (!drawingSnapshot.hasUnsavedChanges) {
        proceed()
        return
      }

      if (drawingConflictKey) {
        setDismissedDrawingConflictKey(drawingConflictKey)
      }
      setPendingDrawingLeave(() => proceed)
      setIsDrawingLeaveDialogOpen(true)
    },
    [drawingConflictKey, drawingSnapshot.hasUnsavedChanges]
  )

  useImperativeHandle(alerts?.drawingGuard, () => requestDrawingLeave, [
    requestDrawingLeave,
  ])
  const selectedAssetId = selectedAsset?.assetId

  useEffect(() => {
    drawingQueue.setCallbacks({
      onMetadataChange(overlayId, metadata) {
        chartCanvasRef.current?.setDrawingPersistenceMetadata(
          overlayId,
          metadata
        )
      },
      onReplaceDrawing(overlayId, drawing) {
        chartCanvasRef.current?.replaceDrawing(overlayId, drawing)
      },
    })
  }, [drawingQueue])

  useEffect(() => {
    if (!canLoadDrawingSet) return

    drawingQueue.activate()
    void drawingQueue.load()
    return () => drawingQueue.dispose()
  }, [canLoadDrawingSet, drawingQueue])

  useEffect(() => {
    if (phase !== "success" || selectedAssetId === undefined || !workspaceId) {
      return
    }

    let active = true
    const stream = openMarketChartDrawingLiveStream({
      assetId: selectedAssetId,
      timeframe: selection.timeframe,
      workspaceId,
      onDrawingChanged(event) {
        if (!active) return
        drawingQueue.acceptChangedDrawing(event)
      },
      onDrawingCreated(event) {
        if (!active) return
        drawingQueue.acceptCreatedDrawing(event)
      },
      onInvalidEvent() {
        if (!active) return
        void drawingQueue.load({ hydrate: false, silent: true })
      },
      onOpen() {
        if (!active) return
        void drawingQueue.load({ hydrate: false, silent: true })
      },
    })

    return () => {
      active = false
      stream.close()
    }
  }, [drawingQueue, phase, selectedAssetId, selection.timeframe, workspaceId])

  useEffect(() => {
    function handleConversationDrawingResult(event: Event) {
      const result = marketConversationDrawingResultSchema.safeParse(
        (event as CustomEvent<unknown>).detail
      )
      if (!result.success) return

      const drawingResult = result.data
      if (
        !workspaceId ||
        !selectedAsset ||
        drawingResult.targetChart.workspaceId !== workspaceId ||
        drawingResult.targetChart.assetId !== selectedAsset.assetId ||
        drawingResult.targetChart.timeframe !== selection.timeframe
      ) {
        return
      }

      void drawingQueue.refreshFromConversationResult(
        drawingResult.savedDrawings
      )
    }

    window.addEventListener(
      MARKET_CONVERSATION_DRAWING_RESULT_EVENT,
      handleConversationDrawingResult
    )
    return () =>
      window.removeEventListener(
        MARKET_CONVERSATION_DRAWING_RESULT_EVENT,
        handleConversationDrawingResult
      )
  }, [drawingQueue, selectedAsset, selection.timeframe, workspaceId])

  useEffect(() => {
    const chartHref = window.location.href
    const chartHistoryState = window.history.state

    function handleWorkspaceChangeRequest(event: Event) {
      if (!drawingSnapshot.hasUnsavedChanges) return

      const requestEvent = event as CustomEvent<WorkspaceChangeRequest>
      event.preventDefault()
      requestDrawingLeave(requestEvent.detail.proceed)
    }

    function handleWatchlistAssetRemovalRequest(event: Event) {
      if (!drawingSnapshot.hasUnsavedChanges || selectedAssetId === undefined) {
        return
      }

      const requestEvent =
        event as CustomEvent<WorkspaceWatchlistAssetRemovalRequest>
      if (
        requestEvent.detail.workspaceId !== workspaceId ||
        !requestEvent.detail.assetIds.includes(selectedAssetId)
      ) {
        return
      }

      event.preventDefault()
      requestDrawingLeave(requestEvent.detail.proceed)
    }

    function handleInternalNavigation(event: MouseEvent) {
      if (
        !drawingSnapshot.hasUnsavedChanges ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return
      }

      const target = event.target
      const link =
        target instanceof Element
          ? target.closest<HTMLAnchorElement>("a[href]")
          : null
      if (!link || link.target === "_blank" || link.hasAttribute("download")) {
        return
      }

      const destination = new URL(link.href, window.location.href)
      if (
        destination.origin !== window.location.origin ||
        destination.href === window.location.href
      ) {
        return
      }

      event.preventDefault()
      requestDrawingLeave(() => {
        router.push(
          `${destination.pathname}${destination.search}${destination.hash}`
        )
      })
    }

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (!drawingSnapshot.hasUnsavedChanges) return
      event.preventDefault()
      event.returnValue = ""
    }

    function handlePopState(event: PopStateEvent) {
      if (skipDrawingPopNavigationRef.current) {
        skipDrawingPopNavigationRef.current = false
        return
      }
      if (!drawingSnapshot.hasUnsavedChanges) return

      event.stopImmediatePropagation()
      window.history.pushState(chartHistoryState, "", chartHref)
      requestDrawingLeave(() => {
        skipDrawingPopNavigationRef.current = true
        window.history.back()
      })
    }

    window.addEventListener("click", handleInternalNavigation, true)
    window.addEventListener("popstate", handlePopState, true)
    window.addEventListener(
      WORKSPACE_CHANGE_REQUESTED_EVENT,
      handleWorkspaceChangeRequest
    )
    window.addEventListener(
      WORKSPACE_WATCHLIST_ASSET_REMOVAL_REQUESTED_EVENT,
      handleWatchlistAssetRemovalRequest
    )
    window.addEventListener("beforeunload", handleBeforeUnload)

    return () => {
      window.removeEventListener("click", handleInternalNavigation, true)
      window.removeEventListener("popstate", handlePopState, true)
      window.removeEventListener(
        WORKSPACE_CHANGE_REQUESTED_EVENT,
        handleWorkspaceChangeRequest
      )
      window.removeEventListener(
        WORKSPACE_WATCHLIST_ASSET_REMOVAL_REQUESTED_EVENT,
        handleWatchlistAssetRemovalRequest
      )
      window.removeEventListener("beforeunload", handleBeforeUnload)
    }
  }, [
    drawingSnapshot.hasUnsavedChanges,
    requestDrawingLeave,
    router,
    selectedAssetId,
    workspaceId,
  ])

  function confirmDrawingLeave() {
    if (drawingSnapshot.isSaving) return

    const proceed = pendingDrawingLeave
    setPendingDrawingLeave(null)
    setIsDrawingLeaveDialogOpen(false)
    proceed?.()
  }
  const [activeOutcomeHoverRange, setActiveOutcomeHoverRange] =
    useState<MarketChartOutcomeHoverRange | null>(null)
  const nextEvent =
    selectedCalendarImpacts.length > 0
      ? getNextMarketChartCalendarEvent({
          currentTimestamp: currentCalendarTimestamp,
          events: nextCalendarEvents,
          lookaheadDays: MARKET_CHART_CALENDAR_LOOKAHEAD_DAYS,
        })
      : null
  const nextEventStatus =
    selectedCalendarImpacts.length === 0
      ? dictionary.marketCharts.calendar.noSelectedImpacts
      : calendarLoading
        ? dictionary.marketCharts.calendar.loadingEvents
        : futureCalendarLoadError ||
          dictionary.marketCharts.calendar.noNextEvent
  const selectedCalendarEventKey =
    calendarSelection &&
    isEconomicCalendarImpactSelected(
      calendarSelection.event.impact,
      selectedCalendarImpacts
    )
      ? getMarketChartCalendarEventKey(calendarSelection.event)
      : null
  const selectedGroup = useMemo(() => {
    if (!calendarSelection || !selectedCalendarEventKey) return []
    if (calendarSelection.source !== "marker") return [calendarSelection.event]
    return (
      calendarEventGroups.find((group) =>
        group.events.some(
          (event) =>
            getMarketChartCalendarEventKey(event) === selectedCalendarEventKey
        )
      )?.events ?? []
    )
  }, [calendarSelection, calendarEventGroups, selectedCalendarEventKey])
  const nextTimestamp =
    nextEvent && getMarketChartCalendarEventTimestamp(nextEvent)
  const countdown =
    nextTimestamp && currentCalendarTimestamp > 0
      ? formatCalendarCountdown(
          nextTimestamp - currentCalendarTimestamp,
          localization
        )
      : undefined
  const upcomingCalendarEvents = useMemo(
    () =>
      getUpcomingMarketChartCalendarEvents({
        currentTimestamp: currentCalendarTimestamp,
        events: calendarEvents,
        lookaheadDays: MARKET_CHART_CALENDAR_LOOKAHEAD_DAYS,
      }),
    [calendarEvents, currentCalendarTimestamp]
  )
  const calendarPanelError = futureCalendarLoadError || calendarHistoryLoadError
  const calendarPanelLoading = calendarLoading || calendarHistoryLoading

  const handleCalendarEventSelect = useCallback(
    (
      event: MarketChartEconomicCalendarEventResponse,
      source: "list" | "marker" | "next"
    ) => {
      setCalendarSelection((previous) =>
        source === "list" &&
        previous?.source === "list" &&
        getMarketChartCalendarEventKey(previous.event) ===
          getMarketChartCalendarEventKey(event)
          ? null
          : { event, source }
      )
      onAnnotationClose()
    },
    [onAnnotationClose]
  )
  const handleCalendarDetailClose = useCallback(
    () => setCalendarSelection(null),
    []
  )

  const handleCalendarPanelClose = useCallback(() => {
    setCalendarSelection(null)
    setCalendarPanelOpen(false)
    const returnTarget = isMobile
      ? mobileCalendarButtonRef.current
      : desktopCalendarButtonRef.current
    returnTarget?.focus()
  }, [isMobile, setCalendarPanelOpen])

  const handleCalendarPanelToggle = useCallback(() => {
    if (calendarPanelOpen) {
      handleCalendarPanelClose()
    } else {
      setCalendarPanelOpen(true)
    }
  }, [calendarPanelOpen, handleCalendarPanelClose, setCalendarPanelOpen])

  useEffect(() => {
    if (previousCalendarAssetIdRef.current === selectedAsset?.assetId) return

    previousCalendarAssetIdRef.current = selectedAsset?.assetId ?? null
    setCalendarSelection(null)
  }, [selectedAsset?.assetId])

  function handleAnnotationClose() {
    setActiveOutcomeHoverRange(null)
    onAnnotationClose()
  }

  function handleOutcomeRangeHover(range: MarketChartOutcomeHoverRange) {
    setActiveOutcomeHoverRange(range)
  }

  function handleOutcomeRangeLeave() {
    setActiveOutcomeHoverRange(null)
  }

  function handleAnnotationSelect(groupId: string) {
    setActiveOutcomeHoverRange(null)
    setCalendarSelection(null)
    onAnnotationSelect(groupId)
  }

  const annotationCloseButtonRef = useRef<HTMLButtonElement>(null)

  function renderAnnotationDetail(
    group: MarketChartAnnotationGroup,
    isMobile: boolean
  ) {
    const colorClassNames = getMarketChartAnnotationColorClassNames(
      group.direction
    )
    const warmEpisode = group.annotations[0]?.warmEpisode
    const eventCountLabel = warmEpisode
      ? formatMessage(dictionary.marketCharts.annotations.eventCount, {
          count: localization.formatNumber(warmEpisode.events.length),
        })
      : formatMessage(dictionary.marketCharts.annotations.eventCount, {
          count: localization.formatNumber(group.annotations.length),
        })

    const title = (
      <>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-xs font-semibold",
            colorClassNames.dot,
            colorClassNames.foreground
          )}
        >
          {warmEpisode
            ? dictionary.marketCharts.annotations.warmEpisodeLabel
            : eventCountLabel}
        </span>
        {warmEpisode ? (
          <span className="text-xs font-medium text-muted-foreground">
            {eventCountLabel}
          </span>
        ) : null}
      </>
    )
    const detail = (
      <MarketChartAnnotationDetail
        group={group}
        fullText={isMobile}
        onEventOpen={(eventId, triggerKey) => {
          handleOutcomeRangeLeave()
          onAnnotationEventOpen(eventId, triggerKey)
        }}
        onOutcomeRangeHover={handleOutcomeRangeHover}
        onOutcomeRangeLeave={handleOutcomeRangeLeave}
      />
    )

    if (isMobile) {
      return (
        <DrawerContentInOverlay
          className="h-dvh max-h-dvh pt-[env(safe-area-inset-top)] motion-reduce:transition-none"
          initialFocus={annotationCloseButtonRef}
        >
          <DrawerHeader className="shrink-0 flex-row items-center justify-between gap-3 border-b px-4 py-2">
            <DrawerTitle className="flex min-w-0 flex-wrap items-center gap-2">
              {title}
            </DrawerTitle>
            <DrawerClose
              render={
                <Button
                  ref={annotationCloseButtonRef}
                  variant="outline"
                  className="min-h-11 shrink-0"
                />
              }
            >
              {dictionary.common.close}
            </DrawerClose>
          </DrawerHeader>
          <div
            role="region"
            aria-label={
              warmEpisode
                ? dictionary.marketCharts.annotations.warmEpisodeLabel
                : dictionary.marketCharts.annotations.eventLabel
            }
            tabIndex={0}
            className="min-h-0 flex-1 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] [overflow-wrap:anywhere] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            {detail}
          </div>
        </DrawerContentInOverlay>
      )
    }

    return (
      <>
        <PopoverHeader className="flex-row items-center justify-between gap-3">
          <PopoverTitle className="flex min-w-0 items-center gap-2">
            {title}
          </PopoverTitle>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={handleAnnotationClose}
            aria-label={dictionary.marketCharts.annotations.closeEventDetails}
          >
            <X />
          </Button>
        </PopoverHeader>
        <Separator />
        <ScrollArea className="max-h-[min(24rem,calc(100vh-11rem))] [&>[data-slot=scroll-area-viewport]]:max-h-[min(24rem,calc(100vh-11rem))]">
          {detail}
        </ScrollArea>
      </>
    )
  }
  const surfaceRef = useRef<HTMLElement | null>(null)
  const [surfaceElement, setSurfaceElement] = useState<HTMLElement | null>(null)
  const setSurfaceRef = useCallback((element: HTMLElement | null) => {
    surfaceRef.current = element
    setSurfaceElement(element)
  }, [])
  const indicatorKey = indicatorUserId
    ? `signapse:market-charts:indicators:v1:${indicatorUserId}`
    : null
  const editorRef = useRef<((id: string) => void) | null>(null)
  const indicatorEdited = useRef(false)
  const undoVersion = useRef(0)
  const [activeIndicators, setActiveIndicators] = useState(() =>
    loadIndicators(indicatorKey)
  )
  const presets = useIndicatorPresets(indicatorUserId, (items) => {
    if (!indicatorEdited.current && !hasStoredIndicators(indicatorKey))
      setActiveIndicators(items)
  })
  useEffect(
    () =>
      onPreferenceGrant(() => {
        const stored = loadIndicators(indicatorKey)
        if (!indicatorEdited.current && hasStoredIndicators(indicatorKey))
          setActiveIndicators(stored)
      }),
    [indicatorKey]
  )
  const [drawingState, setDrawingState] = useState<MarketChartDrawingState>(
    () => createMarketChartDrawingState()
  )
  const [selectedDrawing, setSelectedDrawing] =
    useState<MarketChartDrawingSelection | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)

  const hasCandles = (data?.candles.length ?? 0) > 0 || !!liveCandle
  const volumeAvailable = hasUsableVolumeData(data?.candles, liveCandle)
  const availableActiveIndicators = useMemo(
    () =>
      activeIndicators.filter(
        ({ name }) => !unavailable(name, volumeAvailable)
      ),
    [activeIndicators, volumeAvailable]
  )
  const displaySymbol = getDisplayAssetSymbol(data, selectedAsset, dictionary)

  useEffect(() => {
    function handleFullscreenChange() {
      const fullscreen = document.fullscreenElement === surfaceRef.current

      setIsFullscreen(fullscreen)
      window.requestAnimationFrame(() => {
        chartCanvasRef.current?.resize()
      })
    }

    document.addEventListener("fullscreenchange", handleFullscreenChange)

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange)
    }
  }, [])

  function handleIndicatorChange(indicators: IndicatorConfig[]) {
    const available = indicators.filter(
      ({ name }) => !unavailable(name, volumeAvailable)
    )
    if (
      chartCanvasRef.current?.setIndicators(available) === false &&
      hasCandles
    ) {
      toast.error(dictionary.marketCharts.controls.indicatorUnavailable)
      return
    }
    indicatorEdited.current = true
    undoVersion.current++
    setActiveIndicators(indicators)
    if (indicatorKey)
      try {
        preferenceStore("localStorage")?.setItem(
          indicatorKey,
          JSON.stringify(indicators)
        )
      } catch {
        toast.error(dictionary.marketCharts.indicators.storageError)
      }
  }

  function quickAction(id: string, action: "edit" | "hide" | "remove") {
    const match = activeIndicators.find((item) => item.id === id)
    if (!match) return
    if (action === "edit") {
      editorRef.current?.(id)
      return
    }
    const previous = activeIndicators
    handleIndicatorChange(
      action === "hide"
        ? previous.map((i) => (i.id === id ? { ...i, visible: false } : i))
        : previous.filter((i) => i.id !== id)
    )
    const version = undoVersion.current
    const t = dictionary.marketCharts.presets
    toast((action === "hide" ? t.hidden : t.removed) + " " + match.name, {
      id: "chart-indicator-undo",
      action: {
        label: t.undo,
        onClick: () => {
          if (version === undoVersion.current && chartCanvasRef.current)
            handleIndicatorChange(previous)
        },
      },
    })
  }

  function handleDrawingToolChange(tool: MarketChartDrawingTool | null) {
    setDrawingState((current) => ({
      ...current,
      activeTool: tool,
      selectedTools: tool
        ? {
            ...current.selectedTools,
            [getMarketChartDrawingToolPalette(tool)]: tool,
          }
        : current.selectedTools,
    }))

    if (!chartCanvasRef.current?.setDrawingTool(tool) && tool && hasCandles) {
      setDrawingState((current) => ({
        ...current,
        activeTool: null,
      }))
      toast.error(dictionary.marketCharts.drawings.unavailable)
    }
  }

  function handleDrawingStateChange(patch: Partial<MarketChartDrawingState>) {
    setDrawingState((current) => ({
      ...current,
      ...patch,
    }))

    if (
      typeof patch.isMagnetEnabled === "boolean" &&
      !chartCanvasRef.current?.setDrawingMagnet(patch.isMagnetEnabled) &&
      hasCandles
    ) {
      toast.error(dictionary.marketCharts.drawings.unavailable)
    }

    if (
      typeof patch.isLocked === "boolean" &&
      !chartCanvasRef.current?.setDrawingsLocked(patch.isLocked) &&
      hasCandles
    ) {
      toast.error(dictionary.marketCharts.drawings.unavailable)
    }

    if (
      typeof patch.isVisible === "boolean" &&
      !chartCanvasRef.current?.setDrawingsVisible(patch.isVisible) &&
      hasCandles
    ) {
      toast.error(dictionary.marketCharts.drawings.unavailable)
    }
  }

  function handleDeleteSelectedDrawing() {
    if (!chartCanvasRef.current?.deleteSelectedDrawing()) {
      toast.error(dictionary.marketCharts.drawings.deleteUnavailable)
    }
  }

  function handleSelectedDrawingStyleChange(
    patch: Partial<MarketChartDrawingStyle>
  ) {
    if (!chartCanvasRef.current?.updateSelectedDrawingStyle(patch)) {
      toast.error(dictionary.marketCharts.drawings.styleUnavailable)
    }
  }

  function handleScreenshot() {
    const screenshotUrl = chartCanvasRef.current?.captureScreenshot()

    if (!screenshotUrl) {
      toast.error(dictionary.marketCharts.controls.screenshotUnavailable)
      return
    }

    downloadDataUrl(
      screenshotUrl,
      createScreenshotFileName(
        displaySymbol,
        data?.timeframe ?? selection.timeframe
      )
    )
    toast.success(dictionary.marketCharts.controls.screenshotSuccess)
  }

  async function handleFullscreenToggle() {
    const surface = surfaceRef.current

    if (!surface || !document.fullscreenEnabled) {
      toast.error(dictionary.marketCharts.controls.fullscreenUnavailable)
      return
    }

    try {
      if (document.fullscreenElement === surface) {
        await document.exitFullscreen()
      } else {
        await surface.requestFullscreen()
      }
    } catch {
      toast.error(dictionary.marketCharts.controls.fullscreenFailed)
    }
  }

  return (
    <section
      ref={setSurfaceRef}
      data-fullscreen={isFullscreen}
      className="group/chart flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-card data-[fullscreen=true]:mt-0 data-[fullscreen=true]:h-screen data-[fullscreen=true]:min-h-0"
    >
      <OverlayPortalContainerProvider
        value={isFullscreen ? surfaceElement : null}
      >
        <MarketChartTopToolbar
          presets={indicatorUserId ? presets : undefined}
          editorRef={editorRef}
          activeIndicators={activeIndicators}
          annotationLayerEnabled={annotationLayerEnabled}
          alertToggle={alerts?.toggle}
          calendarPanelOpen={calendarPanelOpen}
          calendarPanelId="market-chart-calendar-panel"
          mobileCalendarButtonRef={mobileCalendarButtonRef}
          calendarLayerEnabled={calendarLayerEnabled}
          selectedCalendarImpacts={selectedCalendarImpacts}
          errors={errors}
          hasCandles={hasCandles}
          hasWatchlistAssets={hasWatchlistAssets}
          isBusy={isBusy}
          isFullscreen={isFullscreen}
          phase={phase}
          canUseSignalEngine={canUseSignalEngine}
          signalEngineEnabled={signalEngineEnabled}
          volumeAvailable={volumeAvailable}
          selection={selection}
          selectedAsset={selectedAsset}
          timeframeLabels={timeframeLabels}
          watchlistAssets={watchlistAssets}
          watchlistError={watchlistError}
          onAnnotationLayerChange={onAnnotationLayerChange}
          onCalendarPanelToggle={handleCalendarPanelToggle}
          onCalendarLayerChange={(checked) => {
            if (!checked && calendarSelection?.source === "marker")
              handleCalendarDetailClose()
            onCalendarLayerChange(checked)
          }}
          onCalendarImpactChange={(impact, checked) => {
            handleCalendarDetailClose()
            onCalendarImpactChange(impact, checked)
          }}
          onAssetChange={(value) => {
            if (String(selectedAsset?.assetId ?? "") === value) {
              onAssetChange(value)
              return
            }
            requestDrawingLeave(() => {
              onAssetChange(value)
            })
          }}
          onAskAboutChart={
            canExecuteMarketQuery ? handleAskAboutChart : undefined
          }
          onFullscreenToggle={handleFullscreenToggle}
          getIndicatorEditorData={(id) =>
            chartCanvasRef.current?.getIndicatorEditorData(id) ?? null
          }
          onIndicatorChange={handleIndicatorChange}
          onScreenshot={handleScreenshot}
          onTimeframeChange={(value) => {
            if (selection.timeframe === value) {
              onTimeframeChange(value)
              return
            }
            requestDrawingLeave(() => {
              onTimeframeChange(value)
            })
          }}
          onSignalEngineChange={setSignalEngineEnabled}
        />
        {isFullscreen ||
        !canUseSignalEngine ||
        !signalEngineEnabled ||
        !selectedAsset ? (
          <SignalEngineSendStatus workspaceId={workspaceId} />
        ) : null}
        <div
          data-fullscreen={isFullscreen}
          className="relative flex min-h-[20rem] min-w-0 flex-1 flex-col overflow-hidden bg-card data-[fullscreen=true]:min-h-0"
        >
          {canUseSignalEngine && signalEngineEnabled && selectedAsset ? (
            <SignalEnginePanel
              key={`${workspaceId}:${selectedAsset.assetId}:${selection.timeframe}`}
              assetId={selectedAsset.assetId}
              symbol={selectedAsset.assetSymbol}
              timeframe={selection.timeframe}
              workspaceId={workspaceId}
              isFullscreen={isFullscreen}
              candlePaneLayout={
                phase === "success" && hasCandles ? candlePaneLayout : undefined
              }
            />
          ) : null}
          {(drawingContextKey && drawingSnapshot.loadState === "error") ||
          drawingSnapshot.saveError ? (
            <div className="shrink-0 px-2 py-2">
              <MarketChartDrawingErrors
                loadError={
                  drawingContextKey && drawingSnapshot.loadState === "error"
                    ? drawingSnapshot.loadError ||
                      dictionary.marketCharts.drawings.loadError
                    : null
                }
                notSavedLabel={dictionary.marketCharts.drawings.notSaved}
                retryLabel={dictionary.marketCharts.drawings.retry}
                saveError={drawingSnapshot.saveError}
                onRetryLoad={() => void drawingQueue.load()}
                onRetrySave={() => void drawingQueue.retry()}
              />
            </div>
          ) : null}
          <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
            {/* Canvas: always mounted when there's a selected asset */}
            <div
              onPointerDown={alerts?.onClearFocus}
              className={cn(
                "relative min-h-[18rem] min-w-0 flex-1 md:min-h-0",
                alerts?.panel && "max-md:min-h-0",
                calendarPanelOpen &&
                  isMobile &&
                  "max-md:flex-none max-md:basis-[min(42vh,24rem)]"
              )}
            >
              {selectedAsset ? (
                <div
                  className={cn(
                    "pointer-events-none absolute inset-0",
                    phase === "success" && hasCandles
                      ? "pointer-events-auto"
                      : null
                  )}
                  style={{ zIndex: 20 }}
                >
                  <div className="flex h-full min-h-0 min-w-0">
                    {phase === "success" && data && hasCandles ? (
                      <MarketChartDrawingToolbar
                        disabled={
                          isBusy ||
                          !drawingContextKey ||
                          drawingSnapshot.loadState !== "ready"
                        }
                        clearRevision={drawingSnapshot.revision}
                        clearAllDisabled={
                          !drawingContextKey ||
                          drawingSnapshot.hasUnsavedChanges ||
                          !!drawingSnapshot.conflict
                        }
                        clearAllBusy={
                          drawingSnapshot.isSaving ||
                          drawingSnapshot.loadState === "loading"
                        }
                        clearAllError={drawingSnapshot.clearError}
                        clearConflict={drawingSnapshot.clearNeedsReconfirmation}
                        clearNeedsReload={drawingSnapshot.clearNeedsReload}
                        state={drawingState}
                        onClearAll={(expectedRevision) =>
                          drawingQueue.clearAll(expectedRevision)
                        }
                        onRetryClearReload={async () => {
                          const result = await drawingQueue.retryClearReload()
                          return result.success ? result.data.revision : null
                        }}
                        onDeleteSelected={handleDeleteSelectedDrawing}
                        onStateChange={handleDrawingStateChange}
                        onToolChange={handleDrawingToolChange}
                      />
                    ) : (
                      <div
                        aria-hidden="true"
                        className="box-content w-6 shrink-0 border-r border-transparent px-1"
                      />
                    )}
                    <div
                      data-testid="market-chart-plot"
                      className="relative flex min-h-0 min-w-0 flex-1 flex-col"
                    >
                      <div className="relative min-h-0 flex-1">
                        <div
                          className={cn(
                            "absolute inset-0",
                            phase === "success" && hasCandles
                              ? "visible"
                              : "invisible"
                          )}
                        >
                          <MarketChartCanvas
                            chartAlerts={alerts?.live}
                            ref={chartCanvasRef}
                            activeIndicators={availableActiveIndicators}
                            onIndicatorAction={quickAction}
                            annotations={data?.annotations ?? []}
                            assetId={selectedAsset.assetId}
                            workspaceId={workspaceId ?? null}
                            candles={data?.candles ?? []}
                            dataVersion={dataVersion}
                            liveCandle={liveCandle}
                            liveQuote={liveQuote}
                            liveQuoteIsLive={liveQuoteIsLive}
                            className="h-full min-h-0"
                            drawingToolActive={!!drawingState.activeTool}
                            drawingStatus={drawingStatus}
                            nextEventBadge={
                              calendarLayerEnabled && (
                                <MarketChartNextEventBadge
                                  selectedEvent={
                                    calendarSelection?.source === "next"
                                      ? calendarSelection.event
                                      : null
                                  }
                                  onDismiss={handleCalendarDetailClose}
                                  nextEvent={nextEvent}
                                  calendarLoadError={futureCalendarLoadError}
                                  calendarLoadedAt={calendarLoadedAt}
                                  calendarLoading={calendarLoading}
                                  currentTimestamp={currentCalendarTimestamp}
                                  emptyStatus={nextEventStatus}
                                  onRetry={onCalendarRetry}
                                  onSelect={(event) =>
                                    handleCalendarEventSelect(event, "next")
                                  }
                                />
                              )
                            }
                            onCandlePaneLayoutChange={setCandlePaneLayout}
                            savedDrawings={
                              drawingContextKey === drawingSnapshot.contextKey
                                ? drawingSnapshot.drawings
                                : []
                            }
                            savedDrawingsContextKey={drawingContextKey}
                            savedDrawingsVersion={
                              drawingContextKey === drawingSnapshot.contextKey
                                ? drawingSnapshot.hydrationVersion
                                : 0
                            }
                            annotationLayerEnabled={annotationLayerEnabled}
                            activeOutcomeHoverRange={activeOutcomeHoverRange}
                            pricePrecision={data?.asset.pricePrecision}
                            timeframe={selection.timeframe}
                            symbol={displaySymbol}
                            annotationGroups={annotationGroups}
                            calendarEventGroups={calendarEventGroups}
                            calendarEvents={calendarEvents}
                            calendarLayerEnabled={calendarLayerEnabled}
                            selectedCalendarEventKey={selectedCalendarEventKey}
                            calendarPopoverEnabled={
                              calendarSelection?.source === "marker"
                            }
                            onCalendarEventSelect={(event) =>
                              handleCalendarEventSelect(event, "marker")
                            }
                            onCalendarDetailClose={handleCalendarDetailClose}
                            warmAnnotationGroups={warmAnnotationGroups}
                            renderAnnotationDetail={renderAnnotationDetail}
                            annotationDetailSuspended={!!quickDetailEntity}
                            selectedAnnotationGroupId={
                              selectedAnnotationGroup?.id
                            }
                            onAnnotationSelect={handleAnnotationSelect}
                            onAnnotationClose={handleAnnotationClose}
                            onVisibleRangeChange={handleVisibleRangeChange}
                            onDrawingSelectionChange={(selection) => {
                              if (selection) alerts?.onClearFocus()
                              setSelectedDrawing(selection)
                              setDrawingState((current) => ({
                                ...current,
                                hasSelectedDrawing: !!selection,
                              }))
                            }}
                            onDrawingToolComplete={() =>
                              setDrawingState((current) => ({
                                ...current,
                                activeTool: null,
                              }))
                            }
                            onDrawingChange={(change) => {
                              if (
                                change.contextKey !== drawingSnapshot.contextKey
                              ) {
                                return
                              }
                              drawingQueue.save(
                                change.overlayId,
                                change.data,
                                change.metadata
                              )
                            }}
                            onDrawingRemoved={(change) => {
                              if (
                                change.contextKey !== drawingSnapshot.contextKey
                              ) {
                                return
                              }
                              drawingQueue.remove(
                                change.overlayId,
                                change.data,
                                change.metadata
                              )
                            }}
                            onLoadedDataChange={onLoadedDataChange}
                            onLoadOlderCandles={onLoadOlderCandles}
                          />
                          {drawingSnapshot.conflict ? (
                            <div className="absolute top-2 right-2 z-30">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setDismissedDrawingConflictKey(null)
                                }
                              >
                                {dictionary.marketCharts.drawings.conflictTitle}
                              </Button>
                            </div>
                          ) : null}
                          {selectedDrawing && !drawingState.activeTool ? (
                            <MarketChartSelectedDrawingToolbar
                              selection={selectedDrawing}
                              onDelete={handleDeleteSelectedDrawing}
                              onStyleChange={handleSelectedDrawingStyleChange}
                            />
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Overlay states on top of canvas (only when non-success) */}
              {!selectedAsset || !(phase === "success" && hasCandles) ? (
                <div className="absolute inset-0 z-10 bg-card">
                  {watchlistError ? (
                    <Empty className="h-full min-h-[32rem] border-0 bg-transparent">
                      <EmptyHeader>
                        <EmptyMedia
                          variant="icon"
                          className="bg-destructive/10 text-destructive"
                        >
                          <TriangleAlert />
                        </EmptyMedia>
                        <EmptyTitle>
                          {dictionary.marketCharts.empty.watchlistErrorTitle}
                        </EmptyTitle>
                        <EmptyDescription>{watchlistError}</EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : !hasWatchlistAssets ? (
                    <Empty className="h-full min-h-[32rem] border-0 bg-transparent">
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <ChartCandlestick />
                        </EmptyMedia>
                        <EmptyTitle>
                          {dictionary.marketCharts.empty.noWatchlistAssetsTitle}
                        </EmptyTitle>
                        <EmptyDescription>
                          {
                            dictionary.marketCharts.empty
                              .noWatchlistAssetsDescription
                          }
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : phase === "idle" || phase === "loading" ? (
                    <MarketChartSurfaceSkeleton embedded />
                  ) : phase === "error" ? (
                    <Empty className="h-full min-h-[32rem] border-0 bg-transparent">
                      <EmptyHeader>
                        <EmptyMedia
                          variant="icon"
                          className="bg-destructive/10 text-destructive"
                        >
                          <TriangleAlert />
                        </EmptyMedia>
                        <EmptyTitle>
                          {dictionary.marketCharts.empty.loadErrorTitle}
                        </EmptyTitle>
                        <EmptyDescription>
                          {error ||
                            dictionary.marketCharts.empty.loadErrorDescription}
                        </EmptyDescription>
                      </EmptyHeader>
                      {selectedAsset ? (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            onRetry()
                          }}
                        >
                          <RefreshCw data-icon="inline-start" />
                          {dictionary.marketCharts.controls.refreshLatestData}
                        </Button>
                      ) : null}
                    </Empty>
                  ) : phase === "success" && data && !hasCandles ? (
                    <Empty className="h-full min-h-[32rem] border-0 bg-transparent">
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <DatabaseZap />
                        </EmptyMedia>
                        <EmptyTitle>
                          {dictionary.marketCharts.empty.noCandlesTitle}
                        </EmptyTitle>
                        <EmptyDescription>
                          {formatMessage(
                            dictionary.marketCharts.empty.noCandlesDescription,
                            {
                              symbol: getDisplayAssetSymbol(
                                data,
                                selectedAsset,
                                dictionary
                              ),
                            }
                          )}
                          <span className="mt-1 flex flex-wrap justify-center gap-3">
                            <AppTimeMetadata icon={CalendarClock}>
                              {formatMessage(
                                dictionary.marketCharts.format.from,
                                {
                                  time: formatMarketChartDateTime(
                                    data.from,
                                    localization
                                  ),
                                }
                              )}
                            </AppTimeMetadata>
                            <AppTimeMetadata icon={CalendarClock}>
                              {formatMessage(
                                dictionary.marketCharts.format.to,
                                {
                                  time: formatMarketChartDateTime(
                                    data.to,
                                    localization
                                  ),
                                }
                              )}
                            </AppTimeMetadata>
                          </span>
                        </EmptyDescription>
                      </EmptyHeader>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          onRetry()
                        }}
                      >
                        <RefreshCw data-icon="inline-start" />
                        {dictionary.marketCharts.controls.refreshLatestData}
                      </Button>
                    </Empty>
                  ) : null}
                </div>
              ) : null}
              {alerts?.overlay}
            </div>

            <ResizableChartPane
              controls="chart-alerts"
              label={alertCopy(localization.locale)("resize")}
              defaultWidth={(available) =>
                alerts?.formOpen
                  ? Math.min(412, Math.max(340, available * 0.5))
                  : 360
              }
              className="relative h-full shrink-0 bg-card max-md:contents md:w-90"
            >
              {!calendarPanelOpen && alerts?.panel}
            </ResizableChartPane>
            <MarketChartCalendarPane>
              {calendarPanelOpen && (
                <MarketChartCalendarPanel
                  allEvents={calendarEvents}
                  upcomingEvents={upcomingCalendarEvents}
                  currentTimestamp={currentCalendarTimestamp}
                  selectedImpacts={selectedCalendarImpacts}
                  selectedEventGroup={selectedGroup}
                  countdown={countdown}
                  loading={calendarPanelLoading}
                  loadError={calendarPanelError}
                  onRefresh={() => {
                    onCalendarRetry()
                    onCalendarHistoryRetry()
                  }}
                  onClose={handleCalendarPanelClose}
                  onSelectEvent={(event) =>
                    handleCalendarEventSelect(event, "list")
                  }
                />
              )}
            </MarketChartCalendarPane>

            <aside className="hidden shrink-0 md:flex">
              <div className="flex shrink-0 flex-col items-center gap-1 border-l bg-card p-1">
                <Button
                  ref={desktopCalendarButtonRef}
                  type="button"
                  variant={calendarPanelOpen ? "secondary" : "ghost"}
                  size="icon-sm"
                  data-testid="market-chart-calendar-desktop-toggle"
                  aria-label={dictionary.marketCharts.calendar.legendLabel}
                  aria-controls="market-chart-calendar-panel"
                  aria-expanded={calendarPanelOpen}
                  onClick={handleCalendarPanelToggle}
                >
                  <CalendarDays aria-hidden="true" />
                </Button>
                {alerts?.toggle}
              </div>
            </aside>
          </div>
        </div>

        <MarketChartAnnotationControls
          annotationLayerEnabled={annotationLayerEnabled}
          annotationLoadError={annotationLoadError}
          annotationLoading={annotationLoading}
          calendarEvents={calendarMarkerEvents}
          calendarLayerEnabled={calendarLayerEnabled}
          calendarHistoryLoadError={calendarHistoryLoadError}
          calendarHistoryLoading={calendarHistoryLoading}
          hasCurrentRange={hasCurrentRange}
          freshness={freshness}
          groups={annotationGroups}
          liveStatusLabel={liveStatusLabel}
          liveStatusTone={liveStatusTone}
          onAnnotationRetry={onAnnotationRetry}
          onCalendarHistoryRetry={onCalendarHistoryRetry}
        />

        {quickDetailEntity ? (
          <LocalEntityQuickDetailDrawer
            entity={quickDetailEntity}
            onClose={onQuickDetailClose}
            owner="market-charts"
            watchlistAssetIds={watchlistAssets.map((asset) => asset.assetId)}
          />
        ) : null}
        <AlertDialog
          open={isDrawingConflictDialogOpen}
          onOpenChange={(open) => {
            if (!open && drawingConflictKey) {
              setDismissedDrawingConflictKey(drawingConflictKey)
            } else if (open) {
              setDismissedDrawingConflictKey(null)
            }
          }}
        >
          <AlertDialogContentInOverlay className="data-[size=default]:max-w-[calc(100vw-2rem)] data-[size=default]:sm:max-w-3xl">
            <AlertDialogHeader>
              <AlertDialogTitle>
                {dictionary.marketCharts.drawings.conflictTitle}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {dictionary.marketCharts.drawings.conflictDescription}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {drawingSnapshot.conflict?.loadError ? (
              <div role="alert" className="text-sm text-destructive">
                {drawingSnapshot.conflict.loadError}
              </div>
            ) : null}
            {drawingSnapshot.conflict ? (
              <div className="grid min-w-0 gap-3 md:grid-cols-2">
                <section className="min-w-0 rounded-lg border p-3">
                  <h3 className="mb-2 text-sm font-semibold">
                    {dictionary.marketCharts.drawings.conflictLatest}
                  </h3>
                  {drawingSnapshot.conflict.latestDrawing ? (
                    renderDrawingConflictPreview(
                      drawingSnapshot.conflict.latestDrawing.data,
                      drawingSnapshot.conflict.localData
                    )
                  ) : drawingSnapshot.conflict.latestLoaded ? (
                    <p className="text-sm text-muted-foreground">
                      {dictionary.marketCharts.drawings.conflictDeleted}
                    </p>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        void drawingQueue.retryConflictLoad(
                          drawingSnapshot.conflict!.overlayId
                        )
                      }
                    >
                      {dictionary.marketCharts.drawings.retry}
                    </Button>
                  )}
                </section>
                <section className="min-w-0 rounded-lg border p-3">
                  <h3 className="mb-2 text-sm font-semibold">
                    {dictionary.marketCharts.drawings.conflictLocal}
                  </h3>
                  {drawingSnapshot.conflict.localData ? (
                    renderDrawingConflictPreview(
                      drawingSnapshot.conflict.localData,
                      drawingSnapshot.conflict.latestDrawing?.data ?? null
                    )
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {dictionary.marketCharts.drawings.conflictDeleted}
                    </p>
                  )}
                </section>
              </div>
            ) : null}
            <AlertDialogFooter>
              <AlertDialogCancel>
                {dictionary.marketCharts.drawings.cancel}
              </AlertDialogCancel>
              <Button
                type="button"
                variant="outline"
                disabled={!drawingSnapshot.conflict?.latestLoaded}
                onClick={() => {
                  const conflict = drawingSnapshot.conflict
                  if (!conflict) return
                  void drawingQueue.resolveConflict(
                    conflict.overlayId,
                    "use-latest"
                  )
                  setDismissedDrawingConflictKey(drawingConflictKey)
                }}
              >
                {dictionary.marketCharts.drawings.conflictUseLatest}
              </Button>
              <Button
                type="button"
                disabled={
                  !drawingSnapshot.conflict?.latestLoaded ||
                  drawingSnapshot.isSaving
                }
                onClick={() => {
                  const conflict = drawingSnapshot.conflict
                  if (!conflict) return
                  void drawingQueue.resolveConflict(
                    conflict.overlayId,
                    "keep-local"
                  )
                  setDismissedDrawingConflictKey(drawingConflictKey)
                }}
              >
                {dictionary.marketCharts.drawings.conflictKeepLocal}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContentInOverlay>
        </AlertDialog>
        <AlertDialog
          open={isDrawingLeaveDialogOpen}
          onOpenChange={(open) => {
            setIsDrawingLeaveDialogOpen(open)
            if (!open) {
              setPendingDrawingLeave(null)
              setDismissedDrawingConflictKey(null)
            }
          }}
        >
          <AlertDialogContentInOverlay className="max-w-lg">
            <AlertDialogHeader>
              <AlertDialogTitle>
                {dictionary.marketCharts.drawings.unsavedTitle}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {dictionary.marketCharts.drawings.unsavedDescription}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={drawingSnapshot.isSaving}>
                {dictionary.marketCharts.drawings.stay}
              </AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                disabled={drawingSnapshot.isSaving}
                onClick={(event) => {
                  event.preventDefault()
                  confirmDrawingLeave()
                }}
              >
                {dictionary.marketCharts.drawings.leaveAndDiscard}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContentInOverlay>
        </AlertDialog>
      </OverlayPortalContainerProvider>
    </section>
  )
}

export function ChartSurfaceWithSignalSend(
  props: Parameters<typeof ChartSurface>[0]
) {
  return (
    <SignalEngineSendProvider>
      <ChartSurface {...props} />
    </SignalEngineSendProvider>
  )
}

function MarketChartSelectedDrawingToolbar({
  selection,
  onDelete,
  onStyleChange,
}: {
  selection: MarketChartDrawingSelection
  onDelete: () => void
  onStyleChange: (patch: Partial<MarketChartDrawingStyle>) => void
}) {
  const { dictionary, formatMessage } = useLocalization()
  const labels = dictionary.marketCharts.drawings
  const anchor = selection.anchor ?? { x: 120, y: 52 }
  const selectedColor = resolveMarketChartDrawingColor(selection.style.color)
  const [colorPopoverOpen, setColorPopoverOpen] = useState(false)
  const [sizePopoverOpen, setSizePopoverOpen] = useState(false)

  function handleColorChange(color: MarketChartDrawingColor) {
    onStyleChange({ color })
    setColorPopoverOpen(false)
  }

  function handleSizeChange(size: MarketChartDrawingSize) {
    onStyleChange({ size })
    setSizePopoverOpen(false)
  }

  return (
    <div
      className="absolute z-20 flex max-w-[calc(100%-1rem)] -translate-x-1/2 -translate-y-full flex-wrap items-center gap-1 rounded-lg border bg-popover p-1 text-popover-foreground shadow-md"
      style={{ left: anchor.x, top: anchor.y }}
      role="toolbar"
      aria-label={labels.selectedToolbarLabel}
    >
      <Popover open={colorPopoverOpen} onOpenChange={setColorPopoverOpen}>
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={labels.openColorPalette}
            />
          }
        >
          <span
            aria-hidden="true"
            className="size-3 rounded-full ring-1 ring-foreground/20"
            style={{ backgroundColor: selectedColor }}
          />
        </PopoverTrigger>
        <PopoverContentInOverlay align="start" side="top" className="w-auto">
          <div
            className="grid grid-cols-4 gap-1"
            role="group"
            aria-label={labels.colorLabel}
          >
            {MARKET_CHART_DRAWING_COLOR_PRESETS.map((preset) => {
              const selected = selection.style.color === preset.value
              const color = resolveMarketChartDrawingColor(preset.value)

              return (
                <Button
                  key={preset.value}
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={labels.colors[preset.value]}
                  aria-pressed={selected}
                  onClick={() => handleColorChange(preset.value)}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-3 rounded-full ring-1 ring-foreground/20",
                      selected
                        ? "ring-2 ring-ring ring-offset-1 ring-offset-popover"
                        : null
                    )}
                    style={{ backgroundColor: color }}
                  />
                </Button>
              )
            })}
          </div>
        </PopoverContentInOverlay>
      </Popover>

      <Separator orientation="vertical" />

      <Popover open={sizePopoverOpen} onOpenChange={setSizePopoverOpen}>
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={formatMessage(labels.selectedSize, {
                size: `${selection.style.size}px`,
              })}
            />
          }
        >
          <MarketChartDrawingSizePreview
            compact
            color={selectedColor}
            size={selection.style.size}
          />
        </PopoverTrigger>
        <PopoverContentInOverlay align="start" side="top" className="w-auto">
          <div
            className="flex flex-col gap-1"
            role="group"
            aria-label={labels.sizeLabel}
          >
            {MARKET_CHART_DRAWING_SIZES.map((size) => {
              const selected = selection.style.size === size

              return (
                <Button
                  key={size}
                  type="button"
                  variant="ghost"
                  size="xs"
                  aria-label={formatMessage(labels.sizeOption, {
                    size: `${size}px`,
                  })}
                  aria-pressed={selected}
                  className="justify-start"
                  onClick={() => handleSizeChange(size)}
                >
                  <MarketChartDrawingSizePreview
                    color={selectedColor}
                    selected={selected}
                    size={size}
                  />
                  <span className="sr-only">{size}px</span>
                </Button>
              )
            })}
          </div>
        </PopoverContentInOverlay>
      </Popover>

      <Separator orientation="vertical" />

      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        onClick={onDelete}
        aria-label={labels.deleteSelected}
      >
        <Trash2 data-icon="inline-start" />
      </Button>
    </div>
  )
}

function MarketChartDrawingSizePreview({
  compact = false,
  color,
  selected = false,
  size,
}: {
  compact?: boolean
  color: string
  selected?: boolean
  size: MarketChartDrawingSize
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block rounded-full",
        compact ? "w-4" : "w-8",
        selected ? "ring-2 ring-ring ring-offset-2 ring-offset-popover" : null
      )}
      style={{
        borderTopColor: color,
        borderTopStyle: "solid",
        borderTopWidth: size,
      }}
    />
  )
}

function MarketChartAnnotationLegend({
  annotationLayerEnabled,
  calendarEventCount,
  calendarLayerEnabled,
  groups,
}: {
  annotationLayerEnabled: boolean
  calendarEventCount: number
  calendarLayerEnabled: boolean
  groups: MarketChartAnnotationGroup[]
}) {
  const { dictionary, formatMessage, formatNumber } = useLocalization()
  const showAnnotationLegend = annotationLayerEnabled && groups.length > 0
  const showCalendarLegend = calendarLayerEnabled && calendarEventCount > 0

  if (!showAnnotationLegend && !showCalendarLegend) {
    return null
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="shrink-0 max-md:size-11 max-md:px-0"
            aria-label={dictionary.marketCharts.annotations.legendLabel}
          />
        }
      >
        <Info
          data-icon="inline-start"
          className="md:hidden"
          aria-hidden="true"
        />
        <span className="text-[11px] leading-4 font-normal max-md:hidden">
          {dictionary.marketCharts.annotations.legendLabel}
        </span>
      </PopoverTrigger>
      <PopoverContentInOverlay
        align="end"
        className="w-[min(20rem,calc(100vw_-_1.5rem))]"
      >
        <PopoverHeader>
          <PopoverTitle>
            {dictionary.marketCharts.annotations.legendLabel}
          </PopoverTitle>
        </PopoverHeader>
        <div className="space-y-3 text-xs text-muted-foreground">
          {showAnnotationLegend ? (
            <p className="font-medium text-foreground">
              {formatMessage(dictionary.marketCharts.annotations.eventMarkers, {
                count: formatNumber(groups.length),
              })}
            </p>
          ) : null}
          {showCalendarLegend ? (
            <p className="font-medium text-foreground">
              {formatMessage(dictionary.marketCharts.calendar.eventMarkers, {
                count: formatNumber(calendarEventCount),
              })}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {showAnnotationLegend
              ? MARKET_CHART_ANNOTATION_LEGEND_DIRECTIONS.map((direction) => {
                  const colorClassNames =
                    getMarketChartAnnotationColorClassNames(direction)

                  return (
                    <span
                      key={direction}
                      className="inline-flex items-center gap-2"
                    >
                      <span
                        className={cn(
                          "size-2 rounded-full",
                          colorClassNames.dot
                        )}
                      />
                      {dictionary.marketCharts.directions[direction]}
                    </span>
                  )
                })
              : null}
            {showCalendarLegend ? (
              <span className="inline-flex items-center gap-2">
                <span
                  className={cn(
                    "size-2 rounded-full",
                    MARKET_CHART_CALENDAR_MARKER_FILL
                  )}
                />
                {dictionary.marketCharts.calendar.legendLabel}
              </span>
            ) : null}
          </div>
        </div>
      </PopoverContentInOverlay>
    </Popover>
  )
}

function MarketChartAnnotationDetail({
  group,
  fullText,
  onEventOpen,
  onOutcomeRangeHover,
  onOutcomeRangeLeave,
}: {
  group: MarketChartAnnotationGroup
  fullText: boolean
  onEventOpen: (eventId: number, triggerKey: string) => void
  onOutcomeRangeHover: (range: MarketChartOutcomeHoverRange) => void
  onOutcomeRangeLeave: () => void
}) {
  const localization = useLocalization()
  const annotation = group.annotations[0]

  if (annotation?.annotationType === "WARM_EPISODE" && annotation.warmEpisode) {
    return (
      <MarketChartWarmEpisodeAnnotationDetail
        annotation={annotation}
        fullText={fullText}
        onOutcomeRangeHover={onOutcomeRangeHover}
        onOutcomeRangeLeave={onOutcomeRangeLeave}
      />
    )
  }

  return (
    <MarketChartHotAnnotationDetail
      group={group}
      fullText={fullText}
      localization={localization}
      onEventOpen={onEventOpen}
      onOutcomeRangeHover={onOutcomeRangeHover}
      onOutcomeRangeLeave={onOutcomeRangeLeave}
    />
  )
}

function MarketChartHotAnnotationDetail({
  group,
  fullText,
  localization,
  onEventOpen,
  onOutcomeRangeHover,
  onOutcomeRangeLeave,
}: {
  group: MarketChartAnnotationGroup
  fullText: boolean
  localization: LocalizationContext
  onEventOpen: (eventId: number, triggerKey: string) => void
  onOutcomeRangeHover: (range: MarketChartOutcomeHoverRange) => void
  onOutcomeRangeLeave: () => void
}) {
  const canReadEvents = useHasAnyPermission(EVENT_READ_PERMISSIONS)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3">
        {group.annotations.map((annotation) => {
          const hotEvent = annotation.hotEvent

          if (!hotEvent) {
            return null
          }

          const eventId = getAnnotationEventId(annotation)
          const triggerKey = `${group.id}:${annotation.id}`
          const eventTime = formatMarketChartDateTime(
            annotation.time,
            localization
          )
          const title = hotEvent.title || hotEvent.summary || ""
          const reaction = hotEvent.topMarketReaction

          return (
            <article key={annotation.id} className="flex flex-col gap-1.5">
              <AppTimeMetadata icon={CalendarClock}>
                {eventTime}
              </AppTimeMetadata>
              {title ? (
                <h3
                  className={cn(
                    "text-sm font-semibold text-foreground",
                    !fullText && "line-clamp-2"
                  )}
                >
                  {eventId ? (
                    canReadEvents ? (
                      <button
                        type="button"
                        data-quick-detail-trigger={triggerKey}
                        className="rounded-sm text-left underline-offset-4 transition-colors outline-none hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
                        onClick={() => onEventOpen(eventId, triggerKey)}
                      >
                        {title}
                      </button>
                    ) : (
                      title
                    )
                  ) : (
                    title
                  )}
                </h3>
              ) : null}
              {eventId && !canReadEvents ? (
                <p role="status" className="text-xs text-muted-foreground">
                  {localization.dictionary.events.quickAccessDeniedTitle}
                </p>
              ) : null}
              {hotEvent.summary ? (
                <p
                  className={cn(
                    "text-sm text-muted-foreground",
                    !fullText && "line-clamp-4"
                  )}
                >
                  {hotEvent.summary}
                </p>
              ) : null}
              {reaction ? (
                <MarketChartAnnotationReactionSection
                  localization={localization}
                  onOutcomeRangeHover={onOutcomeRangeHover}
                  onOutcomeRangeLeave={onOutcomeRangeLeave}
                  reaction={reaction}
                />
              ) : null}
            </article>
          )
        })}
      </div>
    </div>
  )
}

function MarketChartWarmEpisodeAnnotationDetail({
  annotation,
  fullText,
  onOutcomeRangeHover,
  onOutcomeRangeLeave,
}: {
  annotation: MarketChartAnnotationResponse
  fullText: boolean
  onOutcomeRangeHover: (range: MarketChartOutcomeHoverRange) => void
  onOutcomeRangeLeave: () => void
}) {
  const localization = useLocalization()
  const { dictionary, formatMessage } = localization
  const labels = dictionary.marketCharts.annotations
  const relationTypeLabels = labels.relationTypeLabels as Record<string, string>
  const warmEpisode = annotation.warmEpisode

  if (!warmEpisode) {
    return null
  }

  const episodeReaction = warmEpisode.outcome
    ? { direction: warmEpisode.direction, outcome: warmEpisode.outcome }
    : null
  const episodeTime = formatMarketChartDateTime(annotation.time, localization)

  return (
    <div className="flex flex-col gap-3">
      <AppTimeMetadata icon={CalendarClock}>
        {formatMessage(labels.warmEpisodePeriodStart, { time: episodeTime })}
      </AppTimeMetadata>
      {warmEpisode.summary ? (
        <section className="flex flex-col gap-1">
          <h3 className="text-xs font-medium text-muted-foreground">
            {labels.warmEpisodeSummaryTitle}
          </h3>
          <p className="text-sm leading-relaxed text-foreground">
            {warmEpisode.summary}
          </p>
        </section>
      ) : null}
      {episodeReaction ? (
        <section className="flex flex-col gap-1">
          <h3 className="text-xs font-medium text-muted-foreground">
            {labels.episodeOutcomeTitle}
          </h3>
          <MarketChartAnnotationReactionSection
            localization={localization}
            onOutcomeRangeHover={onOutcomeRangeHover}
            onOutcomeRangeLeave={onOutcomeRangeLeave}
            reaction={episodeReaction}
          />
        </section>
      ) : null}
      {warmEpisode.events.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-medium text-muted-foreground">
            {labels.warmEpisodeEventsTitle}
          </h3>
          <div className="flex flex-col gap-2 border-l pl-3">
            {warmEpisode.events.map((event) => {
              const eventTime = formatMarketChartDateTime(
                event.time,
                localization
              )
              const title = event.title || event.summary || ""
              const relationLabel = event.relationType
                ? (relationTypeLabels[event.relationType] ?? event.relationType)
                : null
              const direction = event.reaction?.direction
                ? getDirectionLabel(event.reaction.direction, dictionary)
                : null
              const confidence =
                typeof event.reaction?.confidence === "number"
                  ? formatMessage(labels.confidenceBadge, {
                      value: localization.formatNumber(
                        event.reaction.confidence,
                        { maximumFractionDigits: 0, style: "percent" }
                      ),
                    })
                  : null
              const reasoning = event.reaction?.reasoning?.trim()

              return (
                <article
                  key={event.warmEpisodeEventId}
                  className="flex flex-col gap-1"
                >
                  {eventTime ? (
                    <AppTimeMetadata icon={CalendarClock}>
                      {eventTime}
                    </AppTimeMetadata>
                  ) : null}
                  {title ? (
                    <h4 className="text-sm font-semibold text-foreground">
                      {title}
                    </h4>
                  ) : null}
                  {event.title && event.summary ? (
                    <p
                      className={cn(
                        "text-sm text-muted-foreground",
                        !fullText && "line-clamp-3"
                      )}
                    >
                      {event.summary}
                    </p>
                  ) : null}
                  {reasoning ? (
                    <div className="flex flex-col gap-1">
                      <p className="text-xs font-medium text-muted-foreground">
                        {labels.warmEpisodeEventReasoningTitle}
                      </p>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {reasoning}
                      </p>
                    </div>
                  ) : null}
                  {relationLabel ||
                  direction ||
                  event.reaction?.timeHorizon ||
                  confidence ? (
                    <div className="flex flex-wrap gap-1">
                      {relationLabel ? (
                        <Badge variant="secondary">{relationLabel}</Badge>
                      ) : null}
                      {direction ? (
                        <Badge
                          className={getPredictionBadgeClassName(
                            event.reaction?.direction
                          )}
                        >
                          {direction}
                        </Badge>
                      ) : null}
                      {event.reaction?.timeHorizon ? (
                        <Badge variant="outline">
                          {event.reaction.timeHorizon}
                        </Badge>
                      ) : null}
                      {confidence ? (
                        <Badge variant="outline">{confidence}</Badge>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              )
            })}
          </div>
        </section>
      ) : null}
    </div>
  )
}

function MarketChartMovementIcon({
  direction,
}: {
  direction: MarketChartMovementDirection | null
}) {
  const Icon =
    direction === "up" ? ArrowUp : direction === "down" ? ArrowDown : null

  return Icon ? <Icon aria-hidden="true" className="size-3" /> : null
}

function MarketChartAnnotationReactionSection({
  localization,
  onOutcomeRangeHover,
  onOutcomeRangeLeave,
  reaction,
}: {
  localization: LocalizationContext
  onOutcomeRangeHover: (range: MarketChartOutcomeHoverRange) => void
  onOutcomeRangeLeave: () => void
  reaction: Pick<MarketChartAnnotationReactionResponse, "direction" | "outcome">
}) {
  const { dictionary } = localization
  const labels = dictionary.marketCharts.annotations
  const outcome = reaction.outcome
  const predictedDirection = reaction.direction
    ? getDirectionLabel(reaction.direction, dictionary)
    : null
  const predictedDirectionBadgeClassName = getPredictionBadgeClassName(
    reaction.direction
  )
  const realizedReturn = formatOutcomeReturn(
    outcome?.realizedReturn,
    localization
  )
  const actualDirection = outcome?.actualDirection
    ? getDirectionLabel(outcome.actualDirection, dictionary)
    : null
  const actualDirectionBadgeClassName = getPredictionBadgeClassName(
    outcome?.actualDirection
  )
  const anchorPrice = formatOutcomePrice(outcome?.anchorPrice, localization)
  const evaluationPrice = formatOutcomePrice(
    outcome?.evaluationPrice,
    localization
  )
  const hasPriceChange = !!anchorPrice || !!evaluationPrice
  const priceMovement = getMarketChartPriceMovementDirection(
    outcome?.anchorPrice,
    outcome?.evaluationPrice
  )
  const anchorTime = formatOptionalMarketChartDateTime(
    outcome?.anchorTime,
    localization
  )
  const evaluationTime = formatOptionalMarketChartDateTime(
    outcome?.evaluationTime,
    localization
  )
  const evaluationWindow = formatMarketChartValueRange(
    anchorTime,
    evaluationTime
  )
  const outcomeSummary = outcome?.summary?.trim() || null
  const outcomeRange =
    outcome?.anchorTime && outcome.evaluationTime
      ? {
          anchorTime: outcome.anchorTime,
          evaluationTime: outcome.evaluationTime,
        }
      : null

  function handleOutcomeRangeEnter() {
    if (outcomeRange) {
      onOutcomeRangeHover(outcomeRange)
    }
  }

  if (
    !predictedDirection &&
    !actualDirection &&
    !hasPriceChange &&
    !evaluationWindow &&
    !outcomeSummary
  ) {
    return null
  }

  return (
    <section
      className="mt-1 flex flex-col gap-1.5 rounded-md border bg-muted/20 p-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      tabIndex={outcomeRange ? 0 : undefined}
      onBlur={onOutcomeRangeLeave}
      onFocus={handleOutcomeRangeEnter}
      onMouseEnter={handleOutcomeRangeEnter}
      onMouseLeave={onOutcomeRangeLeave}
    >
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {predictedDirection ? (
          <span className="inline-flex items-center gap-2">
            {labels.predictedReactionTitle}
            <Badge className={predictedDirectionBadgeClassName}>
              {predictedDirection}
            </Badge>
          </span>
        ) : null}
        {actualDirection ? (
          <span className="inline-flex items-center gap-2">
            {labels.outcomeTitle}
            <Badge className={actualDirectionBadgeClassName}>
              {actualDirection}
            </Badge>
          </span>
        ) : null}
        {hasPriceChange ? (
          <span>
            {labels.priceChange}:{" "}
            {anchorPrice ? (
              <span className="font-medium text-foreground">{anchorPrice}</span>
            ) : null}
            {anchorPrice && evaluationPrice ? " -> " : null}
            {evaluationPrice ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 font-medium text-foreground",
                  priceMovement
                    ? MARKET_CHART_MOVEMENT_CLASS_NAMES[priceMovement]
                    : null
                )}
              >
                {evaluationPrice}
                {realizedReturn ? ` (${realizedReturn})` : null}
                <MarketChartMovementIcon direction={priceMovement} />
              </span>
            ) : null}
          </span>
        ) : null}
        {evaluationWindow ? <span>{evaluationWindow}</span> : null}
      </div>
      {outcomeSummary ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {outcomeSummary}
        </p>
      ) : null}
    </section>
  )
}

function formatCalendarCountdown(
  milliseconds: number,
  localization: LocalizationContext
) {
  const totalMinutes = Math.max(1, Math.ceil(milliseconds / (60 * 1000)))

  if (totalMinutes < 60) {
    return localization.formatMessage(
      localization.dictionary.marketCharts.calendar.countdownMinutesValue,
      { minutes: totalMinutes }
    )
  }

  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  return localization.formatMessage(
    minutes > 0
      ? localization.dictionary.marketCharts.calendar.countdownHoursValue
      : localization.dictionary.marketCharts.calendar.countdownHoursOnlyValue,
    minutes > 0 ? { hours, minutes } : { hours }
  )
}

function MarketChartNextEventBadge({
  nextEvent,
  selectedEvent,
  onDismiss,
  calendarLoadError,
  calendarLoadedAt,
  calendarLoading,
  currentTimestamp,
  emptyStatus,
  onRetry,
  onSelect,
}: {
  nextEvent: MarketChartEconomicCalendarEventResponse | null
  selectedEvent: MarketChartEconomicCalendarEventResponse | null
  onDismiss: () => void
  calendarLoadError: string | null
  calendarLoadedAt: string | null
  calendarLoading: boolean
  currentTimestamp: number
  emptyStatus: string
  onRetry: () => void
  onSelect: (event: MarketChartEconomicCalendarEventResponse) => void
}) {
  const localization = useLocalization()
  const { dictionary, formatDateTime } = localization

  useEffect(() => {
    if (!selectedEvent) return
    window.addEventListener("blur", onDismiss)
    return () => window.removeEventListener("blur", onDismiss)
  }, [selectedEvent, onDismiss])
  const badgeRef = useRef<HTMLButtonElement>(null)
  const nextEventTimestamp = nextEvent
    ? getMarketChartCalendarEventTimestamp(nextEvent)
    : null
  const nextEventTitle =
    nextEvent?.title?.trim() || dictionary.marketCharts.calendar.eventFallback
  const nextEventTime = nextEventTimestamp
    ? formatDateTime(
        nextEventTimestamp,
        {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        },
        dictionary.marketCharts.format.notAvailable
      )
    : null
  const nextEventImpact = nextEvent
    ? ECONOMIC_CALENDAR_IMPACT_LEVELS.find((impact) =>
        isEconomicCalendarImpactSelected(nextEvent.impact, [impact])
      )
    : null
  const nextEventImpactLabel = nextEventImpact
    ? dictionary.marketCharts.controls.impactOptionLabels[nextEventImpact]
    : null
  const countdownLabel =
    nextEventTimestamp && currentTimestamp > 0
      ? formatCalendarCountdown(
          nextEventTimestamp - currentTimestamp,
          localization
        )
      : null
  const fullSummaryLabel = nextEvent
    ? [nextEventTitle, nextEventTime, nextEventImpactLabel, countdownLabel]
        .filter(Boolean)
        .join(" · ")
    : emptyStatus
  const statusAnnouncement = calendarLoadError
    ? calendarLoadedAt
      ? `${dictionary.marketCharts.calendar.stale}: ${nextEvent ? nextEventTitle : emptyStatus}`
      : calendarLoadError
    : nextEvent
      ? `${dictionary.marketCharts.calendar.nextEvent}: ${nextEventTitle}`
      : emptyStatus

  return (
    <div
      data-testid="market-chart-next-event-badge"
      className="w-fit max-w-[min(100%,24rem)] min-w-0"
    >
      <div className="flex min-w-0 flex-col items-start gap-1">
        <span
          className="sr-only"
          data-testid="market-chart-next-event-status"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {statusAnnouncement}
        </span>
        <Popover
          open={!!selectedEvent}
          onOpenChange={(open) => {
            if (open && nextEvent) onSelect(nextEvent)
            else if (!open) onDismiss()
          }}
        >
          <PopoverTrigger
            ref={badgeRef}
            disabled={!nextEvent}
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={cn(
                  "max-w-full min-w-0 justify-start rounded-lg border-border bg-card/95 px-3 text-left shadow-sm backdrop-blur-sm hover:bg-muted/80 max-md:px-2",
                  nextEvent && "pointer-events-auto h-auto min-h-11 py-1.5",
                  !nextEvent && calendarLoadError && "hidden"
                )}
                aria-label={[
                  dictionary.marketCharts.calendar.nextEvent,
                  fullSummaryLabel,
                ].join(": ")}
                title={nextEvent ? fullSummaryLabel : undefined}
                disabled={!nextEvent}
              />
            }
          >
            <span className="flex w-full min-w-0 items-center gap-1.5 text-xs leading-4">
              {nextEvent ? (
                <>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-muted-foreground">
                      <CalendarClock
                        data-icon="inline-start"
                        className="size-3.5 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span className="shrink-0 font-medium max-md:hidden">
                        {dictionary.marketCharts.calendar.nextEvent}
                      </span>
                      {nextEventTime ? (
                        <span className="min-w-0 truncate">
                          {nextEventTime}
                        </span>
                      ) : null}
                    </span>
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {nextEventTitle}
                    </span>
                  </span>
                  <span className="ml-1 flex shrink-0 flex-col border-l border-border pl-2 text-right">
                    <span className="text-xs text-muted-foreground">
                      {dictionary.marketCharts.calendar.remainingLabel}
                    </span>
                    <span className="text-sm font-semibold text-foreground tabular-nums">
                      {countdownLabel ||
                        dictionary.marketCharts.format.notAvailable}
                    </span>
                  </span>
                </>
              ) : (
                <>
                  {" "}
                  <CalendarClock
                    data-icon="inline-start"
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 truncate text-muted-foreground">
                    {emptyStatus}
                  </span>
                </>
              )}
            </span>
          </PopoverTrigger>
          {selectedEvent && (
            <PopoverContentInOverlay
              side="top"
              align="start"
              sideOffset={8}
              onBlur={(event) => {
                if (
                  event.relatedTarget === badgeRef.current &&
                  badgeRef.current?.matches(":active")
                )
                  return
                if (!event.currentTarget.contains(event.relatedTarget))
                  onDismiss()
              }}
              className="w-[min(24rem,calc(100vw_-_1.5rem))] max-w-[var(--available-width)] gap-0 overflow-hidden p-0"
            >
              <PopoverTitle className="sr-only">
                {dictionary.marketCharts.calendar.legendLabel}
              </PopoverTitle>
              <MarketChartCalendarEventList events={[selectedEvent]} />
            </PopoverContentInOverlay>
          )}
        </Popover>
        {calendarLoadError ? (
          <div className="flex max-w-full items-center justify-between gap-2 rounded-md bg-card/95 px-2 text-xs text-destructive md:flex-wrap">
            <span className="min-w-0 break-words">
              {calendarLoadedAt
                ? dictionary.marketCharts.calendar.stale
                : calendarLoadError}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="pointer-events-auto min-h-11 shrink-0 max-md:size-11 max-md:px-0"
              disabled={calendarLoading}
              onClick={onRetry}
            >
              <RefreshCw data-icon="inline-start" />
              <span className="max-md:sr-only">
                {dictionary.marketCharts.controls.refreshLatestData}
              </span>
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  )
}

function MarketChartAnnotationControls({
  annotationLayerEnabled,
  annotationLoadError,
  annotationLoading,
  calendarEvents,
  calendarLayerEnabled,
  calendarHistoryLoadError,
  calendarHistoryLoading,
  hasCurrentRange,
  freshness,
  groups,
  liveStatusLabel,
  liveStatusTone,
  onAnnotationRetry,
  onCalendarHistoryRetry,
}: {
  annotationLayerEnabled: boolean
  annotationLoadError: string | null
  annotationLoading: boolean
  calendarEvents: MarketChartEconomicCalendarEventResponse[]
  calendarLayerEnabled: boolean
  calendarHistoryLoadError: string | null
  calendarHistoryLoading: boolean
  hasCurrentRange: boolean
  freshness: ReturnType<typeof getFreshnessMetadata>
  groups: MarketChartAnnotationGroup[]
  liveStatusLabel: string | null
  liveStatusTone: "error" | "live" | "pending" | "stale"
  onAnnotationRetry: () => void
  onCalendarHistoryRetry: () => void
}) {
  const { dictionary, formatMessage, formatNumber } = useLocalization()
  const currentGroups = hasCurrentRange ? groups : []
  const calendarEventCount = hasCurrentRange ? calendarEvents.length : 0
  const label = annotationLayerEnabled
    ? !hasCurrentRange
      ? annotationLoading
        ? dictionary.marketCharts.annotations.loadingEvents
        : null
      : annotationLoading
        ? dictionary.marketCharts.annotations.loadingEvents
        : (annotationLoadError ??
          (currentGroups.length > 0
            ? formatMessage(dictionary.marketCharts.annotations.eventMarkers, {
                count: formatNumber(currentGroups.length),
              })
            : dictionary.marketCharts.annotations.noEvents))
    : null
  const calendarLabel = calendarLayerEnabled
    ? !hasCurrentRange
      ? calendarHistoryLoading
        ? dictionary.marketCharts.calendar.loadingEvents
        : null
      : calendarHistoryLoadError ||
        (calendarHistoryLoading
          ? dictionary.marketCharts.calendar.loadingEvents
          : calendarEventCount > 0
            ? formatMessage(dictionary.marketCharts.calendar.eventMarkers, {
                count: formatNumber(calendarEventCount),
              })
            : dictionary.marketCharts.calendar.noEvents)
    : null
  const hasEvents = currentGroups.length > 0
  const eventColorClassNames = getMarketChartAnnotationColorClassNames(
    getAnnotationGroupsSummaryDirection(currentGroups)
  )

  return (
    <div
      data-testid="market-chart-footer"
      className="@container/chart-footer border-t bg-muted/10 px-2 max-md:pl-14 md:px-3 md:py-0.5"
    >
      <div className="flex min-h-11 min-w-0 flex-wrap items-center gap-x-2 text-[11px] leading-4 text-muted-foreground max-md:pr-14 max-md:group-data-[fullscreen=true]/chart:pr-0 md:min-h-6 md:gap-y-1">
        {label || calendarLabel ? (
          <>
            <div
              className={cn(
                "min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 max-md:basis-full",
                calendarHistoryLoadError || annotationLoadError
                  ? "flex"
                  : "hidden @min-[50rem]/chart-footer:flex"
              )}
            >
              {label ? (
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span
                    role={annotationLoadError ? "alert" : "status"}
                    aria-live={annotationLoadError ? "assertive" : "polite"}
                    aria-atomic="true"
                    className="flex items-center gap-2"
                  >
                    <span
                      className={cn(
                        "size-2 rounded-full",
                        annotationLoadError
                          ? "bg-destructive"
                          : hasEvents
                            ? eventColorClassNames.dot
                            : "bg-muted-foreground/40"
                      )}
                    />
                    {label}
                  </span>
                  {annotationLoadError ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11"
                      aria-label={`${annotationLoadError} ${dictionary.marketCharts.controls.refreshLatestData}`}
                      disabled={annotationLoading}
                      onClick={onAnnotationRetry}
                    >
                      <RefreshCw data-icon="inline-start" />
                      {dictionary.marketCharts.controls.refreshLatestData}
                    </Button>
                  ) : null}
                </div>
              ) : null}
              {calendarLabel ? (
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span
                    role={calendarHistoryLoadError ? "alert" : "status"}
                    aria-live={
                      calendarHistoryLoadError ? "assertive" : "polite"
                    }
                    aria-atomic="true"
                    className="flex items-center gap-2"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-2 rounded-full",
                        calendarHistoryLoadError
                          ? "bg-destructive"
                          : calendarEventCount > 0
                            ? MARKET_CHART_CALENDAR_MARKER_FILL
                            : "bg-muted-foreground/40"
                      )}
                    />
                    {calendarLabel}
                  </span>
                  {calendarHistoryLoadError ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11"
                      aria-label={`${calendarHistoryLoadError} ${dictionary.marketCharts.controls.refreshLatestData}`}
                      disabled={calendarHistoryLoading}
                      onClick={onCalendarHistoryRetry}
                    >
                      <RefreshCw data-icon="inline-start" />
                      {dictionary.marketCharts.controls.refreshLatestData}
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
            <span
              data-testid="market-chart-marker-status"
              className="sr-only @min-[50rem]/chart-footer:hidden"
              role="status"
              aria-live="polite"
              aria-atomic="true"
              aria-hidden={
                annotationLoadError || calendarHistoryLoadError
                  ? true
                  : undefined
              }
            >
              {[label, calendarLabel].filter(Boolean).join(" · ")}
            </span>
          </>
        ) : null}
        <MarketChartAnnotationLegend
          annotationLayerEnabled={annotationLayerEnabled}
          calendarEventCount={calendarEventCount}
          calendarLayerEnabled={calendarLayerEnabled}
          groups={currentGroups}
        />
        {freshness || liveStatusLabel ? (
          <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-x-2 md:flex-none md:shrink-0 md:gap-x-3 md:pr-16">
            {liveStatusLabel ? (
              <span
                aria-live="polite"
                className="flex min-w-0 items-center gap-1.5 md:gap-2"
              >
                <span
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    liveStatusTone === "live"
                      ? "bg-primary"
                      : liveStatusTone === "error"
                        ? "bg-destructive"
                        : liveStatusTone === "stale"
                          ? "bg-muted-foreground"
                          : "bg-muted-foreground/40"
                  )}
                />
                <span className="truncate">{liveStatusLabel}</span>
              </span>
            ) : null}
            {freshness ? (
              <>
                <Popover>
                  <PopoverTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-11 shrink-0 gap-1 px-1.5 text-muted-foreground tabular-nums md:hidden"
                        aria-label={freshness.label}
                      />
                    }
                  >
                    <RefreshCw data-icon="inline-start" aria-hidden="true" />
                    <span className="text-[11px] leading-4 font-normal">
                      {freshness.time}
                    </span>
                  </PopoverTrigger>
                  <PopoverContentInOverlay
                    align="end"
                    side="top"
                    className="w-fit max-w-[calc(100vw-1.5rem)]"
                  >
                    <PopoverTitle>{freshness.label}</PopoverTitle>
                  </PopoverContentInOverlay>
                </Popover>
                <AppTimeMetadata
                  icon={RefreshCw}
                  className="text-[11px] leading-4 whitespace-nowrap max-md:hidden"
                >
                  {freshness.label}
                </AppTimeMetadata>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function MarketChartWorkbench({
  workspaceName,
  watchlistAssets,
  watchlistError,
  indicatorUserId,
  workspaceId,
  initialCandleLoad,
  initialLoadObserver,
}: MarketChartWorkbenchProps) {
  const localization = useLocalization()
  const { dictionary } = localization
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [alertScenario] = useState(() => searchParams.get("alertReview"))
  const [selection, setSelection] = useState<MarketChartSelectionState>(() =>
    createDefaultSelection(watchlistAssets)
  )
  const [errors, setErrors] = useState<FormErrors>({})
  const [phase, setPhase] = useState<WorkbenchPhase>("idle")
  const [data, setData] = useState<MarketChartDisplayData | null>(null)
  const [loadedData, setLoadedData] = useState<MarketChartDisplayData | null>(
    null
  )
  const [loadError, setLoadError] = useState<string | null>(null)
  const [annotationLoadError, setAnnotationLoadError] = useState<string | null>(
    null
  )
  const [annotationPendingRequests, setAnnotationPendingRequests] =
    useState<PendingSupplementalRequests>({ contextKey: "", count: 0 })
  const [liveState, setLiveState] = useState<MarketChartLiveRuntimeState>(
    DEFAULT_MARKET_CHART_LIVE_STATE
  )
  const [lastAssetId, setLastAssetId] = useState<string | null>(null)
  const [dataVersion, setDataVersion] = useState(0)
  const loadGenerationRef = useRef(0)
  const [activeLoadGeneration, setActiveLoadGeneration] = useState(0)
  const [fallbackInitialLoadObserver] = useState(() =>
    createMarketChartInitialLoadObserver()
  )
  const initialLoadObserverRef = useRef(
    initialLoadObserver ?? fallbackInitialLoadObserver
  )
  const initialCandleLoadRef = useRef(initialCandleLoad)
  const initialCandleLoadConsumedRef = useRef(false)

  useEffect(() => {
    function invalidateWorkspaceSelection() {
      loadGenerationRef.current += 1
      initialLoadObserverRef.current.cancelCurrent()
    }

    window.addEventListener(
      CURRENT_WORKSPACE_CHANGED_EVENT,
      invalidateWorkspaceSelection
    )

    return () => {
      window.removeEventListener(
        CURRENT_WORKSPACE_CHANGED_EVENT,
        invalidateWorkspaceSelection
      )
    }
  }, [])

  const [annotationLayerEnabled, setAnnotationLayerEnabled] = useState(true)
  const [calendarLayerPreference, setCalendarLayerPreference] = useState<
    boolean | null
  >(() => readStoredMarketChartCalendarVisibility())
  const [calendarLayerEnabled, setCalendarLayerEnabled] = useState(
    getInitialMarketChartCalendarVisibility
  )
  useEffect(
    () =>
      onPreferenceGrant(() => {
        const saved = readStoredMarketChartCalendarVisibility()
        if (saved !== null) {
          setCalendarLayerPreference(saved)
          setCalendarLayerEnabled(saved)
        }
      }),
    []
  )
  const [selectedCalendarImpacts, setSelectedCalendarImpacts] = useState<
    EconomicCalendarImpactLevel[]
  >(() => ["HIGH"])
  const [calendarHistoryLoadError, setCalendarHistoryLoadError] = useState<
    string | null
  >(null)
  const [calendarHistoryPendingRequests, setCalendarHistoryPendingRequests] =
    useState<PendingSupplementalRequests>({ contextKey: "", count: 0 })
  const [futureCalendarState, setFutureCalendarState] =
    useState<MarketChartFutureCalendarState | null>(null)
  const [currentCalendarTimestamp, setCurrentCalendarTimestamp] = useState(0)
  const annotationLayerEnabledRef = useRef(annotationLayerEnabled)
  const selectedCalendarImpactsRef = useRef(selectedCalendarImpacts)
  const annotationRequestGenerationRef = useRef(0)
  const [annotationRequestGeneration, setAnnotationRequestGeneration] =
    useState(0)
  const calendarHistoryRequestGenerationRef = useRef(0)
  const [
    calendarHistoryRequestGeneration,
    setCalendarHistoryRequestGeneration,
  ] = useState(0)
  const calendarHistoryRequestSequenceRef = useRef(0)
  const calendarHistoryLatestRequestRef = useRef(new Map<string, number>())
  const futureCalendarGenerationRef = useRef(0)
  const [selectedAnnotationGroupId, setSelectedAnnotationGroupId] = useState<
    string | null
  >(null)
  const [quickDetailEntity, setQuickDetailEntity] =
    useState<LocalQuickDetailEntity | null>(null)
  const quickDetailReturnTargetRef = useRef<{
    groupId: string
    triggerKey: string
  } | null>(null)
  const pendingRouteSelectionRef = useRef<MarketChartSelectionState | null>(
    null
  )
  const [isPending, startTransition] = useTransition()
  const hasWatchlistAssets = watchlistAssets.length > 0
  const selectedAsset = findWatchlistAsset(watchlistAssets, selection.assetId)
  const selectedAssetId = selectedAsset?.assetId ?? null
  const futureCalendarContextKey =
    selectedAssetId === null
      ? null
      : `${selectedAssetId}:${selectedCalendarImpacts.join(",")}`
  const currentFutureCalendarState =
    futureCalendarState?.contextKey === futureCalendarContextKey
      ? futureCalendarState
      : null
  const futureCalendarEvents = useMemo(
    () => currentFutureCalendarState?.events ?? [],
    [currentFutureCalendarState]
  )
  const futureCalendarLoadError = currentFutureCalendarState?.error ?? null
  const futureCalendarLoadedAt = currentFutureCalendarState?.loadedAt ?? null
  const futureCalendarLoading =
    selectedAssetId !== null &&
    selectedCalendarImpacts.length > 0 &&
    (currentFutureCalendarState?.loading ?? true)
  const isBusy = phase === "loading" || isPending
  const supplementalSelectionKey = `${selectedAssetId ?? "none"}:${selection.timeframe}`
  const chartData = loadedData ?? data
  const currentChartData =
    chartData?.asset.id === selectedAssetId &&
    chartData.timeframe === selection.timeframe
      ? chartData
      : null
  const hasCurrentRange = Boolean(currentChartData?.candles.length)
  const awaitingCurrentRange =
    selectedAssetId !== null &&
    !hasCurrentRange &&
    (phase === "idle" || phase === "loading")
  const annotationRequestContextKey = `${activeLoadGeneration}:${annotationRequestGeneration}:${supplementalSelectionKey}`
  const annotationLoading =
    awaitingCurrentRange ||
    (phase === "success" &&
      annotationPendingRequests.contextKey === annotationRequestContextKey &&
      annotationPendingRequests.count > 0)
  const calendarHistoryRequestContextKey = `${activeLoadGeneration}:${calendarHistoryRequestGeneration}:${selectedCalendarImpacts.join(",")}:${supplementalSelectionKey}`
  const calendarHistoryLoading =
    awaitingCurrentRange ||
    (phase === "success" &&
      calendarHistoryPendingRequests.contextKey ===
        calendarHistoryRequestContextKey &&
      calendarHistoryPendingRequests.count > 0)
  const timeframeLabels = getMarketChartTimeframeLabels(dictionary)
  const chartDataRef = useRef(chartData)
  const chartSelectionRef = useRef({
    assetId: selectedAssetId,
    timeframe: selection.timeframe,
  })
  useEffect(() => {
    chartSelectionRef.current = {
      assetId: selectedAssetId,
      timeframe: selection.timeframe,
    }
  }, [selectedAssetId, selection.timeframe])
  useEffect(() => {
    chartDataRef.current = chartData
  }, [chartData])
  const currentLiveState = selectedAssetId
    ? getLiveStateForContext(liveState, selectedAssetId, selection.timeframe)
    : DEFAULT_MARKET_CHART_LIVE_STATE
  const freshness = getFreshnessMetadata(currentLiveState, localization)
  const liveStatusLabel = getLiveStatusLabel(currentLiveState, localization)
  const liveStatusTone = getLiveStatusTone(currentLiveState)
  const liveQuote =
    currentLiveState.quote?.assetId === selectedAssetId
      ? currentLiveState.quote
      : null
  const liveCandle = currentLiveState.candle
  const annotationGroups = useMemo(() => {
    if (!annotationLayerEnabled || !currentChartData) {
      return []
    }

    return createMarketChartAnnotationGroups(
      currentChartData.annotations,
      currentChartData.candles,
      currentChartData.timeframe
    )
  }, [annotationLayerEnabled, currentChartData])

  useEffect(() => {
    if (phase === "success" && loadedData) {
      initialLoadObserverRef.current.finish(
        loadGenerationRef.current,
        "success"
      )
    }
  }, [loadedData, phase])
  useEffect(() => () => initialLoadObserverRef.current.cancelCurrent(), [])
  const allCalendarEvents = useMemo(
    () =>
      mergeMarketChartEconomicCalendarEvents(
        currentChartData?.economicCalendarEvents ?? [],
        futureCalendarEvents
      ),
    [currentChartData?.economicCalendarEvents, futureCalendarEvents]
  )
  const calendarEvents = useMemo(
    () =>
      allCalendarEvents.filter((event) =>
        isEconomicCalendarImpactSelected(event.impact, selectedCalendarImpacts)
      ),
    [allCalendarEvents, selectedCalendarImpacts]
  )
  const visibleCalendarEvents = useMemo(
    () => (calendarLayerEnabled ? calendarEvents : []),
    [calendarEvents, calendarLayerEnabled]
  )
  const calendarEventGroups = useMemo(() => {
    if (!calendarLayerEnabled || !currentChartData) {
      return []
    }

    return createMarketChartEconomicCalendarEventGroups(
      visibleCalendarEvents,
      currentChartData.candles
    )
  }, [calendarLayerEnabled, currentChartData, visibleCalendarEvents])
  const warmAnnotationGroups = useMemo(() => {
    if (
      !annotationLayerEnabled ||
      !currentChartData ||
      !isMarketChartWarmBandTimeframe(selection.timeframe)
    ) {
      return []
    }

    return createMarketChartWarmAnnotationGroups(
      currentChartData.annotations,
      currentChartData.candles,
      selection.timeframe
    )
  }, [annotationLayerEnabled, currentChartData, selection.timeframe])

  useEffect(() => {
    function updateCalendarClock() {
      if (!document.hidden) {
        setCurrentCalendarTimestamp(Date.now())
      }
    }

    updateCalendarClock()
    const intervalId = window.setInterval(updateCalendarClock, 1000)

    return () => window.clearInterval(intervalId)
  }, [])

  useEffect(() => {
    if (calendarLayerPreference !== null) {
      return
    }

    function updateAdaptiveCalendarVisibility() {
      setCalendarLayerEnabled(getAdaptiveMarketChartCalendarVisibility())
    }

    window.addEventListener("resize", updateAdaptiveCalendarVisibility)

    return () =>
      window.removeEventListener("resize", updateAdaptiveCalendarVisibility)
  }, [calendarLayerPreference])

  const selectedAnnotationGroup =
    [...annotationGroups, ...warmAnnotationGroups].find(
      (group) => group.id === selectedAnnotationGroupId
    ) ?? null

  useEffect(() => {
    const target = quickDetailReturnTargetRef.current

    if (quickDetailEntity || !target) {
      return
    }

    const returnTarget = target

    if (selectedAnnotationGroupId !== returnTarget.groupId) {
      quickDetailReturnTargetRef.current = null
      return
    }

    let frameId = 0
    let attempts = 0

    function restoreTriggerFocus() {
      const trigger = Array.from(
        document.querySelectorAll<HTMLElement>("[data-quick-detail-trigger]")
      ).find((element) => {
        if (
          element.getAttribute("data-quick-detail-trigger") !==
            returnTarget.triggerKey ||
          element.getAttribute("aria-hidden") === "true" ||
          element.hidden ||
          element.getClientRects().length === 0
        ) {
          return false
        }

        const style = window.getComputedStyle(element)
        return style.display !== "none" && style.visibility !== "hidden"
      })

      if (trigger) {
        trigger.focus()
        if (document.activeElement === trigger) {
          quickDetailReturnTargetRef.current = null
          return
        }
      }

      attempts += 1
      if (attempts < 30) {
        frameId = window.requestAnimationFrame(restoreTriggerFocus)
      }
    }

    frameId = window.requestAnimationFrame(restoreTriggerFocus)

    return () => window.cancelAnimationFrame(frameId)
  }, [quickDetailEntity, selectedAnnotationGroupId])

  useEffect(() => {
    annotationLayerEnabledRef.current = annotationLayerEnabled
  }, [annotationLayerEnabled])

  useEffect(() => {
    selectedCalendarImpactsRef.current = selectedCalendarImpacts
  }, [selectedCalendarImpacts])

  const loadAnnotations = useCallback(async function loadAnnotations(
    request: Pick<MarketChartAnnotationRequest, "assetId" | "from" | "to">
  ) {
    return getMarketChartAnnotations({
      assetId: request.assetId,
      from: request.from,
      to: request.to,
    })
  }, [])

  const loadEconomicCalendarEvents = useCallback(
    async function loadEconomicCalendarEvents(
      request: Pick<MarketChartAnnotationRequest, "assetId" | "from" | "to">,
      impacts: readonly EconomicCalendarImpactLevel[]
    ) {
      const requests = createMarketChartEconomicCalendarEventRequests(
        request,
        impacts
      )

      if (!requests.length) {
        return { events: [], failed: false }
      }

      const results = await Promise.all(
        requests.map((calendarRequest) =>
          getMarketChartEconomicCalendarEvents(calendarRequest)
        )
      )

      return {
        events: results.flatMap((result) =>
          result.success ? result.data : []
        ),
        failed: results.some((result) => !result.success),
      }
    },
    []
  )

  const startAnnotationSupplementalLoad = useCallback(
    function startAnnotationSupplementalLoad(
      request: Pick<MarketChartAnnotationRequest, "assetId" | "from" | "to">,
      timeframe: MarketChartTimeframe,
      loadGeneration: number,
      fallbackData?: MarketChartDisplayData
    ) {
      const requestGeneration = annotationRequestGenerationRef.current
      const contextKey = `${loadGeneration}:${requestGeneration}:${request.assetId}:${timeframe}`
      const isCurrent = () =>
        loadGenerationRef.current === loadGeneration &&
        annotationRequestGenerationRef.current === requestGeneration &&
        annotationLayerEnabledRef.current

      setAnnotationPendingRequests((current) =>
        updatePendingSupplementalRequests(current, contextKey, 1)
      )

      void (async () => {
        try {
          const result = await loadAnnotations(request)

          if (!isCurrent()) {
            return
          }

          if (!result.success) {
            setAnnotationLoadError(
              dictionary.marketCharts.annotations.loadError
            )
            return
          }

          setLoadedData((current) => {
            if (!isCurrent()) {
              return current
            }

            const baseData = current ?? fallbackData

            if (
              !baseData ||
              baseData.asset.id !== request.assetId ||
              baseData.timeframe !== timeframe
            ) {
              return current
            }

            return {
              ...baseData,
              annotations: mergeMarketChartAnnotations(
                baseData.annotations,
                result.data
              ),
            }
          })
        } catch {
          if (isCurrent()) {
            setAnnotationLoadError(
              dictionary.marketCharts.annotations.loadError
            )
          }
        } finally {
          setAnnotationPendingRequests((current) =>
            updatePendingSupplementalRequests(current, contextKey, -1)
          )
        }
      })()
    },
    [dictionary.marketCharts.annotations.loadError, loadAnnotations]
  )

  const startCalendarHistorySupplementalLoad = useCallback(
    function startCalendarHistorySupplementalLoad(
      request: Pick<MarketChartAnnotationRequest, "assetId" | "from" | "to">,
      timeframe: MarketChartTimeframe,
      loadGeneration: number,
      impacts: readonly EconomicCalendarImpactLevel[],
      selectionKey = impacts.join(","),
      fallbackData?: MarketChartDisplayData
    ) {
      const requestGeneration = calendarHistoryRequestGenerationRef.current
      const contextKey = `${loadGeneration}:${requestGeneration}:${selectionKey}:${request.assetId}:${timeframe}`
      const requestKey = `${contextKey}:${request.from}:${request.to}`
      const requestSequence = ++calendarHistoryRequestSequenceRef.current
      calendarHistoryLatestRequestRef.current.set(requestKey, requestSequence)
      const isCurrent = () =>
        loadGenerationRef.current === loadGeneration &&
        calendarHistoryRequestGenerationRef.current === requestGeneration &&
        selectedCalendarImpactsRef.current.join(",") === selectionKey &&
        calendarHistoryLatestRequestRef.current.get(requestKey) ===
          requestSequence

      setCalendarHistoryPendingRequests((current) =>
        updatePendingSupplementalRequests(current, contextKey, 1)
      )

      void (async () => {
        try {
          const result = await loadEconomicCalendarEvents(request, impacts)

          if (!isCurrent()) {
            return
          }

          if (result.failed) {
            setCalendarHistoryLoadError(
              dictionary.marketCharts.calendar.loadError
            )
          } else {
            setCalendarHistoryLoadError(null)
          }

          setLoadedData((current) => {
            if (!isCurrent()) {
              return current
            }

            const baseData = current ?? fallbackData

            if (
              !baseData ||
              baseData.asset.id !== request.assetId ||
              baseData.timeframe !== timeframe
            ) {
              return current
            }

            return {
              ...baseData,
              economicCalendarEvents: mergeMarketChartEconomicCalendarEvents(
                baseData.economicCalendarEvents,
                result.events
              ),
            }
          })
        } catch {
          if (isCurrent()) {
            setCalendarHistoryLoadError(
              dictionary.marketCharts.calendar.loadError
            )
          }
        } finally {
          setCalendarHistoryPendingRequests((current) =>
            updatePendingSupplementalRequests(current, contextKey, -1)
          )
        }
      })()
    },
    [dictionary.marketCharts.calendar.loadError, loadEconomicCalendarEvents]
  )

  const loadFutureCalendarEvents = useCallback(
    async function loadFutureCalendarEvents(
      assetId: number,
      impacts: readonly EconomicCalendarImpactLevel[]
    ) {
      const generation = ++futureCalendarGenerationRef.current
      const contextKey = `${assetId}:${impacts.join(",")}`

      if (!impacts.length) {
        setFutureCalendarState(null)
        return
      }

      const request = createMarketChartFutureCalendarRequest({
        assetId,
        currentTimestamp: Date.now(),
        impacts,
      })

      if (!request) {
        return
      }

      setFutureCalendarState((current) =>
        current?.contextKey === contextKey
          ? { ...current, loading: true }
          : {
              contextKey,
              events: [],
              error: null,
              loadedAt: null,
              loading: true,
            }
      )

      function setFailure(error: string) {
        setFutureCalendarState((current) => {
          const cached = current?.contextKey === contextKey ? current : null

          return {
            contextKey,
            events: cached?.events ?? [],
            error,
            loadedAt: cached?.loadedAt ?? null,
            loading: false,
          }
        })
      }

      try {
        const result = await getMarketChartEconomicCalendarEvents(request)

        if (futureCalendarGenerationRef.current !== generation) {
          return
        }

        if (!result.success) {
          setFailure(dictionary.marketCharts.calendar.loadError)
          return
        }

        setFutureCalendarState({
          contextKey,
          events: result.data,
          error: null,
          loadedAt: new Date().toISOString(),
          loading: false,
        })
      } catch {
        if (futureCalendarGenerationRef.current !== generation) {
          return
        }

        setFailure(dictionary.marketCharts.calendar.loadError)
      }
    },
    [dictionary.marketCharts.calendar.loadError]
  )

  const loadCandles = useCallback(
    async function loadCandles(
      asset: WorkspaceWatchlistAssetListItemResponse,
      timeframe: MarketChartTimeframe
    ) {
      const loadGeneration = ++loadGenerationRef.current
      setActiveLoadGeneration(loadGeneration)
      const previousData = chartDataRef.current
      const candidateInitialLoad = initialCandleLoadRef.current
      const useInitialLoad =
        !initialCandleLoadConsumedRef.current &&
        candidateInitialLoad?.workspaceId === (workspaceId ?? null) &&
        candidateInitialLoad.request.assetId === asset.assetId &&
        candidateInitialLoad.request.timeframe === timeframe
          ? candidateInitialLoad
          : null
      initialCandleLoadConsumedRef.current = true

      const request =
        useInitialLoad?.request ??
        createLatestHistoryRequest({
          assetId: asset.assetId,
          currentTimestamp: Date.now(),
          timeframe,
        })
      setPhase("loading")
      setLoadError(null)
      setAnnotationLoadError(null)
      setCalendarHistoryLoadError(null)
      setLoadedData(null)
      setLiveState({
        ...DEFAULT_MARKET_CHART_LIVE_STATE,
        assetId: asset.assetId,
        timeframe,
      })
      setLastAssetId(String(asset.assetId))
      setSelectedAnnotationGroupId(null)

      if (!request) {
        setData(null)
        setLoadedData(null)
        setPhase("error")
        setLoadError(dictionary.marketCharts.responseInvalid)
        return
      }

      if (useInitialLoad) {
        if (!initialLoadObserverRef.current.adopt(loadGeneration)) {
          initialLoadObserverRef.current.start(loadGeneration)
        }
        useInitialLoad.start({
          loadError: dictionary.marketCharts.loadError,
          responseInvalid: dictionary.marketCharts.responseInvalid,
        })
      } else {
        initialLoadObserverRef.current.cancelCurrent()
        initialLoadObserverRef.current.start(loadGeneration)
      }

      let result: ActionResult<MarketChartCandleResponse>
      try {
        result = useInitialLoad
          ? await useInitialLoad.promise
          : await requestMarketChartCandles(request, {
              loadError: dictionary.marketCharts.loadError,
              responseInvalid: dictionary.marketCharts.responseInvalid,
            })
      } catch (error) {
        initialLoadObserverRef.current.finish(loadGeneration, "error")
        throw error
      }

      if (loadGenerationRef.current !== loadGeneration) {
        initialLoadObserverRef.current.finish(loadGeneration, "stale")
        return
      }

      if (!result.success) {
        initialLoadObserverRef.current.finish(loadGeneration, "error")
        setData(null)
        setLoadedData(null)
        setPhase("error")
        setLoadError(result.error)
        return
      }

      const candles = normalizeCandleItems(result.data.candles)
      const displayedInterval = deriveMarketChartDisplayedCandleInterval(
        candles,
        timeframe,
        request.to
      )

      if (candles.length > 0 && !displayedInterval) {
        initialLoadObserverRef.current.finish(
          loadGeneration,
          "validation_error"
        )
        setData(null)
        setLoadedData(null)
        setPhase("error")
        setLoadError(dictionary.marketCharts.responseInvalid)
        return
      }

      if (loadGenerationRef.current !== loadGeneration) {
        initialLoadObserverRef.current.finish(loadGeneration, "stale")
        return
      }

      const displayData = {
        ...result.data,
        candles,
        from: displayedInterval?.from ?? request.to,
        to: displayedInterval?.to ?? request.to,
      }
      const displayedRange = displayedInterval
        ? {
            assetId: request.assetId,
            from: displayedInterval.from,
            to: displayedInterval.to,
          }
        : null

      const rangeFrom = displayedRange ? Date.parse(displayedRange.from) : NaN
      const rangeTo = displayedRange ? Date.parse(displayedRange.to) : NaN
      const annotations =
        annotationLayerEnabledRef.current &&
        displayedRange &&
        previousData?.asset.id === request.assetId
          ? previousData.annotations.filter((annotation) => {
              const time = Date.parse(annotation.time)

              return (
                annotation.assetId === request.assetId &&
                time >= rangeFrom &&
                time < rangeTo
              )
            })
          : []
      const economicCalendarEvents =
        displayedRange && previousData?.asset.id === request.assetId
          ? previousData.economicCalendarEvents.filter((event) => {
              const time = getMarketChartCalendarEventTimestamp(event)

              return (
                time !== null &&
                time >= rangeFrom &&
                time < rangeTo &&
                (event.assetId === undefined ||
                  event.assetId === request.assetId)
              )
            })
          : []

      const nextData = createMarketChartDisplayData(
        displayData,
        annotations,
        economicCalendarEvents
      )

      setData(nextData)
      setLoadedData(nextData)
      setLiveState({
        ...DEFAULT_MARKET_CHART_LIVE_STATE,
        assetId: asset.assetId,
        timeframe,
        transportState: "CONNECTING",
      })
      setDataVersion((v) => v + 1)
      setPhase("success")

      if (displayedRange && annotationLayerEnabledRef.current) {
        startAnnotationSupplementalLoad(
          displayedRange,
          timeframe,
          loadGeneration,
          nextData
        )
      }

      if (displayedRange && selectedCalendarImpactsRef.current.length > 0) {
        const impacts = [...selectedCalendarImpactsRef.current]
        startCalendarHistorySupplementalLoad(
          displayedRange,
          timeframe,
          loadGeneration,
          impacts,
          impacts.join(","),
          nextData
        )
      }
    },
    [
      dictionary.marketCharts.loadError,
      dictionary.marketCharts.responseInvalid,
      startAnnotationSupplementalLoad,
      startCalendarHistorySupplementalLoad,
      workspaceId,
    ]
  )

  useEffect(() => {
    futureCalendarGenerationRef.current += 1

    if (selectedAssetId === null || !selectedCalendarImpacts.length) {
      return
    }

    let active = true
    const assetId = selectedAssetId
    const impacts = [...selectedCalendarImpacts]

    function refresh() {
      if (active && !document.hidden) {
        void loadFutureCalendarEvents(assetId, impacts)
      }
    }

    function refreshHistory() {
      if (!active || document.hidden) return

      const currentData = chartDataRef.current
      if (
        !currentData ||
        currentData.asset.id !== assetId ||
        chartSelectionRef.current.assetId !== assetId ||
        currentData.timeframe !== chartSelectionRef.current.timeframe ||
        !currentData.candles.length
      ) {
        return
      }

      const currentImpacts = [...selectedCalendarImpactsRef.current]
      if (!currentImpacts.length) return

      startCalendarHistorySupplementalLoad(
        {
          assetId,
          from: currentData.from,
          to: currentData.to,
        },
        currentData.timeframe,
        loadGenerationRef.current,
        currentImpacts,
        currentImpacts.join(","),
        currentData
      )
    }

    function handleVisibilityChange() {
      if (!document.hidden) {
        setCurrentCalendarTimestamp(Date.now())
        refresh()
        refreshHistory()
      }
    }

    refresh()
    const intervalId = window.setInterval(() => {
      refresh()
      refreshHistory()
    }, MARKET_CHART_CALENDAR_REFRESH_INTERVAL_MS)
    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () => {
      active = false
      window.clearInterval(intervalId)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [
    loadFutureCalendarEvents,
    selectedAssetId,
    selectedCalendarImpacts,
    startCalendarHistorySupplementalLoad,
  ])

  useEffect(() => {
    if (phase !== "success" || selectedAssetId === null) {
      return
    }

    let active = true

    const stream = openMarketChartLiveStream({
      assetId: selectedAssetId,
      timeframe: selection.timeframe,
      onErrorEvent(value) {
        if (!active || value.assetId !== selectedAssetId) {
          return
        }

        setLiveState((state) => ({
          ...getLiveStateForContext(
            state,
            selectedAssetId,
            selection.timeframe
          ),
          error: value.message,
          transportState: "ERROR",
        }))
      },
      onInvalidEvent() {
        if (!active) {
          return
        }

        setLiveState((state) => ({
          ...getLiveStateForContext(
            state,
            selectedAssetId,
            selection.timeframe
          ),
          error: dictionary.marketCharts.live.invalidPayload,
          transportState: "ERROR",
        }))
      },
      onOpen() {
        if (!active) {
          return
        }

        setLiveState((state) => ({
          ...getLiveStateForContext(
            state,
            selectedAssetId,
            selection.timeframe
          ),
          error: null,
        }))
      },
      onPrice(value) {
        if (!active || value.assetId !== selectedAssetId) {
          return
        }

        setLiveState((state) => {
          const current = getLiveStateForContext(
            state,
            selectedAssetId,
            selection.timeframe
          )
          const update = deriveLiveCandleUpdate({
            assetId: selectedAssetId,
            chartData: chartDataRef.current,
            current,
            quote: value,
            timeframe: selection.timeframe,
          })

          if (!update.accepted) {
            return current
          }

          return {
            ...current,
            candle: update.candle,
            error: null,
            quote: value,
            status: null,
            transportState: null,
          }
        })
      },
      onSnapshot(value) {
        if (
          !active ||
          value.timeframe !== selection.timeframe ||
          value.status.assetId !== selectedAssetId ||
          (value.quote !== null && value.quote.assetId !== selectedAssetId)
        ) {
          return
        }

        setLiveState((state) => {
          const current = getLiveStateForContext(
            state,
            selectedAssetId,
            selection.timeframe
          )
          const update = value.quote
            ? deriveLiveCandleUpdate({
                assetId: selectedAssetId,
                chartData: chartDataRef.current,
                current,
                quote: value.quote,
                timeframe: selection.timeframe,
              })
            : null
          const acceptedUpdate = update?.accepted ? update : null

          return {
            ...current,
            candle: acceptedUpdate ? acceptedUpdate.candle : current.candle,
            error: null,
            quote: acceptedUpdate && value.quote ? value.quote : current.quote,
            status: value.status,
            transportState: null,
          }
        })
      },
      onStatus(value) {
        if (!active || value.assetId !== selectedAssetId) {
          return
        }

        setLiveState((state) => ({
          ...getLiveStateForContext(
            state,
            selectedAssetId,
            selection.timeframe
          ),
          error: value.state === "ERROR" ? value.message : null,
          status: value,
          transportState: null,
        }))
      },
      onTransportError(transportState) {
        if (!active) {
          return
        }

        setLiveState((state) => {
          const current = getLiveStateForContext(
            state,
            selectedAssetId,
            selection.timeframe
          )
          return {
            ...current,
            error: transportState === "RECONNECTING" ? null : current.error,
            status: null,
            transportState,
          }
        })
      },
    })

    return () => {
      active = false
      stream.close()
    }
  }, [
    dictionary.marketCharts.live.invalidPayload,
    phase,
    selectedAssetId,
    selection.timeframe,
  ])

  useEffect(() => {
    if (isPending) {
      return
    }

    const pendingRouteSelection = pendingRouteSelectionRef.current
    const preservePendingLoad =
      pendingRouteSelection !== null &&
      !watchlistError &&
      findWatchlistAsset(watchlistAssets, pendingRouteSelection.assetId) !==
        null
    const routeAssetId = getSingleParam(searchParams, "assetId")
    const routeTimeframeParam = getSingleParam(searchParams, "timeframe")
    const routeTimeframe = getTimeframeFromSearchParams(searchParams)
    const initialLoadAssetId =
      routeAssetId || String(watchlistAssets[0]?.assetId ?? "")
    const initialLoad = initialCandleLoadRef.current
    const preserveInitialLoad =
      !initialCandleLoadConsumedRef.current &&
      initialLoad !== null &&
      initialLoad !== undefined &&
      !watchlistError &&
      hasWatchlistAssets &&
      (!routeTimeframeParam || isMarketChartTimeframe(routeTimeframeParam)) &&
      initialLoad.workspaceId === (workspaceId ?? null) &&
      initialLoad.request.assetId === Number(initialLoadAssetId) &&
      initialLoad.request.timeframe === routeTimeframe &&
      findWatchlistAsset(watchlistAssets, initialLoadAssetId) !== null

    // The wrapper owns the validated first request until the workbench adopts it.
    if (!preservePendingLoad && !preserveInitialLoad) {
      initialLoadObserverRef.current.cancelCurrent()
      loadGenerationRef.current += 1
    }

    const timeoutId = window.setTimeout(() => {
      setAnnotationLoadError(null)
      setCalendarHistoryLoadError(null)

      if (watchlistError) {
        setData(null)
        setLoadedData(null)
        setErrors({ form: watchlistError })
        setLoadError(watchlistError)
        setLiveState(DEFAULT_MARKET_CHART_LIVE_STATE)
        setPhase("idle")
        setLastAssetId(null)
        setSelectedAnnotationGroupId(null)
        return
      }

      if (!hasWatchlistAssets) {
        setSelection(createDefaultSelection(watchlistAssets))
        setData(null)
        setLoadedData(null)
        setErrors({})
        setLoadError(null)
        setLiveState(DEFAULT_MARKET_CHART_LIVE_STATE)
        setPhase("idle")
        setLastAssetId(null)
        setSelectedAnnotationGroupId(null)
        return
      }

      const assetId = getSingleParam(searchParams, "assetId")
      const timeframeParam = getSingleParam(searchParams, "timeframe")
      const timeframe = getTimeframeFromSearchParams(searchParams)
      const pendingRouteSelection = pendingRouteSelectionRef.current

      if (pendingRouteSelection) {
        const matchesPendingRoute =
          pendingRouteSelection.assetId === (assetId ?? "") &&
          pendingRouteSelection.timeframe === timeframe

        if (!matchesPendingRoute) {
          startTransition(() => {
            router.replace(
              `${pathname}?${createQueryString(pendingRouteSelection)}`,
              { scroll: false }
            )
          })
          return
        }

        pendingRouteSelectionRef.current = null
        return
      }

      if (timeframeParam && !isMarketChartTimeframe(timeframeParam)) {
        setSelection({
          assetId: assetId || String(watchlistAssets[0].assetId),
          timeframe: DEFAULT_MARKET_CHART_TIMEFRAME,
        })
        setData(null)
        setLoadedData(null)
        setErrors({
          timeframe: dictionary.marketCharts.state.unsupportedTimeframeUrl,
        })
        setLoadError(dictionary.marketCharts.state.unsupportedTimeframeUrlError)
        setLiveState(DEFAULT_MARKET_CHART_LIVE_STATE)
        setPhase("error")
        setLastAssetId(null)
        setSelectedAnnotationGroupId(null)
        return
      }

      if (!assetId) {
        const defaultAsset = watchlistAssets[0]
        if (!defaultAsset) {
          return
        }

        const nextSelection = {
          assetId: String(defaultAsset.assetId),
          timeframe,
        }
        setSelection(nextSelection)
        setErrors({})
        pendingRouteSelectionRef.current = nextSelection
        void loadCandles(defaultAsset, timeframe)
        startTransition(() => {
          router.replace(`${pathname}?${createQueryString(nextSelection)}`, {
            scroll: false,
          })
        })
        return
      }

      const asset = findWatchlistAsset(watchlistAssets, assetId)
      const nextSelection = { assetId, timeframe }
      setSelection(nextSelection)

      if (!asset) {
        setData(null)
        setLoadedData(null)
        setErrors({
          assetId: dictionary.marketCharts.state.assetMissingUrl,
        })
        setLoadError(dictionary.marketCharts.state.assetMissingUrlError)
        setLiveState(DEFAULT_MARKET_CHART_LIVE_STATE)
        setPhase("error")
        setLastAssetId(null)
        setSelectedAnnotationGroupId(null)
        return
      }

      setErrors({})
      void loadCandles(asset, timeframe)
    }, 0)

    return () => window.clearTimeout(timeoutId)
  }, [
    dictionary,
    hasWatchlistAssets,
    isPending,
    loadCandles,
    pathname,
    router,
    searchParams,
    watchlistAssets,
    watchlistError,
    workspaceId,
  ])

  function updateRoute(nextSelection: MarketChartSelectionState) {
    initialLoadObserverRef.current.cancelCurrent()
    loadGenerationRef.current += 1
    setAnnotationLoadError(null)
    setCalendarHistoryLoadError(null)
    const asset = nextSelection.assetId
      ? findWatchlistAsset(watchlistAssets, nextSelection.assetId)
      : null
    pendingRouteSelectionRef.current = asset ? nextSelection : null
    setSelection(nextSelection)
    setErrors({})

    if (!nextSelection.assetId) {
      pendingRouteSelectionRef.current = null
      setData(null)
      setLoadedData(null)
      setLiveState(DEFAULT_MARKET_CHART_LIVE_STATE)
      setPhase("idle")
      setSelectedAnnotationGroupId(null)
      return
    }

    setPhase("loading")
    setLoadedData(null)
    setLiveState(DEFAULT_MARKET_CHART_LIVE_STATE)
    setSelectedAnnotationGroupId(null)
    startTransition(() => {
      router.replace(`${pathname}?${createQueryString(nextSelection)}`, {
        scroll: false,
      })
    })
    // Background server-action responses can carry the previous query URL.
    window.history.replaceState(
      window.history.state,
      "",
      `${pathname}?${createQueryString(nextSelection)}`
    )
    if (asset) {
      void loadCandles(asset, nextSelection.timeframe)
    }
  }

  function handleAssetChange(assetId: string) {
    updateRoute({ ...selection, assetId })
  }

  function handleTimeframeChange(value: string) {
    if (!isMarketChartTimeframe(value)) {
      setErrors((current) => ({
        ...current,
        timeframe: dictionary.marketCharts.unsupportedTimeframe,
      }))
      return
    }

    updateRoute({ ...selection, timeframe: value })
  }

  function handleAnnotationLayerChange(checked: boolean) {
    annotationRequestGenerationRef.current += 1
    setAnnotationRequestGeneration(annotationRequestGenerationRef.current)
    annotationLayerEnabledRef.current = checked
    setAnnotationLayerEnabled(checked)
    setSelectedAnnotationGroupId(null)

    if (!checked) {
      setAnnotationLoadError(null)
      return
    }

    setAnnotationLoadError(null)
    if (phase === "success" && chartData?.candles.length && selectedAsset) {
      startAnnotationSupplementalLoad(
        {
          assetId: selectedAsset.assetId,
          from: chartData.from,
          to: chartData.to,
        },
        chartData.timeframe,
        loadGenerationRef.current,
        chartData
      )
    }
  }

  function handleAnnotationRetry() {
    if (phase !== "success" || !chartData?.candles.length || !selectedAsset) {
      return
    }

    annotationRequestGenerationRef.current += 1
    setAnnotationRequestGeneration(annotationRequestGenerationRef.current)
    setAnnotationLoadError(null)
    startAnnotationSupplementalLoad(
      {
        assetId: selectedAsset.assetId,
        from: chartData.from,
        to: chartData.to,
      },
      chartData.timeframe,
      loadGenerationRef.current,
      chartData
    )
  }

  function handleCalendarLayerChange(checked: boolean) {
    setCalendarLayerPreference(checked)
    setCalendarLayerEnabled(checked)
    writeStoredMarketChartCalendarVisibility(checked)
  }

  function handleCalendarImpactChange(
    impact: EconomicCalendarImpactLevel,
    checked: boolean
  ) {
    const currentImpacts = selectedCalendarImpactsRef.current
    const nextImpacts = checked
      ? ECONOMIC_CALENDAR_IMPACT_LEVELS.filter(
          (level) => level === impact || currentImpacts.includes(level)
        )
      : currentImpacts.filter((level) => level !== impact)

    if (currentImpacts.length === nextImpacts.length) {
      return
    }

    selectedCalendarImpactsRef.current = nextImpacts
    setSelectedCalendarImpacts(nextImpacts)
    calendarHistoryRequestGenerationRef.current += 1
    setCalendarHistoryRequestGeneration(
      calendarHistoryRequestGenerationRef.current
    )
    setCalendarHistoryLoadError(null)

    if (
      !nextImpacts.length ||
      phase !== "success" ||
      !chartData?.candles.length ||
      !selectedAsset
    ) {
      return
    }

    startCalendarHistorySupplementalLoad(
      {
        assetId: selectedAsset.assetId,
        from: chartData.from,
        to: chartData.to,
      },
      chartData.timeframe,
      loadGenerationRef.current,
      nextImpacts,
      nextImpacts.join(","),
      chartData
    )
  }

  function handleCalendarHistoryRetry() {
    if (
      phase !== "success" ||
      !chartData?.candles.length ||
      !selectedAsset ||
      !selectedCalendarImpactsRef.current.length
    ) {
      return
    }

    const impacts = [...selectedCalendarImpactsRef.current]
    calendarHistoryRequestGenerationRef.current += 1
    setCalendarHistoryRequestGeneration(
      calendarHistoryRequestGenerationRef.current
    )
    setCalendarHistoryLoadError(null)
    startCalendarHistorySupplementalLoad(
      {
        assetId: selectedAsset.assetId,
        from: chartData.from,
        to: chartData.to,
      },
      chartData.timeframe,
      loadGenerationRef.current,
      impacts,
      impacts.join(","),
      chartData
    )
  }

  function handleAnnotationSelect(groupId: string) {
    setSelectedAnnotationGroupId(groupId)
  }

  function handleAnnotationClose() {
    setSelectedAnnotationGroupId(null)
  }

  function handleAnnotationDetailOpen(
    entity: LocalQuickDetailEntity,
    triggerKey: string
  ) {
    if (!selectedAnnotationGroupId) {
      return
    }

    quickDetailReturnTargetRef.current = {
      groupId: selectedAnnotationGroupId,
      triggerKey,
    }
    setQuickDetailEntity(entity)
  }

  function handleAnnotationEventOpen(eventId: number, triggerKey: string) {
    handleAnnotationDetailOpen({ id: eventId, kind: "event" }, triggerKey)
  }

  function handleLoadedDataChange(nextData: MarketChartLoadedData) {
    setLoadedData((current) => {
      const baseData = current ?? data

      if (!baseData) {
        return current
      }

      return {
        ...baseData,
        annotations: mergeMarketChartAnnotations(
          baseData.annotations,
          nextData.annotations
        ),
        candles: mergeCandleItems(baseData.candles, nextData.candles),
        economicCalendarEvents: mergeMarketChartEconomicCalendarEvents(
          baseData.economicCalendarEvents,
          nextData.economicCalendarEvents
        ),
        from:
          nextData.from && Date.parse(nextData.from) < Date.parse(baseData.from)
            ? nextData.from
            : baseData.from,
      }
    })
  }

  async function handleLoadOlderCandles(
    request: MarketChartCandleRequest
  ): Promise<ActionResult<MarketChartLoadedData>> {
    const loadGeneration = loadGenerationRef.current

    function emptyPage(): ActionResult<MarketChartLoadedData> {
      return {
        success: true,
        data: {
          annotations: [],
          candles: [],
          economicCalendarEvents: [],
          from: request.to,
        },
      }
    }

    if (
      phase !== "success" ||
      request.assetId !== selectedAssetId ||
      request.timeframe !== selection.timeframe
    ) {
      return emptyPage()
    }

    const result = await requestMarketChartCandles(request, {
      loadError: dictionary.marketCharts.loadError,
      responseInvalid: dictionary.marketCharts.responseInvalid,
    })

    if (loadGenerationRef.current !== loadGeneration) {
      return emptyPage()
    }

    if (!result.success) {
      return result
    }

    const candles = normalizeCandleItems(result.data.candles)

    if (!candles.length) {
      return emptyPage()
    }

    const displayedInterval = deriveMarketChartDisplayedCandleInterval(
      candles,
      request.timeframe,
      request.to
    )

    if (!displayedInterval) {
      return {
        success: false,
        error: dictionary.marketCharts.responseInvalid,
      }
    }

    const displayedRange = {
      assetId: request.assetId,
      from: displayedInterval.from,
      to: displayedInterval.to,
    }

    if (annotationLayerEnabledRef.current) {
      startAnnotationSupplementalLoad(
        {
          assetId: request.assetId,
          from: displayedInterval.from,
          to: request.to,
        },
        request.timeframe,
        loadGeneration
      )
    }
    const impacts = [...selectedCalendarImpactsRef.current]
    if (impacts.length) {
      startCalendarHistorySupplementalLoad(
        displayedRange,
        request.timeframe,
        loadGeneration,
        impacts,
        impacts.join(",")
      )
    }

    return {
      success: true,
      data: {
        annotations: [],
        candles,
        economicCalendarEvents: [],
        from: displayedInterval.from,
      },
    }
  }

  function handleRefresh() {
    const asset =
      selectedAsset || findWatchlistAsset(watchlistAssets, lastAssetId || "")

    if (!asset) {
      setErrors({
        assetId: dictionary.marketCharts.state.selectAssetBeforeRefresh,
      })
      return
    }

    void loadFutureCalendarEvents(
      asset.assetId,
      selectedCalendarImpactsRef.current
    )
    void loadCandles(asset, selection.timeframe)
  }

  const renderSurface = (alerts?: ChartAlertSlot) => (
    <ChartSurfaceWithSignalSend
      alerts={alerts}
      annotationLayerEnabled={annotationLayerEnabled}
      annotationLoadError={annotationLoadError}
      annotationLoading={annotationLoading}
      annotationGroups={annotationGroups}
      calendarEventGroups={calendarEventGroups}
      calendarEvents={calendarEvents}
      nextCalendarEvents={futureCalendarEvents.filter((event) =>
        isEconomicCalendarImpactSelected(event.impact, selectedCalendarImpacts)
      )}
      calendarMarkerEvents={visibleCalendarEvents}
      calendarLayerEnabled={calendarLayerEnabled}
      selectedCalendarImpacts={selectedCalendarImpacts}
      calendarHistoryLoadError={calendarHistoryLoadError}
      calendarHistoryLoading={calendarHistoryLoading}
      hasCurrentRange={hasCurrentRange}
      futureCalendarLoadError={futureCalendarLoadError}
      calendarLoadedAt={futureCalendarLoadedAt}
      calendarLoading={futureCalendarLoading}
      currentCalendarTimestamp={currentCalendarTimestamp}
      warmAnnotationGroups={warmAnnotationGroups}
      dataVersion={dataVersion}
      data={chartData}
      error={loadError}
      errors={errors}
      freshness={freshness}
      liveCandle={liveCandle}
      liveQuote={liveQuote}
      liveQuoteIsLive={liveStatusTone === "live"}
      isBusy={isBusy}
      liveStatusLabel={liveStatusLabel}
      liveStatusTone={liveStatusTone}
      phase={phase}
      selection={selection}
      selectedAsset={selectedAsset}
      quickDetailEntity={quickDetailEntity}
      selectedAnnotationGroup={selectedAnnotationGroup}
      timeframeLabels={timeframeLabels}
      watchlistAssets={watchlistAssets}
      watchlistError={watchlistError}
      indicatorUserId={indicatorUserId}
      workspaceId={workspaceId}
      hasWatchlistAssets={hasWatchlistAssets}
      onAnnotationClose={handleAnnotationClose}
      onAnnotationEventOpen={handleAnnotationEventOpen}
      onAnnotationLayerChange={handleAnnotationLayerChange}
      onAnnotationSelect={handleAnnotationSelect}
      onAnnotationRetry={handleAnnotationRetry}
      onQuickDetailClose={() => setQuickDetailEntity(null)}
      onCalendarLayerChange={handleCalendarLayerChange}
      onCalendarImpactChange={handleCalendarImpactChange}
      onCalendarHistoryRetry={handleCalendarHistoryRetry}
      onCalendarRetry={() => {
        if (selectedAsset) {
          void loadFutureCalendarEvents(
            selectedAsset.assetId,
            selectedCalendarImpactsRef.current
          )
        }
      }}
      onAssetChange={handleAssetChange}
      onLoadedDataChange={handleLoadedDataChange}
      onLoadOlderCandles={handleLoadOlderCandles}
      onRetry={handleRefresh}
      onTimeframeChange={handleTimeframeChange}
    />
  )
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col" aria-busy={isBusy}>
      {errors.form ? (
        <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">
          {errors.form}
        </div>
      ) : null}

      {DevAlertSession && alertScenario ? (
        <DevAlertSession
          visited={false}
          scenario={alertScenario}
          chart={{
            symbol: selectedAsset?.assetSymbol,
            workspace: workspaceName,
            price:
              liveQuote?.price ??
              liveCandle?.close ??
              currentChartData?.candles.at(-1)?.close,
            precision: currentChartData?.asset.pricePrecision ?? undefined,
            render: renderSurface,
            focusAsset: (symbol) => {
              const asset = watchlistAssets.find(
                (a) => a.assetSymbol === symbol
              )
              if (asset && asset.assetId !== selectedAsset?.assetId)
                handleAssetChange(String(asset.assetId))
            },
          }}
        />
      ) : workspaceId ? (
        <AlertSession
          key={String(indicatorUserId) + ":" + workspaceId}
          userId={indicatorUserId}
          onNavigate={(id) => {
            handleAssetChange(String(id))
            if (!findWatchlistAsset(watchlistAssets, String(id)))
              router.refresh()
          }}
          workspaceId={workspaceId}
          assetId={selectedAsset?.assetId}
          symbol={selectedAsset?.assetSymbol}
          chartReady={!!currentChartData?.candles.length}
          price={
            liveQuote?.price ??
            liveCandle?.close ??
            currentChartData?.candles.at(-1)?.close
          }
          precision={currentChartData?.asset.pricePrecision}
          render={renderSurface}
        />
      ) : (
        renderSurface()
      )}

      <div
        className={cn(
          "sr-only",
          phase === "error" ? "aria-live-assertive" : "aria-live-polite"
        )}
        aria-live={phase === "error" ? "assertive" : "polite"}
      >
        {phase === "loading"
          ? dictionary.marketCharts.state.loadingAnnouncement
          : phase === "success"
            ? dictionary.marketCharts.state.successAnnouncement
            : phase === "error"
              ? loadError || dictionary.marketCharts.state.errorAnnouncement
              : ""}
      </div>
    </div>
  )
}
