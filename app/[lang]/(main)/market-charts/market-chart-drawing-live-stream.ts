import {
  marketChartDrawingChangedEventResponseSchema,
  marketChartDrawingCreatedEventResponseSchema,
  type MarketChartDrawingChangedEventResponse,
  type MarketChartDrawingCreatedEventResponse,
  type MarketChartTimeframe,
} from "@/app/lib/market-charts/definitions"

type MarketChartDrawingLiveStreamHandlers = {
  onDrawingChanged: (event: MarketChartDrawingChangedEventResponse) => void
  onDrawingCreated: (event: MarketChartDrawingCreatedEventResponse) => void
  onInvalidEvent: () => void
  onOpen: () => void
}

type OpenMarketChartDrawingLiveStreamParams = {
  assetId: number
  timeframe: MarketChartTimeframe
  workspaceId: number
} & MarketChartDrawingLiveStreamHandlers

export function openMarketChartDrawingLiveStream({
  assetId,
  onDrawingChanged,
  onDrawingCreated,
  onInvalidEvent,
  onOpen,
  timeframe,
  workspaceId,
}: OpenMarketChartDrawingLiveStreamParams) {
  const url = new URL(
    "/api/market-charts/drawings/live",
    window.location.origin
  )
  url.searchParams.set("workspaceId", String(workspaceId))
  url.searchParams.set("assetId", String(assetId))
  url.searchParams.set("timeframe", timeframe)

  const source = new EventSource(url.toString())

  source.addEventListener("open", () => {
    onOpen()
  })
  source.addEventListener("drawing-created", (event) => {
    try {
      const data = JSON.parse(String((event as MessageEvent).data))
      const parsed =
        marketChartDrawingCreatedEventResponseSchema.safeParse(data)

      if (!parsed.success) {
        onInvalidEvent()
        return
      }

      onDrawingCreated(parsed.data)
    } catch {
      onInvalidEvent()
    }
  })
  source.addEventListener("drawing-changed", (event) => {
    try {
      const data = JSON.parse(String((event as MessageEvent).data))
      const parsed =
        marketChartDrawingChangedEventResponseSchema.safeParse(data)

      if (!parsed.success) {
        onInvalidEvent()
        return
      }

      onDrawingChanged(parsed.data)
    } catch {
      onInvalidEvent()
    }
  })

  return {
    close() {
      source.close()
    },
  }
}
