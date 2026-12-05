import { beforeEach, describe, expect, it, vi } from "vitest"

const { testDictionary } = vi.hoisted(() => ({
  testDictionary: {
    marketConversations: {
      messageRequired: "Message is required",
      titleRequired: "Conversation title is required",
      validationInvalid: "Conversation request is invalid",
      responseInvalid: "Conversation response is invalid",
      idempotencyKeyInvalid: "Conversation submission identity is invalid",
      createError: "Conversation creation failed",
      submitError: "Message submission failed",
      stopError: "Could not stop the conversation turn.",
    },
  },
}))

vi.mock("@/app/api/auth/action", () => ({
  fetchAuthenticated: vi.fn(),
}))

vi.mock("@/app/lib/i18n/dictionaries", () => ({
  getDictionary: vi.fn(async () => testDictionary),
}))

vi.mock("@/app/lib/i18n/server", () => ({
  getRequestLocale: vi.fn(async () => "vi"),
}))

import { fetchAuthenticated } from "@/app/api/auth/action"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import {
  createMarketConversation,
  getCurrentMarketConversationTurn,
  getMarketConversationMessages,
  stopMarketConversationTurn,
  submitMarketConversationMessage,
} from "@/app/api/market-conversations/action"
import {
  getSubmitMarketConversationMessageSchema,
  marketConversationDrawingResultSchema,
  marketConversationTurnCurrentResponseSchema,
  marketConversationSummaryResponseSchema,
  marketConversationTurnAcceptedResponseSchema,
  submitMarketConversationMessageResponseSchema,
} from "@/app/lib/market-query/definitions"

const response = {
  userMessage: {
    id: 1,
    role: "USER" as const,
    status: "COMPLETED" as const,
    content: "What moved gold today?",
    failureReason: null,
    createdDate: "2026-09-24T00:00:00Z",
  },
  assistantMessage: {
    id: 2,
    role: "ASSISTANT" as const,
    status: "COMPLETED" as const,
    content: "Gold moved higher.",
    failureReason: null,
    createdDate: "2026-09-24T00:00:01Z",
  },
}

const acceptedResponse = {
  submissionId: 108,
  userMessage: response.userMessage,
  expiresAt: "2026-09-24T00:03:00Z",
  eventsUrl: "/market-conversations/42/turns/108/events",
}

const stoppedTurnResponse = {
  submissionId: 108,
  status: "FAILED" as const,
  expiresAt: "2026-09-24T00:03:00Z",
  userMessage: response.userMessage,
  assistantMessage: {
    id: 3,
    role: "ASSISTANT" as const,
    status: "FAILED" as const,
    content: null,
    failureReason: "message.market-conversation-turn-stopped",
  },
  progress: [],
  eventsUrl: "/market-conversations/42/turns/108/events?afterSequence=0",
}

