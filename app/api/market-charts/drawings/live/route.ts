import { NextRequest, NextResponse } from "next/server"

import { getBackendAuthHeaders } from "@/app/api/auth/action"
import { getDictionary } from "@/app/lib/i18n/dictionaries"
import { getRequestLocale } from "@/app/lib/i18n/server"
import { injectTraceContextForBackend } from "@/app/lib/observability/server"
import { getMarketChartDrawingSetRequestSchema } from "@/app/lib/market-charts/definitions"

export async function GET(request: NextRequest) {
  const dictionary = await getDictionary(await getRequestLocale())
  const messages = dictionary.marketCharts.drawings
  const parsedRequest = getMarketChartDrawingSetRequestSchema.safeParse({
    workspaceId: Number(request.nextUrl.searchParams.get("workspaceId")),
    assetId: Number(request.nextUrl.searchParams.get("assetId")),
    timeframe: request.nextUrl.searchParams.get("timeframe") ?? "",
  })

  if (!parsedRequest.success) {
    return NextResponse.json(
      { message: dictionary.marketCharts.validationInvalid },
      { status: 400 }
    )
  }

  const apiBaseUrl = process.env.API_BASE_URL

  if (!apiBaseUrl) {
    return NextResponse.json({ message: messages.loadError }, { status: 500 })
  }

  try {
    const authHeaders = await getBackendAuthHeaders()
    const { workspaceId, assetId, timeframe } = parsedRequest.data
    const url = new URL(
      `/market-charts/workspaces/${workspaceId}/assets/${assetId}/timeframes/${encodeURIComponent(timeframe)}/drawings/events`,
      apiBaseUrl
    )
    injectTraceContextForBackend(authHeaders, url.toString(), apiBaseUrl)

    const response = await fetch(url.toString(), {
      cache: "no-store",
      headers: {
        Accept: "text/event-stream, application/json",
        ...authHeaders,
      },
      signal: request.signal,
      opentelemetry: {
        ignore: true,
        propagateContext: false,
      },
    })

    if (!response.ok) {
      return NextResponse.json(
        { message: messages.loadError },
        { status: response.status }
      )
    }

    if (!response.body) {
      return NextResponse.json({ message: messages.loadError }, { status: 502 })
    }

    return new Response(response.body, {
      headers: {
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "Content-Type": "text/event-stream",
      },
      status: 200,
    })
  } catch {
    if (request.signal.aborted) {
      return new NextResponse(null, { status: 204 })
    }

    return NextResponse.json({ message: messages.loadError }, { status: 500 })
  }
}
