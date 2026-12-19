"use client"
import dynamic from "next/dynamic"
import { useRef, useState } from "react"
import { useLocalization } from "@/app/lib/i18n/provider"
import { fixtureMarkets, type FixtureAsset } from "@/app/lib/watch-alerts"
import type {
  MarketChartCandleItemResponse,
  MarketChartDrawingSetResponse,
} from "@/app/lib/market-charts/definitions"
import type { MarketChartCanvasHandle } from "../(main)/market-charts/market-chart-canvas"
import {
  WatchAlerts,
  type WatchHandle,
} from "../(main)/market-charts/watch-alerts"
import { Button } from "@/components/ui/button"

const Chart = dynamic(
  () =>
    import("../(main)/market-charts/market-chart-canvas").then(
      (m) => m.MarketChartCanvas
    ),
  { ssr: false }
)
// Synthetic H1 context for the isolated chart only. The task reads the BE journal.
function close(i: number) {
  return (
    99 +
    1.6 * Math.sin(i / 7) +
    0.9 * Math.sin(i * 0.8) +
    0.25 * Math.cos(4 * i)
  )
}
const candles = Array.from({ length: 168 }, (_, i) => ({
  time: new Date(
    Date.parse("2026-12-18T13:00:00Z") - (167 - i) * 3_600_000
  ).toISOString(),
  open: close(i - 1),
  high: Math.max(close(i - 1), close(i)) + 0.25 + (i % 4) * 0.12,
  low: Math.min(close(i - 1), close(i)) - 0.25 - (i % 3) * 0.1,
  close: close(i),
  volume: 100 + i,
}))
export function FixtureChart({
  saved,
  assetId,
  native,
}: {
  saved: MarketChartDrawingSetResponse
  assetId: FixtureAsset
  native?: MarketChartCandleItemResponse[]
}) {
  const scope = { workspaceId: 1, assetId }
  const { symbol } = fixtureMarkets[assetId]
  const { dictionary } = useLocalization()
  const t = dictionary.marketCharts.watchAlerts
  const canvas = useRef<MarketChartCanvasHandle>(null)
  const alerts = useRef<WatchHandle>(null)
  const [choice, setChoice] = useState<string>()
  const [dirty, setDirty] = useState(false)
  const selected = saved.drawings.find((d) => d.id === choice)
  const target = { ...scope, setRevision: saved.revision }
  return (
    <main className="flex min-h-0 flex-1 flex-col gap-3 p-4">
      <h1 className="text-lg font-semibold">
        {symbol} · H1 · {t.title}
      </h1>
      <p>
        {t.note} {t.pick}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {saved.drawings
          .filter((d) => d.data.tool === "rectangle")
          .map((d) => (
            <Button
              key={d.id}
              variant={choice === d.id ? "default" : "outline"}
              aria-pressed={choice === d.id}
              disabled={dirty}
              onClick={() => setChoice(d.id)}
            >
              {`${t.source} ${d.id.slice(-8)} v${d.version}`}
            </Button>
          ))}
        <WatchAlerts
          ref={alerts}
          scope={scope}
          symbol={symbol}
          reload={async () => window.location.reload()}
          getSelection={() => {
            return !dirty && selected
              ? {
                  drawingId: selected.id,
                  version: selected.version,
                  setRevision: saved.revision,
                }
              : null
          }}
        />
        <Button
          variant="outline"
          disabled={!selected || dirty}
          onClick={() => {
            if (selected)
              alerts.current?.remove({
                ...target,
                drawingId: selected.id,
                version: selected.version,
              })
          }}
        >
          {dictionary.marketCharts.drawings.deleteSelected}
        </Button>
        <Button
          variant="outline"
          disabled={!saved.drawings.length || dirty}
          onClick={() => alerts.current?.remove(target)}
        >
          {dictionary.marketCharts.drawings.clearAll}
        </Button>
        {dirty && <p role="alert">{t.pick}</p>}
      </div>
      <div className="relative min-h-64 flex-1">
        <Chart
          ref={canvas}
          {...scope}
          timeframe="1h"
          symbol={symbol.replace("/", "")}
          dataVersion={1}
          candles={native ?? candles}
          liveQuote={null}
          liveQuoteIsLive={false}
          calendarLayerEnabled={false}
          annotationLayerEnabled={false}
          savedDrawings={saved.drawings}
          savedDrawingsVersion={saved.revision}
          savedDrawingsContextKey={`1:${assetId}:1h`}
          onDrawingChange={() => setDirty(true)}
          onDrawingSelectionChange={(selection) => {
            if (selection) {
              const chosen = canvas.current?.getDrawingContextSnapshot(
                saved.drawings
              )?.selectedDrawingReference
              setChoice(
                saved.drawings.find(
                  (d) =>
                    d.id === chosen?.drawingId &&
                    d.version === chosen?.version &&
                    d.data.tool === "rectangle"
                )?.id
              )
            }
          }}
          onLoadOlderCandles={async () => ({
            success: true,
            data: {
              annotations: [],
              candles: [],
              economicCalendarEvents: [],
              from: null,
            },
          })}
        />
      </div>
    </main>
  )
}
