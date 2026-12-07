import type {
  MarketConversationChartContext,
  MarketConversationDrawingSnapshot,
  MarketConversationDrawingResult,
} from "@/app/lib/market-query/definitions"

export const MARKET_CHART_ASK_CONTEXT_EVENT =
  "market-chart:ask-context" as const
export const MARKET_CONVERSATION_DRAWING_RESULT_EVENT =
  "market-conversation:drawing-result" as const

export interface MarketChartAskContext extends MarketConversationChartContext {
  assetSymbol: string
}

export interface MarketChartVisibleTimeRange {
  visibleFrom: string
  visibleTo: string
}

export type MarketChartAskContextEventDetail =
  | {
      action: "open" | "update"
      context: MarketChartAskContext
      getVisibleTimeRange?: () => MarketChartVisibleTimeRange | null
      getDrawingContext?: () => MarketConversationDrawingSnapshot | null
    }
  | { action: "pending" | "close"; sourceTabId: string }

export function dispatchMarketChartAskContext(
  detail: MarketChartAskContextEventDetail
) {
  window.dispatchEvent(
    new CustomEvent<MarketChartAskContextEventDetail>(
      MARKET_CHART_ASK_CONTEXT_EVENT,
      { detail }
    )
  )
}

export function dispatchMarketConversationDrawingResult(
  result: MarketConversationDrawingResult
) {
  window.dispatchEvent(
    new CustomEvent<MarketConversationDrawingResult>(
      MARKET_CONVERSATION_DRAWING_RESULT_EVENT,
      { detail: result }
    )
  )
}
