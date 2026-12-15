import { NextRequest, NextResponse } from "next/server"

import { getSignalEngineAssessment } from "@/app/api/signal-engine/action"
import { getDictionary } from "@/app/lib/i18n/dictionaries"
import { getRequestLocale } from "@/app/lib/i18n/server"
import { signalEngineRequestSchema } from "@/app/lib/signal-engine/definitions"

export async function GET(request: NextRequest) {
  const dictionary = await getDictionary(await getRequestLocale())
  const parameters = request.nextUrl.searchParams
  const opening = parameters.get("opening")
  const parsed = signalEngineRequestSchema.safeParse({
    assetId: Number(parameters.get("assetId")),
    timeframe: parameters.get("timeframe"),
    opening: opening === "true" ? true : opening === "false" ? false : null,
  })
  if (!parsed.success) {
    return NextResponse.json(
      { message: dictionary.marketCharts.signalEngine.error },
      { status: 400 }
    )
  }

  try {
    const result = await getSignalEngineAssessment(parsed.data, request.signal)
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error: unknown) {
    if (request.signal.aborted) return new NextResponse(null, { status: 204 })
    const status =
      error instanceof Error &&
      "status" in error &&
      typeof error.status === "number" &&
      [400, 401, 403, 404, 409, 500, 503].includes(error.status)
        ? error.status
        : 500
    return NextResponse.json(
      { message: dictionary.marketCharts.signalEngine.error },
      { status, headers: { "Cache-Control": "no-store" } }
    )
  }
}
