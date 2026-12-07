"use server"

import { z } from "zod"

import { fetchAuthenticated, type BackendApiError } from "@/app/api/auth/action"
import { ActionResult } from "@/app/lib/definitions"
import { getDictionary } from "@/app/lib/i18n/dictionaries"
import { getRequestLocale } from "@/app/lib/i18n/server"
import { reportValidationFailure } from "@/app/lib/observability/server"
import { OBSERVABILITY_OPERATIONS } from "@/app/lib/observability/semantic"
import {
  MarketChartAnnotationRequest,
  MarketChartAnnotationResponse,
  MarketChartCandleRequest,
  MarketChartCandleResponse,
  MarketChartDrawingClearRequest,
  MarketChartDrawingContextRequest,
  MarketChartDrawingCreateRequest,
  MarketChartDrawingDeleteRequest,
  MarketChartDrawingMutationResponse,
  MarketChartDrawingRevisionResponse,
  MarketChartDrawingSetResponse,
  MarketChartDrawingUpdateRequest,
  MarketChartEconomicCalendarEventRequest,
  MarketChartEconomicCalendarEventResponse,
  clearMarketChartDrawingsRequestSchema,
  createMarketChartDrawingRequestSchema,
  deleteMarketChartDrawingRequestSchema,
  getMarketChartDrawingSetRequestSchema,
  getMarketChartAnnotationRequestSchema,
  getMarketChartCandleRequestSchema,
  getMarketChartEconomicCalendarEventRequestSchema,
  marketChartAnnotationResponseSchema,
  marketChartCandleResponseSchema,
  marketChartDrawingMutationResponseSchema,
  marketChartDrawingRevisionResponseSchema,
  marketChartDrawingSetResponseSchema,
  marketChartEconomicCalendarEventResponseSchema,
  updateMarketChartDrawingRequestSchema,
} from "@/app/lib/market-charts/definitions"

export type MarketChartDrawingActionResult<T> =
  { success: true; data: T } | { success: false; error: string; code?: string }

type DrawingActionErrorKey =
  "loadError" | "saveError" | "deleteError" | "clearError"

function createMarketChartDrawingPath(
  request: MarketChartDrawingContextRequest
) {
  return `/market-charts/workspaces/${request.workspaceId}/assets/${request.assetId}/timeframes/${encodeURIComponent(request.timeframe)}/drawings`
}

function getBackendErrorCode(error: unknown) {
  return error &&
    typeof error === "object" &&
    "code" in error &&
    typeof (error as BackendApiError).code === "string"
    ? (error as BackendApiError).code
    : undefined
}

async function runMarketChartDrawingRequest<T>(
  path: string,
  options: RequestInit,
  schema: z.ZodType<T>,
  errorKey: DrawingActionErrorKey
): Promise<MarketChartDrawingActionResult<T>> {
  const dictionary = await getDictionary(await getRequestLocale())

  try {
    const response = await fetchAuthenticated<unknown>(path, options)
    const parsedResponse = schema.safeParse(response)

    if (!parsedResponse.success) {
      reportValidationFailure(
        OBSERVABILITY_OPERATIONS.backendRequest,
        { feature: "market_chart", route: "/market-charts/drawings" },
        parsedResponse.error.issues
      )
      return {
        success: false,
        error: dictionary.marketCharts.drawings.responseInvalid,
      }
    }

    return { success: true, data: parsedResponse.data }
  } catch (error: unknown) {
    return {
      success: false,
      error: dictionary.marketCharts.drawings[errorKey],
      ...(getBackendErrorCode(error)
        ? { code: getBackendErrorCode(error) }
        : {}),
    }
  }
}

async function invalidDrawingRequest<T>(): Promise<
  MarketChartDrawingActionResult<T>
> {
  const dictionary = await getDictionary(await getRequestLocale())

  return {
    success: false,
    error: dictionary.marketCharts.validationInvalid,
  }
}

export async function getMarketChartDrawingSet(
  request: MarketChartDrawingContextRequest
): Promise<MarketChartDrawingActionResult<MarketChartDrawingSetResponse>> {
  const parsedRequest = getMarketChartDrawingSetRequestSchema.safeParse(request)

  if (!parsedRequest.success) {
    return invalidDrawingRequest()
  }

  return runMarketChartDrawingRequest(
    createMarketChartDrawingPath(parsedRequest.data),
    { method: "GET" },
    marketChartDrawingSetResponseSchema,
    "loadError"
  )
}

