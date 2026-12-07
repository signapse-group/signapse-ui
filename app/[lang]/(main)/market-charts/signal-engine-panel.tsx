"use client"

import { useEffect, useId, useRef, useState, type CSSProperties } from "react"
import {
  Activity,
  ChevronDown,
  Grip,
  Info,
  Pencil,
  TrendingDown,
  TrendingUp,
} from "lucide-react"
import { toast } from "sonner"

import { sendSignalEngineScenario } from "@/app/api/signal-engine/action"
import { signalEngineAssessmentForLocale } from "@/app/lib/signal-engine/definitions"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { MarketChartTimeframe } from "@/app/lib/market-charts/definitions"
import type {
  SignalEnginePollResponse,
  SignalEngineScenario,
  SignalEngineAssessment,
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
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { PopoverContentInOverlay } from "@/components/ui/popover-content-in-overlay"
import { cn } from "@/lib/utils"
import type { CandlePaneLayout } from "./market-chart-canvas"
import { requestSignalEngineAssessment } from "./signal-engine-client"
import { useSignalEnginePosition } from "./use-signal-engine-position"
import {
  createSignalDraft,
  signalDraftEdit,
  type SignalDraftSnapshot,
} from "./signal-engine-edit"
import { SignalEngineEditDialog } from "./signal-engine-edit-dialog"
import {
  signalEngineSendState,
  useSignalEngineSend,
} from "./signal-engine-send-context"
import { SignalTargetInfo } from "./signal-engine-target"

const POLL_INTERVAL_MS = 60_000
const SCORE_TIME_FORMAT = { hour: "2-digit", minute: "2-digit" } as const

function Scenario({
  scenario,
  direction,
  pending,
  canSend,
  onSend,
  onEdit,
  editRef,
}: {
  scenario: SignalEngineScenario
  direction: "buy" | "sell"
  pending: boolean
  canSend: boolean
  onSend: () => void
  onEdit: () => void
  editRef: React.RefObject<HTMLButtonElement | null>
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
      aria-label={isBuy ? labels.buy : labels.sell}
      className="flex min-h-0 min-w-0 flex-col gap-2 rounded-lg border bg-muted/30 px-1.5 py-2 md:gap-1.5 md:py-1.5"
    >
      <div className="flex items-start gap-1">
        <Button
          type="button"
          variant={isBuy ? "positive" : "negative"}
          size="lg"
          className="min-h-12 flex-1 justify-center disabled:opacity-100"
          aria-label={`${isBuy ? labels.sendBuy : labels.sendSell}, ${scenario.score}/100`}
          disabled={!canSend || pending}
          onClick={onSend}
        >
          {pending ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <Icon aria-hidden="true" data-icon="inline-start" />
          )}
          <span className="text-base">{isBuy ? "B" : "S"}</span>
          <span className="tabular-nums">
            {scenario.score}
            <span className="text-xs font-normal">/100</span>
          </span>
        </Button>
        <Button
          ref={editRef}
          type="button"
          variant="outline"
          size="icon-sm"
          className="max-md:size-11"
          aria-label={isBuy ? labels.editBuy : labels.editSell}
          disabled={pending}
          onClick={onEdit}
        >
          <Pencil aria-hidden="true" data-icon="inline-start" />
        </Button>
      </div>
      <dl className="grid shrink-0 grid-cols-[max-content_minmax(0,1fr)] gap-x-0.5 gap-y-1.5 text-xs md:gap-y-1 md:text-[11px]/tight [&_dd]:text-right [&_dd]:font-semibold [&_dd]:wrap-anywhere [&_dd]:tabular-nums [&_dt]:whitespace-nowrap [&_dt]:text-muted-foreground">
        <dt>
          {entryCondition.mode === "ENTRY_ZONE"
            ? labels.entryZone
            : labels.watchZone}
        </dt>
        <dd className="flex flex-col text-(color:--badge-info-fg)">
          <span>{price(basisZone.lowerPrice)}</span>
          <span>{price(basisZone.upperPrice)}</span>
        </dd>
        <dt>SL</dt>
        <dd className="text-destructive">{price(scenario.stopLoss)}</dd>
        <dt>TP</dt>
        <dd className="text-(color:--badge-success-fg)">
          {price(scenario.takeProfit)}
        </dd>
      </dl>
      <Popover>
        <PopoverTrigger
          openOnHover
          render={<Button type="button" variant="secondary" size="xs" />}
          className="w-full justify-start max-md:h-11"
          aria-label={isBuy ? labels.buyConditions : labels.sellConditions}
        >
          <Info data-icon="inline-start" aria-hidden="true" />
          {labels.condition}
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="max-h-[min(60dvh,var(--available-height))] max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain"
          tabIndex={0}
        >
          <PopoverTitle>
            {isBuy ? labels.buyConditions : labels.sellConditions}
          </PopoverTitle>
          <dl className="flex flex-col gap-2 text-xs wrap-anywhere">
            <div>
              <dt className="sr-only">{labels.condition}</dt>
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
          </dl>
        </PopoverContent>
      </Popover>
    </section>
  )
}