describe("market conversation async submit action", () => {
  beforeEach(() => {
    vi.mocked(fetchAuthenticated).mockReset()
  })

  it("sends the idempotency key as a header while preserving the request body", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValue(acceptedResponse)

    await expect(
      submitMarketConversationMessage(
        42,
        { message: "What moved gold today?" },
        "retry-key"
      )
    ).resolves.toEqual({ success: true, data: acceptedResponse })

    expect(fetchAuthenticated).toHaveBeenCalledWith(
      "/market-conversations/42/messages/async",
      {
        method: "POST",
        body: JSON.stringify({ message: "What moved gold today?" }),
        headers: { "Idempotency-Key": "retry-key" },
      }
    )
  })

  it("preserves the optional API analysis instant", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValue(acceptedResponse)

    await submitMarketConversationMessage(
      42,
      {
        message: "What moved gold today?",
        asOfTime: "2026-11-27T12:00:00+02:00",
      },
      "retry-key"
    )

    expect(fetchAuthenticated).toHaveBeenCalledWith(
      "/market-conversations/42/messages/async",
      expect.objectContaining({
        body: JSON.stringify({
          message: "What moved gold today?",
          asOfTime: "2026-11-27T12:00:00+02:00",
        }),
      })
    )
  })

  it("preserves the chart context captured with a message", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValue(acceptedResponse)
    const chartContext = {
      workspaceId: 7,
      assetId: 11,
      timeframe: "1h",
      sourceTabId: "chart-tab-a",
      visibleFrom: "2026-11-30T08:00:00Z",
      visibleTo: "2026-11-30T14:00:00Z",
      visibleDrawingReferences: [
        { drawingId: "00000000-0000-4000-8000-000000000021", version: 1 },
        { drawingId: "00000000-0000-4000-8000-000000000022", version: 3 },
        { drawingId: "00000000-0000-4000-8000-000000000023", version: 2 },
      ],
      selectedDrawingReference: {
        drawingId: "00000000-0000-4000-8000-000000000022",
        version: 3,
      },
      mostRecentHandDrawnReference: {
        drawingId: "00000000-0000-4000-8000-000000000023",
        version: 2,
      },
      drawingSetRevision: 9,
    }

    await submitMarketConversationMessage(
      42,
      { message: "Draw support", chartContext },
      "chart-key"
    )

    expect(fetchAuthenticated).toHaveBeenCalledWith(
      "/market-conversations/42/messages/async",
      expect.objectContaining({
        headers: { "Idempotency-Key": "chart-key" },
        method: "POST",
      })
    )
    expect(
      JSON.parse(String(vi.mocked(fetchAuthenticated).mock.calls[0]?.[1]?.body))
    ).toEqual({ message: "Draw support", chartContext })
  })

  it("requires the visible chart interval to be supplied as a pair", () => {
    const schema = getSubmitMarketConversationMessageSchema(
      testDictionary as unknown as Dictionary
    )
    const chartContext = {
      workspaceId: 7,
      assetId: 11,
      timeframe: "1h",
    }

    expect(
      schema.safeParse({
        message: "Draw support",
        chartContext: {
          ...chartContext,
          visibleFrom: "2026-11-30T08:00:00Z",
        },
      })
    ).toMatchObject({ success: false })
    expect(
      schema.safeParse({
        message: "Draw support",
        chartContext: {
          ...chartContext,
          visibleFrom: "2026-11-30T08:00:00Z",
          visibleTo: "2026-11-30T14:00:00Z",
        },
      })
    ).toMatchObject({ success: true })
  })

  it("preserves unknown and known-empty visible drawing sets distinctly", () => {
    const schema = getSubmitMarketConversationMessageSchema(
      testDictionary as unknown as Dictionary
    )
    const chartContext = {
      workspaceId: 7,
      assetId: 11,
      timeframe: "1h",
    }

    expect(
      schema.safeParse({ message: "Draw support", chartContext })
    ).toMatchObject({ success: true })
    expect(
      schema.safeParse({
        message: "Draw support",
        chartContext: { ...chartContext, visibleDrawingReferences: [] },
      })
    ).toMatchObject({ success: true })
    expect(
      schema.safeParse({
        message: "Draw support",
        chartContext: {
          ...chartContext,
          visibleDrawingReferences: Array.from({ length: 201 }, () => ({
            drawingId: "00000000-0000-4000-8000-000000000021",
            version: 1,
          })),
        },
      })
    ).toMatchObject({ success: false })
  })

  it("accepts committed drawings as optional final-turn metadata", () => {
    const drawingResult = {
      targetChart: {
        workspaceId: 7,
        assetId: 11,
        assetSymbol: "BTC",
        timeframe: "4h",
      },
      analysisTimeframe: "4h",
      analysisFrom: "2026-11-20T00:00:00Z",
      analysisTo: "2026-11-30T00:00:00Z",
      savedDrawings: [],
      notDrawn: [{ part: "resistance", reason: "Insufficient evidence" }],
    }

    expect(
      marketConversationDrawingResultSchema.safeParse(drawingResult)
    ).toEqual({ success: true, data: drawingResult })
    expect(
      submitMarketConversationMessageResponseSchema.safeParse({
        ...response,
        drawingResult,
      })
    ).toMatchObject({ success: true })
  })

  it("accepts omitted conversation summary fields not required by OpenAPI", () => {
    expect(
      marketConversationSummaryResponseSchema.safeParse({ id: 42 })
    ).toEqual({ success: true, data: { id: 42 } })
  })

  it("creates a conversation when optional summary fields are omitted", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValue({ id: 42 })

    await expect(
      createMarketConversation({ title: "What moved gold today?" })
    ).resolves.toEqual({ success: true, data: { id: 42 } })
  })

  it("surfaces a create response without an ID because the first message cannot be submitted", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValue({
      title: "What moved gold today?",
      workspaceId: 7,
    })

    await expect(
      createMarketConversation({ title: "What moved gold today?" })
    ).resolves.toEqual({
      success: false,
      error: "Conversation response is invalid",
    })
  })

  it("accepts omitted message timestamps not required by OpenAPI", async () => {
    const responseWithoutTimestamps = {
      userMessage: {
        id: 1,
        role: "USER" as const,
        status: "COMPLETED" as const,
        content: "What moved gold today?",
        failureReason: null,
      },
      assistantMessage: {
        id: 2,
        role: "ASSISTANT" as const,
        status: "COMPLETED" as const,
        content: "Gold moved higher.",
        failureReason: null,
      },
    }
    expect(
      submitMarketConversationMessageResponseSchema.safeParse(
        responseWithoutTimestamps
      )
    ).toEqual({ success: true, data: responseWithoutTimestamps })
  })

  it.each([null, ""])(
    "rejects a COMPLETED assistant response with %s content",
    (content) => {
      expect(
        submitMarketConversationMessageResponseSchema.safeParse({
          ...response,
          assistantMessage: {
            ...response.assistantMessage,
            content,
          },
        })
      ).toMatchObject({ success: false })
    }
  )

  it("rejects a FAILED assistant response that also contains content", async () => {
    expect(
      submitMarketConversationMessageResponseSchema.safeParse({
        ...response,
        assistantMessage: {
          ...response.assistantMessage,
          status: "FAILED",
          content: "This must not appear as a completed answer.",
          failureReason: "Fixture assistant failure",
        },
      })
    ).toMatchObject({ success: false })
  })

  it("rejects a FAILED assistant response without a failure reason", async () => {
    expect(
      submitMarketConversationMessageResponseSchema.safeParse({
        ...response,
        assistantMessage: {
          ...response.assistantMessage,
          status: "FAILED",
          content: null,
          failureReason: null,
        },
      })
    ).toMatchObject({ success: false })
  })

  it("requires the persisted user message and stream receipt", async () => {
    expect(
      marketConversationTurnAcceptedResponseSchema.safeParse({
        ...acceptedResponse,
        eventsUrl: undefined,
      })
    ).toMatchObject({ success: false })
  })

  it("returns a backend quota error without creating a response", async () => {
    vi.mocked(fetchAuthenticated).mockRejectedValue(
      new Error("Monthly AI conversation quota exceeded.")
    )

    await expect(
      submitMarketConversationMessage(42, { message: "Try again" }, "quota-key")
    ).resolves.toEqual({
      success: false,
      error: "Monthly AI conversation quota exceeded.",
    })
  })

  it("rejects an invalid idempotency key before making the backend request", async () => {
    await expect(
      submitMarketConversationMessage(42, { message: "Try again" }, " ")
    ).resolves.toEqual({
      success: false,
      error: "Conversation submission identity is invalid",
    })

    expect(fetchAuthenticated).not.toHaveBeenCalled()
  })

  it("rejects an idempotency key longer than the backend contract allows", async () => {
    await expect(
      submitMarketConversationMessage(
        42,
        { message: "Try again" },
        "k".repeat(256)
      )
    ).resolves.toEqual({
      success: false,
      error: "Conversation submission identity is invalid",
    })

    expect(fetchAuthenticated).not.toHaveBeenCalled()
  })
})