export async function createMarketChartDrawing(
  request: MarketChartDrawingCreateRequest
): Promise<MarketChartDrawingActionResult<MarketChartDrawingMutationResponse>> {
  const parsedRequest = createMarketChartDrawingRequestSchema.safeParse(request)

  if (!parsedRequest.success) {
    return invalidDrawingRequest()
  }

  const { data, requestId, ...context } = parsedRequest.data
  const query = new URLSearchParams({ requestId })

  return runMarketChartDrawingRequest(
    `${createMarketChartDrawingPath(context)}?${query}`,
    { method: "POST", body: JSON.stringify(data) },
    marketChartDrawingMutationResponseSchema,
    "saveError"
  )
}

export async function updateMarketChartDrawing(
  request: MarketChartDrawingUpdateRequest
): Promise<MarketChartDrawingActionResult<MarketChartDrawingMutationResponse>> {
  const parsedRequest = updateMarketChartDrawingRequestSchema.safeParse(request)

  if (!parsedRequest.success) {
    return invalidDrawingRequest()
  }

  const { data, drawingId, expectedVersion, requestId, ...context } =
    parsedRequest.data
  const query = new URLSearchParams({
    expectedVersion: String(expectedVersion),
    requestId,
  })

  return runMarketChartDrawingRequest(
    `${createMarketChartDrawingPath(context)}/${encodeURIComponent(drawingId)}?${query}`,
    { method: "PUT", body: JSON.stringify(data) },
    marketChartDrawingMutationResponseSchema,
    "saveError"
  )
}

export async function deleteMarketChartDrawing(
  request: MarketChartDrawingDeleteRequest
): Promise<MarketChartDrawingActionResult<MarketChartDrawingRevisionResponse>> {
  const parsedRequest = deleteMarketChartDrawingRequestSchema.safeParse(request)

  if (!parsedRequest.success) {
    return invalidDrawingRequest()
  }

  const { drawingId, expectedVersion, requestId, ...context } =
    parsedRequest.data
  const query = new URLSearchParams({
    expectedVersion: String(expectedVersion),
    requestId,
  })

  return runMarketChartDrawingRequest(
    `${createMarketChartDrawingPath(context)}/${encodeURIComponent(drawingId)}?${query}`,
    { method: "DELETE" },
    marketChartDrawingRevisionResponseSchema,
    "deleteError"
  )
}

export async function clearMarketChartDrawings(
  request: MarketChartDrawingClearRequest
): Promise<MarketChartDrawingActionResult<MarketChartDrawingRevisionResponse>> {
  const parsedRequest = clearMarketChartDrawingsRequestSchema.safeParse(request)

  if (!parsedRequest.success) {
    return invalidDrawingRequest()
  }

  const { expectedRevision, requestId, ...context } = parsedRequest.data
  const query = new URLSearchParams({
    expectedRevision: String(expectedRevision),
    requestId,
  })

  return runMarketChartDrawingRequest(
    `${createMarketChartDrawingPath(context)}?${query}`,
    { method: "DELETE" },
    marketChartDrawingRevisionResponseSchema,
    "clearError"
  )
}

function createMarketChartCandleQuery(request: MarketChartCandleRequest) {
  const query = new URLSearchParams()

  query.set("assetId", String(request.assetId))
  query.set("timeframe", request.timeframe)
  query.set("to", request.to)
  query.set("countBack", String(request.countBack))

  return query.toString()
}

function createMarketChartAnnotationQuery(
  request: MarketChartAnnotationRequest
) {
  const query = new URLSearchParams()

  query.set("assetId", String(request.assetId))
  query.set("from", request.from)
  query.set("to", request.to)

  return query.toString()
}

function createMarketChartEconomicCalendarEventQuery(
  request: MarketChartEconomicCalendarEventRequest
) {
  const query = new URLSearchParams()

  query.set("assetId", String(request.assetId))
  query.set("from", request.from)
  query.set("to", request.to)
  request.impact.forEach((impact) => query.append("impact", impact))

  return query.toString()
}

