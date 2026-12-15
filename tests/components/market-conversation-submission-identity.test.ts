import { describe, expect, it } from "vitest"

import {
  getMarketConversationSubmissionIdentity,
  type MarketConversationSubmissionIdentity,
} from "@/components/market-conversation-assistant/submission-identity"

describe("market conversation submission identity", () => {
  const chartContext = {
    workspaceId: 7,
    assetId: 11,
    assetSymbol: "BTC",
    timeframe: "1h",
    visibleFrom: "2026-11-30T08:00:00Z",
    visibleTo: "2026-11-30T14:00:00Z",
  }

  it("reuses the identity when retrying the same message", () => {
    const existing: MarketConversationSubmissionIdentity = {
      message: "  What moved gold today?  ",
      idempotencyKey: "retry-key",
    }

    expect(
      getMarketConversationSubmissionIdentity(
        existing,
        existing.message,
        () => "new-key"
      )
    ).toBe(existing)
  })

  it("creates a new identity for a new message", () => {
    expect(
      getMarketConversationSubmissionIdentity(
        {
          message: "First question",
          idempotencyKey: "first-key",
        },
        "Second question",
        () => "second-key"
      )
    ).toEqual({
      message: "Second question",
      idempotencyKey: "second-key",
    })
  })

  it("keeps the first chart snapshot attached to a same-message retry", () => {
    const first = getMarketConversationSubmissionIdentity(
      null,
      "Draw support",
      () => "chart-key",
      chartContext
    )
    const nextChartContext = {
      ...chartContext,
      timeframe: "4h",
      visibleFrom: "2026-11-20T00:00:00Z",
      visibleTo: "2026-11-30T00:00:00Z",
    }

    expect(
      getMarketConversationSubmissionIdentity(
        first,
        "Draw support",
        () => "new-key",
        nextChartContext
      )
    ).toBe(first)
    expect(first).toEqual({
      message: "Draw support",
      idempotencyKey: "chart-key",
      chartContext,
    })
  })
})