describe("market conversation turn stop and current actions", () => {
  beforeEach(() => {
    vi.mocked(fetchAuthenticated).mockReset()
  })

  it("posts a bodyless stop command using only the conversation ID", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValue(stoppedTurnResponse)

    await expect(stopMarketConversationTurn(42)).resolves.toEqual({
      success: true,
      data: stoppedTurnResponse,
    })

    expect(fetchAuthenticated).toHaveBeenCalledWith(
      "/market-conversations/42/turns/stop",
      { method: "POST" }
    )
  })

  it("reads a current turn snapshot and returns null when none exists", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValueOnce(stoppedTurnResponse)

    await expect(getCurrentMarketConversationTurn(42)).resolves.toEqual(
      stoppedTurnResponse
    )
    expect(fetchAuthenticated).toHaveBeenLastCalledWith(
      "/market-conversations/42/turns/current"
    )

    vi.mocked(fetchAuthenticated).mockRejectedValueOnce(
      Object.assign(new Error("Not found"), { status: 404 })
    )
    await expect(getCurrentMarketConversationTurn(42)).resolves.toBeNull()
  })

  it("validates that terminal turn snapshots include their saved assistant result", () => {
    expect(
      marketConversationTurnCurrentResponseSchema.safeParse({
        ...stoppedTurnResponse,
        assistantMessage: undefined,
      })
    ).toMatchObject({ success: false })
  })

  it("reads stopped-turn history with nullable timestamps and preserves producer order", async () => {
    const page = {
      content: [stoppedTurnResponse.assistantMessage],
      stoppedTurns: [
        {
          submissionId: 108,
          userMessageId: 1,
          assistantMessageId: 3,
          progress: [
            {
              stepId: "first",
              sequenceNumber: 5,
              stepType: "TOOL",
              status: "FAILED",
              publicMessage: "Checking prices",
              createdDate: "2026-11-30T22:50:15Z",
              lastModifiedDate: null,
            },
            {
              stepId: "second",
              sequenceNumber: 4,
              stepType: "TOOL",
              status: "COMPLETED",
              publicMessage: "Checked events",
              createdDate: "2026-11-30T22:50:16Z",
              lastModifiedDate: "2026-11-30T22:50:17Z",
            },
          ],
        },
      ],
      hasMore: true,
      nextBeforeMessageId: 3,
    }
    vi.mocked(fetchAuthenticated).mockResolvedValue(page)

    await expect(getMarketConversationMessages(42, 10)).resolves.toEqual(page)
    expect(fetchAuthenticated).toHaveBeenCalledWith(
      "/market-conversations/42/messages?size=30&beforeMessageId=10"
    )

    vi.mocked(fetchAuthenticated).mockResolvedValue({
      ...page,
      stoppedTurns: undefined,
    })
    await expect(getMarketConversationMessages(42)).rejects.toThrow(
      "Conversation response is invalid"
    )
  })
})
