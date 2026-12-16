"use server"

import { fetchAuthenticated, type BackendApiError } from "@/app/api/auth/action"
import { ActionResult, Page } from "@/app/lib/definitions"
import { getDictionary } from "@/app/lib/i18n/dictionaries"
import { getRequestLocale } from "@/app/lib/i18n/server"
import {
  CreateMarketConversationRequest,
  IdentifiedMarketConversationSummaryResponse,
  MarketConversationDetailResponse,
  MarketConversationMessagePageResponse,
  MarketConversationQuery,
  MarketConversationSummaryResponse,
  MarketConversationTurnAcceptedResponse,
  MarketConversationTurnCurrentResponse,
  SubmitMarketConversationMessageRequest,
  getCreateMarketConversationSchema,
  getSubmitMarketConversationIdempotencyKeySchema,
  getSubmitMarketConversationMessageSchema,
  marketConversationDetailResponseSchema,
  marketConversationMessagePageResponseSchema,
  marketConversationSummaryResponseSchema,
  marketConversationTurnCurrentResponseSchema,
  pageMarketConversationSummaryResponseSchema,
  marketConversationTurnAcceptedResponseSchema,
} from "@/app/lib/market-query/definitions"
import { buildKeywordParams } from "@/app/lib/utils"

async function getMarketConversationDictionary() {
  return getDictionary(await getRequestLocale())
}

function getActionError(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

function parseOrThrow<T>(
  schema: {
    safeParse: (
      value: unknown
    ) => { success: true; data: T } | { success: false }
  },
  value: unknown,
  errorMessage: string
): T {
  const parsed = schema.safeParse(value)

  if (!parsed.success) {
    throw new Error(errorMessage)
  }

  return parsed.data
}

export async function getMarketConversations(
  searchParams: MarketConversationQuery
): Promise<Page<MarketConversationSummaryResponse>> {
  const query = buildKeywordParams(searchParams)
  if (searchParams.assetId !== undefined)
    query.set("assetId", String(searchParams.assetId))
  const dictionary = await getMarketConversationDictionary()
  const response = await fetchAuthenticated<unknown>(
    `/market-conversations?${query}`
  )

  return parseOrThrow(
    pageMarketConversationSummaryResponseSchema,
    response,
    dictionary.marketConversations.responseInvalid
  )
}

export async function createMarketConversation(
  request: CreateMarketConversationRequest
): Promise<ActionResult<IdentifiedMarketConversationSummaryResponse>> {
  const dictionary = await getMarketConversationDictionary()
  const parsedRequest =
    getCreateMarketConversationSchema(dictionary).safeParse(request)

  if (!parsedRequest.success) {
    return {
      success: false,
      error:
        parsedRequest.error.issues[0]?.message ||
        dictionary.marketConversations.validationInvalid,
    }
  }

  try {
    const response = await fetchAuthenticated<unknown>(
      "/market-conversations",
      {
        method: "POST",
        body: JSON.stringify({ title: parsedRequest.data.title }),
      }
    )
    const conversation = parseOrThrow(
      marketConversationSummaryResponseSchema,
      response,
      dictionary.marketConversations.responseInvalid
    )

    if (typeof conversation.id !== "number") {
      throw new Error(dictionary.marketConversations.responseInvalid)
    }

    return { success: true, data: { ...conversation, id: conversation.id } }
  } catch (error: unknown) {
    return {
      success: false,
      error: getActionError(error, dictionary.marketConversations.createError),
    }
  }
}

export async function getMarketConversationById(
  id: number
): Promise<MarketConversationDetailResponse> {
  const dictionary = await getMarketConversationDictionary()
  const response = await fetchAuthenticated<unknown>(
    `/market-conversations/${id}`
  )

  return parseOrThrow(
    marketConversationDetailResponseSchema,
    response,
    dictionary.marketConversations.responseInvalid
  )
}

export async function getMarketConversationMessages(
  conversationId: number,
  beforeMessageId?: number
): Promise<MarketConversationMessagePageResponse> {
  const dictionary = await getMarketConversationDictionary()
  const searchParams = new URLSearchParams({ size: "30" })

  if (typeof beforeMessageId === "number") {
    searchParams.set("beforeMessageId", String(beforeMessageId))
  }

  const response = await fetchAuthenticated<unknown>(
    `/market-conversations/${conversationId}/messages?${searchParams.toString()}`
  )

  return parseOrThrow(
    marketConversationMessagePageResponseSchema,
    response,
    dictionary.marketConversations.responseInvalid
  )
}

export async function getCurrentMarketConversationTurn(
  conversationId: number
): Promise<MarketConversationTurnCurrentResponse | null> {
  const dictionary = await getMarketConversationDictionary()
  let response: unknown

  try {
    response = await fetchAuthenticated<unknown>(
      `/market-conversations/${conversationId}/turns/current`
    )
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      "status" in error &&
      (error as BackendApiError).status === 404
    ) {
      return null
    }

    throw error
  }

  return parseOrThrow(
    marketConversationTurnCurrentResponseSchema,
    response,
    dictionary.marketConversations.responseInvalid
  )
}

export async function stopMarketConversationTurn(
  conversationId: number
): Promise<ActionResult<MarketConversationTurnCurrentResponse>> {
  const dictionary = await getMarketConversationDictionary()

  try {
    const response = await fetchAuthenticated<unknown>(
      `/market-conversations/${conversationId}/turns/stop`,
      { method: "POST" }
    )

    return {
      success: true,
      data: parseOrThrow(
        marketConversationTurnCurrentResponseSchema,
        response,
        dictionary.marketConversations.responseInvalid
      ),
    }
  } catch (error: unknown) {
    return {
      success: false,
      error: getActionError(error, dictionary.marketConversations.stopError),
    }
  }
}

export async function submitMarketConversationMessage(
  conversationId: number,
  request: SubmitMarketConversationMessageRequest,
  idempotencyKey: string
): Promise<ActionResult<MarketConversationTurnAcceptedResponse>> {
  const dictionary = await getMarketConversationDictionary()
  const parsedRequest =
    getSubmitMarketConversationMessageSchema(dictionary).safeParse(request)
  const parsedIdempotencyKey =
    getSubmitMarketConversationIdempotencyKeySchema(dictionary).safeParse(
      idempotencyKey
    )

  if (!parsedRequest.success || !parsedIdempotencyKey.success) {
    return {
      success: false,
      error:
        parsedRequest.error?.issues[0]?.message ||
        parsedIdempotencyKey.error?.issues[0]?.message ||
        dictionary.marketConversations.validationInvalid,
    }
  }

  const payload: SubmitMarketConversationMessageRequest = parsedRequest.data

  try {
    const response = await fetchAuthenticated<unknown>(
      `/market-conversations/${conversationId}/messages/async`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        headers: {
          "Idempotency-Key": parsedIdempotencyKey.data,
        },
      }
    )
    const acceptedTurn = parseOrThrow(
      marketConversationTurnAcceptedResponseSchema,
      response,
      dictionary.marketConversations.responseInvalid
    )

    return { success: true, data: acceptedTurn }
  } catch (error: unknown) {
    return {
      success: false,
      error: getActionError(error, dictionary.marketConversations.submitError),
    }
  }
}
