"use server"

import {
  fetchAuthenticated,
  fetchAuthenticatedWithStatus,
  type BackendApiError,
} from "@/app/api/auth/action"
import { getDictionary } from "@/app/lib/i18n/dictionaries"
import { getRequestLocale } from "@/app/lib/i18n/server"
import { isAppLocale, type AppLocale } from "@/app/lib/i18n/config"
import {
  signalEnginePollResponseSchema,
  signalEngineRequestSchema,
  signalEngineTargetSchema,
  signalEngineSendRequestSchema,
  signalEngineSendResponseSchema,
  isReadableSignalPrice,
  type SignalEnginePollResponse,
  type SignalEngineRequest,
  type SignalEngineSendRequest,
  type SignalEngineSendResponse,
  type SignalEngineTarget,
} from "@/app/lib/signal-engine/definitions"

export async function getSignalEngineAssessment(
  request: SignalEngineRequest,
  signal?: AbortSignal
): Promise<SignalEnginePollResponse> {
  const dictionary = await getDictionary(await getRequestLocale())
  const parsedRequest = signalEngineRequestSchema.safeParse(request)
  if (!parsedRequest.success)
    throw new Error(dictionary.marketCharts.signalEngine.error)

  const { assetId, timeframe, opening } = parsedRequest.data
  const query = new URLSearchParams({
    assetId: String(assetId),
    timeframe,
    opening: String(opening),
  })
  const path = `/signal-engine/assessments?${query}`
  const response = signal
    ? await fetchAuthenticated<unknown>(path, { signal })
    : await fetchAuthenticated<unknown>(path)
  const parsed = signalEnginePollResponseSchema.safeParse(response)
  if (!parsed.success)
    throw new Error(dictionary.marketCharts.signalEngine.error)

  const assessment = parsed.data.assessment
  if (
    (parsed.data.status === "READY" && !assessment) ||
    (assessment &&
      (assessment.assetId !== assetId ||
        assessment.timeframe !== timeframe ||
        assessment.pair.snapshotIdentity.assetId !== assetId ||
        assessment.pair.snapshotIdentity.timeframe !== timeframe))
  ) {
    throw new Error(dictionary.marketCharts.signalEngine.error)
  }
  return parsed.data
}

export async function getSignalEngineTarget(
  workspaceId: number
): Promise<SignalEngineTarget> {
  if (!Number.isSafeInteger(workspaceId) || workspaceId <= 0)
    throw new Error("Invalid workspace")
  const query = new URLSearchParams({ workspaceId: String(workspaceId) })
  return signalEngineTargetSchema.parse(
    await fetchAuthenticated<unknown>(`/signal-engine/telegram-target?${query}`)
  )
}

export async function sendSignalEngineScenario(
  request: SignalEngineSendRequest,
  locale: AppLocale
): Promise<SignalEngineSendResponse | { outcome: "ERROR" | "UNKNOWN" }> {
  const parsed = signalEngineSendRequestSchema.safeParse(request)
  if (!parsed.success || !isAppLocale(locale)) return { outcome: "ERROR" }
  const edit = parsed.data.edit
  if (
    edit &&
    [
      edit.lowerPrice,
      edit.upperPrice,
      edit.stopLoss,
      edit.takeProfit,
      edit.priceLimit,
    ].some((value) => value != null && !isReadableSignalPrice(value, locale))
  )
    return { outcome: "ERROR" }
  try {
    const response = await fetchAuthenticatedWithStatus<unknown>(
      "/signal-engine/telegram-sends",
      {
        method: "POST",
        body: JSON.stringify(parsed.data),
        headers: { "Accept-Language": locale },
      },
      [409, 502, 504]
    )
    const result = signalEngineSendResponseSchema.safeParse(response.data)
    if (!result.success)
      return { outcome: response.status === 409 ? "ERROR" : "UNKNOWN" }
    const expected =
      response.status === 200
        ? ["SENT"]
        : response.status === 409
          ? ["DESTINATION_CHANGED", "DESTINATION_UNAVAILABLE"]
          : response.status === 502
            ? ["FAILED"]
            : response.status === 504
              ? ["UNKNOWN"]
              : []
    return expected.includes(result.data.outcome)
      ? result.data
      : { outcome: "UNKNOWN" }
  } catch (error) {
    const status = (error as BackendApiError)?.status
    return { outcome: status && status < 500 ? "ERROR" : "UNKNOWN" }
  }
}
