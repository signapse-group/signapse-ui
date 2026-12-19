"use client"

import { usePreferences } from "@/lib/consent"
import * as React from "react"
import Markdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"
import { useDebouncedCallback } from "use-debounce"
import {
  ArrowUpIcon,
  ChartCandlestick,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  ClockIcon,
  HistoryIcon,
  MaximizeIcon,
  MinimizeIcon,
  PenLineIcon,
  SquareIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"

import {
  createMarketConversation,
  getCurrentMarketConversationTurn,
  getMarketConversationMessages,
  getMarketConversations,
  stopMarketConversationTurn,
  submitMarketConversationMessage,
} from "@/app/api/market-conversations/action"
import { getWorkspaceWatchlistAssets } from "@/app/api/watchlists/action"
import { useLocalization } from "@/app/lib/i18n/provider"
import {
  deriveMarketConversationTitle,
  type IdentifiedMarketConversationSummaryResponse,
  type MarketConversationCandidateLink,
  type MarketConversationChartInspectionResult,
  type MarketConversationChartContext,
  type MarketConversationDrawingSnapshot,
  type MarketConversationDrawingResult,
  type MarketConversationStoppedTurnResponse,
  type MarketConversationTurnCurrentResponse,
  normalizeMarketConversationMessages,
  reconcileMarketConversationMessages,
  type MarketChatMessageResponse,
} from "@/app/lib/market-query/definitions"
import {
  dispatchMarketConversationDrawingResult,
  MARKET_CHART_ASK_CONTEXT_EVENT,
  type MarketChartAskContext,
  type MarketChartAskContextEventDetail,
  type MarketChartVisibleTimeRange,
} from "@/app/lib/market-query/chart-context-events"
import {
  parseMarketConversationTurnProgressStep,
  upsertMarketConversationTurnProgressStep,
  type CompleteMarketConversationTurnProgressStep,
} from "@/app/lib/market-query/turn-progress"
import { Logo } from "@/components/logo"
import { AppTimeMetadata } from "@/components/app-time-metadata"
import { useHasPermission } from "@/components/permission-provider"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group"
import { Marker, MarkerContent, MarkerIcon } from "@/components/ui/marker"
import {
  Message,
  MessageContent,
  MessageFooter,
  MessageHeader,
} from "@/components/ui/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller,
  useMessageScrollerVisibility,
} from "@/components/ui/message-scroller"
import {
  Popover,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { PopoverContentInOverlay } from "@/components/ui/popover-content-in-overlay"
import {
  SIDEBAR_WIDTH,
  SIDEBAR_WIDTH_ICON,
  useSidebar,
} from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip"
import { TooltipContentInOverlay } from "@/components/ui/tooltip-content-in-overlay"
import { cn } from "@/lib/utils"

import {
  AssistantLauncher,
  getAssistantLauncherPosition,
  storeAssistantLauncherPosition,
  type LauncherPosition,
} from "./assistant-launcher"
import styles from "./market-conversation-assistant.module.css"
import {
  buildConversationHistorySearchParams,
  getMessagePreviewText,
  getMessageText,
  getRenderableConversationMessages,
  getResponseRevealCount,
  getTrackingRailState,
  mergeConversationHistory,
  shouldLoadConversationHistory,
  shouldRenderAssistantMarkdown,
  splitResponseIntoGraphemes,
  type DemoConversationLabels,
} from "./history-state"
import { startAssistantSubmitMeasurement } from "./assistant-observability"
import {
  getMarketConversationSubmissionIdentity,
  type MarketConversationSubmissionIdentity,
} from "./submission-identity"
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"
import {
  TaskProgressGroup,
  useStopPreservedDefault,
} from "./task-progress-group"
import { streamMarketConversationTurn } from "./turn-stream"

const USER_PREVIEW_LIMIT = 72
const ASSISTANT_PREVIEW_LIMIT = 160
const HISTORY_SCROLL_THRESHOLD = 32
const STOPPED_TURN_FAILURE_REASON = "message.market-conversation-turn-stopped"

function chartContextTargetKey(
  context: Pick<MarketChartAskContext, "workspaceId" | "assetId"> | null
) {
  return context ? `${context.workspaceId}:${context.assetId}` : null
}

function getRequestChartContext(
  context: MarketChartAskContext
): MarketConversationChartContext {
  return {
    workspaceId: context.workspaceId,
    assetId: context.assetId,
    timeframe: context.timeframe,
    ...(context.sourceTabId !== undefined
      ? { sourceTabId: context.sourceTabId }
      : {}),
    ...(context.visibleFrom && context.visibleTo
      ? {
          visibleFrom: context.visibleFrom,
          visibleTo: context.visibleTo,
        }
      : {}),
    ...(context.visibleDrawingReferences !== undefined
      ? {
          visibleDrawingReferences: context.visibleDrawingReferences?.map(
            (reference) => ({ ...reference })
          ),
        }
      : {}),
    ...(context.selectedDrawingReference !== undefined
      ? {
          selectedDrawingReference: context.selectedDrawingReference
            ? { ...context.selectedDrawingReference }
            : null,
        }
      : {}),
    ...(context.mostRecentHandDrawnReference !== undefined
      ? {
          mostRecentHandDrawnReference: context.mostRecentHandDrawnReference
            ? { ...context.mostRecentHandDrawnReference }
            : null,
        }
      : {}),
    ...(context.drawingSetRevision !== undefined
      ? { drawingSetRevision: context.drawingSetRevision }
      : {}),
  }
}

function getChartContextSnapshotAtSend(
  context: MarketChartAskContext,
  visibleRange: MarketChartVisibleTimeRange | null,
  drawingContext: MarketConversationDrawingSnapshot | null,
  captureDrawingContext: boolean
): MarketChartAskContext {
  const snapshot = { ...context, ...visibleRange }

  if (captureDrawingContext) {
    delete snapshot.visibleDrawingReferences
    delete snapshot.selectedDrawingReference
    delete snapshot.mostRecentHandDrawnReference
    delete snapshot.drawingSetRevision
    Object.assign(snapshot, getRequestDrawingSnapshot(drawingContext))
  }

  return snapshot
}

function getRequestDrawingSnapshot(
  context: MarketConversationDrawingSnapshot | null
): MarketConversationDrawingSnapshot {
  if (!context) return {}

  return {
    ...(context.visibleDrawingReferences !== undefined
      ? {
          visibleDrawingReferences: context.visibleDrawingReferences
            ? context.visibleDrawingReferences.map((reference) => ({
                ...reference,
              }))
            : null,
        }
      : {}),
    ...(context.selectedDrawingReference !== undefined
      ? {
          selectedDrawingReference: context.selectedDrawingReference
            ? { ...context.selectedDrawingReference }
            : null,
        }
      : {}),
    ...(context.mostRecentHandDrawnReference !== undefined
      ? {
          mostRecentHandDrawnReference: context.mostRecentHandDrawnReference
            ? { ...context.mostRecentHandDrawnReference }
            : null,
        }
      : {}),
    ...(context.drawingSetRevision !== undefined
      ? { drawingSetRevision: context.drawingSetRevision }
      : {}),
  }
}

function getTurnFailureMessage(
  reason: string | null | undefined,
  labels: DemoConversationLabels
) {
  if (reason === "message.market-conversation-turn-interrupted")
    return labels.turnInterrupted
  if (reason === "message.market-conversation-turn-timed-out")
    return labels.turnExpired
  return labels.messageFailed
}

function getAssistantResponseForTurn(
  messages: readonly MarketChatMessageResponse[],
  userMessageId: number
) {
  const userIndex = messages.findIndex(
    (message) => message.id === userMessageId && message.role === "USER"
  )
  if (userIndex < 0) return undefined

  for (let index = userIndex + 1; index < messages.length; index += 1) {
    const message = messages[index]
    if (message.role === "USER") return undefined
    if (message.role === "ASSISTANT") return message
  }

  return undefined
}

const assistantMarkdownComponents: Components = {
  h1: ({ children }) => <h3>{children}</h3>,
  h2: ({ children }) => <h4>{children}</h4>,
  h3: ({ children }) => <h5>{children}</h5>,
  h4: ({ children }) => <h6>{children}</h6>,
  h5: ({ children }) => <h6>{children}</h6>,
  h6: ({ children }) => <h6>{children}</h6>,
  img: () => null,
  table: ({ children }) => (
    <div className="typeset-scroll">
      <table>{children}</table>
    </div>
  ),
}

interface MarketConversationAssistantProps {
  displayName: string | null
  workspaceId: number | null
}

interface ResponseRevealState {
  messageId: number
  segments: string[]
  fullText: string
  visibleCount: number
}

interface ConversationTurnProgressState {
  conversationId: number
  submissionId?: number
  question: string
  userMessage: MarketChatMessageResponse
  chartContext?: MarketChartAskContext
  drawingResult?: MarketConversationDrawingResult
  chartInspectionResult?: MarketConversationChartInspectionResult
  restored?: boolean
  steps: CompleteMarketConversationTurnProgressStep[]
  summaryReveal?: { stepId: string; startedAt: number }
  lastSequence?: number
  status: "streaming" | "interrupted" | "completed" | "failed" | "stopped"
  checking?: boolean
  error?: string
  stopRequested?: boolean
  historyVerificationFailed?: boolean
  historyOrderUnverified?: boolean
}

type TurnProgressViewState = Pick<
  ConversationTurnProgressState,
  | "steps"
  | "summaryReveal"
  | "status"
  | "checking"
  | "error"
  | "stopRequested"
  | "historyVerificationFailed"
  | "historyOrderUnverified"
  | "chartContext"
  | "drawingResult"
  | "chartInspectionResult"
> & { restored?: boolean }

function mergeStoppedTurnHistory(
  current: Record<number, TurnProgressViewState>,
  stoppedTurns: MarketConversationStoppedTurnResponse[]
) {
  const next = { ...current }
  for (const turn of stoppedTurns) {
    next[turn.userMessageId] = {
      steps: turn.progress
        .map(parseMarketConversationTurnProgressStep)
        .filter(
          (step): step is CompleteMarketConversationTurnProgressStep =>
            step !== null
        ),
      status: "stopped",
      restored: true,
    }
  }
  return next
}

export function MarketConversationAssistant({
  displayName,
  workspaceId,
}: MarketConversationAssistantProps) {
  const { dictionary, formatMessage } = useLocalization()
  const { isMobile, open: isSidebarOpen } = useSidebar()
  const canReadWatchlist = useHasPermission("watchlist:read")
  const labels = dictionary.demoConversation
  const [open, setOpen] = React.useState(false)
  const [launcherPosition, setLauncherPosition] = React.useState(
    getAssistantLauncherPosition
  )
  const rememberLauncher = usePreferences()
  React.useEffect(() => {
    if (rememberLauncher) setLauncherPosition(getAssistantLauncherPosition())
  }, [rememberLauncher])
  const launcherOnLeft = launcherPosition.x < 0.5
  const sidebarWidth = isMobile
    ? "0px"
    : isSidebarOpen
      ? SIDEBAR_WIDTH
      : SIDEBAR_WIDTH_ICON

  function moveLauncher(position: LauncherPosition) {
    setLauncherPosition(position)
    storeAssistantLauncherPosition(position)
  }
  const chartContextRef = React.useRef<MarketChartAskContext | null>(null)
  const chartContextRangeCaptureRef = React.useRef<
    (() => MarketChartVisibleTimeRange | null) | null
  >(null)
  const chartContextDrawingCaptureRef = React.useRef<
    (() => MarketConversationDrawingSnapshot | null) | null
  >(null)
  const chartContextModeRef = React.useRef(false)
  const chartContextSourceRef = React.useRef<string | undefined | null>(null)
  const [chartContext, setChartContext] =
    React.useState<MarketChartAskContext | null>(null)
  const [chartContextPending, setChartContextPending] = React.useState(false)
  const loadedChartConversationTargetRef = React.useRef<string | null>(null)
  const chartConversationLoadRef = React.useRef(0)
  const [chartContextByMessageId, setChartContextByMessageId] = React.useState(
    () => new Map<number, MarketChartAskContext>()
  )
  const transcriptViewportRef = React.useRef<HTMLDivElement>(null)
  const composerRef = React.useRef<HTMLTextAreaElement>(null)
  const composerFooterRef = React.useRef<HTMLElement>(null)
  const [isExpanded, setIsExpanded] = React.useState(false)
  const [messages, setMessages] = React.useState<MarketChatMessageResponse[]>(
    []
  )
  const [historyOpen, setHistoryOpen] = React.useState(false)
  const [historyQuery, setHistoryQuery] = React.useState("")
  const [historyConversations, setHistoryConversations] = React.useState<
    IdentifiedMarketConversationSummaryResponse[]
  >([])
  const [historyPage, setHistoryPage] = React.useState(0)
  const [hasMoreHistory, setHasMoreHistory] = React.useState(false)
  const [isHistoryLoading, setIsHistoryLoading] = React.useState(false)
  const [historyError, setHistoryError] = React.useState<string | null>(null)
  const [selectedConversation, setSelectedConversation] =
    React.useState<IdentifiedMarketConversationSummaryResponse | null>(null)
  const [isMessagesLoading, setIsMessagesLoading] = React.useState(false)
  const [isOlderMessagesLoading, setIsOlderMessagesLoading] =
    React.useState(false)
  const [initialMessagesError, setInitialMessagesError] = React.useState<
    string | null
  >(null)
  const [olderMessagesError, setOlderMessagesError] = React.useState<
    string | null
  >(null)
  const [draft, setDraft] = React.useState("")
  const [emptyWatchlistWorkspaceId, setEmptyWatchlistWorkspaceId] =
    React.useState<number | null>(null)
  const [pendingUserMessage, setPendingUserMessage] = React.useState<
    string | null
  >(null)
  const [isCreating, setIsCreating] = React.useState(false)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [activeTurnMessageId, setActiveTurnMessageId] = React.useState<
    number | null
  >(null)
  const activeTurnMessageIdRef = React.useRef<number | null>(null)
  const terminalTurnMessageIdsRef = React.useRef(new Set<number>())
  const snapshotOrderUnknownRef = React.useRef(new Map<number, boolean>())
  const historyOrderAttemptsRef = React.useRef(new Map<number, number>())
  const [turnProgressByMessageId, setTurnProgressByMessageId] = React.useState<
    Record<number, ConversationTurnProgressState>
  >({})
  const [stoppedHistoryByMessageId, setStoppedHistoryByMessageId] =
    React.useState<Record<number, TurnProgressViewState>>({})
  const [createError, setCreateError] = React.useState<string | null>(null)
  const [submissionError, setSubmissionError] = React.useState<string | null>(
    null
  )
  const submissionIdentityRef =
    React.useRef<MarketConversationSubmissionIdentity | null>(null)
  const submissionLockRef = React.useRef(false)
  const pendingSubmissionRef = React.useRef<Promise<void> | null>(null)
  const submissionAttemptRef = React.useRef(0)
  const stopRequestLockRef = React.useRef<{
    requestId: number
    turnId: number
  } | null>(null)
  const turnStreamAttemptRef = React.useRef(0)
  const activeStreamRef = React.useRef<{
    requestId: number
    turnId: number
    attemptId: number
  } | null>(null)
  const [responseReveal, setResponseReveal] =
    React.useState<ResponseRevealState | null>(null)
  const [hasMoreMessages, setHasMoreMessages] = React.useState(false)
  const [nextBeforeMessageId, setNextBeforeMessageId] = React.useState<
    number | null
  >(null)
  const historyRequestIdRef = React.useRef(0)
  const historyLoadingRef = React.useRef(false)
  const historyLoadedQueryRef = React.useRef<string | null>(null)
  const messagesRequestIdRef = React.useRef(0)
  const olderMessagesLoadingRef = React.useRef(false)
  const revealedText = responseReveal
    ? responseReveal.segments.slice(0, responseReveal.visibleCount).join("")
    : null
  const displayMessages = responseReveal
    ? messages.map((message) =>
        message.id === responseReveal.messageId
          ? { ...message, content: revealedText }
          : message
      )
    : messages
  const renderableMessages = getRenderableConversationMessages(displayMessages)
  const latestUserMessageId = [...renderableMessages]
    .reverse()
    .find((message) => message.role === "USER")?.id
  const currentTitle = selectedConversation?.title ?? labels.title
  const isRequestPending = isCreating || isSubmitting
  const isFullMode = isExpanded || isMobile
  const isRevealing = responseReveal !== null
  const isTurnActive = activeTurnMessageId !== null
  const isBusy = isRequestPending || isRevealing || isTurnActive
  const composerDisabled =
    workspaceId == null ||
    isMessagesLoading ||
    !!initialMessagesError ||
    isBusy ||
    chartContextPending
  const isNewChat =
    selectedConversation === null && renderableMessages.length === 0
  const showSuggestions = isNewChat && !composerDisabled
  const suggestions = [
    labels.suggestions.market,
    ...(canReadWatchlist && emptyWatchlistWorkspaceId === workspaceId
      ? []
      : [labels.suggestions.watchlist]),
    labels.suggestions.calendar,
  ]
  const sizeMobilePopup = React.useCallback(
    (popup: HTMLDivElement | null) => {
      const viewport = window.visualViewport
      if (!isMobile || !popup || !viewport) return
      // The on-screen keyboard can resize the visual viewport alone.
      const syncViewport = () => {
        if (viewport.scale !== 1) return
        popup.style.setProperty("--chat-height", viewport.height + "px")
        popup.style.setProperty("--chat-top", viewport.offsetTop + "px")
      }
      syncViewport()
      viewport.addEventListener("resize", syncViewport)
      viewport.addEventListener("scroll", syncViewport)
      return () => {
        viewport.removeEventListener("resize", syncViewport)
        viewport.removeEventListener("scroll", syncViewport)
        popup.style.removeProperty("--chat-height")
        popup.style.removeProperty("--chat-top")
      }
    },
    [isMobile]
  )
  const composerError = createError ?? submissionError
  const pendingLabel = isCreating
    ? labels.creatingConversation
    : isSubmitting
      ? labels.sending
      : isTurnActive
        ? labels.questionReceived
        : isRevealing
          ? labels.revealingResponse
          : null
  const revealMessageId = responseReveal?.messageId
  const revealSegments = responseReveal?.segments

  React.useEffect(() => {
    if (
      open &&
      !composerDisabled &&
      document.activeElement === composerFooterRef.current
    ) {
      composerRef.current?.focus()
    }
  }, [composerDisabled, open])

  React.useEffect(() => {
    if (!open || !isNewChat || workspaceId == null || !canReadWatchlist) return

    let ignore = false
    void getWorkspaceWatchlistAssets({
      page: 0,
      size: 1,
      sort: [],
    }).then(
      (page) => {
        if (!ignore) {
          setEmptyWatchlistWorkspaceId(
            page.totalElements === 0 ? workspaceId : null
          )
        }
      },
      () => {
        if (!ignore) setEmptyWatchlistWorkspaceId(null)
      }
    )
    return () => {
      ignore = true
    }
  }, [canReadWatchlist, isNewChat, open, workspaceId])

  React.useEffect(() => {
    if (revealMessageId == null || revealSegments == null) {
      return
    }

    const startedAt = performance.now()
    let frameId = 0

    const updateReveal = (now: number) => {
      const visibleCount = getResponseRevealCount(
        now - startedAt,
        revealSegments.length
      )

      if (visibleCount >= revealSegments.length) {
        setResponseReveal((current) =>
          current?.messageId === revealMessageId ? null : current
        )
        return
      }

      setResponseReveal((current) =>
        current?.messageId === revealMessageId &&
        current.visibleCount !== visibleCount
          ? { ...current, visibleCount }
          : current
      )
      frameId = requestAnimationFrame(updateReveal)
    }

    frameId = requestAnimationFrame(updateReveal)
    return () => cancelAnimationFrame(frameId)
  }, [revealMessageId, revealSegments])

  const loadHistoryPage = React.useCallback(
    async (page: number, query: string) => {
      if (workspaceId == null || (page > 0 && historyLoadingRef.current)) {
        return
      }

      const requestId = ++historyRequestIdRef.current
      const params = buildConversationHistorySearchParams(
        query,
        page,
        chartContextModeRef.current ? chartContextRef.current?.assetId : null
      )
      historyLoadingRef.current = true
      setIsHistoryLoading(true)
      setHistoryError(null)

      if (page === 0) {
        setHistoryConversations([])
        setHistoryPage(0)
        setHasMoreHistory(false)
      }

      try {
        const result = await getMarketConversations(params)

        if (requestId !== historyRequestIdRef.current) {
          return
        }

        const conversations = result.content.map((conversation) => {
          if (typeof conversation.id !== "number") {
            throw new Error(labels.historyError)
          }

          return { ...conversation, id: conversation.id }
        })

        setHistoryConversations((current) =>
          mergeConversationHistory(current, conversations, page)
        )
        setHistoryPage(page)
        setHasMoreHistory(!result.last)
        if (page === 0) {
          historyLoadedQueryRef.current = query.trim()
        }
      } catch (error) {
        if (requestId === historyRequestIdRef.current) {
          setHistoryError(getErrorMessage(error, labels.historyError))
        }
      } finally {
        if (requestId === historyRequestIdRef.current) {
          historyLoadingRef.current = false
          setIsHistoryLoading(false)
        }
      }
    },
    [labels.historyError, workspaceId]
  )

  const searchHistory = useDebouncedCallback((query: string) => {
    void loadHistoryPage(0, query)
  }, 300)

  const reconnectLock = React.useRef<number | null>(null)
  const activateChartConversationRef = React.useRef<
    (context: MarketChartAskContext) => void
  >(() => {})

  React.useEffect(() => {
    function handleChartAskContext(event: Event) {
      const detail = (event as CustomEvent<MarketChartAskContextEventDetail>)
        .detail

      if ("sourceTabId" in detail) {
        if (chartContextSourceRef.current !== detail.sourceTabId) return
        chartContextRangeCaptureRef.current = null
        chartContextDrawingCaptureRef.current = null
        if (detail.action === "close") chartContextSourceRef.current = null
        setChartContextPending(detail.action === "pending")
        return
      }

      if (
        detail.action === "update" &&
        (chartContextSourceRef.current === null ||
          chartContextSourceRef.current !== detail.context.sourceTabId)
      ) {
        return
      }

      const visibleRange = detail.getVisibleTimeRange
        ? detail.getVisibleTimeRange()
        : detail.context.visibleFrom && detail.context.visibleTo
          ? {
              visibleFrom: detail.context.visibleFrom,
              visibleTo: detail.context.visibleTo,
            }
          : null
      const nextContext = { ...detail.context }
      if (visibleRange) {
        nextContext.visibleFrom = visibleRange.visibleFrom
        nextContext.visibleTo = visibleRange.visibleTo
      } else {
        delete nextContext.visibleFrom
        delete nextContext.visibleTo
      }
      chartContextRangeCaptureRef.current = detail.getVisibleTimeRange ?? null
      chartContextDrawingCaptureRef.current = detail.getDrawingContext ?? null

      if (detail.action === "open") {
        chartContextModeRef.current = true
        chartContextSourceRef.current = detail.context.sourceTabId
        chartContextRef.current = nextContext
        setChartContext(nextContext)
        setChartContextPending(!visibleRange)
        setOpen(true)
        void activateChartConversationRef.current(nextContext)
        return
      }

      const previousTarget = chartContextTargetKey(chartContextRef.current)
      chartContextRef.current = nextContext
      setChartContext(nextContext)
      setChartContextPending(!visibleRange)
      if (previousTarget !== chartContextTargetKey(nextContext)) {
        void activateChartConversationRef.current(nextContext)
      }
    }

    window.addEventListener(
      MARKET_CHART_ASK_CONTEXT_EVENT,
      handleChartAskContext
    )
    return () =>
      window.removeEventListener(
        MARKET_CHART_ASK_CONTEXT_EVENT,
        handleChartAskContext
      )
  }, [])

  async function loadConversation(
    conversation: IdentifiedMarketConversationSummaryResponse,
    { preserveDraft = false }: { preserveDraft?: boolean } = {}
  ) {
    if (workspaceId == null) {
      return
    }

    const requestId = ++messagesRequestIdRef.current
    olderMessagesLoadingRef.current = false
    loadedChartConversationTargetRef.current =
      chartContextModeRef.current &&
      conversation.workspaceId === chartContextRef.current?.workspaceId &&
      conversation.assetId === chartContextRef.current?.assetId
        ? chartContextTargetKey(chartContextRef.current)
        : null
    setSelectedConversation(conversation)
    setMessages([])
    if (!preserveDraft) setDraft("")
    setPendingUserMessage(null)
    setActiveTurnMessageId(null)
    activeTurnMessageIdRef.current = null
    terminalTurnMessageIdsRef.current.clear()
    snapshotOrderUnknownRef.current.clear()
    historyOrderAttemptsRef.current.clear()
    setTurnProgressByMessageId({})
    setStoppedHistoryByMessageId({})
    turnStreamAttemptRef.current += 1
    setInitialMessagesError(null)
    setOlderMessagesError(null)
    setCreateError(null)
    setSubmissionError(null)
    submissionIdentityRef.current = null
    setResponseReveal(null)
    setHasMoreMessages(false)
    setNextBeforeMessageId(null)
    setIsOlderMessagesLoading(false)
    setIsMessagesLoading(true)

    try {
      const [page, result] = await Promise.all([
        getMarketConversationMessages(conversation.id),
        getCurrentMarketConversationTurn(conversation.id).catch(
          () => undefined
        ),
      ])

      if (requestId !== messagesRequestIdRef.current) {
        return
      }

      const history = normalizeMarketConversationMessages(page.content)
      setMessages(history)
      setStoppedHistoryByMessageId(
        mergeStoppedTurnHistory({}, page.stoppedTurns)
      )
      setHasMoreMessages(page.hasMore)
      setNextBeforeMessageId(page.nextBeforeMessageId ?? null)
      if (result) {
        applyCurrentTurnSnapshot(conversation.id, result, false, "history")
      } else if (result === undefined) {
        const userMessage = history.findLast(
          (message) => message.role === "USER"
        )
        if (!userMessage) throw new Error(labels.conversationError)
        activeTurnMessageIdRef.current = userMessage.id
        setActiveTurnMessageId(userMessage.id)
        setTurnProgressByMessageId({
          [userMessage.id]: {
            conversationId: conversation.id,
            userMessage,
            question: userMessage.content ?? "",
            steps: [],
            status: "interrupted",
            checking: true,
            restored: true,
          },
        })
      }
    } catch (error) {
      if (requestId === messagesRequestIdRef.current) {
        setInitialMessagesError(
          getErrorMessage(error, labels.conversationError)
        )
      }
    } finally {
      if (requestId === messagesRequestIdRef.current) {
        setIsMessagesLoading(false)
      }
    }
  }

  const loadOlderMessages = React.useCallback(async () => {
    if (
      workspaceId == null ||
      !selectedConversation ||
      !hasMoreMessages ||
      nextBeforeMessageId == null ||
      olderMessagesLoadingRef.current
    ) {
      return
    }

    const requestId = messagesRequestIdRef.current
    const conversationId = selectedConversation.id
    const beforeMessageId = nextBeforeMessageId
    olderMessagesLoadingRef.current = true
    setIsOlderMessagesLoading(true)
    setOlderMessagesError(null)

    try {
      const page = await getMarketConversationMessages(
        conversationId,
        beforeMessageId
      )

      if (requestId !== messagesRequestIdRef.current) {
        return
      }

      // Let MessageScroller capture the current reading position even when the
      // first page has received keyboard focus but no scroll event yet.
      transcriptViewportRef.current?.dispatchEvent(new Event("scroll"))
      setMessages((current) =>
        reconcileMarketConversationMessages(page.content, current)
      )
      setStoppedHistoryByMessageId((current) =>
        mergeStoppedTurnHistory(current, page.stoppedTurns)
      )
      setHasMoreMessages(page.hasMore)
      setNextBeforeMessageId(page.nextBeforeMessageId ?? null)
    } catch (error) {
      if (requestId === messagesRequestIdRef.current) {
        setOlderMessagesError(getErrorMessage(error, labels.olderMessagesError))
      }
    } finally {
      if (requestId === messagesRequestIdRef.current) {
        olderMessagesLoadingRef.current = false
        setIsOlderMessagesLoading(false)
      }
    }
  }, [
    hasMoreMessages,
    labels.olderMessagesError,
    nextBeforeMessageId,
    selectedConversation,
    workspaceId,
  ])

  function startNewConversation({ preserveDraft = false } = {}) {
    messagesRequestIdRef.current += 1
    historyRequestIdRef.current += 1
    historyLoadingRef.current = false
    historyLoadedQueryRef.current = null
    olderMessagesLoadingRef.current = false
    searchHistory.cancel()
    setSelectedConversation(null)
    setMessages([])
    if (!preserveDraft) setDraft("")
    setPendingUserMessage(null)
    setActiveTurnMessageId(null)
    activeTurnMessageIdRef.current = null
    terminalTurnMessageIdsRef.current.clear()
    snapshotOrderUnknownRef.current.clear()
    historyOrderAttemptsRef.current.clear()
    setTurnProgressByMessageId({})
    setStoppedHistoryByMessageId({})
    turnStreamAttemptRef.current += 1
    setHistoryOpen(false)
    setHistoryQuery("")
    setHistoryConversations([])
    setHistoryPage(0)
    setHasMoreHistory(false)
    setIsHistoryLoading(false)
    setHistoryError(null)
    setIsMessagesLoading(false)
    setIsOlderMessagesLoading(false)
    setInitialMessagesError(null)
    setOlderMessagesError(null)
    setIsCreating(false)
    setIsSubmitting(false)
    setCreateError(null)
    setSubmissionError(null)
    submissionIdentityRef.current = null
    loadedChartConversationTargetRef.current = null
    setResponseReveal(null)
    setHasMoreMessages(false)
    setNextBeforeMessageId(null)
  }

  async function activateChartConversation(context: MarketChartAskContext) {
    const targetKey = chartContextTargetKey(context)
    if (
      !targetKey ||
      workspaceId !== context.workspaceId ||
      activeTurnMessageIdRef.current !== null ||
      isRequestPending ||
      isRevealing ||
      submissionIdentityRef.current !== null
    ) {
      return
    }

    if (loadedChartConversationTargetRef.current === targetKey) return

    const preferredConversationId =
      selectedConversation?.workspaceId === context.workspaceId &&
      selectedConversation.assetId === context.assetId
        ? selectedConversation.id
        : null
    const requestId = ++chartConversationLoadRef.current
    startNewConversation({ preserveDraft: true })
    const messagesRequestId = messagesRequestIdRef.current
    setIsMessagesLoading(true)
    setHistoryError(null)

    try {
      const result = await getMarketConversations(
        buildConversationHistorySearchParams("", 0, context.assetId)
      )
      if (
        requestId !== chartConversationLoadRef.current ||
        chartContextTargetKey(chartContextRef.current) !== targetKey
      ) {
        return
      }

      const conversations = result.content.map((conversation) => {
        if (typeof conversation.id !== "number") {
          throw new Error(labels.historyError)
        }
        return { ...conversation, id: conversation.id }
      })
      loadedChartConversationTargetRef.current = targetKey
      setHistoryConversations(conversations)
      setHistoryPage(0)
      setHasMoreHistory(!result.last)
      historyLoadedQueryRef.current = ""

      const conversation =
        conversations.find(({ id }) => id === preferredConversationId) ??
        conversations[0]
      if (conversation) {
        await loadConversation(conversation, { preserveDraft: true })
      }

      if (
        requestId === chartConversationLoadRef.current &&
        chartContextTargetKey(chartContextRef.current) === targetKey
      ) {
        return { conversation: conversation ?? null }
      }
    } catch (error) {
      if (
        requestId === chartConversationLoadRef.current &&
        chartContextTargetKey(chartContextRef.current) === targetKey
      ) {
        setHistoryError(getErrorMessage(error, labels.historyError))
      }
    } finally {
      if (
        requestId === chartConversationLoadRef.current &&
        messagesRequestIdRef.current === messagesRequestId
      ) {
        setIsMessagesLoading(false)
      }
    }
  }

  async function reconnectTurn(turn: ConversationTurnProgressState) {
    const request = messagesRequestIdRef.current
    const attempt = turnStreamAttemptRef.current
    const id = turn.userMessage.id
    if (reconnectLock.current === attempt) return
    // Stop can already be verifying the same turn. Keep its independent stream available.
    if (
      stopRequestLockRef.current?.turnId === id ||
      turn.historyVerificationFailed
    ) {
      void followAcceptedTurn(turn, turn.lastSequence)
      return
    }
    reconnectLock.current = attempt
    try {
      const snapshot = await getCurrentMarketConversationTurn(
        turn.conversationId
      )
      if (
        request !== messagesRequestIdRef.current ||
        attempt !== turnStreamAttemptRef.current ||
        activeTurnMessageIdRef.current !== id
      )
        return
      if (snapshot)
        applyCurrentTurnSnapshot(
          turn.conversationId,
          snapshot,
          false,
          "reconnect",
          turn.lastSequence
        )
      else if (turn.submissionId != null)
        void followAcceptedTurn(turn, turn.lastSequence)
      else {
        activeTurnMessageIdRef.current = null
        setActiveTurnMessageId(null)
        setTurnProgressByMessageId({})
      }
    } catch {
      // Keep the reconnect action available while the server is unreachable.
    } finally {
      if (reconnectLock.current === attempt) reconnectLock.current = null
    }
  }
  async function followAcceptedTurn(
    turn: ConversationTurnProgressState,
    afterSequence?: number,
    revealNewSummary = false
  ) {
    const requestId = messagesRequestIdRef.current
    if (
      turn.submissionId == null ||
      activeTurnMessageIdRef.current !== turn.userMessage.id ||
      terminalTurnMessageIdsRef.current.has(turn.userMessage.id) ||
      (activeStreamRef.current?.requestId === requestId &&
        activeStreamRef.current.turnId === turn.userMessage.id &&
        activeStreamRef.current.attemptId === turnStreamAttemptRef.current)
    ) {
      return null
    }
    const attemptId = ++turnStreamAttemptRef.current
    if (turn.status === "interrupted") {
      snapshotOrderUnknownRef.current.set(
        turn.userMessage.id,
        turn.steps.length > 0
      )
    }
    const activeStream = { requestId, turnId: turn.userMessage.id, attemptId }
    activeStreamRef.current = activeStream
    setTurnProgressByMessageId((current) => ({
      ...current,
      [turn.userMessage.id]: {
        ...current[turn.userMessage.id],
        status: "streaming",
        error: undefined,
      },
    }))

    try {
      const result = await streamMarketConversationTurn(
        {
          conversationId: turn.conversationId,
          submissionId: turn.submissionId,
          afterSequence,
          onProgress: (payload) => {
            if (
              requestId !== messagesRequestIdRef.current ||
              attemptId !== turnStreamAttemptRef.current
            ) {
              return
            }

            const step = parseMarketConversationTurnProgressStep(payload)
            if (!step) return
            if (snapshotOrderUnknownRef.current.has(turn.userMessage.id)) {
              snapshotOrderUnknownRef.current.set(turn.userMessage.id, true)
            }

            const receivedAt = performance.now()
            setTurnProgressByMessageId((current) => {
              const latest = current[turn.userMessage.id]
              if (!latest) return current

              const steps = upsertMarketConversationTurnProgressStep(
                latest.steps,
                step
              )
              const previous = latest.steps.find(
                (item) => item.stepId === step.stepId
              )
              const startReveal =
                revealNewSummary &&
                step.stepType === "UNDERSTANDING" &&
                step.publicMessage?.trim() &&
                (!previous ||
                  (step.sequenceNumber > previous.sequenceNumber &&
                    step.publicMessage !== previous.publicMessage))
              return {
                ...current,
                [turn.userMessage.id]: {
                  ...latest,
                  steps,
                  summaryReveal: startReveal
                    ? { stepId: step.stepId, startedAt: receivedAt }
                    : latest.summaryReveal,
                  lastSequence:
                    latest.lastSequence === undefined
                      ? step.sequenceNumber
                      : Math.max(latest.lastSequence, step.sequenceNumber),
                },
              }
            })
          },
        },
        dictionary.marketConversations.streamError
      )

      if (
        requestId !== messagesRequestIdRef.current ||
        attemptId !== turnStreamAttemptRef.current
      ) {
        return null
      }

      if (result.userMessage.id !== turn.userMessage.id) {
        throw new Error(dictionary.marketConversations.streamError)
      }

      setMessages((current) =>
        reconcileMarketConversationMessages(current, [
          result.userMessage,
          result.assistantMessage,
        ])
      )
      if (result.drawingResult) {
        dispatchMarketConversationDrawingResult(result.drawingResult)
      }
      setSubmissionError(null)
      const failed = result.assistantMessage.status === "FAILED"
      const stopped =
        failed &&
        result.assistantMessage.failureReason === STOPPED_TURN_FAILURE_REASON
      terminalTurnMessageIdsRef.current.add(turn.userMessage.id)
      setTurnProgressByMessageId((current) => {
        const latest = current[turn.userMessage.id]
        if (!latest) return current

        return {
          ...current,
          [turn.userMessage.id]: {
            ...latest,
            drawingResult: result.drawingResult ?? latest.drawingResult,
            chartInspectionResult:
              result.chartInspectionResult ?? latest.chartInspectionResult,
            status: stopped ? "stopped" : failed ? "failed" : "completed",
            error: failed
              ? getTurnFailureMessage(
                  result.assistantMessage.failureReason,
                  labels
                )
              : undefined,
            historyVerificationFailed: undefined,
          },
        }
      })
      if (activeTurnMessageIdRef.current === turn.userMessage.id) {
        activeTurnMessageIdRef.current = null
        setActiveTurnMessageId(null)
      }
      if (stopped && snapshotOrderUnknownRef.current.get(turn.userMessage.id)) {
        void refreshConversationMessages(
          turn.conversationId,
          requestId,
          null,
          turn.userMessage.id
        )
      }
      return result
    } catch {
      if (
        requestId !== messagesRequestIdRef.current ||
        attemptId !== turnStreamAttemptRef.current
      ) {
        return null
      }

      setTurnProgressByMessageId((current) => {
        const latest = current[turn.userMessage.id]
        if (!latest) return current

        return {
          ...current,
          [turn.userMessage.id]: {
            ...latest,
            status: "interrupted",
            summaryReveal: undefined,
            error: labels.streamInterrupted,
          },
        }
      })
      return null
    } finally {
      if (activeStreamRef.current === activeStream) {
        activeStreamRef.current = null
      }
    }
  }

  async function submitMessage(
    question = draft,
    {
      preserveDraft = false,
      chartContext: chartContextOverride,
    }: {
      preserveDraft?: boolean
      chartContext?: MarketChartAskContext | null
    } = {}
  ) {
    const message = question.trim()
    const existingIdentity =
      submissionIdentityRef.current?.message === message
        ? submissionIdentityRef.current
        : null
    const currentChartContext = chartContextRef.current
    const currentVisibleRange =
      !existingIdentity &&
      chartContextOverride === undefined &&
      chartContextModeRef.current &&
      !chartContextPending
        ? chartContextRangeCaptureRef.current
          ? chartContextRangeCaptureRef.current()
          : currentChartContext?.visibleFrom && currentChartContext.visibleTo
            ? {
                visibleFrom: currentChartContext.visibleFrom,
                visibleTo: currentChartContext.visibleTo,
              }
            : null
        : null
    const drawingCapture = chartContextDrawingCaptureRef.current
    const currentDrawingContext =
      !existingIdentity &&
      chartContextOverride === undefined &&
      chartContextModeRef.current &&
      !chartContextPending
        ? (drawingCapture?.() ?? null)
        : null
    const chartContextSnapshot =
      chartContextOverride !== undefined
        ? chartContextOverride
        : existingIdentity
          ? (existingIdentity.chartContext ?? null)
          : chartContextModeRef.current && currentChartContext
            ? currentVisibleRange || chartContextSourceRef.current === null
              ? getChartContextSnapshotAtSend(
                  currentChartContext,
                  currentVisibleRange,
                  currentDrawingContext,
                  drawingCapture !== null ||
                    chartContextSourceRef.current === null
                )
              : null
            : null

    if (
      chartContextSnapshot &&
      workspaceId !== chartContextSnapshot.workspaceId
    ) {
      return
    }

    if (
      message &&
      chartContextModeRef.current &&
      chartContextPending &&
      !existingIdentity &&
      chartContextOverride === undefined
    ) {
      return
    }

    if (
      message &&
      chartContextModeRef.current &&
      !existingIdentity &&
      chartContextOverride === undefined &&
      !chartContextSnapshot
    ) {
      setChartContextPending(true)
      return
    }

    if (
      workspaceId == null ||
      !message ||
      isBusy ||
      isMessagesLoading ||
      activeTurnMessageIdRef.current !== null ||
      submissionLockRef.current
    ) {
      return
    }

    let conversation = selectedConversation
    if (
      chartContextSnapshot &&
      !existingIdentity &&
      loadedChartConversationTargetRef.current !==
        chartContextTargetKey(chartContextSnapshot)
    ) {
      const activation = await activateChartConversation(chartContextSnapshot)
      if (
        !activation ||
        submissionLockRef.current ||
        activeTurnMessageIdRef.current !== null
      ) {
        return
      }
      conversation = activation.conversation
    }

    submissionLockRef.current = true
    let resolvePendingSubmission!: () => void
    const pendingSubmission = new Promise<void>((resolve) => {
      resolvePendingSubmission = resolve
    })
    pendingSubmissionRef.current = pendingSubmission
    function settlePendingSubmission() {
      if (pendingSubmissionRef.current === pendingSubmission) {
        pendingSubmissionRef.current = null
      }
      resolvePendingSubmission()
    }
    const submissionAttempt = ++submissionAttemptRef.current
    const draftAtSubmit = draft
    const requestId = messagesRequestIdRef.current
    const submissionIdentity = getMarketConversationSubmissionIdentity(
      submissionIdentityRef.current,
      message,
      undefined,
      chartContextSnapshot ?? undefined
    )
    submissionIdentityRef.current = submissionIdentity
    const performanceMeasurement = startAssistantSubmitMeasurement(
      conversation ? "existing" : "new"
    )
    let operation: "create" | "submit" = conversation ? "submit" : "create"
    let submissionAccepted = false
    setCreateError(null)
    setSubmissionError(null)
    setPendingUserMessage(message)
    if (!preserveDraft) setDraft("")

    try {
      if (!conversation) {
        setIsCreating(true)
        const createResult = await createMarketConversation({
          title: deriveMarketConversationTitle(message),
        })

        if (requestId !== messagesRequestIdRef.current) {
          performanceMeasurement.finish("stale")
          return
        }

        if (!createResult.success) {
          performanceMeasurement.finish("error")
          setCreateError(createResult.error)
          return
        }

        conversation = createResult.data
        setSelectedConversation(conversation)
        setHistoryConversations((current) => [
          conversation!,
          ...current.filter((item) => item.id !== conversation!.id),
        ])
        setIsCreating(false)
      }

      if (!conversation) {
        performanceMeasurement.finish("error")
        return
      }

      const activeConversation = conversation
      operation = "submit"
      setIsSubmitting(true)
      const submitResult = await submitMarketConversationMessage(
        activeConversation.id,
        {
          message,
          ...(submissionIdentity.chartContext
            ? {
                chartContext: getRequestChartContext(
                  submissionIdentity.chartContext
                ),
              }
            : {}),
        },
        submissionIdentity.idempotencyKey
      )

      if (requestId !== messagesRequestIdRef.current) {
        performanceMeasurement.finish("stale")
        return
      }

      if (!submitResult.success) {
        performanceMeasurement.finish("error")
        setSubmissionError(submitResult.error)
        return
      }

      const acceptedTurn = submitResult.data
      const turn: ConversationTurnProgressState = {
        conversationId: activeConversation.id,
        submissionId: acceptedTurn.submissionId,
        question: message,
        userMessage: acceptedTurn.userMessage,
        ...(submissionIdentity.chartContext
          ? { chartContext: submissionIdentity.chartContext }
          : {}),
        steps: [],
        status: "streaming",
      }
      if (turn.chartContext) {
        const context = turn.chartContext
        setChartContextByMessageId((previous) =>
          new Map(previous).set(acceptedTurn.userMessage.id, context)
        )
        loadedChartConversationTargetRef.current = chartContextTargetKey(
          turn.chartContext
        )
      }
      submissionAccepted = true
      submissionIdentityRef.current = null
      setPendingUserMessage(null)
      setIsSubmitting(false)
      setMessages((current) =>
        reconcileMarketConversationMessages(current, [acceptedTurn.userMessage])
      )
      setTurnProgressByMessageId((current) => ({
        ...current,
        [acceptedTurn.userMessage.id]: turn,
      }))
      activeTurnMessageIdRef.current = acceptedTurn.userMessage.id
      setActiveTurnMessageId(acceptedTurn.userMessage.id)
      submissionLockRef.current = false
      settlePendingSubmission()
      setHistoryConversations((current) => [
        activeConversation,
        ...current.filter((item) => item.id !== activeConversation.id),
      ])

      const result = await followAcceptedTurn(turn, undefined, true)
      if (!result) {
        performanceMeasurement.finish("error")
        return
      }

      const assistantMessage = result.assistantMessage
      const assistantText = getMessageText(assistantMessage)
      const shouldReveal =
        assistantMessage.status === "COMPLETED" &&
        assistantText.trim().length > 0 &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches

      setResponseReveal(
        shouldReveal
          ? {
              messageId: assistantMessage.id,
              segments: splitResponseIntoGraphemes(assistantText),
              fullText: assistantText,
              visibleCount: 1,
            }
          : null
      )
      performanceMeasurement.finish(
        assistantMessage.status === "FAILED" ? "error" : "success"
      )
    } catch (error) {
      if (requestId === messagesRequestIdRef.current) {
        performanceMeasurement.finish("error")
        const fallback =
          operation === "create"
            ? labels.createConversationError
            : labels.submissionError
        const errorMessage = getErrorMessage(error, fallback)

        if (operation === "create") {
          setCreateError(errorMessage)
        } else {
          setSubmissionError(errorMessage)
        }
      } else {
        performanceMeasurement.finish("stale")
      }
    } finally {
      settlePendingSubmission()
      if (submissionAttempt === submissionAttemptRef.current) {
        submissionLockRef.current = false
        if (requestId === messagesRequestIdRef.current) {
          setPendingUserMessage(null)
          if (!submissionAccepted) {
            setDraft(preserveDraft ? draftAtSubmit : message)
          }
          setIsCreating(false)
          setIsSubmitting(false)
        }
      }
    }
  }

  function applyCurrentTurnSnapshot(
    conversationId: number,
    snapshot: MarketConversationTurnCurrentResponse,
    preserveCurrentTurn = false,
    source: "stop" | "history" | "reconnect" = "stop",
    cursor?: number
  ) {
    // A delayed running snapshot cannot supersede a newer local submission.
    if (preserveCurrentTurn && snapshot.status === "RESERVED") return

    const userMessageId = snapshot.userMessage.id
    if (snapshot.status !== "RESERVED") {
      terminalTurnMessageIdsRef.current.add(userMessageId)
    }
    const previousActiveTurnId = activeTurnMessageIdRef.current
    if (previousActiveTurnId !== userMessageId) {
      snapshotOrderUnknownRef.current.set(
        userMessageId,
        snapshot.progress.length > 0
      )
    } else if (
      snapshot.progress.length > 0 &&
      snapshotOrderUnknownRef.current.has(userMessageId)
    ) {
      snapshotOrderUnknownRef.current.set(userMessageId, true)
    }
    const mergeProgress = (
      steps: CompleteMarketConversationTurnProgressStep[]
    ) =>
      snapshot.progress.reduce(
        (current, value) =>
          upsertMarketConversationTurnProgressStep(
            current,
            parseMarketConversationTurnProgressStep(value)
          ),
        steps
      )
    const steps = mergeProgress([])
    const getLastSequence = (
      progress: CompleteMarketConversationTurnProgressStep[]
    ) =>
      progress.reduce<number | undefined>(
        (last, step) =>
          last === undefined
            ? step.sequenceNumber
            : Math.max(last, step.sequenceNumber),
        undefined
      )
    const lastSequence = getLastSequence(steps)
    const stopped =
      snapshot.status === "FAILED" &&
      snapshot.assistantMessage?.failureReason === STOPPED_TURN_FAILURE_REASON
    const status: ConversationTurnProgressState["status"] =
      snapshot.status === "RESERVED"
        ? "streaming"
        : snapshot.status === "COMPLETED"
          ? "completed"
          : stopped
            ? "stopped"
            : "failed"
    const turn: ConversationTurnProgressState = {
      conversationId,
      submissionId: snapshot.submissionId,
      question: snapshot.userMessage.content ?? "",
      userMessage: snapshot.userMessage,
      ...(chartContextByMessageId.get(userMessageId)
        ? {
            chartContext: chartContextByMessageId.get(userMessageId),
          }
        : {}),
      ...(snapshot.drawingResult
        ? { drawingResult: snapshot.drawingResult }
        : {}),
      ...(snapshot.chartInspectionResult
        ? { chartInspectionResult: snapshot.chartInspectionResult }
        : {}),
      steps,
      lastSequence,
      status,
      restored: source !== "stop",
      error:
        status === "failed"
          ? getTurnFailureMessage(
              snapshot.assistantMessage?.failureReason,
              labels
            )
          : undefined,
    }

    if (source !== "history" && snapshot.drawingResult) {
      dispatchMarketConversationDrawingResult(snapshot.drawingResult)
    }

    setMessages((current) =>
      reconcileMarketConversationMessages(current, [
        snapshot.userMessage,
        ...(snapshot.assistantMessage ? [snapshot.assistantMessage] : []),
      ])
    )
    setTurnProgressByMessageId((current) => {
      const next = { ...current }
      if (
        !preserveCurrentTurn &&
        previousActiveTurnId != null &&
        previousActiveTurnId !== userMessageId
      ) {
        const previousTurn = next[previousActiveTurnId]
        if (
          previousTurn?.status === "streaming" ||
          previousTurn?.status === "interrupted"
        ) {
          next[previousActiveTurnId] = {
            ...previousTurn,
            status: "interrupted",
            summaryReveal: undefined,
            error: labels.streamInterrupted,
          }
        }
      }
      const latest = next[userMessageId]
      const mergedSteps = mergeProgress(latest?.steps ?? [])
      const stillInterrupted =
        source === "stop" &&
        snapshot.status === "RESERVED" &&
        previousActiveTurnId === userMessageId &&
        latest?.status === "interrupted"
      next[userMessageId] = {
        ...turn,
        chartContext: turn.chartContext ?? latest?.chartContext,
        drawingResult: turn.drawingResult ?? latest?.drawingResult,
        chartInspectionResult:
          turn.chartInspectionResult ?? latest?.chartInspectionResult,
        steps: mergedSteps,
        lastSequence: getLastSequence(mergedSteps),
        status: stillInterrupted ? "interrupted" : turn.status,
        error: stillInterrupted ? latest.error : turn.error,
        historyVerificationFailed:
          snapshot.status === "RESERVED"
            ? latest?.historyVerificationFailed
            : undefined,
        summaryReveal: latest?.summaryReveal,
        stopRequested: latest?.stopRequested,
      }
      return next
    })
    if (preserveCurrentTurn) {
      void refreshConversationMessages(
        conversationId,
        messagesRequestIdRef.current,
        previousActiveTurnId,
        stopped && snapshotOrderUnknownRef.current.get(userMessageId)
          ? userMessageId
          : undefined
      )
      return
    }

    activeTurnMessageIdRef.current =
      snapshot.status === "RESERVED" ? userMessageId : null
    setActiveTurnMessageId(activeTurnMessageIdRef.current)
    setSubmissionError(
      source === "stop" && snapshot.status === "RESERVED"
        ? labels.stopStillRunning
        : null
    )

    if (snapshot.status !== "RESERVED") {
      turnStreamAttemptRef.current += 1
      setResponseReveal(null)
    } else if (source !== "stop" || previousActiveTurnId !== userMessageId) {
      // The existing active turn keeps its stream or reconnect control.
      turnStreamAttemptRef.current += 1
      void followAcceptedTurn(
        turn,
        previousActiveTurnId === userMessageId && cursor != null
          ? Math.max(cursor, lastSequence ?? cursor)
          : lastSequence
      )
    }

    if (
      source === "stop" &&
      (previousActiveTurnId !== userMessageId ||
        (stopped && snapshotOrderUnknownRef.current.get(userMessageId)))
    ) {
      void refreshConversationMessages(
        conversationId,
        messagesRequestIdRef.current,
        previousActiveTurnId !== userMessageId ? previousActiveTurnId : null,
        stopped && snapshotOrderUnknownRef.current.get(userMessageId)
          ? userMessageId
          : undefined
      )
    }
  }

  async function refreshConversationMessages(
    conversationId: number,
    requestId: number,
    previousTurnId: number | null,
    stoppedOrderTurnId?: number
  ) {
    const orderAttempt =
      stoppedOrderTurnId === undefined
        ? undefined
        : (historyOrderAttemptsRef.current.get(stoppedOrderTurnId) ?? 0) + 1
    if (stoppedOrderTurnId !== undefined && orderAttempt !== undefined) {
      historyOrderAttemptsRef.current.set(stoppedOrderTurnId, orderAttempt)
    }
    function setOrderVerification(failed: boolean) {
      if (
        stoppedOrderTurnId === undefined ||
        requestId !== messagesRequestIdRef.current ||
        historyOrderAttemptsRef.current.get(stoppedOrderTurnId) !== orderAttempt
      ) {
        return
      }
      if (!failed) snapshotOrderUnknownRef.current.delete(stoppedOrderTurnId)
      setTurnProgressByMessageId((current) => {
        const turn = current[stoppedOrderTurnId]
        return turn?.status === "stopped"
          ? {
              ...current,
              [stoppedOrderTurnId]: {
                ...turn,
                historyOrderUnverified: failed,
              },
            }
          : current
      })
    }
    try {
      let page = await getMarketConversationMessages(conversationId)
      if (requestId !== messagesRequestIdRef.current) return
      let content = page.content
      let stoppedTurns = page.stoppedTurns
      const seenCursors = new Set<number>()
      while (
        ((previousTurnId != null &&
          !getAssistantResponseForTurn(content, previousTurnId)) ||
          (stoppedOrderTurnId !== undefined &&
            !stoppedTurns.some(
              (turn) => turn.userMessageId === stoppedOrderTurnId
            ))) &&
        page.hasMore &&
        page.nextBeforeMessageId != null &&
        !seenCursors.has(page.nextBeforeMessageId)
      ) {
        const cursor = page.nextBeforeMessageId
        seenCursors.add(cursor)
        page = await getMarketConversationMessages(conversationId, cursor)
        if (requestId !== messagesRequestIdRef.current) return
        content = reconcileMarketConversationMessages(page.content, content)
        stoppedTurns = [...stoppedTurns, ...page.stoppedTurns]
      }

      if (previousTurnId != null) {
        const assistantMessage = getAssistantResponseForTurn(
          content,
          previousTurnId
        )
        if (assistantMessage) {
          terminalTurnMessageIdsRef.current.add(previousTurnId)
          if (activeTurnMessageIdRef.current === previousTurnId) {
            activeTurnMessageIdRef.current = null
            setActiveTurnMessageId(null)
            turnStreamAttemptRef.current += 1
            setSubmissionError(null)
          }
          const failed = assistantMessage.status === "FAILED"
          const stopped =
            failed &&
            assistantMessage.failureReason === STOPPED_TURN_FAILURE_REASON
          setTurnProgressByMessageId((current) => {
            const previousTurn = current[previousTurnId]
            if (
              !previousTurn ||
              (previousTurn.status !== "streaming" &&
                previousTurn.status !== "interrupted")
            ) {
              return current
            }

            return {
              ...current,
              [previousTurnId]: {
                ...previousTurn,
                status: stopped ? "stopped" : failed ? "failed" : "completed",
                error: failed
                  ? getTurnFailureMessage(
                      assistantMessage.failureReason,
                      labels
                    )
                  : undefined,
                historyVerificationFailed: undefined,
              },
            }
          })
        }
      }
      setMessages((current) =>
        reconcileMarketConversationMessages(current, content)
      )
      setStoppedHistoryByMessageId((current) =>
        mergeStoppedTurnHistory(current, stoppedTurns)
      )
      if (stoppedOrderTurnId !== undefined) {
        setOrderVerification(
          !stoppedTurns.some(
            (turn) => turn.userMessageId === stoppedOrderTurnId
          )
        )
      }
      setHasMoreMessages(page.hasMore)
      setNextBeforeMessageId(page.nextBeforeMessageId ?? null)
    } catch {
      setOrderVerification(true)
      if (
        requestId !== messagesRequestIdRef.current ||
        previousTurnId == null
      ) {
        return
      }
      setTurnProgressByMessageId((current) => {
        const turn = current[previousTurnId]
        if (
          !turn ||
          (turn.status !== "streaming" && turn.status !== "interrupted") ||
          terminalTurnMessageIdsRef.current.has(previousTurnId)
        ) {
          return current
        }
        return {
          ...current,
          [previousTurnId]: {
            ...turn,
            historyVerificationFailed: true,
          },
        }
      })
    }
  }

  async function stopActiveTurn() {
    const conversation = selectedConversation
    const turnId = activeTurnMessageIdRef.current
    const requestId = messagesRequestIdRef.current
    const submissionAttemptAtStop = submissionAttemptRef.current
    if (
      !conversation ||
      turnId === null ||
      (stopRequestLockRef.current?.requestId === requestId &&
        stopRequestLockRef.current.turnId === turnId)
    ) {
      return
    }

    const conversationId = conversation.id
    const stopRequest = { requestId, turnId }
    stopRequestLockRef.current = stopRequest
    setSubmissionError(null)
    setTurnProgressByMessageId((current) => {
      const turn = current[turnId]
      return turn
        ? { ...current, [turnId]: { ...turn, stopRequested: true } }
        : current
    })

    function applyIfCurrent(
      snapshot: MarketConversationTurnCurrentResponse,
      submissionAttemptAtRead: number,
      activeIdAtRead: number | null,
      submissionPendingAtRead: boolean
    ) {
      const activeId = activeTurnMessageIdRef.current
      // A terminal stream result for this turn outranks an earlier running read.
      if (
        snapshot.status === "RESERVED" &&
        terminalTurnMessageIdsRef.current.has(snapshot.userMessage.id)
      ) {
        return
      }
      const preserveCurrentTurn =
        activeId !== turnId &&
        activeId !== snapshot.userMessage.id &&
        (submissionAttemptRef.current !== submissionAttemptAtRead ||
          submissionPendingAtRead ||
          submissionLockRef.current ||
          (activeId !== null && activeId !== activeIdAtRead))
      if (preserveCurrentTurn) {
        applyCurrentTurnSnapshot(conversationId, snapshot, true)
        return
      }
      applyCurrentTurnSnapshot(conversationId, snapshot)
    }

    try {
      try {
        const result = await stopMarketConversationTurn(conversationId)
        if (requestId !== messagesRequestIdRef.current) return

        if (result.success) {
          applyIfCurrent(result.data, submissionAttemptAtStop, turnId, false)
          return
        }
      } catch {
        // A lost stop response still needs a current-turn verification.
      }

      while (true) {
        const submissionAttemptAtVerification = submissionAttemptRef.current
        const activeIdAtVerification = activeTurnMessageIdRef.current
        const pendingAtVerification = submissionLockRef.current
        const currentTurn =
          await getCurrentMarketConversationTurn(conversationId)
        if (requestId !== messagesRequestIdRef.current) return

        if (pendingAtVerification || submissionLockRef.current) {
          await pendingSubmissionRef.current
          if (requestId !== messagesRequestIdRef.current) return
          continue
        }
        if (!currentTurn) break
        if (
          currentTurn.status === "RESERVED" &&
          !terminalTurnMessageIdsRef.current.has(currentTurn.userMessage.id) &&
          currentTurn.userMessage.id !== activeTurnMessageIdRef.current &&
          submissionAttemptRef.current !== submissionAttemptAtVerification &&
          !submissionLockRef.current
        ) {
          // A local submission raced the read; verify the unknown turn again.
          continue
        }
        applyIfCurrent(
          currentTurn,
          submissionAttemptAtVerification,
          activeIdAtVerification,
          pendingAtVerification
        )
        return
      }
    } catch {
      // Keep the active state until the server confirms a terminal snapshot.
    } finally {
      if (stopRequestLockRef.current === stopRequest) {
        stopRequestLockRef.current = null
      }
    }

    if (
      requestId === messagesRequestIdRef.current &&
      activeTurnMessageIdRef.current === turnId
    ) {
      setSubmissionError(labels.stopUnverified)
    }
  }

  React.useEffect(() => {
    activateChartConversationRef.current = (context) => {
      void activateChartConversation(context)
    }
  })

  function setHistoryPopoverOpen(nextOpen: boolean) {
    if (nextOpen && workspaceId == null) {
      return
    }

    setHistoryOpen(nextOpen)

    if (
      nextOpen &&
      shouldLoadConversationHistory({
        query: historyQuery,
        loadedQuery: historyLoadedQueryRef.current,
        isLoading: isHistoryLoading || historyLoadingRef.current,
        hasError: historyError !== null,
      })
    ) {
      void loadHistoryPage(0, historyQuery)
    }
  }

  function setAssistantOpen(nextOpen: boolean) {
    setOpen(nextOpen)

    if (!nextOpen) {
      setHistoryOpen(false)
    }
  }

  function selectConversationFromHistory(
    conversation: IdentifiedMarketConversationSummaryResponse
  ) {
    setHistoryPopoverOpen(false)
    if (conversation.id !== selectedConversation?.id) clearChartContext()
    void loadConversation(conversation)
  }

  function clearChartContext() {
    chartContextModeRef.current = false
    chartContextSourceRef.current = null
    chartContextRef.current = null
    chartContextRangeCaptureRef.current = null
    chartContextDrawingCaptureRef.current = null
    loadedChartConversationTargetRef.current = null
    historyLoadedQueryRef.current = null
    setChartContext(null)
    setChartContextPending(false)
  }

  const suggestionButtons = showSuggestions ? (
    <div
      role="group"
      aria-label={labels.suggestions.label}
      className="mb-1 flex flex-col items-start gap-1 p-1"
    >
      {suggestions.map((question) => (
        <Button
          key={question}
          type="button"
          variant="outline"
          size="sm"
          className="h-auto min-h-7 max-w-full py-1 text-left whitespace-normal [@media(pointer:coarse)]:min-h-11"
          onClick={(event) => {
            if (event.detail === 0) composerFooterRef.current?.focus()
            void submitMessage(question)
          }}
        >
          {question}
        </Button>
      ))}
    </div>
  ) : null

  function toggleConversationSize() {
    setHistoryOpen(false)
    setIsExpanded((current) => !current)
  }

  return (
    <Popover
      modal={isMobile}
      open={open}
      onOpenChange={setAssistantOpen}
      onOpenChangeComplete={(nextOpen) => {
        if (nextOpen && !isMobile) composerRef.current?.focus()
      }}
    >
      <AssistantLauncher
        label={dictionary.aiAssistant.launcher}
        open={open}
        position={launcherPosition}
        sidebarWidth={sidebarWidth}
        onPositionChange={moveLauncher}
      />
      <PopoverContentInOverlay
        keepMounted
        ref={sizeMobilePopup}
        side="top"
        align={launcherOnLeft ? "start" : "end"}
        sideOffset={12}
        collisionPadding={16}
        positionMethod="fixed"
        positionerClassName={
          isMobile
            ? styles.mobilePositioner
            : isFullMode
              ? styles.fullModePositioner
              : cn(
                  styles.compactModePositioner,
                  launcherOnLeft && styles.compactModePositionerLeft
                )
        }
        positionerStyle={
          { "--assistant-sidebar-width": sidebarWidth } as React.CSSProperties
        }
        aria-label={currentTitle}
        className={cn(
          styles.chat,
          isFullMode && styles.fullModePopup,
          isMobile && styles.mobilePopup,
          "max-h-[var(--available-height)] w-full gap-0 overflow-hidden rounded-2xl pt-1 pb-0 md:pt-1.5",
          isFullMode ? "h-full max-h-none w-full max-w-full" : "max-w-full"
        )}
      >
        <MessageScrollerProvider autoScroll>
          <div
            className={cn(
              "relative flex min-h-0 flex-col",
              isFullMode
                ? "h-full"
                : "h-[min(36rem,calc(var(--available-height)-1.25rem))]"
            )}
          >
            <div
              className={cn(
                "mx-auto flex min-h-0 w-full flex-1",
                isFullMode ? "max-w-none" : "max-w-xl"
              )}
            >
              <div className="flex h-full min-h-0 w-full flex-col">
                <PopoverHeader className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-0">
                  <div className="flex min-w-0 items-center">
                    {workspaceId != null || isMobile ? (
                      <Popover
                        open={historyOpen}
                        onOpenChange={setHistoryPopoverOpen}
                      >
                        <PopoverTrigger
                          render={
                            <Button
                              type="button"
                              variant="ghost"
                              size={isMobile ? "icon" : "default"}
                              className={
                                isMobile
                                  ? "size-11"
                                  : "max-w-full justify-start"
                              }
                              aria-label={`${labels.historyTitle}: ${currentTitle}`}
                              disabled={
                                workspaceId == null ||
                                isMessagesLoading ||
                                isBusy
                              }
                            />
                          }
                        >
                          {isMobile ? (
                            <HistoryIcon />
                          ) : (
                            <>
                              <span className="min-w-0 truncate">
                                {currentTitle}
                              </span>
                              <ChevronDownIcon data-icon="inline-end" />
                            </>
                          )}
                        </PopoverTrigger>
                        <PopoverContentInOverlay
                          align="start"
                          className="w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl p-0"
                        >
                          <Command shouldFilter={false}>
                            <CommandInput
                              value={historyQuery}
                              onValueChange={(value) => {
                                setHistoryQuery(value)
                                historyRequestIdRef.current += 1
                                historyLoadingRef.current = false
                                historyLoadedQueryRef.current = null
                                setIsHistoryLoading(true)
                                setHistoryConversations([])
                                setHistoryPage(0)
                                setHasMoreHistory(false)
                                setHistoryError(null)
                                searchHistory(value)
                              }}
                              placeholder={labels.historySearchPlaceholder}
                              aria-label={labels.historySearchLabel}
                            />
                            <CommandList
                              className="max-h-64"
                              aria-busy={isHistoryLoading}
                              onScroll={(event) => {
                                const target = event.currentTarget
                                const distanceToBottom =
                                  target.scrollHeight -
                                  target.scrollTop -
                                  target.clientHeight

                                if (
                                  distanceToBottom <=
                                    HISTORY_SCROLL_THRESHOLD &&
                                  hasMoreHistory &&
                                  !historyError &&
                                  !historyLoadingRef.current
                                ) {
                                  void loadHistoryPage(
                                    historyPage + 1,
                                    historyQuery
                                  )
                                }
                              }}
                            >
                              <CommandGroup heading={labels.historyTitle}>
                                {historyError ? (
                                  <RetryState
                                    message={historyError}
                                    retryLabel={labels.historyRetry}
                                    onRetry={() =>
                                      void loadHistoryPage(0, historyQuery)
                                    }
                                  />
                                ) : null}
                                {historyConversations.map((conversation) => (
                                  <CommandItem
                                    key={conversation.id}
                                    value={`${conversation.title ?? ""} ${conversation.id}`}
                                    aria-selected={
                                      selectedConversation?.id ===
                                      conversation.id
                                    }
                                    data-checked={
                                      selectedConversation?.id ===
                                      conversation.id
                                    }
                                    className="min-w-0"
                                    onSelect={() =>
                                      selectConversationFromHistory(
                                        conversation
                                      )
                                    }
                                    onKeyDown={(event) => {
                                      if (event.key === " ") {
                                        event.preventDefault()
                                        selectConversationFromHistory(
                                          conversation
                                        )
                                      }
                                    }}
                                  >
                                    <span className="min-w-0 truncate">
                                      {conversation.title ?? labels.title}
                                    </span>
                                  </CommandItem>
                                ))}
                                {isHistoryLoading ? (
                                  <div
                                    role="status"
                                    className="flex items-center gap-2 px-2 py-3 text-sm text-muted-foreground"
                                  >
                                    <Spinner />
                                    {labels.historyLoading}
                                  </div>
                                ) : null}
                              </CommandGroup>
                              {!isHistoryLoading &&
                              !historyError &&
                              historyConversations.length === 0 ? (
                                <CommandEmpty>
                                  {labels.historyEmpty}
                                </CommandEmpty>
                              ) : null}
                            </CommandList>
                          </Command>
                        </PopoverContentInOverlay>
                      </Popover>
                    ) : null}
                    <PopoverTitle
                      className={cn(
                        "min-w-0 flex-1 truncate",
                        isMobile && "px-1 text-center",
                        !isMobile && workspaceId != null && "sr-only"
                      )}
                    >
                      {currentTitle}
                    </PopoverTitle>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="max-md:size-11"
                      aria-label={labels.newConversation}
                      onClick={() => {
                        clearChartContext()
                        startNewConversation()
                        if (isMobile) composerRef.current?.focus()
                      }}
                      disabled={
                        workspaceId == null || isMessagesLoading || isBusy
                      }
                    >
                      <PenLineIcon />
                    </Button>
                    {!isMobile && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={
                          isExpanded
                            ? labels.collapseConversation
                            : labels.expandConversation
                        }
                        aria-pressed={isExpanded}
                        onClick={toggleConversationSize}
                      >
                        {isExpanded ? <MinimizeIcon /> : <MaximizeIcon />}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="max-md:size-11"
                      aria-label={labels.close}
                      onClick={() => setAssistantOpen(false)}
                    >
                      <XIcon />
                    </Button>
                  </div>
                </PopoverHeader>
                <Separator className="mt-1 md:mt-1.5" />
                <div className="relative min-h-0 flex-1 overflow-hidden">
                  {workspaceId == null ? (
                    <Empty className="h-full">
                      <EmptyHeader>
                        <EmptyTitle>{labels.noWorkspaceTitle}</EmptyTitle>
                        <EmptyDescription>
                          {labels.noWorkspaceDescription}
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : isMessagesLoading ? (
                    <div
                      role="status"
                      aria-busy="true"
                      className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground"
                    >
                      <Spinner />
                      {labels.checkingTurn}
                    </div>
                  ) : initialMessagesError &&
                    renderableMessages.length === 0 ? (
                    <div className="flex h-full items-center justify-center">
                      <RetryState
                        message={initialMessagesError}
                        retryLabel={labels.conversationRetry}
                        onRetry={() => {
                          if (selectedConversation) {
                            void loadConversation(selectedConversation)
                          }
                        }}
                      />
                    </div>
                  ) : selectedConversation &&
                    renderableMessages.length === 0 &&
                    !isRequestPending ? (
                    <Empty className="h-full">
                      <EmptyHeader>
                        <EmptyTitle>{labels.conversationEmpty}</EmptyTitle>
                        <EmptyDescription>
                          {labels.persistedComposerHint}
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : renderableMessages.length === 0 && !isRequestPending ? (
                    <Empty className="h-full max-md:justify-start max-md:overflow-y-auto max-md:overscroll-contain max-md:px-3">
                      <EmptyHeader className="max-md:mt-auto">
                        <EmptyMedia aria-hidden="true">
                          <Logo />
                        </EmptyMedia>
                        <EmptyTitle>
                          {labels.emptyTitle},{" "}
                          {displayName || labels.emptyUserFallback}!
                        </EmptyTitle>
                        <EmptyDescription>
                          {labels.emptyDescription}
                        </EmptyDescription>
                      </EmptyHeader>
                      {isMobile && (
                        <div className="mb-auto max-w-full">
                          {suggestionButtons}
                        </div>
                      )}
                    </Empty>
                  ) : (
                    <MessageScroller>
                      <MessageScrollerViewport
                        ref={transcriptViewportRef}
                        aria-label={labels.messagesLabel}
                        className="!no-scrollbar"
                      >
                        {olderMessagesError ||
                        (selectedConversation && hasMoreMessages) ? (
                          <HistoryPagination
                            error={olderMessagesError}
                            loading={isOlderMessagesLoading}
                            labels={labels}
                            onLoad={loadOlderMessages}
                            viewportRef={transcriptViewportRef}
                          />
                        ) : null}
                        <MessageScrollerContent
                          aria-busy={
                            isMessagesLoading || isOlderMessagesLoading
                          }
                          className="gap-0 p-3 sm:pr-10"
                        >
                          {renderableMessages.map((message, index) => (
                            <DemoMessage
                              key={message.id}
                              accessibleText={
                                responseReveal?.messageId === message.id
                                  ? responseReveal.fullText
                                  : undefined
                              }
                              labels={labels}
                              message={message}
                              showFailure={
                                renderableMessages[index - 1]?.role !==
                                  "USER" ||
                                turnProgressByMessageId[
                                  renderableMessages[index - 1].id
                                ]?.status !== "failed"
                              }
                              chartContext={
                                chartContextByMessageId.get(message.id) ??
                                turnProgressByMessageId[message.id]
                                  ?.chartContext
                              }
                              turnProgress={
                                turnProgressByMessageId[message.id]?.status ===
                                  "stopped" &&
                                stoppedHistoryByMessageId[message.id]
                                  ? {
                                      ...turnProgressByMessageId[message.id],
                                      steps:
                                        stoppedHistoryByMessageId[message.id]
                                          .steps,
                                    }
                                  : (turnProgressByMessageId[message.id] ??
                                    stoppedHistoryByMessageId[message.id])
                              }
                              onReconnectTurn={
                                activeTurnMessageId === message.id
                                  ? () => {
                                      const turn =
                                        turnProgressByMessageId[message.id]
                                      if (turn?.status === "interrupted") {
                                        void reconnectTurn(turn)
                                      }
                                    }
                                  : undefined
                              }
                              onVerifyTurn={() => {
                                const turn = turnProgressByMessageId[message.id]
                                if (turn) {
                                  void refreshConversationMessages(
                                    turn.conversationId,
                                    messagesRequestIdRef.current,
                                    turn.status === "stopped"
                                      ? null
                                      : message.id,
                                    turn.status === "stopped"
                                      ? message.id
                                      : undefined
                                  )
                                }
                              }}
                              onRetryTurn={() => {
                                const turn = turnProgressByMessageId[message.id]
                                if (turn?.status === "failed") {
                                  void submitMessage(turn.question, {
                                    preserveDraft: true,
                                    chartContext: turn.chartContext ?? null,
                                  })
                                }
                              }}
                              onChooseCandidate={
                                message.role === "USER" &&
                                message.id === latestUserMessageId
                                  ? (candidate) => {
                                      const turn =
                                        turnProgressByMessageId[message.id]
                                      if (!turn?.chartInspectionResult) return
                                      void submitMessage(candidate.label, {
                                        preserveDraft: true,
                                        chartContext: turn.chartContext ?? null,
                                      })
                                    }
                                  : undefined
                              }
                              spacingClassName={
                                index === 0
                                  ? "mt-0"
                                  : renderableMessages[index - 1]?.role ===
                                      message.role
                                    ? "mt-1"
                                    : "mt-4"
                              }
                            />
                          ))}
                          {pendingUserMessage ? (
                            <MessageScrollerItem
                              messageId="pending-user-message"
                              scrollAnchor
                              className={cn(
                                "animate-in fade-in slide-in-from-bottom-2 motion-reduce:animate-none",
                                renderableMessages.length === 0
                                  ? "mt-0"
                                  : renderableMessages.at(-1)?.role === "USER"
                                    ? "mt-1"
                                    : "mt-4"
                              )}
                            >
                              <Message align="end">
                                <MessageContent>
                                  <MessageHeader className="sr-only">
                                    {labels.userRole}
                                  </MessageHeader>
                                  <Bubble variant="muted" align="end">
                                    <BubbleContent>
                                      <p className="whitespace-pre-wrap">
                                        {pendingUserMessage}
                                      </p>
                                    </BubbleContent>
                                  </Bubble>
                                  <Marker role="status" className="justify-end">
                                    <MarkerContent>
                                      {labels.sending}
                                    </MarkerContent>
                                  </Marker>
                                </MessageContent>
                              </Message>
                            </MessageScrollerItem>
                          ) : null}
                        </MessageScrollerContent>
                      </MessageScrollerViewport>
                      <MessageScrollerButton
                        aria-label={labels.scrollToLatest}
                        className="rounded-full"
                      />
                    </MessageScroller>
                  )}
                  <MessageTrackingRail
                    labels={labels}
                    messages={renderableMessages}
                  />
                </div>
                <footer
                  ref={composerFooterRef}
                  tabIndex={-1}
                  className="min-w-0 pt-2.5"
                >
                  {composerError ? (
                    <div
                      role="alert"
                      className="px-3 pb-2 text-sm text-destructive"
                    >
                      {composerError}
                    </div>
                  ) : null}
                  {!isMobile && suggestionButtons}
                  <form
                    aria-label={labels.persistedComposerLabel}
                    aria-busy={isBusy}
                    onSubmit={(event) => {
                      event.preventDefault()
                      void submitMessage()
                    }}
                    className="w-full"
                  >
                    <InputGroup
                      className={cn(
                        "rounded-xl border-0",
                        isTurnActive && "has-disabled:opacity-100"
                      )}
                    >
                      <InputGroupTextarea
                        ref={composerRef}
                        value={draft}
                        rows={isMobile ? 1 : 2}
                        className="text-sm max-md:max-h-[min(8rem,25dvh)] max-md:min-h-10 md:min-h-12"
                        placeholder={labels.persistedComposerPlaceholder}
                        aria-label={labels.persistedComposerLabel}
                        aria-invalid={Boolean(composerError)}
                        disabled={composerDisabled}
                        onChange={(event) => {
                          setDraft(event.target.value)
                          submissionIdentityRef.current = null
                          setCreateError(null)
                          setSubmissionError(null)
                        }}
                        onKeyDown={(event) => {
                          if (
                            event.key === "Enter" &&
                            !event.shiftKey &&
                            !event.nativeEvent.isComposing
                          ) {
                            event.preventDefault()
                            event.currentTarget.form?.requestSubmit()
                          }
                        }}
                      />
                      <InputGroupAddon
                        align={isMobile ? "inline-end" : "block-end"}
                        className="pt-1"
                      >
                        {chartContext ? (
                          <span
                            aria-live="polite"
                            className="mr-auto inline-flex max-w-[calc(100%-3.25rem)] min-w-0 items-center gap-1 truncate text-xs text-muted-foreground"
                          >
                            <ChartCandlestick
                              aria-hidden="true"
                              className="size-3 shrink-0"
                            />
                            <span className="truncate">
                              {formatMessage(labels.chartContextMetadata, {
                                asset: chartContext.assetSymbol,
                                timeframe: chartContext.timeframe,
                              })}
                            </span>
                          </span>
                        ) : null}
                        {isTurnActive ? (
                          <InputGroupButton
                            type="button"
                            variant="default"
                            size="icon-sm"
                            className="ml-auto rounded-full [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"
                            aria-label={labels.stop}
                            onClick={() => void stopActiveTurn()}
                          >
                            <SquareIcon />
                            <span className="sr-only">{labels.stop}</span>
                          </InputGroupButton>
                        ) : (
                          <InputGroupButton
                            type="submit"
                            variant="default"
                            size="icon-sm"
                            disabled={
                              composerDisabled || draft.trim().length === 0
                            }
                            className="ml-auto rounded-full [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"
                            aria-label={pendingLabel ?? labels.send}
                          >
                            <ArrowUpIcon />
                            <span className="sr-only">
                              {pendingLabel ?? labels.send}
                            </span>
                          </InputGroupButton>
                        )}
                      </InputGroupAddon>
                    </InputGroup>
                  </form>
                  <p className="py-1 text-center text-xs leading-3.5 text-muted-foreground">
                    {labels.aiNotice}
                  </p>
                </footer>
              </div>
            </div>
          </div>
        </MessageScrollerProvider>
      </PopoverContentInOverlay>
    </Popover>
  )
}

function RetryState({
  message,
  retryLabel,
  onRetry,
}: {
  message: string
  retryLabel: string
  onRetry: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-2 px-2 py-3 text-center"
    >
      <span className="text-sm">{message}</span>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        {retryLabel}
      </Button>
    </div>
  )
}

function HistoryPagination({
  error,
  loading,
  labels,
  onLoad,
  viewportRef,
}: {
  error: string | null
  loading: boolean
  labels: DemoConversationLabels
  onLoad: () => Promise<void>
  viewportRef: React.RefObject<HTMLDivElement | null>
}) {
  const { scrollToStart } = useMessageScroller()

  function loadPage() {
    // Focusing the pager at the top can leave live-edge following enabled.
    // Enter the scroller's reading mode without moving a reader farther down.
    if (viewportRef.current?.scrollTop === 0) scrollToStart()
    void onLoad()
  }

  return (
    <div className="mb-6 flex justify-center">
      {error ? (
        <RetryState
          message={error}
          retryLabel={labels.conversationRetry}
          onRetry={loadPage}
        />
      ) : (
        <Button
          type="button"
          variant="ghost"
          disabled={loading}
          onClick={loadPage}
        >
          {loading ? <Spinner /> : null}
          {loading ? labels.loadingOlderMessages : labels.loadOlderMessages}
        </Button>
      )}
    </div>
  )
}

function MessageTrackingRail({
  labels,
  messages,
}: {
  labels: DemoConversationLabels
  messages: MarketChatMessageResponse[]
}) {
  const railRef = React.useRef<HTMLDivElement>(null)
  const [hoveredIndex, setHoveredIndex] = React.useState<number | null>(null)
  const { scrollToMessage } = useMessageScroller()
  const { currentAnchorId, visibleMessageIds } = useMessageScrollerVisibility()
  const turns = messages.flatMap((message, index) =>
    message.role === "USER"
      ? [
          {
            user: message,
            assistant:
              messages[index + 1]?.role === "ASSISTANT"
                ? messages[index + 1]
                : undefined,
          },
        ]
      : []
  )

  React.useEffect(() => {
    if (!currentAnchorId) {
      return
    }

    railRef.current
      ?.querySelector<HTMLElement>(
        `[data-message-id="${CSS.escape(currentAnchorId)}"]`
      )
      ?.scrollIntoView({ block: "nearest" })
  }, [currentAnchorId])

  if (turns.length === 0) {
    return null
  }

  return (
    <nav
      aria-label={labels.trackingLabel}
      className="absolute inset-y-2 right-1 hidden w-8 overflow-hidden sm:block"
    >
      <div
        ref={railRef}
        className="no-scrollbar h-full scroll-fade overflow-y-auto overscroll-contain"
      >
        <div className="flex min-h-full flex-col items-end justify-center">
          {turns.map((turn, index) => {
            const messageId = String(turn.user.id)
            const isActive = currentAnchorId === messageId
            const isVisible = visibleMessageIds.includes(messageId)
            const railState = getTrackingRailState({
              index,
              hoveredIndex,
              isActive,
              isVisible,
            })
            const userPreview = truncatePreview(
              getMessagePreviewText(turn.user, labels.messageFailed),
              USER_PREVIEW_LIMIT
            )
            const assistantPreview = truncatePreview(
              turn.assistant
                ? turn.assistant.status === "FAILED" &&
                  turn.assistant.failureReason === STOPPED_TURN_FAILURE_REASON
                  ? labels.turnStopped
                  : getMessagePreviewText(turn.assistant, labels.messageFailed)
                : labels.assistantResponseUnavailable,
              ASSISTANT_PREVIEW_LIMIT
            )

            return (
              <HoverCard key={turn.user.id}>
                <HoverCardTrigger
                  delay={150}
                  closeDelay={100}
                  render={
                    <button
                      type="button"
                      data-message-id={messageId}
                      aria-label={`${labels.jumpToTurn} ${index + 1}`}
                      aria-current={isActive ? "step" : undefined}
                      className="flex h-2.5 w-8 shrink-0 items-center justify-end rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onPointerEnter={() => setHoveredIndex(index)}
                      onPointerLeave={() => setHoveredIndex(null)}
                      onClick={() => {
                        void scrollToMessage(messageId)
                      }}
                    />
                  }
                >
                  <span aria-hidden="true" className="relative h-0.5 w-1.5">
                    <span
                      className={cn(
                        "absolute inset-y-0 right-0 rounded-full transition-[width] duration-150 ease-out motion-reduce:transition-none",
                        railState.tone === "active"
                          ? "bg-foreground"
                          : railState.tone === "visible"
                            ? "bg-muted-foreground"
                            : "bg-muted-foreground/40"
                      )}
                      style={{ width: railState.width }}
                    />
                  </span>
                </HoverCardTrigger>
                <HoverCardContent
                  side="left"
                  align="center"
                  sideOffset={8}
                  className="w-80 max-w-[calc(100vw-2rem)] bg-muted ring-0"
                >
                  <div className="flex flex-col gap-1">
                    <p className="line-clamp-2 font-medium">{userPreview}</p>
                    <p className="line-clamp-3 text-muted-foreground">
                      {assistantPreview}
                    </p>
                  </div>
                </HoverCardContent>
              </HoverCard>
            )
          })}
        </div>
      </div>
    </nav>
  )
}

function truncatePreview(text: string, maxLength: number) {
  const trimmedText = text.trim()

  return trimmedText.length > maxLength
    ? `${trimmedText.slice(0, maxLength).trimEnd()}…`
    : trimmedText
}

function DemoMessage({
  accessibleText,
  chartContext,
  labels,
  message,
  onChooseCandidate,
  showFailure,
  turnProgress,
  onReconnectTurn,
  onVerifyTurn,
  onRetryTurn,
  spacingClassName,
}: {
  accessibleText?: string
  chartContext?: MarketChartAskContext
  labels: DemoConversationLabels
  message: MarketChatMessageResponse
  onChooseCandidate?: (candidate: MarketConversationCandidateLink) => void
  showFailure: boolean
  turnProgress?: TurnProgressViewState
  onReconnectTurn?: () => void
  onVerifyTurn?: () => void
  onRetryTurn?: () => void
  spacingClassName: "mt-0" | "mt-1" | "mt-4"
}) {
  const isUser = message.role === "USER"
  const text = getMessageText(message)
  const isFailedAssistant =
    message.role === "ASSISTANT" && message.status === "FAILED"
  const isStoppedAssistant =
    isFailedAssistant && message.failureReason === STOPPED_TURN_FAILURE_REASON
  const shouldRenderMarkdown = shouldRenderAssistantMarkdown(
    message,
    accessibleText !== undefined
  )
  const failureText = isStoppedAssistant
    ? labels.turnStopped
    : getTurnFailureMessage(message.failureReason, labels)
  const hasContent = text.trim().length > 0
  const hasStableAssistantContent =
    message.role === "ASSISTANT" &&
    message.status === "COMPLETED" &&
    hasContent &&
    accessibleText === undefined
  const canCopy = isUser ? hasContent : hasStableAssistantContent
  const [copiedAt, setCopiedAt] = React.useState<number | null>(null)
  const copyLabel = copiedAt === null ? labels.copy : labels.copySuccess
  React.useEffect(() => {
    if (copiedAt === null) return
    const timer = window.setTimeout(() => setCopiedAt(null), 2000)
    return () => window.clearTimeout(timer)
  }, [copiedAt])
  const { formatDateTime, formatMessage } = useLocalization()
  const createdAt = message.createdDate
    ? formatDateTime(
        message.createdDate,
        { weekday: "short", hour: "2-digit", minute: "2-digit" },
        "-"
      )
    : null
  const timeMetadata =
    message.createdDate && createdAt ? (
      <AppTimeMetadata icon={ClockIcon}>
        <time
          aria-label={`${labels.createdAt}: ${createdAt}`}
          dateTime={message.createdDate}
        >
          {createdAt}
        </time>
      </AppTimeMetadata>
    ) : null

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedAt(Date.now())
    } catch {
      toast.error(labels.copyError)
    }
  }

  const messageActions = canCopy ? (
    <div className="flex items-center gap-0.5">
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={copyLabel}
              onClick={() => void handleCopy()}
            />
          }
        >
          {copiedAt === null ? <CopyIcon /> : <CheckIcon />}
        </TooltipTrigger>
        <TooltipContentInOverlay>{copyLabel}</TooltipContentInOverlay>
      </Tooltip>
    </div>
  ) : null

  return (
    <MessageScrollerItem
      messageId={String(message.id)}
      scrollAnchor={isUser}
      className={`animate-in fade-in slide-in-from-bottom-2 motion-reduce:animate-none ${spacingClassName}`}
    >
      <Message align={isUser ? "end" : "start"}>
        <MessageContent className="gap-1">
          <MessageHeader className="sr-only">
            {isUser ? labels.userRole : labels.assistantRole}
          </MessageHeader>
          {text.trim() ? (
            <Bubble
              variant={isUser ? "muted" : "ghost"}
              align={isUser ? "end" : "start"}
            >
              <BubbleContent
                className={shouldRenderMarkdown ? "w-full" : undefined}
              >
                {shouldRenderMarkdown ? (
                  <div className={cn("typeset w-full", styles.markdown)}>
                    <Markdown
                      components={assistantMarkdownComponents}
                      remarkPlugins={[remarkGfm]}
                      skipHtml
                    >
                      {text}
                    </Markdown>
                  </div>
                ) : (
                  <>
                    <p
                      aria-hidden={
                        accessibleText === undefined ? undefined : true
                      }
                      className="whitespace-pre-wrap"
                    >
                      {text}
                    </p>
                    {accessibleText === undefined ? null : (
                      <p className="sr-only">{accessibleText}</p>
                    )}
                  </>
                )}
              </BubbleContent>
            </Bubble>
          ) : null}
          {isFailedAssistant && (isStoppedAssistant || showFailure) ? (
            <Marker
              className="text-[0.75rem] leading-5"
              role={isStoppedAssistant ? "status" : "alert"}
              aria-live={isStoppedAssistant ? "polite" : undefined}
            >
              <MarkerIcon>
                {isStoppedAssistant ? <SquareIcon /> : <TriangleAlertIcon />}
              </MarkerIcon>
              <MarkerContent>{failureText}</MarkerContent>
            </Marker>
          ) : null}
          <MessageFooter className="mt-0 gap-1">
            {isUser && chartContext ? (
              <AppTimeMetadata icon={ChartCandlestick}>
                <span>
                  {formatMessage(labels.chartContextMetadata, {
                    asset: chartContext.assetSymbol,
                    timeframe: chartContext.timeframe,
                  })}
                </span>
              </AppTimeMetadata>
            ) : null}
            {isUser ? timeMetadata : null}
            {isUser && turnProgress ? (
              <span
                role="status"
                className="inline-flex items-center gap-1 text-xs text-muted-foreground"
              >
                <CheckIcon aria-hidden="true" className="size-3" />
                {labels.questionReceived}
              </span>
            ) : null}
            {messageActions}
            {!isUser ? timeMetadata : null}
          </MessageFooter>
        </MessageContent>
      </Message>
      {isUser && turnProgress ? (
        <TurnProgressView
          labels={labels}
          turn={turnProgress}
          onReconnect={onReconnectTurn}
          onVerify={onVerifyTurn}
          onRetry={onRetryTurn}
          onChooseCandidate={onChooseCandidate}
        />
      ) : null}
    </MessageScrollerItem>
  )
}

function TurnProgressView({
  labels,
  turn,
  onReconnect,
  onVerify,
  onRetry,
  onChooseCandidate,
}: {
  labels: DemoConversationLabels
  turn: TurnProgressViewState
  onReconnect?: () => void
  onVerify?: () => void
  onRetry?: () => void
  onChooseCandidate?: (candidate: MarketConversationCandidateLink) => void
}) {
  const { formatMessage, formatNumber } = useLocalization()
  const understandingSteps = turn.steps.filter(
    (step) => step.stepType === "UNDERSTANDING"
  )
  const toolSteps = turn.steps.filter((step) => step.stepType === "TOOL")
  const toolRunning = toolSteps.some((step) => step.status === "IN_PROGRESS")
  const showThinking =
    turn.status === "streaming" &&
    !turn.restored &&
    !toolRunning &&
    !understandingSteps.some((step) => step.status === "IN_PROGRESS")

  return (
    <div className="mt-3 flex flex-col gap-3">
      {turn.restored && (turn.status === "streaming" || turn.checking) ? (
        <Marker role="status">
          <MarkerContent>{labels.taskInProgress}</MarkerContent>
        </Marker>
      ) : null}
      {understandingSteps.map((step) => (
        <UnderstandingProgress
          key={step.stepId}
          labels={labels}
          step={step}
          toolRunning={toolRunning}
          stopRequested={turn.stopRequested}
          restored={turn.restored}
          startedAt={
            turn.summaryReveal?.stepId === step.stepId
              ? turn.summaryReveal.startedAt
              : undefined
          }
          turnStatus={turn.status}
        />
      ))}
      {toolSteps.length > 0 ? (
        <TaskProgressGroup
          labels={labels}
          steps={toolSteps}
          interrupted={turn.status === "interrupted"}
          stopRequested={turn.stopRequested}
          restored={turn.restored}
          terminal={
            turn.status === "completed" ||
            turn.status === "failed" ||
            turn.status === "stopped"
          }
        />
      ) : null}
      {showThinking ||
      (turn.status === "interrupted" && !understandingSteps.length) ? (
        <UnderstandingProgress labels={labels} turnStatus={turn.status} />
      ) : null}
      {turn.status === "interrupted" ||
      (turn.status === "streaming" && turn.historyVerificationFailed) ? (
        <Marker role="alert" className="flex-wrap">
          <MarkerIcon>
            <TriangleAlertIcon />
          </MarkerIcon>
          <MarkerContent>
            {turn.historyVerificationFailed
              ? labels.turnVerificationUncertain
              : labels.checkingTurn}
            {turn.historyVerificationFailed && turn.status === "interrupted"
              ? ` ${turn.error || labels.streamInterrupted}`
              : null}
          </MarkerContent>
          {turn.historyVerificationFailed || !onReconnect ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onVerify}
            >
              {labels.verifyTurnAgain}
            </Button>
          ) : null}
          {turn.status === "interrupted" && onReconnect ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onReconnect}
            >
              {labels.streamRetry}
            </Button>
          ) : null}
        </Marker>
      ) : null}
      {turn.status === "stopped" && turn.historyOrderUnverified ? (
        <Marker role="alert" className="flex-wrap">
          <MarkerIcon>
            <TriangleAlertIcon />
          </MarkerIcon>
          <MarkerContent>{labels.stoppedOrderUnverified}</MarkerContent>
          <Button type="button" size="sm" variant="outline" onClick={onVerify}>
            {labels.verifyTurnAgain}
          </Button>
        </Marker>
      ) : null}
      {turn.status === "failed" ? (
        <Marker role="alert" className="flex-wrap">
          <MarkerIcon>
            <TriangleAlertIcon />
          </MarkerIcon>
          <MarkerContent>{turn.error ?? labels.messageFailed}</MarkerContent>
          <Button type="button" size="sm" variant="outline" onClick={onRetry}>
            {labels.retryTurn}
          </Button>
        </Marker>
      ) : null}
      {turn.drawingResult ? (
        <>
          {turn.drawingResult.savedDrawings.length > 0 ? (
            <Marker role="status" className="flex-wrap">
              <MarkerIcon>
                <CheckIcon />
              </MarkerIcon>
              <MarkerContent>
                {formatMessage(labels.chartDrawingSaved, {
                  count: formatNumber(turn.drawingResult.savedDrawings.length),
                  asset: turn.drawingResult.targetChart.assetSymbol,
                  timeframe: turn.drawingResult.targetChart.timeframe,
                })}
              </MarkerContent>
            </Marker>
          ) : (
            <Marker role="status" className="flex-wrap">
              <MarkerIcon>
                <ChartCandlestick />
              </MarkerIcon>
              <MarkerContent>
                {formatMessage(labels.chartDrawingTarget, {
                  asset: turn.drawingResult.targetChart.assetSymbol,
                  timeframe: turn.drawingResult.targetChart.timeframe,
                })}
              </MarkerContent>
            </Marker>
          )}
          {turn.drawingResult.notDrawn.map(({ part, reason }, index) => (
            <Marker
              key={`${part}-${index}`}
              role="status"
              className="flex-wrap"
            >
              <MarkerIcon>
                <TriangleAlertIcon />
              </MarkerIcon>
              <MarkerContent>
                {formatMessage(labels.chartDrawingNotDrawn, { part, reason })}
              </MarkerContent>
            </Marker>
          ))}
        </>
      ) : null}
      {turn.chartInspectionResult?.selectedCandidateLabel ? (
        <Marker role="status" className="flex-wrap">
          <MarkerIcon>
            <CheckIcon />
          </MarkerIcon>
          <MarkerContent>
            {formatMessage(labels.chartCandidateSelected, {
              label: turn.chartInspectionResult.selectedCandidateLabel,
            })}
          </MarkerContent>
        </Marker>
      ) : null}
      {turn.chartInspectionResult?.candidates.length ? (
        <div
          role="group"
          aria-label={labels.chartCandidatesLabel}
          className="flex flex-wrap items-center gap-2"
        >
          <span className="text-sm text-muted-foreground">
            {labels.chartCandidatesPrompt}
          </span>
          {turn.chartInspectionResult.candidates.map((candidate) => {
            const selected =
              candidate.label ===
              turn.chartInspectionResult?.selectedCandidateLabel
            return (
              <Button
                key={`${candidate.drawingId}:${candidate.version}`}
                type="button"
                size="sm"
                variant={selected ? "default" : "outline"}
                className="min-h-11 min-w-11"
                aria-label={formatMessage(labels.chartCandidateChoice, {
                  label: candidate.label,
                  version: formatNumber(candidate.version),
                })}
                aria-pressed={selected}
                disabled={
                  turn.status !== "completed" ||
                  !onChooseCandidate ||
                  turn.chartInspectionResult?.selectedCandidateLabel !== null
                }
                onClick={() => onChooseCandidate?.(candidate)}
              >
                {candidate.label}
                <span className="text-xs text-muted-foreground">
                  v{formatNumber(candidate.version)}
                </span>
              </Button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

function UnderstandingProgress({
  labels,
  step,
  toolRunning = false,
  stopRequested,
  restored,
  turnStatus,
  startedAt,
}: {
  labels: DemoConversationLabels
  toolRunning?: boolean
  stopRequested?: boolean
  restored?: boolean
  step?: CompleteMarketConversationTurnProgressStep
  turnStatus: ConversationTurnProgressState["status"]
  startedAt?: number
}) {
  const [open, setOpen] = React.useState<boolean>()
  const summary = step?.publicMessage
  const active = turnStatus === "streaming" && step?.status !== "FAILED"
  const defaultOpen = useStopPreservedDefault(
    Boolean(restored) || active || turnStatus === "interrupted",
    stopRequested
  )
  const done = step?.status === "COMPLETED"
  const title = done
    ? labels.requestUnderstood
    : {
        streaming: active
          ? labels.understandingRequest
          : labels.understandingFailed,
        completed: labels.requestUnderstood,
        interrupted: labels.understandingInterrupted,
        failed: labels.understandingFailed,
        stopped: labels.understandingStopped,
      }[turnStatus]
  if (!summary && (done || turnStatus === "completed")) return null
  const line = (
    <TraceLine
      role={summary ? undefined : "status"}
      status={active && !done && !toolRunning ? "running" : undefined}
    >
      <TraceTitle className="whitespace-normal">{title}</TraceTitle>
    </TraceLine>
  )
  return (
    <Trace>
      {summary ? (
        <TraceCollapsible open={open ?? defaultOpen} onOpenChange={setOpen}>
          <TraceCollapsibleTrigger className="min-h-6">
            {line}
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent className="text-sm" keepMounted>
            <SummaryText
              text={summary}
              restored={restored}
              startedAt={active ? startedAt : undefined}
            />
          </TraceCollapsibleContent>
        </TraceCollapsible>
      ) : (
        line
      )}
    </Trace>
  )
}

function SummaryText({
  restored,
  text,
  startedAt,
}: {
  text: string
  restored?: boolean
  startedAt?: number
}) {
  const [now, setNow] = React.useState(() => performance.now())
  const words = React.useMemo(() => text.match(/\S+\s*/gu) ?? [], [text])
  const duration = Math.min(words.length * 35, 900)
  const animate =
    startedAt !== undefined &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  React.useEffect(() => {
    if (!animate || startedAt === undefined) return
    let frame: number
    const tick = (time: number) => {
      setNow(time)
      if (time < startedAt + duration) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [animate, startedAt, duration])
  const count = animate
    ? Math.max(1, Math.ceil(((now - startedAt) / duration) * words.length))
    : words.length
  return (
    <p className="whitespace-pre-wrap">
      <span aria-hidden="true">
        {animate ? words.slice(0, count).join("") : text}
      </span>
      <span className="sr-only" aria-live={restored ? "off" : "polite"}>
        {text}
      </span>
    </p>
  )
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}
