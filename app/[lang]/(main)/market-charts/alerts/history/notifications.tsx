"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { Bell, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
  historyCopy,
  eventPrices,
  type HistoryContext,
  type HistoryTarget,
} from "./model"

function Notice({
  children,
  variant,
  closeLabel,
  onDismiss,
  onClick,
}: {
  children: ReactNode
  variant: "summary" | "single" | "more"
  closeLabel: string
  onDismiss: () => void
  onClick: () => void
}) {
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const remaining = useRef(8000)
  const paused = hover || focus
  useEffect(() => {
    if (variant !== "single" || paused) return
    const start = Date.now()
    const timer = setTimeout(onDismiss, remaining.current)
    return () => {
      clearTimeout(timer)
      remaining.current -= Date.now() - start
    }
  }, [variant, onDismiss, paused])
  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false)
      }}
      className={cn(
        "relative rounded-xl border bg-popover text-popover-foreground shadow-lg",
        variant === "single"
          ? "border-l-[3px] border-l-(--badge-success-fg)"
          : variant === "summary"
            ? "border-l-[3px] border-l-(--badge-info-fg)"
            : "sticky bottom-0 bg-(--badge-info-bg) text-(color:--badge-info-fg)"
      )}
    >
      <button
        type="button"
        onClick={() => {
          onDismiss()
          onClick()
        }}
        className="block w-full rounded-xl py-[13px] pr-9 pl-3.5 text-left text-xs leading-[17px] wrap-anywhere hover:bg-accent/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        {children}
      </button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="absolute top-1 right-1"
        aria-label={closeLabel}
        onClick={onDismiss}
      >
        <X />
      </Button>
    </div>
  )
}

export function AlertNotifications({
  lang,
  workspace,
  events,
  besidePanel = false,
  missed = false,
  live,
  onOpen,
}: HistoryContext & {
  live?: {
    overflow: number
    missed?: { eventIds: readonly string[]; assets?: number }
    dismiss: (id: string) => void
  }
  besidePanel?: boolean
  missed?: boolean
  onOpen: (target: HistoryTarget) => void
}) {
  const d = historyCopy[lang]
  const [dismissed, setDismissed] = useState<string[]>([])
  const selected = events.filter(
    (e) => e.status === "triggered" && e.workspace === workspace
  )
  const singles = missed ? [] : selected.slice(0, 3)
  const group = missed ? selected : selected.slice(3)
  const ids = group.map((e) => e.id)
  const groupKey = JSON.stringify([workspace, missed, ...ids])
  const dismiss = (key: string, id: string) =>
    live ? live.dismiss(id) : setDismissed((prev) => [...prev, key])
  const assets = new Set(selected.map((e) => e.asset)).size
  const more = live?.overflow ?? (missed ? 0 : ids.length)
  const summary =
    live?.missed ??
    (missed && ids.length ? { eventIds: ids, assets } : undefined)
  return (
    <section
      aria-label={d.history}
      aria-live="polite"
      aria-relevant="additions"
      className={cn(
        "fixed top-[max(1rem,env(safe-area-inset-top))] right-[max(.75rem,env(safe-area-inset-right))] z-50 grid max-h-[70dvh] w-[min(350px,calc(100vw-1.5rem-env(safe-area-inset-left)-env(safe-area-inset-right)))] gap-1 overflow-y-auto overscroll-contain rounded-xl shadow-xl empty:hidden md:right-[18px]",
        besidePanel &&
          "max-md:max-h-[30dvh] md:right-[410px] md:max-w-[calc(100vw-426px)] lg:right-[468px]"
      )}
    >
      {singles.map((event) => {
        const key = JSON.stringify([workspace, event.id])
        return dismissed.includes(key) ? null : (
          <Notice
            key={key}
            closeLabel={d.dismiss + " · " + event.name}
            variant="single"
            onDismiss={() => dismiss(key, event.id)}
            onClick={() => onOpen({ eventId: event.id })}
          >
            <span className="flex items-center gap-1.5 font-semibold text-(color:--badge-success-fg)">
              <Bell className="size-4 shrink-0" />
              {d.alert} · {event.asset}
            </span>
            <strong className="mt-1 mb-0.5 block text-sm">{event.name}</strong>
            <span className="block text-muted-foreground">{event.rule}</span>
            <span className="block text-muted-foreground">
              {eventPrices(event, lang)}
            </span>
            <span className="mt-2 flex flex-wrap items-center justify-between gap-x-2 text-(color:--badge-info-fg)">
              <span className="text-[11px] text-muted-foreground">
                {workspace} · {event.processedAt ?? event.time}
              </span>
              {d.view} →
            </span>
          </Notice>
        )
      })}
      {more > 0 && !dismissed.includes(groupKey) && (
        <Notice
          key={groupKey}
          closeLabel={d.dismiss}
          variant="more"
          onDismiss={() => dismiss(groupKey, "overflow")}
          onClick={() => onOpen({})}
        >
          <span className="flex flex-wrap justify-between gap-x-2">
            <strong>
              +{more} {d.more}
            </strong>
            {d.history} →
          </span>
        </Notice>
      )}
      {summary && !dismissed.includes(groupKey) && (
        <Notice
          key={"summary-" + groupKey}
          closeLabel={d.dismiss}
          variant="summary"
          onDismiss={() => dismiss(groupKey, "summary")}
          onClick={() => onOpen({ eventIds: summary.eventIds })}
        >
          <span className="flex items-center gap-1.5 font-semibold text-(color:--badge-info-fg)">
            <Bell className="size-4" />
            {d.missed}
          </span>
          <strong className="my-1 block text-lg leading-6">
            {d.count(summary.eventIds.length)}
          </strong>
          <span className="block text-muted-foreground">
            {summary.assets !== undefined && d.assets(summary.assets) + " · "}
            {workspace}
          </span>
          <span className="mt-2 flex flex-wrap items-center justify-between gap-x-2 text-(color:--badge-info-fg)">
            <span className="text-[11px] text-muted-foreground">{d.until}</span>
            {d.open} →
          </span>
        </Notice>
      )}
    </section>
  )
}
