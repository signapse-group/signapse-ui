import {
  signalEnginePollResponseSchema,
  type SignalEngineRequest,
} from "@/app/lib/signal-engine/definitions"

export async function requestSignalEngineAssessment(
  request: SignalEngineRequest,
  signal: AbortSignal
) {
  const query = new URLSearchParams({
    assetId: String(request.assetId),
    timeframe: request.timeframe,
    opening: String(request.opening),
  })
  const response = await fetch(`/api/signal-engine/assessments?${query}`, {
    cache: "no-store",
    signal,
  })
  if (!response.ok) throw new Error("Signal Engine request failed")
  return signalEnginePollResponseSchema.parse(await response.json())
}
