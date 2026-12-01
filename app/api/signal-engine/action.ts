"use server"

import { fetchAuthenticated } from "@/app/api/auth/action"
import { getDictionary } from "@/app/lib/i18n/dictionaries"
import { getRequestLocale } from "@/app/lib/i18n/server"
import {
  signalEnginePollResponseSchema,
  signalEngineRequestSchema,
  type SignalEnginePollResponse,
  type SignalEngineRequest,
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
