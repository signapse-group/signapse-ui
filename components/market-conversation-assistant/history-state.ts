import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import type {
  IdentifiedMarketConversationSummaryResponse,
  MarketChatMessageResponse,
  MarketConversationQuery,
} from "@/app/lib/market-query/definitions"

export const HISTORY_PAGE_SIZE = 10
export type DemoConversationLabels = Dictionary["demoConversation"]

export function shouldLoadConversationHistory({
  query,
  loadedQuery,
  isLoading,
  hasError,
}: {
  query: string
  loadedQuery: string | null
  isLoading: boolean
  hasError: boolean
}) {
  return loadedQuery !== query.trim() && !isLoading && !hasError
}

export function buildConversationHistorySearchParams(
  query: string,
  page = 0,
  assetId?: number | null
): MarketConversationQuery {
  return {
    q: query.trim() || undefined,
    assetId: assetId ?? undefined,
    page,
    size: HISTORY_PAGE_SIZE,
    sort: [
      { field: "lastModifiedDate", direction: "desc" },
      { field: "id", direction: "desc" },
    ],
  }
}

export function mergeConversationHistory(
  current: IdentifiedMarketConversationSummaryResponse[],
  incoming: IdentifiedMarketConversationSummaryResponse[],
  page: number
): IdentifiedMarketConversationSummaryResponse[] {
  if (page === 0) {
    return incoming
  }

  const byId = new Map(
    current.map((conversation) => [conversation.id, conversation])
  )

  for (const conversation of incoming) {
    byId.set(conversation.id, conversation)
  }

  return [...byId.values()]
}

export function getMessageText(message: MarketChatMessageResponse) {
  return message.content ?? ""
}

export function shouldRenderAssistantMarkdown(
  message: MarketChatMessageResponse
) {
  return message.role === "ASSISTANT" && message.status === "COMPLETED"
}

export function getRenderableConversationMessages(
  messages: MarketChatMessageResponse[]
): MarketChatMessageResponse[] {
  return messages.filter(
    (message) =>
      getMessageText(message).trim().length > 0 ||
      (message.role === "ASSISTANT" && message.status === "FAILED")
  )
}

export function getMessagePreviewText(
  message: MarketChatMessageResponse,
  failureFallback: string
) {
  return getMessageText(message).trim() || failureFallback
}

const answerMotion = {
  duration: 250,
  stagger: 120,
  maxGroups: 7,
  offset: 4,
  easing: "ease-out",
}

export function revealAnswerBlocks(markdown: HTMLElement) {
  const blocks = Array.from(markdown.children)
  const isHeading = (block: Element) => block.matches("h1,h2,h3,h4,h5,h6")
  // Consecutive headings share the next body block's start time.
  const units = Math.max(1, blocks.filter((block) => !isHeading(block)).length)
  const { duration, stagger, maxGroups, offset, easing } = answerMotion
  const groups = Math.min(units, maxGroups)
  let index = 0
  for (const block of blocks) {
    const group = Math.min(groups - 1, Math.floor((index * groups) / units))
    block.animate(
      [
        { opacity: 0, transform: `translateY(${offset}px)` },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration, delay: group * stagger, easing, fill: "backwards" }
    )
    if (!isHeading(block)) index++
  }
}

export function getTrackingRailState({
  index,
  hoveredIndex,
  isActive,
  isVisible,
}: {
  index: number
  hoveredIndex: number | null
  isActive: boolean
  isVisible: boolean
}) {
  const distance = hoveredIndex === null ? null : Math.abs(index - hoveredIndex)
  const isHovered = distance === 0

  return {
    width: distance === null ? 6 : (([26, 20, 14, 10] as const)[distance] ?? 6),
    tone:
      isHovered || (isActive && hoveredIndex === null)
        ? "active"
        : isVisible
          ? "visible"
          : "idle",
  } as const
}
