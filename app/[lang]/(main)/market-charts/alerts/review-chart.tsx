"use client"
import { useMemo, useState } from "react"
import { useLocalization } from "@/app/lib/i18n/provider"
import {
  getMarketChartTimeframeLabels,
  type MarketChartTimeframe,
} from "@/app/lib/market-charts/definitions"
import {
  ChartSurfaceWithSignalSend,
  type ChartAlertSlot,
} from "../market-chart-workbench"

function candleData(
  symbol: string,
  price: number,
  timeframe: MarketChartTimeframe
) {
  const minutes = {
    "1m": 1,
    "5m": 5,
    "15m": 15,
    "30m": 30,
    "1h": 60,
    "4h": 240,
    "1d": 1440,
    "1w": 10080,
    "1mo": 43200,
  }[timeframe]
  const end = Date.UTC(2026, 11, 21, 16)
  const point = (i: number) =>
    price *
    (1 - i * 0.00039 + Math.sin(i * 0.45) * 0.009 + Math.sin(i * 2.4) * 0.004)
  const candles = Array.from({ length: 180 }, (_, i) => {
    const open = point(180 - i),
      close = point(179 - i)
    return {
      time: new Date(end - (179 - i) * 60000 * minutes).toISOString(),
      open,
      close,
      high: Math.max(open, close) + price * 0.002,
      low: Math.min(open, close) - price * 0.002,
      volume: 14000 + i,
      partial: false,
    }
  })
  return {
    symbol,
    timeframe,
    provider: symbol.includes("/") ? "Binance Spot" : "NYSE",
    candles,
    annotations: [],
    economicCalendarEvents: [],
    from: candles[0].time,
    to: candles[179].time,
  }
}

const noop = () => {}
export function ReviewChart({
  alerts,
  symbol,
  price,
  assets,
  onAsset,
}: {
  alerts: ChartAlertSlot
  symbol: string
  price: number
  assets: string[]
  onAsset: (value: string) => void
}) {
  const { dictionary } = useLocalization()
  const [timeframe, setTimeframe] = useState<MarketChartTimeframe>("1h")
  const choices = assets.map((assetSymbol, i) => ({
    id: i + 1,
    assetId: i + 1,
    assetSymbol,
    assetName: assetSymbol === "BTC/USDT" ? "Bitcoin" : assetSymbol,
    assetType: assetSymbol.includes("/")
      ? ("CRYPTO" as const)
      : ("EQUITY" as const),
    createdDate: "2026-01-01T00:00:00Z",
  }))
  const selected = choices.find((a) => a.assetSymbol === symbol) ?? choices[0]
  const data = useMemo(
    () => ({
      ...candleData(symbol, price, timeframe),
      asset: {
        id: selected.assetId,
        name: selected.assetName,
        symbol,
        type: selected.assetType,
        pricePrecision: 2,
      },
    }),
    [
      symbol,
      price,
      timeframe,
      selected.assetId,
      selected.assetName,
      selected.assetType,
    ]
  )
  const [calendar, setCalendar] = useState(false)
  const [annotations, setAnnotations] = useState(false)
  return (
    <ChartSurfaceWithSignalSend
      alerts={alerts}
      annotationLayerEnabled={annotations}
      annotationLoadError={null}
      annotationLoading={false}
      annotationGroups={[]}
      calendarEventGroups={[]}
      calendarEvents={[]}
      nextCalendarEvents={[]}
      calendarMarkerEvents={[]}
      calendarLayerEnabled={calendar}
      selectedCalendarImpacts={[]}
      calendarHistoryLoadError={null}
      calendarHistoryLoading={false}
      hasCurrentRange
      futureCalendarLoadError={null}
      calendarLoadedAt={null}
      calendarLoading={false}
      currentCalendarTimestamp={Date.UTC(2026, 11, 21, 16)}
      warmAnnotationGroups={[]}
      data={data}
      dataVersion={selected.assetId}
      error={null}
      errors={{}}
      freshness={null}
      liveCandle={null}
      liveQuote={null}
      liveQuoteIsLive={false}
      isBusy={false}
      liveStatusLabel={null}
      liveStatusTone="pending"
      phase="success"
      selection={{ assetId: String(selected.assetId), timeframe }}
      selectedAsset={selected}
      quickDetailEntity={null}
      onAnnotationEventOpen={noop}
      selectedAnnotationGroup={null}
      onAnnotationRetry={noop}
      timeframeLabels={getMarketChartTimeframeLabels(dictionary)}
      watchlistAssets={choices}
      watchlistError={null}
      hasWatchlistAssets
      onAnnotationClose={noop}
      onAnnotationLayerChange={setAnnotations}
      onAnnotationSelect={noop}
      onQuickDetailClose={noop}
      onCalendarLayerChange={setCalendar}
      onCalendarImpactChange={noop}
      onCalendarHistoryRetry={noop}
      onCalendarRetry={noop}
      onAssetChange={(id) => {
        const asset = choices.find((a) => String(a.assetId) === id)
        if (asset) onAsset(asset.assetSymbol)
      }}
      onLoadedDataChange={noop}
      onLoadOlderCandles={async (request) => ({
        success: true,
        data: {
          annotations: [],
          candles: [],
          economicCalendarEvents: [],
          from: request.to,
        },
      })}
      onRetry={noop}
      onTimeframeChange={setTimeframe}
    />
  )
}