export function SignalEnginePanel({
  assetId,
  symbol,
  timeframe,
  workspaceId,
  isFullscreen = false,
  candlePaneLayout,
}: {
  assetId: number
  symbol: string
  timeframe: MarketChartTimeframe
  workspaceId?: number | null
  isFullscreen?: boolean
  candlePaneLayout?: CandlePaneLayout
}) {
  const { dictionary, formatDateTime, formatNumber, formatMessage, locale } =
    useLocalization()
  const labels = dictionary.marketCharts.signalEngine
  const { panelRef, area, x, y, bindDrag, setPosition } =
    useSignalEnginePosition(candlePaneLayout?.element)
  const [placingPanel, setPlacingPanel] = useState(false)
  const dragHandle = bindDrag()
  const {
    states,
    drafts,
    begin,
    finish,
    loadTarget,
    setTarget,
    setFeedback,
    setDraft: saveDraft,
  } = useSignalEngineSend()
  const { pending, target, targetState, feedback } = signalEngineSendState(
    states,
    workspaceId
  )
  const draftKey = `${workspaceId}:${assetId}:${timeframe}`
  const draft = drafts[draftKey] ?? null
  const setDraft = (value: SignalDraftSnapshot | null) =>
    saveDraft(draftKey, value)
  const buyEditRef = useRef<HTMLButtonElement | null>(null)
  const sellEditRef = useRef<HTMLButtonElement | null>(null)
  const lastDraftDirection = useRef<"BUY" | "SELL" | null>(null)
  const notificationScope = useRef<{ active: boolean } | null>(null)
  const detailsId = useId()
  const [expanded, setExpanded] = useState(Boolean(draft))
  const [result, setResult] = useState<SignalEnginePollResponse>({
    status: "ANALYZING",
    assessment: null,
    missingInputs: [],
    errorCode: null,
  })

  useEffect(() => {
    const scope = { active: true }
    notificationScope.current = scope
    return () => {
      scope.active = false
    }
  }, [workspaceId])

  useEffect(() => {
    if (workspaceId) loadTarget(workspaceId)
  }, [workspaceId, loadTarget])

  useEffect(() => {
    if (draft) {
      lastDraftDirection.current = draft.direction
    } else if (!pending && lastDraftDirection.current) {
      const trigger =
        lastDraftDirection.current === "BUY" ? buyEditRef : sellEditRef
      trigger.current?.focus()
      lastDraftDirection.current = null
    }
  }, [draft, pending])

  function retryTarget() {
    if (workspaceId) loadTarget(workspaceId)
  }

  async function send(
    assessment: SignalEngineAssessment,
    direction: "BUY" | "SELL",
    edited?: SignalDraftSnapshot
  ) {
    if (!workspaceId || !target?.destination || targetState !== "ready") return
    if (!begin(workspaceId)) return
    const scope = notificationScope.current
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
        if (scope?.active) toast.success(message)
        if (edited) setDraft(null)
      } else if (
        response.outcome === "DESTINATION_CHANGED" ||
        response.outcome === "DESTINATION_UNAVAILABLE"
      ) {
        setTarget(workspaceId, {
          destination: response.destination,
          outputLanguage: target.outputLanguage,
        })
        const message =
          response.outcome === "DESTINATION_CHANGED"
            ? labels.targetChanged
            : labels.destinationUnavailable
        setFeedback(workspaceId, message)
        if (scope?.active) toast.warning(message)
      } else {
        const message =
          response.outcome === "UNKNOWN"
            ? labels.sendUnknown
            : labels.sendFailed
        setFeedback(workspaceId, message)
        if (scope?.active) {
          if (response.outcome === "UNKNOWN") toast.warning(message)
          else toast.error(message)
        }
      }
    } catch {
      setFeedback(workspaceId, labels.sendUnknown)
      if (scope?.active) toast.warning(labels.sendUnknown)
    } finally {
      finish(workspaceId)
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

  const assessment = signalEngineAssessmentForLocale(result.assessment, locale)
  const summary = assessment?.pair.summary
  const showingPrevious =
    Boolean(assessment) &&
    (result.status === "ERROR" || result.status === "INSUFFICIENT_DATA")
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
  const statusDetails =
    status && result.missingInputs.length
      ? `${status}: ${result.missingInputs.join(", ")}`
      : status
  const infoTitle = showingPrevious
    ? labels.lastAssessment
    : summary
      ? labels.scoreExplanation
      : null

  const card = (
    <Card
      ref={panelRef}
      size="sm"
      className={cn(
        "bg-card/95 backdrop-blur-sm [--positive-action:#0c796e] max-md:shrink-0 max-md:gap-0 max-md:rounded-none max-md:border-b max-md:py-0 max-md:ring-0 md:absolute md:z-30 md:w-80 md:gap-2 md:py-2 md:shadow-lg dark:bg-input/30",
        area
          ? "md:top-(--signal-top) md:left-(--signal-left) md:max-h-(--signal-height) md:max-w-(--signal-width)"
          : "md:top-2 md:right-[calc(var(--signal-axis-inset,0px)+0.5rem)] md:max-h-[calc(var(--signal-pane-height,100%)-1rem)] md:max-w-[calc(100%-var(--signal-axis-inset,0px)-1rem)]"
      )}
      style={
        area
          ? ({
              "--signal-top": `${area.top + y}px`,
              "--signal-left": `${area.left + x}px`,
              "--signal-height": `${area.height}px`,
              "--signal-width": `${area.width}px`,
            } as CSSProperties)
          : candlePaneLayout
            ? ({
                "--signal-axis-inset": `${candlePaneLayout.rightInset}px`,
                "--signal-pane-height": `${candlePaneLayout.height}px`,
              } as CSSProperties)
            : undefined
      }
      aria-label={labels.title}
      role="region"
      tabIndex={0}
    >
      <CardHeader className="max-md:flex max-md:min-h-11 max-md:items-center max-md:gap-2 max-md:px-3 md:relative md:shrink-0 md:gap-0">
        <div
          className={cn(
            "flex min-w-0 items-center gap-2 max-md:flex-1",
            infoTitle && "md:pr-8"
          )}
        >
          {area ? (
            <Button
              {...dragHandle}
              type="button"
              variant="ghost"
              size="icon-sm"
              className="hidden shrink-0 cursor-grab touch-none text-muted-foreground select-none active:cursor-grabbing md:inline-flex"
              aria-label={labels.movePanel}
              aria-pressed={placingPanel}
              title={labels.movePanel}
              onClick={() => setPlacingPanel((previous) => !previous)}
              onBlur={() => setPlacingPanel(false)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && placingPanel) {
                  event.stopPropagation()
                  setPlacingPanel(false)
                  return
                }
                dragHandle.onKeyDown?.(event)
              }}
            >
              <Grip data-icon="inline-start" aria-hidden="true" />
            </Button>
          ) : null}
          <div
            aria-hidden="true"
            className="relative grid size-8 shrink-0 place-items-center rounded-lg bg-background max-md:size-7"
          >
            <Logo width={24} height={24} className="max-md:size-5" />
            <Activity className="absolute right-0 bottom-0 size-3 rounded-full bg-positive-action p-0.5 text-positive-action-foreground ring-1 ring-background" />
          </div>
          <div className="min-w-0 max-md:py-1.5">
            <CardTitle>
              <span className="md:hidden">{labels.toggle}</span>
              <span className="max-md:hidden">{labels.title}</span>
            </CardTitle>
            <CardDescription
              className={cn(
                "text-xs md:text-[11px]",
                !expanded && "max-md:hidden"
              )}
            >
              {assessment ? (
                <>
                  {assessment.pair.snapshotIdentity.symbol} ·{" "}
                  {assessment.timeframe} · {labels.scoredAt}{" "}
                  <time
                    dateTime={assessment.scoredAt}
                    title={formatDateTime(assessment.scoredAt)}
                  >
                    {formatDateTime(assessment.scoredAt, SCORE_TIME_FORMAT)}
                  </time>
                </>
              ) : (
                <>
                  {symbol} · {timeframe}
                </>
              )}
            </CardDescription>
          </div>
        </div>
        <div
          role="status"
          className={cn(
            "min-w-0 text-xs text-muted-foreground empty:sr-only md:text-[11px]",
            showingPrevious && "sr-only"
          )}
        >
          {showingPrevious ? labels.lastAssessment : statusDetails}
        </div>
        {!status && assessment ? (
          <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums md:hidden">
            {labels.buy} {assessment.pair.buy.score} · {labels.sell}{" "}
            {assessment.pair.sell.score}
          </span>
        ) : null}
        {infoTitle ? (
          <Popover>
            <PopoverTrigger
              openOnHover
              aria-label={infoTitle}
              render={
                <Button
                  type="button"
                  variant={showingPrevious ? "secondary" : "ghost"}
                  size="icon-sm"
                  className="shrink-0 text-muted-foreground max-md:size-11 md:absolute md:top-0 md:right-(--card-spacing)"
                />
              }
            >
              <Info data-icon="inline-start" aria-hidden="true" />
            </PopoverTrigger>
            <PopoverContentInOverlay
              align="end"
              className="max-h-(--available-height) w-96 max-w-[min(var(--available-width),100vw-1.5rem)] gap-2 overflow-y-auto text-xs wrap-anywhere"
              tabIndex={0}
            >
              <PopoverTitle>
                {summary ? labels.scoreExplanation : infoTitle}
              </PopoverTitle>
              <PopoverDescription
                render={<div />}
                className="flex flex-col gap-2 text-popover-foreground"
              >
                {summary ? <p>{summary}</p> : null}
                {showingPrevious ? (
                  <>
                    {summary ? <Separator /> : null}
                    <div className="flex flex-col gap-0.5 text-[11px] leading-snug text-muted-foreground">
                      {summary ? (
                        <p className="font-medium">{labels.lastAssessment}</p>
                      ) : null}
                      <p>{statusDetails}</p>
                    </div>
                  </>
                ) : null}
              </PopoverDescription>
            </PopoverContentInOverlay>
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
            "flex min-h-0 flex-col gap-2 overflow-y-auto max-md:max-h-[44dvh] max-md:border-t max-md:py-2 md:gap-1.5",
            !expanded && "max-md:hidden"
          )}
        >
          <div className="grid shrink-0 grid-cols-2 gap-0.5" aria-hidden="true">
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
          <div className="grid shrink-0 grid-cols-2 items-start gap-2 md:items-stretch">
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
                editRef={direction === "BUY" ? buyEditRef : sellEditRef}
                canSend={
                  targetState === "ready" && Boolean(target?.destination)
                }
                onSend={() => void send(assessment, direction)}
                onEdit={() => {
                  if (workspaceId) setFeedback(workspaceId, null)
                  setExpanded(true)
                  setDraft(
                    createSignalDraft(assessment, direction, (value) =>
                      formatNumber(value, { maximumFractionDigits: 20 })
                    )
                  )
                }}
              />
            ))}
          </div>
          <div className="flex shrink-0 flex-col gap-1 text-[10px]/tight">
            <Separator />
            <SignalTargetInfo
              target={target}
              state={targetState}
              onRetry={retryTarget}
            />
          </div>
        </CardContent>
      ) : null}
      {!isFullscreen && !draft && feedback ? (
        <p role="alert" className="shrink-0 px-3 pb-2 text-xs">
          {feedback}
        </p>
      ) : null}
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
        triggerRef={draft?.direction === "SELL" ? sellEditRef : buyEditRef}
      />
    </Card>
  )

  return (
    <>
      {area && placingPanel ? (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          className="absolute z-[29] hidden cursor-crosshair bg-background/15 ring-1 ring-ring ring-inset md:block"
          style={{
            left: area.left,
            top: area.top,
            width: area.width,
            height: area.height,
          }}
          onPointerDown={(event) => event.preventDefault()}
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect()
            const panel = panelRef.current
            if (panel) {
              setPosition([
                event.clientX - rect.left - panel.offsetWidth / 2,
                event.clientY - rect.top - panel.offsetHeight / 2,
              ])
            }
            setPlacingPanel(false)
          }}
        />
      ) : null}
      {card}
    </>
  )
}
