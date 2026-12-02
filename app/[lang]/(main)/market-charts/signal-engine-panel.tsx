"use client"

import { useEffect, useRef, useState } from "react"
import { Pencil, TrendingDown, TrendingUp } from "lucide-react"
import { toast } from "sonner"

import {
  getSignalEngineTarget,
  sendSignalEngineScenario,
} from "@/app/api/signal-engine/action"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { MarketChartTimeframe } from "@/app/lib/market-charts/definitions"
import type {
  SignalEnginePollResponse,
  SignalEngineScenario,
  SignalEngineAssessment,
  SignalEngineTarget,
} from "@/app/lib/signal-engine/definitions"
import { Logo } from "@/components/logo"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { requestSignalEngineAssessment } from "./signal-engine-client"
import {
  createSignalDraft,
  signalDraftEdit,
  type SignalDraftSnapshot,
} from "./signal-engine-edit"
import { SignalEngineEditDialog } from "./signal-engine-edit-dialog"
import { SignalTargetInfo, type TargetState } from "./signal-engine-target"

const POLL_INTERVAL_MS = 60_000

function Scenario({
  scenario,
  direction,
  pending,
  canSend,
  onSend,
  onEdit,
}: {
  scenario: SignalEngineScenario
  direction: "buy" | "sell"
  pending: boolean
  canSend: boolean
  onSend: () => void
  onEdit: (trigger: HTMLButtonElement) => void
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
      <div className="flex items-start gap-1">
        <Button
          type="button"
          variant={isBuy ? "positive" : "destructive"}
          className="h-auto min-w-0 flex-1 justify-start px-2 py-2"
          aria-label={`${isBuy ? labels.sendBuy : labels.sendSell}, ${scenario.score}/100`}
          disabled={!canSend || pending}
          onClick={onSend}
        >
          {pending ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <Icon aria-hidden="true" data-icon="inline-start" />
          )}
          <span className="text-lg">{isBuy ? "B" : "S"}</span>
          <span className="tabular-nums">
            {scenario.score}
            <span className="text-xs font-normal">/100</span>
          </span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={isBuy ? labels.editBuy : labels.editSell}
          disabled={pending}
          onClick={(event) => onEdit(event.currentTarget)}
        >
          <Pencil aria-hidden="true" />
        </Button>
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
  workspaceId,
}: {
  assetId: number
  symbol: string
  timeframe: MarketChartTimeframe
  workspaceId?: number | null
}) {
  const { dictionary, formatDateTime, formatNumber, formatMessage, locale } =
    useLocalization()
  const labels = dictionary.marketCharts.signalEngine
  const [target, setTarget] = useState<SignalEngineTarget | null>(null)
  const [targetState, setTargetState] = useState<TargetState>(
    workspaceId ? "loading" : "ready"
  )
  const [targetRetry, setTargetRetry] = useState(0)
  const [draft, setDraft] = useState<SignalDraftSnapshot | null>(null)
  const [pending, setPending] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const sending = useRef(false)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const [result, setResult] = useState<SignalEnginePollResponse>({
    status: "ANALYZING",
    assessment: null,
    missingInputs: [],
    errorCode: null,
  })

  useEffect(() => {
    let active = true
    if (!workspaceId) return
    getSignalEngineTarget(workspaceId)
      .then((next) => {
        if (active) {
          setTarget(next)
          setTargetState("ready")
        }
      })
      .catch(() => {
        if (active) setTargetState("error")
      })
    return () => {
      active = false
    }
  }, [workspaceId, targetRetry])

  function retryTarget() {
    setTarget(null)
    setTargetState("loading")
    setTargetRetry((value) => value + 1)
  }

  async function send(
    assessment: SignalEngineAssessment,
    direction: "BUY" | "SELL",
    edited?: SignalDraftSnapshot
  ) {
    if (
      sending.current ||
      !workspaceId ||
      !target?.destination ||
      targetState !== "ready"
    )
      return
    sending.current = true
    setPending(true)
    setFeedback(null)
    try {
      const response = await sendSignalEngineScenario(
        {
          workspaceId,
          assessmentId: assessment.id,
          destinationId: target.destination.id,
          direction,
          ...(edited ? { edit: signalDraftEdit(edited) } : {}),
        },
        locale
      )
      if (response.outcome === "SENT") {
        const message = formatMessage(labels.sent, {
          name: response.destination?.name ?? target.destination.name,
        })
        toast.success(message)
        if (edited) setDraft(null)
      } else if (
        response.outcome === "DESTINATION_CHANGED" ||
        response.outcome === "DESTINATION_UNAVAILABLE"
      ) {
        setTarget({
          destination: response.destination,
          outputLanguage: target.outputLanguage,
        })
        const message =
          response.outcome === "DESTINATION_CHANGED"
            ? labels.targetChanged
            : labels.destinationUnavailable
        setFeedback(message)
        toast.warning(message)
      } else {
        const message =
          response.outcome === "UNKNOWN"
            ? labels.sendUnknown
            : labels.sendFailed
        setFeedback(message)
        if (response.outcome === "UNKNOWN") toast.warning(message)
        else toast.error(message)
      }
    } catch {
      setFeedback(labels.sendUnknown)
      toast.warning(labels.sendUnknown)
    } finally {
      sending.current = false
      setPending(false)
    }
  }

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
              {(["BUY", "SELL"] as const).map((direction) => (
                <Scenario
                  key={direction}
                  scenario={
                    direction === "BUY"
                      ? assessment.pair.buy
                      : assessment.pair.sell
                  }
                  direction={direction === "BUY" ? "buy" : "sell"}
                  pending={pending}
                  canSend={
                    targetState === "ready" && Boolean(target?.destination)
                  }
                  onSend={() => void send(assessment, direction)}
                  onEdit={(trigger) => {
                    triggerRef.current = trigger
                    setFeedback(null)
                    setDraft(
                      createSignalDraft(assessment, direction, (value) =>
                        formatNumber(value, { maximumFractionDigits: 20 })
                      )
                    )
                  }}
                />
              ))}
            </div>
            <SignalTargetInfo
              target={target}
              state={targetState}
              onRetry={retryTarget}
            />
            {feedback && !draft ? (
              <p role="alert" className="text-xs">
                {feedback}
              </p>
            ) : null}
          </>
        ) : null}
      </CardContent>
      <SignalEngineEditDialog
        draft={draft}
        setDraft={setDraft}
        latest={assessment}
        target={target}
        targetState={targetState}
        onRetryTarget={retryTarget}
        pending={pending}
        feedback={feedback}
        onSend={(current) =>
          void send(current.assessment, current.direction, current)
        }
        triggerRef={triggerRef}
      />
    </Card>
  )
}