export async function getMarketChartCandles(
  request: MarketChartCandleRequest
): Promise<ActionResult<MarketChartCandleResponse>> {
  const dictionary = await getDictionary(await getRequestLocale())
  const parsedRequest =
    getMarketChartCandleRequestSchema(dictionary).safeParse(request)

  if (!parsedRequest.success) {
    return {
      success: false,
      error:
        parsedRequest.error.issues[0]?.message ||
        dictionary.marketCharts.validationInvalid,
    }
  }

  try {
    const response = await fetchAuthenticated<unknown>(
      `/market-charts/candles?${createMarketChartCandleQuery(parsedRequest.data)}`
    )
    const parsedResponse = marketChartCandleResponseSchema.safeParse(response)

    if (!parsedResponse.success) {
      reportValidationFailure(
        OBSERVABILITY_OPERATIONS.backendRequest,
        { feature: "market_chart", route: "/market-charts/candles" },
        parsedResponse.error.issues
      )
      return {
        success: false,
        error: dictionary.marketCharts.responseInvalid,
      }
    }

    if (
      parsedResponse.data.asset.id !== parsedRequest.data.assetId ||
      parsedResponse.data.timeframe !== parsedRequest.data.timeframe
    ) {
      reportValidationFailure(
        OBSERVABILITY_OPERATIONS.backendRequest,
        { feature: "market_chart", route: "/market-charts/candles" },
        [{ code: "identity_mismatch", path: ["asset", "id"] }]
      )
      return {
        success: false,
        error: dictionary.marketCharts.responseInvalid,
      }
    }

    if (
      parsedResponse.data.candles.length === 0 &&
      (Date.parse(parsedResponse.data.from) !==
        Date.parse(parsedRequest.data.to) ||
        Date.parse(parsedResponse.data.to) !==
          Date.parse(parsedRequest.data.to))
    ) {
      reportValidationFailure(
        OBSERVABILITY_OPERATIONS.backendRequest,
        { feature: "market_chart", route: "/market-charts/candles" },
        [{ code: "anchor_mismatch", path: ["candles"] }]
      )
      return {
        success: false,
        error: dictionary.marketCharts.responseInvalid,
      }
    }

    return {
      success: true,
      data: parsedResponse.data,
    }
  } catch (error: unknown) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : dictionary.marketCharts.loadError,
    }
  }
}

export async function getMarketChartAnnotations(
  request: MarketChartAnnotationRequest
): Promise<ActionResult<MarketChartAnnotationResponse[]>> {
  const dictionary = await getDictionary(await getRequestLocale())
  const parsedRequest =
    getMarketChartAnnotationRequestSchema(dictionary).safeParse(request)

  if (!parsedRequest.success) {
    return {
      success: false,
      error:
        parsedRequest.error.issues[0]?.message ||
        dictionary.marketCharts.validationInvalid,
    }
  }

  try {
    const response = await fetchAuthenticated<unknown>(
      `/market-charts/annotations?${createMarketChartAnnotationQuery(parsedRequest.data)}`
    )
    const parsedResponse = z
      .array(marketChartAnnotationResponseSchema)
      .safeParse(response)

    if (!parsedResponse.success) {
      reportValidationFailure(
        OBSERVABILITY_OPERATIONS.backendRequest,
        { feature: "market_chart", route: "/market-charts/annotations" },
        parsedResponse.error.issues
      )
      return {
        success: false,
        error: dictionary.marketCharts.responseInvalid,
      }
    }

    return {
      success: true,
      data: parsedResponse.data,
    }
  } catch (error: unknown) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : dictionary.marketCharts.loadError,
    }
  }
}

export async function getMarketChartEconomicCalendarEvents(
  request: MarketChartEconomicCalendarEventRequest
): Promise<ActionResult<MarketChartEconomicCalendarEventResponse[]>> {
  const dictionary = await getDictionary(await getRequestLocale())
  const parsedRequest =
    getMarketChartEconomicCalendarEventRequestSchema(dictionary).safeParse(
      request
    )

  if (!parsedRequest.success) {
    return {
      success: false,
      error:
        parsedRequest.error.issues[0]?.message ||
        dictionary.marketCharts.validationInvalid,
    }
  }

  try {
    const response = await fetchAuthenticated<unknown>(
      `/market-charts/economic-calendar-events?${createMarketChartEconomicCalendarEventQuery(parsedRequest.data)}`
    )
    const parsedResponse = z
      .array(marketChartEconomicCalendarEventResponseSchema)
      .safeParse(response)

    if (!parsedResponse.success) {
      reportValidationFailure(
        OBSERVABILITY_OPERATIONS.backendRequest,
        {
          feature: "market_chart",
          route: "/market-charts/economic-calendar-events",
        },
        parsedResponse.error.issues
      )
      return {
        success: false,
        error: dictionary.marketCharts.calendar.responseInvalid,
      }
    }

    return {
      success: true,
      data: parsedResponse.data,
    }
  } catch (error: unknown) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : dictionary.marketCharts.calendar.loadError,
    }
  }
}
