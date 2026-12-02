"use client"

import { useEffect, useId, useState } from "react"
import { ChevronDown, Info, TrendingDown, TrendingUp } from "lucide-react"

import { useLocalization } from "@/app/lib/i18n/provider"
import type { MarketChartTimeframe } from "@/app/lib/market-charts/definitions"
import type {
  SignalEnginePollResponse,
  SignalEngineScenario,
} from "@/app/lib/signal-engine/definitions"
import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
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
  const detailsId = useId()
  const [expanded, setExpanded] = useState(false)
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
  const summary = assessment?.pair.summary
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
      className="max-md:shrink-0 max-md:gap-0 max-md:rounded-none max-md:border-b max-md:py-0 max-md:ring-0 md:absolute md:top-2 md:right-2 md:z-30 md:max-h-[calc(100%-1rem)] md:w-[min(26rem,calc(100%-1rem))] md:overflow-y-auto md:shadow-lg"
      aria-label={labels.title}
      role="region"
      tabIndex={0}
    >
      <CardHeader className="max-md:flex max-md:min-h-11 max-md:items-center max-md:gap-2 max-md:px-3 md:relative">
        <div
          className={cn(
            "flex min-w-0 items-center gap-2 max-md:flex-1",
            summary && "md:pr-10"
          )}
        >
          <Logo width={32} height={32} className="shrink-0 max-md:size-5" />
          <div className="min-w-0 max-md:py-1.5">
            <CardTitle>
              <span className="md:hidden">{labels.toggle}</span>
              <span className="max-md:hidden">{labels.title}</span>
            </CardTitle>
            <CardDescription
              className={cn("text-xs", !expanded && "max-md:hidden")}
            >
              {assessment
                ? `${assessment.pair.snapshotIdentity.symbol} · ${assessment.timeframe} · ${labels.scoredAt} ${formatDateTime(assessment.scoredAt)}`
                : `${symbol} · ${timeframe}`}
            </CardDescription>
          </div>
        </div>
        <div
          role="status"
          className="min-w-0 text-xs text-muted-foreground empty:sr-only md:mt-2"
        >
          {status}
          {result.missingInputs.length
            ? `: ${result.missingInputs.join(", ")}`
            : null}
        </div>
        {!status && assessment ? (
          <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums md:hidden">
            {labels.buy} {assessment.pair.buy.score} · {labels.sell}{" "}
            {assessment.pair.sell.score}
          </span>
        ) : null}
        {assessment && summary ? (
          <Popover>
            <PopoverTrigger
              openOnHover
              aria-label={labels.scoreExplanation}
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="shrink-0 text-muted-foreground max-md:size-11 md:absolute md:top-0 md:right-(--card-spacing)"
                />
              }
            >
              <Info data-icon="inline-start" aria-hidden="true" />
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="max-w-(--available-width) wrap-anywhere"
            >
              <PopoverTitle>{labels.scoreExplanation}</PopoverTitle>
              <PopoverDescription>{summary}</PopoverDescription>
            </PopoverContent>
          </Popover>
        ) : null}
        {assessment ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 shrink-0 md:hidden"
            aria-label={labels.details}
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() => setExpanded((open) => !open)}
          >
            <ChevronDown
              data-icon="inline-start"
              className={cn(expanded && "rotate-180")}
              aria-hidden="true"
            />
          </Button>
        ) : null}
      </CardHeader>
      {assessment ? (
        <CardContent
          id={detailsId}
          tabIndex={expanded ? 0 : undefined}
          role="group"
          aria-label={labels.details}
          className={cn(
            "flex flex-col gap-2 max-md:max-h-[28dvh] max-md:overflow-y-auto max-md:border-t max-md:py-2",
            !expanded && "max-md:hidden"
          )}
        >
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
        </CardContent>
      ) : null}
    </Card>
  )
}
