import type { MarketChartAskContext } from "@/app/lib/market-query/chart-context-events"

export interface MarketConversationSubmissionIdentity {
  message: string
  idempotencyKey: string
  chartContext?: MarketChartAskContext
}

export function getMarketConversationSubmissionIdentity(
  existing: MarketConversationSubmissionIdentity | null,
  message: string,
  createIdempotencyKey: () => string = () => crypto.randomUUID(),
  chartContext?: MarketChartAskContext
): MarketConversationSubmissionIdentity {
  if (existing?.message === message) {
    return existing
  }

  return {
    message,
    idempotencyKey: createIdempotencyKey(),
    ...(chartContext ? { chartContext } : {}),
  }
}
