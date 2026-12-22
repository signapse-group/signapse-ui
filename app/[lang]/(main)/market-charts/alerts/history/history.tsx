"use client"

import { useEffect, useRef, useState } from "react"
import { ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { AlertSelect } from "../alert-select"
import {
  historyCopy,
  eventPrices,
  price,
  type AlertEvent,
  type Delivery,
  type HistoryContext,
  type HistoryState,
  type HistoryTarget,
} from "./model"

type Props = HistoryContext & {
  target?: HistoryTarget
  chartAsset?: string
  state?: HistoryState
  route?: { enabled: boolean; destination: string }
  onRetry?: () => void
}
type Copy = (typeof historyCopy)[keyof typeof historyCopy]

function DeliveryHistory({ delivery, d }: { delivery: Delivery; d: Copy }) {
  if (delivery.status === "off" || !delivery.attempts?.length) return null
  return (
    <div className="mt-2.5 space-y-1.5 border-t pt-2.5">
      <strong className="text-foreground">
        Telegram · {delivery.destination}
      </strong>
      {delivery.intervals && (
        <p>
          {d.intervals} · {delivery.intervals.map((n) => n + "s").join(" → ")}
        </p>
      )}
      {delivery.attempts.map(({ elapsedSeconds, error }, i) => (
        <div key={i} className="flex flex-wrap justify-between gap-x-2">
          <span>
            {i === 0
              ? d.initial
              : d.retry + " " + i + " · +" + elapsedSeconds + "s"}
          </span>
          <span
            className={
              error
                ? "text-(color:--badge-warning-fg)"
                : "text-(color:--badge-success-fg)"
            }
          >
            {error ?? d.sent}
          </span>
        </div>
      ))}
      {delivery.nextWaitSeconds !== undefined && (
        <p>
          {d.wait} {delivery.nextWaitSeconds}s
        </p>
      )}
      {delivery.reason && (
        <p>
          {d[delivery.status]} · {delivery.reason}
          {delivery.newerTime && " (" + delivery.newerTime + ")"}.{" "}
          {delivery.status === "cancelled" && d.end}
        </p>
      )}
    </div>
  )
}

const tone = {
  sent: "success",
  retrying: "warning",
  cancelled: "emerging",
  failed: "destructive",
  off: "secondary",
} as const

function HistoryRow({
  event,
  lang,
  selected,
  expanded,
  onToggle,
}: {
  event: AlertEvent
  lang: Props["lang"]
  selected: boolean
  expanded: boolean
  onToggle: () => void
}) {
  const d = historyCopy[lang]
  const { telegram } = event
  const retries = (telegram.attempts?.length ?? 1) - 1
  const row = useRef<HTMLElement>(null)
  useEffect(() => {
    if (selected) row.current?.scrollIntoView?.({ block: "start" })
  }, [selected])
  return (
    <article
      ref={row}
      className={cn(
        "border-b px-4 py-3.5 text-xs leading-[17px] wrap-anywhere md:p-[18px]",
        selected &&
          "bg-(--badge-info-bg)/40 shadow-[inset_3px_0_var(--badge-info-fg)]"
      )}
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className="block w-full rounded-sm text-left outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex flex-wrap justify-between gap-x-2">
          <strong className="text-sm">{event.name}</strong>
          <span className="text-muted-foreground">{event.time}</span>
        </span>
        <span className="mt-2.5 block text-[13px] leading-5">{event.rule}</span>
        <span className="mt-1 block text-muted-foreground">
          {eventPrices(event, lang)}
        </span>
        <span className="mt-2 flex flex-wrap gap-1.5">
          <Badge
            variant={event.inApp === "delivered" ? "success" : "secondary"}
            className="h-auto rounded px-1.5 text-[11px] leading-4"
          >
            In-app · {d[event.inApp]}
          </Badge>
          <Badge
            variant={tone[telegram.status]}
            className="h-auto max-w-full rounded px-1.5 text-[11px] leading-4 whitespace-normal"
          >
            Telegram · {d[telegram.status]}
            {retries > 0 && " · " + d.retries(retries)}
          </Badge>
        </span>
        {telegram.newerTime && (
          <span className="mt-1.5 block text-(color:--badge-emerging-fg)">
            {d.newer} · {telegram.newerTime}
          </span>
        )}
        {event.reason && (
          <span className="mt-1.5 block text-(color:--badge-warning-fg)">
            {event.reason}
          </span>
        )}
        <span className="mt-2 flex items-center gap-1 text-(color:--badge-info-fg)">
          {d[event.status]} · {d.details}
          <ChevronDown className={cn("size-3", expanded && "rotate-180")} />
        </span>
      </button>
      {expanded && (
        <div className="mt-1.5 rounded-lg border bg-muted/30 p-3.5 text-muted-foreground">
          <p>
            {event.asset} · {event.source}
          </p>
          <p>{event.configuration}</p>
          {telegram.attempts?.length && !event.evidence.length ? (
            <p>
              {event.basis} · {price(event.value, lang)} · {event.time}
            </p>
          ) : (
            <div className="my-2.5 space-y-1 border-t pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1 text-foreground">
                <strong className="text-sm">{d.time}</strong>
                {event.time}
              </div>
              <p>
                {event.basis} · {price(event.value, lang)}
              </p>
              {event.evidence.map((line, i) => (
                <p key={i}>
                  C{i + 1} · {line}
                </p>
              ))}
            </div>
          )}
          <DeliveryHistory delivery={telegram} d={d} />
        </div>
      )}
    </article>
  )
}

export function AlertHistory(props: Props) {
  return (
    <EventList
      key={JSON.stringify([props.workspace, props.target])}
      {...props}
    />
  )
}

function EventList({
  lang,
  workspace,
  events,
  state = "ready",
  route,
  target,
  chartAsset = "BTC/USDT",
  onRetry,
}: Props) {
  const d = historyCopy[lang]
  const [asset, setAsset] = useState(target ? (target.asset ?? "all") : "chart")
  const [status, setStatus] = useState<string>(target?.status ?? "triggered")
  const [scope, setScope] = useState(target?.eventIds)
  const [expanded, setExpanded] = useState(target?.eventId)
  const owned = events.filter((e) => e.workspace === workspace)
  const assets = [...new Set(owned.map((e) => e.asset))]
  const visible = owned.filter(
    (e) =>
      (!scope || scope.includes(e.id)) &&
      (status === "all" || e.status === status) &&
      (asset === "all" || e.asset === (asset === "chart" ? chartAsset : asset))
  )
  const missing =
    expanded &&
    !owned.some(
      (e) => e.id === expanded && e.status === (target?.status ?? "triggered")
    ) &&
    expanded === target?.eventId
  const options = [
    { value: "chart", label: chartAsset + " · " + d.chart },
    { value: "all", label: d.allAssets },
    ...assets.map((value) => ({ value, label: value })),
  ]
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto text-xs">
      {route && (
        <div className="flex items-center justify-between gap-2 border-b px-3.5 py-2">
          <div className="wrap-anywhere">
            <strong>{d.route}</strong>
            <p className="text-muted-foreground">
              {d.priceAlerts} · {route.destination}
            </p>
          </div>
          <Badge
            variant={route.enabled ? "info" : "secondary"}
            className="h-7 px-3"
          >
            {route.enabled ? d.on : d.off}
          </Badge>
        </div>
      )}
      <div
        className={cn(
          "grid grid-cols-[minmax(0,5fr)_minmax(0,3fr)] gap-2 px-3 py-2 md:px-3.5 md:py-3",
          lang === "en" && "max-md:grid-cols-[minmax(0,1fr)_108px]"
        )}
      >
        <AlertSelect
          label={d.asset}
          options={options}
          value={asset}
          onChange={(v) => {
            setAsset(v)
            setExpanded(undefined)
          }}
        />
        <AlertSelect
          label={d.status}
          options={[
            { value: "triggered", label: d.triggered },
            { value: "suppressed", label: d.suppressed },
            { value: "all", label: d.all },
          ]}
          value={status}
          onChange={(v) => {
            setStatus(v)
            setExpanded(undefined)
          }}
        />
      </div>
      {scope && (
        <div className="flex flex-wrap items-center justify-between gap-1 px-3 pb-1">
          <span>
            {d.missed} · {scope.length}
          </span>
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              setScope(undefined)
              setStatus("all")
              setAsset("all")
            }}
          >
            {d.full}
          </Button>
        </div>
      )}
      <div
        className="min-h-24 flex-1 overflow-y-auto overscroll-contain"
        aria-busy={state === "loading"}
      >
        {state === "loading" ? (
          <div role="status" className="space-y-2 px-4 py-3">
            <span className="sr-only">{d.loading}</span>
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        ) : state === "error" ? (
          <div role="alert" className="space-y-2 p-4">
            <p>{d.error}</p>
            {onRetry && (
              <Button variant="outline" onClick={onRetry}>
                {d.retry}
              </Button>
            )}
          </div>
        ) : (
          <>
            {missing && (
              <p
                role="alert"
                className="bg-(--badge-warning-bg) p-3 text-(color:--badge-warning-fg)"
              >
                {d.unavailable}
              </p>
            )}
            {!visible.length && !missing && (
              <p role="status" className="p-4 text-muted-foreground">
                {d.empty}
              </p>
            )}
            {visible.map((event) => (
              <HistoryRow
                key={event.id}
                event={event}
                lang={lang}
                selected={
                  expanded === event.id &&
                  target?.eventId === event.id &&
                  target.highlight !== false
                }
                expanded={expanded === event.id}
                onToggle={() =>
                  setExpanded(expanded === event.id ? undefined : event.id)
                }
              />
            ))}
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-2 border-t px-4 py-2.5 text-muted-foreground">
        <span className="size-1.5 rounded-full bg-(--badge-success-fg)" />
        <span>
          {d.triggered} · 30 {d.days}
        </span>
        /
        <span>
          {d.suppressed} · 7 {d.days}
        </span>
      </div>
    </div>
  )
}
