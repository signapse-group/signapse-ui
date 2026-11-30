"use client"

import * as React from "react"
import Markdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"
import { useDebouncedCallback } from "use-debounce"
import {
  ArrowUpIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  ClockIcon,
  EllipsisIcon,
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
  type MarketConversationTurnCurrentResponse,
  normalizeMarketConversationMessages,
  reconcileMarketConversationMessages,
  type MarketChatMessageResponse,
} from "@/app/lib/market-query/definitions"
import {
  parseMarketConversationTurnProgressStep,
  upsertMarketConversationTurnProgressStep,
  type CompleteMarketConversationTurnProgressStep,
} from "@/app/lib/market-query/turn-progress"
import { buildFilterQuery } from "@/app/lib/utils"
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
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DropdownMenuContentInOverlay } from "@/components/ui/dropdown-menu-content-in-overlay"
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
  getAssistantLauncherSide,
  storeAssistantLauncherSide,
  type AssistantLauncherSide,
} from "./assistant-launcher"
import styles from "./market-conversation-assistant.module.css"
import {
  buildConversationHistorySearchParams,
  getConversationHistoryFilterFields,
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
import { TaskProgressGroup } from "./task-progress-group"
import { streamMarketConversationTurn } from "./turn-stream"

const USER_PREVIEW_LIMIT = 72
const ASSISTANT_PREVIEW_LIMIT = 160
const HISTORY_SCROLL_THRESHOLD = 32
const INTERRUPTED_TURN_FAILURE_REASON =
  "message.market-conversation-turn-interrupted"
const STOPPED_TURN_FAILURE_REASON = "message.market-conversation-turn-stopped"

function hasTurnExpired(expiresAt: string) {
  return Date.now() >= new Date(expiresAt).getTime()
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
  expiresAt?: string
  steps: CompleteMarketConversationTurnProgressStep[]
  summaryReveal?: { stepId: string; startedAt: number }
  lastSequence?: number
  status: "checking" | "streaming" | "completed" | "failed" | "stopped"
  restored?: boolean
  expired: boolean
  retryable: boolean
  announcement?: string
  error?: string
}

function createConversationTurnProgressState(
  conversationId: number,
  turn: MarketConversationTurnCurrentResponse,
  labels: DemoConversationLabels
): ConversationTurnProgressState {
  const steps = turn.progress.reduce(
    (current, payload) =>
      upsertMarketConversationTurnProgressStep(
        current,
        parseMarketConversationTurnProgressStep(payload)
      ),
    [] as CompleteMarketConversationTurnProgressStep[]
  )
  const lastSequence = steps.reduce<number | undefined>(
    (latest, step) =>
      latest === undefined
        ? step.sequenceNumber
        : Math.max(latest, step.sequenceNumber),
    undefined
  )
  const failed = turn.status === "FAILED"
  const interrupted =
    failed &&
    turn.assistantMessage?.failureReason === INTERRUPTED_TURN_FAILURE_REASON
  const stopped =
    failed &&
    turn.assistantMessage?.failureReason === STOPPED_TURN_FAILURE_REASON
  const expired = failed && !stopped && hasTurnExpired(turn.expiresAt)

  return {
    conversationId,
    submissionId: turn.submissionId,
    question: turn.userMessage.content ?? "",
    userMessage: turn.userMessage,
    expiresAt: turn.expiresAt,
    steps,
    lastSequence,
    restored: true,
    status:
      turn.status === "RESERVED"
        ? "streaming"
        : turn.status === "COMPLETED"
          ? "completed"
          : stopped
            ? "stopped"
            : "failed",
    expired,
    retryable: failed && (interrupted || expired),
    error: interrupted ? labels.turnInterrupted : undefined,
  }
}

export function MarketConversationAssistant({
  displayName,
  workspaceId,
}: MarketConversationAssistantProps) {
  const { dictionary } = useLocalization()
  const { isMobile, open: isSidebarOpen } = useSidebar()
  const canReadWatchlist = useHasPermission("watchlist:read")
  const labels = dictionary.demoConversation
  const [open, setOpen] = React.useState(false)
  const [launcherSide, setLauncherSide] = React.useState(
    getAssistantLauncherSide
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
  const [isStopping, setIsStopping] = React.useState(false)
  const [activeTurnMessageId, setActiveTurnMessageId] = React.useState<
    number | null
  >(null)
  const [turnProgressByMessageId, setTurnProgressByMessageId] = React.useState<
    Record<number, ConversationTurnProgressState>
  >({})
  const [createError, setCreateError] = React.useState<string | null>(null)
  const [submissionError, setSubmissionError] = React.useState<string | null>(
    null
  )
  const submissionIdentityRef =
    React.useRef<MarketConversationSubmissionIdentity | null>(null)
  const submissionLockRef = React.useRef<symbol | null>(null)
  const stopRequestLockRef = React.useRef(false)
  const turnStreamAttemptRef = React.useRef(0)
  const turnCheckLocksRef = React.useRef(new Set<string>())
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
  const currentTitle = selectedConversation?.title ?? labels.title
  const isRequestPending = isCreating || isSubmitting
  const isFullMode = isExpanded && !isMobile
  const isRevealing = responseReveal !== null
  const isTurnActive = activeTurnMessageId !== null
  const isBusy = isRequestPending || isRevealing || isTurnActive || isStopping
  const composerDisabled =
    workspaceId == null || isMessagesLoading || !!initialMessagesError || isBusy
  const isNewChat =
    selectedConversation === null && renderableMessages.length === 0
  const showSuggestions = isNewChat && draft.length === 0 && !composerDisabled
  const suggestions = [
    labels.suggestions.market,
    ...(canReadWatchlist && emptyWatchlistWorkspaceId === workspaceId
      ? []
      : [labels.suggestions.watchlist]),
    labels.suggestions.calendar,
  ]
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
      filter: "",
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
      const filter = buildFilterQuery(getConversationHistoryFilterFields(query))
      historyLoadingRef.current = true
      setIsHistoryLoading(true)
      setHistoryError(null)

      if (page === 0) {
        setHistoryConversations([])
        setHistoryPage(0)
        setHasMoreHistory(false)
      }

      try {
        const result = await getMarketConversations(
          buildConversationHistorySearchParams(filter, page)
        )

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

  async function loadConversation(
    conversation: IdentifiedMarketConversationSummaryResponse
  ) {
    if (workspaceId == null) {
      return
    }

    const requestId = ++messagesRequestIdRef.current
    olderMessagesLoadingRef.current = false
    setSelectedConversation(conversation)
    setMessages([])
    setDraft("")
    setPendingUserMessage(null)
    setActiveTurnMessageId(null)
    setTurnProgressByMessageId({})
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
      const [pageResult, turnResult] = await Promise.allSettled([
        getMarketConversationMessages(conversation.id),
        getCurrentMarketConversationTurn(conversation.id),
      ])

      if (requestId !== messagesRequestIdRef.current) {
        return
      }

      if (pageResult.status === "rejected") {
        throw pageResult.reason
      }

      const page = pageResult.value
      const restoredMessages = normalizeMarketConversationMessages(page.content)

      setMessages(restoredMessages)
      setHasMoreMessages(page.hasMore)
      setNextBeforeMessageId(page.nextBeforeMessageId ?? null)

      if (turnResult.status === "fulfilled" && turnResult.value) {
        const currentTurn = turnResult.value
        const turn = createConversationTurnProgressState(
          conversation.id,
          currentTurn,
          labels
        )
        setMessages((current) =>
          reconcileMarketConversationMessages(current, [
            turn.userMessage,
            ...(currentTurn.assistantMessage
              ? [currentTurn.assistantMessage]
              : []),
          ])
        )
        setTurnProgressByMessageId({ [turn.userMessage.id]: turn })
        setActiveTurnMessageId(
          turn.status === "streaming" ? turn.userMessage.id : null
        )

        if (turn.status === "streaming") {
          void followAcceptedTurn(turn, turn.lastSequence)
        }
      } else if (turnResult.status === "rejected") {
        const latestUserMessage = [...restoredMessages]
          .reverse()
          .find((message) => message.role === "USER")

        if (latestUserMessage) {
          const checkingTurn: ConversationTurnProgressState = {
            conversationId: conversation.id,
            question: latestUserMessage.content ?? "",
            userMessage: latestUserMessage,
            steps: [],
            status: "checking",
            restored: true,
            expired: false,
            retryable: false,
          }
          setTurnProgressByMessageId({
            [latestUserMessage.id]: checkingTurn,
          })
          setActiveTurnMessageId(latestUserMessage.id)
        } else {
          setInitialMessagesError(
            getErrorMessage(turnResult.reason, labels.conversationError)
          )
        }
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

  function startNewConversation() {
    messagesRequestIdRef.current += 1
    historyRequestIdRef.current += 1
    historyLoadingRef.current = false
    historyLoadedQueryRef.current = null
    olderMessagesLoadingRef.current = false
    searchHistory.cancel()
    setSelectedConversation(null)
    setMessages([])
    setDraft("")
    setPendingUserMessage(null)
    setActiveTurnMessageId(null)
    setTurnProgressByMessageId({})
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
    setResponseReveal(null)
    setHasMoreMessages(false)
    setNextBeforeMessageId(null)
  }

  async function followAcceptedTurn(
    turn: ConversationTurnProgressState,
    afterSequence?: number,
    revealNewSummary = false
  ) {
    if (turn.submissionId === undefined) {
      return null
    }

    const requestId = messagesRequestIdRef.current
    const attemptId = ++turnStreamAttemptRef.current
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

            const receivedAt = performance.now()
            setTurnProgressByMessageId((current) => {
              const latest = current[turn.userMessage.id]
              if (!latest) return current

              const previousStep = latest.steps.find(
                (item) => item.stepId === step.stepId
              )
              if (
                previousStep &&
                step.sequenceNumber <= previousStep.sequenceNumber
              ) {
                return current
              }

              const steps = upsertMarketConversationTurnProgressStep(
                latest.steps,
                step
              )
              const shouldAnnounce =
                latest.lastSequence === undefined ||
                step.sequenceNumber > latest.lastSequence
              const startReveal =
                revealNewSummary &&
                step.stepType === "UNDERSTANDING" &&
                step.publicMessage?.trim() &&
                (!previousStep ||
                  (step.sequenceNumber > previousStep.sequenceNumber &&
                    step.publicMessage !== previousStep.publicMessage))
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
                  announcement: shouldAnnounce
                    ? `${step.publicMessage?.trim() || labels.toolStep}: ${getTurnStepStatusLabel(step.status, labels)}`
                    : latest.announcement,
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
      setSubmissionError(null)
      const failed = result.assistantMessage.status === "FAILED"
      const stopped =
        failed &&
        result.assistantMessage.failureReason === STOPPED_TURN_FAILURE_REASON
      setTurnProgressByMessageId((current) => {
        const latest = current[turn.userMessage.id]
        if (!latest) return current

        const interrupted =
          failed &&
          result.assistantMessage.failureReason ===
            INTERRUPTED_TURN_FAILURE_REASON
        const expired =
          failed &&
          latest.expiresAt !== undefined &&
          Date.now() >= new Date(latest.expiresAt).getTime()

        return {
          ...current,
          [turn.userMessage.id]: {
            ...latest,
            status: stopped ? "stopped" : failed ? "failed" : "completed",
            expired,
            retryable: failed && !stopped && (interrupted || expired),
            error: interrupted ? labels.turnInterrupted : undefined,
          },
        }
      })
      setActiveTurnMessageId((current) =>
        current === turn.userMessage.id ? null : current
      )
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
            status: "checking",
            summaryReveal: undefined,
            error: undefined,
          },
        }
      })
      return null
    }
  }

  async function refreshConversationTurn(turn: ConversationTurnProgressState) {
    if (workspaceId == null) {
      return
    }

    const requestId = messagesRequestIdRef.current
    const lockKey = `${turn.conversationId}:${turn.userMessage.id}:${requestId}`
    if (turnCheckLocksRef.current.has(lockKey)) {
      return
    }

    turnCheckLocksRef.current.add(lockKey)
    setTurnProgressByMessageId((current) => {
      const latest = current[turn.userMessage.id]
      if (!latest) return current

      return {
        ...current,
        [turn.userMessage.id]: {
          ...latest,
          status: "checking",
          error: undefined,
        },
      }
    })

    try {
      const currentTurn = await getCurrentMarketConversationTurn(
        turn.conversationId
      )

      if (requestId !== messagesRequestIdRef.current) {
        return
      }

      if (!currentTurn) {
        if (turn.submissionId === undefined) {
          setTurnProgressByMessageId((current) => {
            const next = { ...current }
            delete next[turn.userMessage.id]
            return next
          })
          setActiveTurnMessageId((current) =>
            current === turn.userMessage.id ? null : current
          )
        }
        return
      }

      const refreshedTurn = createConversationTurnProgressState(
        turn.conversationId,
        currentTurn,
        labels
      )
      if (refreshedTurn.userMessage.id === turn.userMessage.id) {
        refreshedTurn.steps = refreshedTurn.steps.reduce(
          (steps, step) =>
            upsertMarketConversationTurnProgressStep(steps, step),
          turn.steps
        )
        refreshedTurn.lastSequence = refreshedTurn.steps.reduce<
          number | undefined
        >(
          (last, step) =>
            last === undefined
              ? step.sequenceNumber
              : Math.max(last, step.sequenceNumber),
          undefined
        )
      }
      setMessages((current) =>
        reconcileMarketConversationMessages(current, [
          refreshedTurn.userMessage,
          ...(currentTurn.assistantMessage
            ? [currentTurn.assistantMessage]
            : []),
        ])
      )
      setTurnProgressByMessageId((current) => {
        const next = { ...current }
        if (
          refreshedTurn.userMessage.id !== turn.userMessage.id &&
          next[turn.userMessage.id]?.status === "checking"
        ) {
          delete next[turn.userMessage.id]
        }
        next[refreshedTurn.userMessage.id] = refreshedTurn
        return next
      })
      setActiveTurnMessageId(
        refreshedTurn.status === "streaming"
          ? refreshedTurn.userMessage.id
          : null
      )

      if (refreshedTurn.status === "streaming") {
        void followAcceptedTurn(refreshedTurn, refreshedTurn.lastSequence)
      }
    } catch {
      if (requestId === messagesRequestIdRef.current) {
        setTurnProgressByMessageId((current) => {
          const latest = current[turn.userMessage.id]
          if (!latest) return current

          return {
            ...current,
            [turn.userMessage.id]: {
              ...latest,
              status: "checking",
              error: undefined,
            },
          }
        })
      }
    } finally {
      turnCheckLocksRef.current.delete(lockKey)
    }
  }

  async function submitMessage(
    question = draft,
    { preserveDraft = false } = {}
  ) {
    const message = question.trim()

    if (
      workspaceId == null ||
      !message ||
      isBusy ||
      isMessagesLoading ||
      initialMessagesError !== null ||
      submissionLockRef.current
    ) {
      return
    }

    const submissionLock = Symbol()
    submissionLockRef.current = submissionLock
    const draftAtSubmit = draft
    const requestId = messagesRequestIdRef.current
    const submissionIdentity = getMarketConversationSubmissionIdentity(
      submissionIdentityRef.current,
      message
    )
    submissionIdentityRef.current = submissionIdentity
    let conversation = selectedConversation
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
        { message },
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
        expiresAt: acceptedTurn.expiresAt,
        steps: [],
        status: "streaming",
        expired: false,
        retryable: false,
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
      setActiveTurnMessageId(acceptedTurn.userMessage.id)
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
      if (
        requestId === messagesRequestIdRef.current &&
        submissionLockRef.current === submissionLock
      ) {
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
      if (submissionLockRef.current === submissionLock) {
        submissionLockRef.current = null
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
    snapshot: MarketConversationTurnCurrentResponse
  ) {
    const userMessageId = snapshot.userMessage.id
    const previousActiveTurnId = activeTurnMessageId
    const existingTurn = turnProgressByMessageId[userMessageId]
    const steps = snapshot.progress.reduce(
      (current, value) =>
        upsertMarketConversationTurnProgressStep(
          current,
          parseMarketConversationTurnProgressStep(value)
        ),
      existingTurn?.steps ?? []
    )
    const lastSequence = steps.reduce<number | undefined>(
      (last, step) =>
        last === undefined
          ? step.sequenceNumber
          : Math.max(last, step.sequenceNumber),
      undefined
    )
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
      ...createConversationTurnProgressState(conversationId, snapshot, labels),
      steps,
      lastSequence,
      status,
      restored: existingTurn ? existingTurn.restored : true,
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
        previousActiveTurnId != null &&
        previousActiveTurnId !== userMessageId
      ) {
        const previousTurn = next[previousActiveTurnId]
        if (
          previousTurn?.status === "streaming" ||
          previousTurn?.status === "checking"
        ) {
          next[previousActiveTurnId] = {
            ...previousTurn,
            status: "completed",
            error: undefined,
          }
        }
      }
      next[userMessageId] = turn
      return next
    })
    setActiveTurnMessageId(
      snapshot.status === "RESERVED" ? userMessageId : null
    )
    setSubmissionError(
      snapshot.status === "RESERVED" ? labels.stopStillRunning : null
    )

    if (snapshot.status !== "RESERVED") {
      turnStreamAttemptRef.current += 1
      submissionLockRef.current = null
      setResponseReveal(null)
    } else if (
      previousActiveTurnId !== userMessageId ||
      existingTurn?.status !== "streaming"
    ) {
      turnStreamAttemptRef.current += 1
      void followAcceptedTurn(turn, lastSequence)
    }

    if (previousActiveTurnId !== userMessageId) {
      void refreshConversationMessages(
        conversationId,
        messagesRequestIdRef.current,
        previousActiveTurnId
      )
    }
  }

  async function refreshConversationMessages(
    conversationId: number,
    requestId: number,
    previousTurnId: number | null
  ) {
    try {
      const page = await getMarketConversationMessages(conversationId)
      if (requestId !== messagesRequestIdRef.current) return

      if (previousTurnId != null) {
        const assistantMessage = getAssistantResponseForTurn(
          page.content,
          previousTurnId
        )
        if (assistantMessage) {
          const failed = assistantMessage.status === "FAILED"
          const stopped =
            failed &&
            assistantMessage.failureReason === STOPPED_TURN_FAILURE_REASON
          setTurnProgressByMessageId((current) => {
            const previousTurn = current[previousTurnId]
            if (
              !previousTurn ||
              (previousTurn.status !== "streaming" &&
                previousTurn.status !== "checking")
            ) {
              return current
            }

            return {
              ...current,
              [previousTurnId]: {
                ...previousTurn,
                status: stopped ? "stopped" : failed ? "failed" : "completed",
                expired:
                  failed &&
                  !stopped &&
                  previousTurn.expiresAt !== undefined &&
                  hasTurnExpired(previousTurn.expiresAt),
                retryable:
                  failed &&
                  !stopped &&
                  (assistantMessage.failureReason ===
                    INTERRUPTED_TURN_FAILURE_REASON ||
                    (previousTurn.expiresAt !== undefined &&
                      hasTurnExpired(previousTurn.expiresAt))),
                error:
                  assistantMessage.failureReason ===
                  INTERRUPTED_TURN_FAILURE_REASON
                    ? labels.turnInterrupted
                    : undefined,
              },
            }
          })
        }
      }
      setMessages((current) =>
        reconcileMarketConversationMessages(current, page.content)
      )
      setHasMoreMessages(page.hasMore)
      setNextBeforeMessageId(page.nextBeforeMessageId ?? null)
    } catch {
      // The stop/current snapshot still supplies the authoritative active turn.
    }
  }

  async function stopActiveTurn() {
    const conversation = selectedConversation
    if (
      !conversation ||
      activeTurnMessageId === null ||
      stopRequestLockRef.current
    ) {
      return
    }

    stopRequestLockRef.current = true
    setIsStopping(true)
    const requestId = messagesRequestIdRef.current
    setSubmissionError(null)

    try {
      try {
        const result = await stopMarketConversationTurn(conversation.id)
        if (requestId !== messagesRequestIdRef.current) return

        if (result.success) {
          applyCurrentTurnSnapshot(conversation.id, result.data)
          return
        }
      } catch {
        // A lost stop response still needs a current-turn verification.
      }

      const currentTurn = await getCurrentMarketConversationTurn(
        conversation.id
      )
      if (requestId !== messagesRequestIdRef.current) return

      if (currentTurn) {
        applyCurrentTurnSnapshot(conversation.id, currentTurn)
        return
      }
    } catch {
      // Keep the active state until the server confirms a terminal snapshot.
    } finally {
      stopRequestLockRef.current = false
      setIsStopping(false)
    }

    if (requestId === messagesRequestIdRef.current) {
      setSubmissionError(labels.stopUnverified)
    }
  }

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

  function toggleConversationSize() {
    setHistoryOpen(false)
    setIsExpanded((current) => !current)
  }

  function moveLauncher(side: AssistantLauncherSide) {
    setLauncherSide(side)
    storeAssistantLauncherSide(side)
  }

  return (
    <Popover
      modal={false}
      open={open}
      onOpenChange={setAssistantOpen}
      onOpenChangeComplete={(nextOpen) => {
        if (nextOpen) composerRef.current?.focus()
      }}
    >
      <AssistantLauncher
        label={dictionary.aiAssistant.launcher}
        open={open}
        side={launcherSide}
      />
      <PopoverContentInOverlay
        side="top"
        align="end"
        sideOffset={12}
        collisionPadding={16}
        positionMethod="fixed"
        positionerClassName={
          isFullMode ? styles.fullModePositioner : styles.compactModePositioner
        }
        positionerStyle={
          isFullMode
            ? ({
                "--assistant-sidebar-width": isSidebarOpen
                  ? SIDEBAR_WIDTH
                  : SIDEBAR_WIDTH_ICON,
              } as React.CSSProperties)
            : undefined
        }
        aria-label={currentTitle}
        className={cn(
          isFullMode ? styles.fullModePopup : undefined,
          "max-h-[var(--available-height)] w-full gap-0 overflow-hidden rounded-2xl",
          isFullMode
            ? "h-full max-h-none w-full max-w-full"
            : isExpanded
              ? "max-w-[min(64rem,var(--available-width))]"
              : "max-w-full"
        )}
      >
        <MessageScrollerProvider autoScroll>
          <div
            className={cn(
              "relative flex min-h-0 flex-col",
              isFullMode
                ? "h-full"
                : isExpanded
                  ? "h-[min(48rem,calc(var(--available-height)-1.25rem))]"
                  : "h-[min(36rem,calc(var(--available-height)-1.25rem))]"
            )}
          >
            <div
              className={cn(
                "mx-auto flex min-h-0 w-full flex-1",
                isFullMode
                  ? "max-w-none"
                  : isExpanded
                    ? "max-w-5xl"
                    : "max-w-xl"
              )}
            >
              <div className="flex h-full min-h-0 w-full flex-col">
                <PopoverHeader className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-0">
                  <PopoverTitle className="min-w-0">
                    {workspaceId != null ? (
                      <Popover
                        open={historyOpen}
                        onOpenChange={setHistoryPopoverOpen}
                      >
                        <PopoverTrigger
                          render={
                            <Button
                              type="button"
                              variant="ghost"
                              className="max-w-full justify-start"
                              aria-label={`${labels.historyTitle}: ${currentTitle}`}
                              disabled={isMessagesLoading || isBusy}
                            />
                          }
                        >
                          <span className="min-w-0 truncate">
                            {currentTitle}
                          </span>
                          <ChevronDownIcon data-icon="inline-end" />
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
                                    onSelect={() => {
                                      setHistoryPopoverOpen(false)
                                      void loadConversation(conversation)
                                    }}
                                    onKeyDown={(event) => {
                                      if (event.key === " ") {
                                        event.preventDefault()
                                        setHistoryPopoverOpen(false)
                                        void loadConversation(conversation)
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
                    ) : (
                      <span className="block truncate">{currentTitle}</span>
                    )}
                  </PopoverTitle>
                  <div className="flex items-center gap-1">
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={dictionary.aiAssistant.options}
                          />
                        }
                      >
                        <EllipsisIcon />
                      </DropdownMenuTrigger>
                      <DropdownMenuContentInOverlay align="end">
                        <DropdownMenuGroup>
                          <DropdownMenuItem
                            onClick={() =>
                              moveLauncher(
                                launcherSide === "left" ? "right" : "left"
                              )
                            }
                          >
                            {launcherSide === "left"
                              ? dictionary.aiAssistant.moveRight
                              : dictionary.aiAssistant.moveLeft}
                          </DropdownMenuItem>
                        </DropdownMenuGroup>
                      </DropdownMenuContentInOverlay>
                    </DropdownMenu>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={labels.newConversation}
                      onClick={startNewConversation}
                      disabled={
                        workspaceId == null || isMessagesLoading || isBusy
                      }
                    >
                      <PenLineIcon />
                    </Button>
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
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={labels.close}
                      onClick={() => setAssistantOpen(false)}
                    >
                      <XIcon />
                    </Button>
                  </div>
                </PopoverHeader>
                <Separator className="mt-2.5" />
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
                      {labels.conversationLoading}
                      <span>{labels.checkingTurn}</span>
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
                    <Empty className="h-full">
                      <EmptyHeader>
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
                          {renderableMessages.map((message, index) => {
                            const previousMessage =
                              renderableMessages[index - 1]
                            const failureShownAtTurn =
                              message.role === "ASSISTANT" &&
                              message.status === "FAILED" &&
                              previousMessage?.role === "USER" &&
                              turnProgressByMessageId[previousMessage.id]
                                ?.status === "failed"

                            return (
                              <DemoMessage
                                key={message.id}
                                accessibleText={
                                  responseReveal?.messageId === message.id
                                    ? responseReveal.fullText
                                    : undefined
                                }
                                labels={labels}
                                message={message}
                                showFailureMarker={!failureShownAtTurn}
                                turnProgress={
                                  turnProgressByMessageId[message.id]
                                }
                                onReconnectTurn={() => {
                                  const turn =
                                    turnProgressByMessageId[message.id]
                                  if (turn?.status === "checking") {
                                    void refreshConversationTurn(turn)
                                  }
                                }}
                                onRetryTurn={() => {
                                  const turn =
                                    turnProgressByMessageId[message.id]
                                  if (
                                    turn?.status === "failed" &&
                                    turn.retryable
                                  ) {
                                    void submitMessage(turn.question, {
                                      preserveDraft: true,
                                    })
                                  }
                                }}
                                spacingClassName={
                                  index === 0
                                    ? "mt-0"
                                    : previousMessage?.role === message.role
                                      ? "mt-1"
                                      : "mt-4"
                                }
                              />
                            )
                          })}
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
                  {showSuggestions ? (
                    <div
                      role="group"
                      aria-label={labels.suggestions.label}
                      className="mb-1 no-scrollbar flex scroll-fade-x scroll-px-1 gap-2 overflow-x-auto overscroll-x-contain p-1 has-[:focus-visible]:[--scroll-fade-mask:none]"
                    >
                      {suggestions.map((question) => (
                        <Button
                          key={question}
                          type="button"
                          variant="outline"
                          size="sm"
                          className="[@media(pointer:coarse)]:min-h-11"
                          onFocus={(event) => {
                            const button = event.currentTarget
                            if (button.matches(":focus-visible")) {
                              button.scrollIntoView({
                                block: "nearest",
                                inline: "nearest",
                              })
                            }
                          }}
                          onClick={(event) => {
                            if (event.detail === 0)
                              composerFooterRef.current?.focus()
                            void submitMessage(question)
                          }}
                        >
                          {question}
                        </Button>
                      ))}
                    </div>
                  ) : null}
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
                        rows={2}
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
                      <InputGroupAddon align="block-end" className="pt-1">
                        {isTurnActive ? (
                          <InputGroupButton
                            type="button"
                            variant="default"
                            size="icon-sm"
                            className="ml-auto rounded-full [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"
                            aria-label={labels.stop}
                            onClick={() => void stopActiveTurn()}
                          >
                            <SquareIcon data-icon="inline-start" />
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
                  <p className="pt-2 text-center text-xs leading-4 text-muted-foreground">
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
                ? getMessagePreviewText(turn.assistant, labels.messageFailed)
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
  labels,
  message,
  showFailureMarker,
  turnProgress,
  onReconnectTurn,
  onRetryTurn,
  spacingClassName,
}: {
  accessibleText?: string
  labels: DemoConversationLabels
  message: MarketChatMessageResponse
  showFailureMarker: boolean
  turnProgress?: ConversationTurnProgressState
  onReconnectTurn?: () => void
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
    : message.failureReason === INTERRUPTED_TURN_FAILURE_REASON
      ? labels.turnInterrupted
      : labels.messageFailed
  const hasContent = text.trim().length > 0
  const hasStableAssistantContent =
    message.role === "ASSISTANT" &&
    message.status === "COMPLETED" &&
    hasContent &&
    accessibleText === undefined
  const canCopy = isUser ? hasContent : hasStableAssistantContent
  const { formatDateTime } = useLocalization()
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
      toast.success(labels.copySuccess)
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
              size="icon-xs"
              aria-label={labels.copy}
              onClick={() => void handleCopy()}
            />
          }
        >
          <CopyIcon />
        </TooltipTrigger>
        <TooltipContentInOverlay>{labels.copy}</TooltipContentInOverlay>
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
          {isFailedAssistant && showFailureMarker ? (
            <Marker
              role={isStoppedAssistant ? "status" : "alert"}
              aria-live={isStoppedAssistant ? "polite" : undefined}
            >
              <MarkerIcon>
                {isStoppedAssistant ? <SquareIcon /> : <TriangleAlertIcon />}
              </MarkerIcon>
              <MarkerContent>{failureText}</MarkerContent>
            </Marker>
          ) : null}
          <MessageFooter
            className={cn(
              "mt-0 gap-1",
              !(isUser && turnProgress) &&
                "transition-opacity duration-150 motion-reduce:transition-none [@media(hover:hover)]:pointer-events-none [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within/message:pointer-events-auto [@media(hover:hover)]:group-focus-within/message:opacity-100 [@media(hover:hover)]:group-hover/message:pointer-events-auto [@media(hover:hover)]:group-hover/message:opacity-100"
            )}
          >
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
          onRetry={onRetryTurn}
        />
      ) : null}
    </MessageScrollerItem>
  )
}

function TurnProgressView({
  labels,
  turn,
  onReconnect,
  onRetry,
}: {
  labels: DemoConversationLabels
  turn: ConversationTurnProgressState
  onReconnect?: () => void
  onRetry?: () => void
}) {
  const understandingSteps = turn.steps.filter(
    (step) => step.stepType === "UNDERSTANDING"
  )
  const toolSteps = turn.steps.filter((step) => step.stepType === "TOOL")
  const showThinking =
    understandingSteps.length === 0 &&
    turn.status === "streaming" &&
    !turn.restored
  const showRestoredProcessing =
    (turn.restored && turn.status === "streaming") ||
    (turn.status === "checking" && understandingSteps.length === 0)

  return (
    <div className="mt-3 flex flex-col gap-3">
      {turn.status === "checking" ? (
        <Marker role="status" aria-live="polite" className="flex-wrap">
          <MarkerContent>{labels.checkingTurn}</MarkerContent>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onReconnect}
          >
            {labels.streamRetry}
          </Button>
        </Marker>
      ) : null}
      {showRestoredProcessing ? (
        <Marker role="status">
          <MarkerContent>{labels.taskInProgress}</MarkerContent>
        </Marker>
      ) : null}
      {showThinking ? (
        <UnderstandingProgress labels={labels} turnStatus={turn.status} />
      ) : null}
      {understandingSteps.map((step) => (
        <UnderstandingProgress
          key={step.stepId}
          labels={labels}
          step={step}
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
          interrupted={turn.status === "checking"}
          terminal={
            turn.status === "completed" ||
            turn.status === "failed" ||
            turn.status === "stopped"
          }
        />
      ) : null}
      {turn.status === "failed" ? (
        <Marker role="alert" className="flex-wrap">
          <MarkerIcon>
            <TriangleAlertIcon />
          </MarkerIcon>
          <MarkerContent>
            {turn.error ||
              (turn.expired ? labels.turnExpired : labels.messageFailed)}
          </MarkerContent>
          {turn.retryable ? (
            <Button type="button" size="sm" variant="outline" onClick={onRetry}>
              {labels.retryTurn}
            </Button>
          ) : null}
        </Marker>
      ) : null}
      {turn.announcement ? (
        <span role="status" aria-live="polite" className="sr-only">
          {turn.announcement}
        </span>
      ) : null}
    </div>
  )
}

function UnderstandingProgress({
  labels,
  step,
  turnStatus,
  startedAt,
}: {
  labels: DemoConversationLabels
  step?: CompleteMarketConversationTurnProgressStep
  turnStatus: ConversationTurnProgressState["status"]
  startedAt?: number
}) {
  const [open, setOpen] = React.useState<boolean>()
  const summary = step?.publicMessage?.trim() ? step.publicMessage : undefined
  const active = turnStatus === "streaming" && step?.status !== "FAILED"
  const title = {
    streaming: active
      ? labels.understandingRequest
      : labels.understandingFailed,
    completed: labels.requestUnderstood,
    checking: labels.understandingInterrupted,
    failed: labels.understandingFailed,
    stopped: labels.understandingStopped,
  }[turnStatus]
  if (!summary && turnStatus === "completed") return null
  const line = (
    <TraceLine
      role={summary ? undefined : "status"}
      status={active && !summary ? "running" : undefined}
    >
      <TraceTitle className="whitespace-normal">{title}</TraceTitle>
    </TraceLine>
  )
  return (
    <Trace>
      {summary ? (
        <TraceCollapsible
          open={open ?? (active || turnStatus === "checking")}
          onOpenChange={setOpen}
        >
          <TraceCollapsibleTrigger className="min-h-6">
            {line}
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent className="text-sm" keepMounted>
            <SummaryText
              text={summary}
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
  text,
  startedAt,
}: {
  text: string
  startedAt?: number
}) {
  const [now, setNow] = React.useState(() => performance.now())
  const words = React.useMemo(() => text.match(/\s*\S+\s*/gu) ?? [], [text])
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
      <span aria-hidden="true">{words.slice(0, count).join("")}</span>
      <span className="sr-only" aria-live="off">
        {text}
      </span>
    </p>
  )
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}

function getTurnStepStatusLabel(
  status: CompleteMarketConversationTurnProgressStep["status"],
  labels: DemoConversationLabels
) {
  switch (status) {
    case "IN_PROGRESS":
      return labels.stepInProgress
    case "COMPLETED":
      return labels.stepCompleted
    case "FAILED":
      return labels.stepFailed
  }
}
