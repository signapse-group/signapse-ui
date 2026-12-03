import {
  marketChartDrawingCreatedEventResponseSchema,
  type MarketChartDrawingCreatedEventResponse,
  type MarketChartTimeframe,
} from "@/app/lib/market-charts/definitions"

type MarketChartDrawingLiveStreamHandlers = {
  onDrawingCreated: (event: MarketChartDrawingCreatedEventResponse) => void
  onInvalidEvent: () => void
  onOpen: (reconnected: boolean) => void
}

type OpenMarketChartDrawingLiveStreamParams = {
  assetId: number
  timeframe: MarketChartTimeframe
  workspaceId: number
} & MarketChartDrawingLiveStreamHandlers

export function openMarketChartDrawingLiveStream({
  assetId,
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
  let hasOpened = false

  source.addEventListener("open", () => {
    onOpen(hasOpened)
    hasOpened = true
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

  return {
    close() {
      source.close()
    },
  }
}
