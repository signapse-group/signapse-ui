"use client"

import { useEffect, useState } from "react"
import { TrendingDown, TrendingUp } from "lucide-react"

import { useLocalization } from "@/app/lib/i18n/provider"
import type { MarketChartTimeframe } from "@/app/lib/market-charts/definitions"
import type {
  SignalEnginePollResponse,
  SignalEngineScenario,
} from "@/app/lib/signal-engine/definitions"
import { Logo } from "@/components/logo"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { requestSignalEngineAssessment } from "./signal-engine-client"

const POLL_INTERVAL_MS = 60_000

function Scenario({
  scenario,
  direction,
}: {
  scenario: SignalEngineScenario
  direction: "buy" | "sell"
}) {
  const { dictionary, formatNumber } = useLocalization()
  const labels = dictionary.marketCharts.signalEngine
  const isBuy = direction === "buy"
  const Icon = isBuy ? TrendingUp : TrendingDown
  const price = (value: number) =>
    formatNumber(value, { maximumFractionDigits: 20 })
  const { basisZone, entryCondition } = scenario

  return (
    <section
      className="min-w-0 rounded-lg border bg-muted/30 p-2"
      aria-label={isBuy ? labels.buy : labels.sell}
    >
      <div
        className={cn(
          "flex items-center gap-1 rounded-md px-2 py-2 text-sm font-semibold",
          isBuy
            ? "bg-positive-action text-positive-action-foreground"
            : "bg-destructive text-destructive-foreground dark:bg-destructive/60"
        )}
      >
        <Icon aria-hidden="true" className="size-4 shrink-0" />
        <span className="text-lg">{isBuy ? "B" : "S"}</span>
        <span className="tabular-nums">
          {scenario.score}
          <span className="text-xs font-normal">/100</span>
        </span>
      </div>
      <dl className="mt-2 flex flex-col gap-2 text-xs break-words">
        <div>
          <dt className="text-muted-foreground">
            {entryCondition.mode === "ENTRY_ZONE"
              ? labels.entryZone
              : labels.watchZone}
          </dt>
          <dd className="font-medium tabular-nums">
            {price(basisZone.lowerPrice)}–{price(basisZone.upperPrice)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{labels.condition}</dt>
          <dd>{entryCondition.rationale}</dd>
        </div>
        {entryCondition.confirmation !== null ? (
          <div>
            <dt className="text-muted-foreground">{labels.confirmation}</dt>
            <dd>{entryCondition.confirmation}</dd>
          </div>
        ) : null}
        {entryCondition.priceLimit !== null ? (
          <div>
            <dt className="text-muted-foreground">
              {isBuy ? labels.buyLimit : labels.sellLimit}
            </dt>
            <dd className="font-medium tabular-nums">
              {price(entryCondition.priceLimit)}
            </dd>
          </div>
        ) : null}
        {entryCondition.skipCondition ? (
          <div>
            <dt className="text-muted-foreground">{labels.skip}</dt>
            <dd>{entryCondition.skipCondition}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-muted-foreground">SL</dt>
          <dd className="font-medium tabular-nums">
            {price(scenario.stopLoss)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">TP</dt>
          <dd className="font-medium tabular-nums">
            {price(scenario.takeProfit)}
          </dd>
        </div>
      </dl>
    </section>
  )
}

export function SignalEnginePanel({
  assetId,
  symbol,
  timeframe,
}: {
  assetId: number
  symbol: string
  timeframe: MarketChartTimeframe
}) {
  const { dictionary, formatDateTime } = useLocalization()
  const labels = dictionary.marketCharts.signalEngine
  const [result, setResult] = useState<SignalEnginePollResponse>({
    status: "ANALYZING",
    assessment: null,
    missingInputs: [],
    errorCode: null,
  })

  useEffect(() => {
    let active = true
    let latestRequest = 0
    let latestSettledRequest = 0
    const requests = new Set<AbortController>()

    async function poll(opening: boolean) {
      const request = ++latestRequest
      const controller = new AbortController()
      requests.add(controller)
      try {
        const next = await requestSignalEngineAssessment(
          {
            assetId,
            timeframe,
            opening,
          },
          controller.signal
        )
        if (!active || request < latestSettledRequest) return
        latestSettledRequest = request
        setResult((previous) => ({
          ...next,
          assessment:
            next.assessment ??
            (next.status === "UPDATING" ||
            next.status === "ERROR" ||
            next.status === "INSUFFICIENT_DATA"
              ? previous.assessment
              : null),
        }))
      } catch {
        if (!active || request < latestSettledRequest) return
        latestSettledRequest = request
        setResult((previous) => ({
          ...previous,
          status: "ERROR",
          missingInputs: [],
          errorCode: null,
        }))
      } finally {
        requests.delete(controller)
      }
    }

    void poll(true)
    const timer = window.setInterval(() => void poll(false), POLL_INTERVAL_MS)
    return () => {
      active = false
      window.clearInterval(timer)
      requests.forEach((request) => request.abort())
    }
  }, [assetId, timeframe])

  const assessment = result.assessment
  const status =
    result.status === "ANALYZING"
      ? labels.analyzing
      : result.status === "UPDATING"
        ? labels.updating
        : result.status === "INSUFFICIENT_DATA"
          ? labels.insufficientData
          : result.status === "ERROR"
            ? labels.error
            : null

  return (
    <Card
      size="sm"
      className="absolute inset-x-2 top-2 z-30 max-h-[calc(100%-1rem)] overflow-y-auto shadow-lg min-[768px]:left-auto min-[768px]:w-[min(26rem,calc(100%-1rem))]"
      aria-label={labels.title}
      role="region"
      tabIndex={0}
    >
      <CardHeader>
        <div className="flex items-center gap-2">
          <Logo width={32} height={32} />
          <div className="min-w-0">
            <CardTitle>{labels.title}</CardTitle>
            <CardDescription className="text-xs">
              {assessment
                ? `${assessment.pair.snapshotIdentity.symbol} · ${assessment.timeframe} · ${labels.scoredAt} ${formatDateTime(assessment.scoredAt)}`
                : `${symbol} · ${timeframe}`}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <div role="status" className="text-xs text-muted-foreground">
          {status}
          {result.missingInputs.length
            ? `: ${result.missingInputs.join(", ")}`
            : null}
        </div>
        {assessment ? (
          <>
            <div className="grid grid-cols-2 gap-0.5" aria-hidden="true">
              <div className="flex h-1 justify-end bg-muted">
                <div
                  className="bg-positive-action"
                  style={{ width: `${assessment.pair.buy.score}%` }}
                />
              </div>
              <div className="flex h-1 justify-start bg-muted">
                <div
                  className="bg-destructive"
                  style={{ width: `${assessment.pair.sell.score}%` }}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Scenario scenario={assessment.pair.buy} direction="buy" />
              <Scenario scenario={assessment.pair.sell} direction="sell" />
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  )
}
