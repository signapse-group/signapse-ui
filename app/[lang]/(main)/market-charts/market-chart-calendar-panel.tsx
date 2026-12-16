"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { ArrowDown, ArrowUp, ChevronDown, LocateFixed, X } from "lucide-react"

import {
  getEconomicCalendarImpactBadgeProps,
  getEconomicCalendarImpactLabel,
  type EconomicCalendarImpactLevel,
} from "@/app/lib/economic-calendar/definitions"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { MarketChartEconomicCalendarEventResponse } from "@/app/lib/market-charts/definitions"
import { CurrencyFlag } from "../economic-calendar/currency-flag"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import {
  getMarketChartCalendarActualDirection,
  getMarketChartCalendarEventKey,
  getMarketChartCalendarEventTimestamp,
  sortMarketChartCalendarEvents,
} from "./market-chart-calendar-helpers"

type CalendarTab = "all" | "upcoming"

interface MarketChartCalendarPanelProps {
  allEvents: MarketChartEconomicCalendarEventResponse[]
  upcomingEvents: MarketChartEconomicCalendarEventResponse[]
  currentTimestamp: number
  selectedImpacts: EconomicCalendarImpactLevel[]
  selectedEventGroup: MarketChartEconomicCalendarEventResponse[]
  countdown?: string
  loading: boolean
  loadError: string | null
  onRefresh: () => void
  onClose: () => void
  onSelectEvent: (event: MarketChartEconomicCalendarEventResponse) => void
}

function groupCalendarRows(
  events: MarketChartEconomicCalendarEventResponse[],
  now: number
) {
  const groups = new Map<
    string,
    Map<string, MarketChartEconomicCalendarEventResponse[]>
  >()
  for (const event of sortMarketChartCalendarEvents(events)) {
    const timestamp = getMarketChartCalendarEventTimestamp(event)
    const timeKey =
      timestamp === null
        ? "unscheduled"
        : String(Math.floor(timestamp / 60000)) +
          (timestamp > now ? "-future" : "")
    const currency = event.currencyCode?.trim().toUpperCase() ?? ""
    const currencies =
      groups.get(timeKey) ??
      new Map<string, MarketChartEconomicCalendarEventResponse[]>()
    const releases = currencies.get(currency) ?? []
    releases.push(event)
    currencies.set(currency, releases)
    groups.set(timeKey, currencies)
  }
  return Array.from(groups.values()).flatMap((currencies) =>
    Array.from(currencies.entries()).flatMap(
      ([currency, releases], currencyIndex) =>
        releases.map((event, index) => ({
          event,
          currency,
          showTime: currencyIndex === 0 && index === 0,
          showCurrency: index === 0,
        }))
    )
  )
}

function getEventTitle(
  event: MarketChartEconomicCalendarEventResponse,
  fallback: string
) {
  return event.title?.trim() || event.type?.trim() || fallback
}

export function MarketChartCalendarPane({
  children,
}: {
  children: React.ReactNode
}) {
  const { dictionary } = useLocalization()
  const pane = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; width: number } | null>(null)
  const [width, setWidth] = useState<number | null>(null)
  const [available, setAvailable] = useState(0)
  const open = !!children
  useEffect(() => {
    const parent = pane.current?.parentElement
    if (!parent) return
    const measure = () => setAvailable(parent.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(parent)
    return () => observer.disconnect()
  }, [open])
  if (!open) return null

  const min = Math.min(300, Math.round(available * 0.46))
  const max = Math.max(min, Math.min(720, available - 340))
  const clamp = (value: number) =>
    Math.min(max, Math.max(min, Math.round(value)))
  const current = clamp(width ?? Math.min(380, available * 0.4))
  const label = dictionary.marketCharts.calendar.resizePanel
  return (
    <div
      ref={pane}
      className="relative h-[min(42vh,30rem)] min-h-64 shrink-0 bg-card max-md:w-full! md:h-full md:min-h-0 md:w-[min(23.75rem,40vw)]"
      style={{ width: available ? current : undefined }}
    >
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-controls="market-chart-calendar-panel"
        aria-label={label}
        title={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={current}
        className="absolute inset-y-0 left-0 z-30 hidden w-3 -translate-x-1/2 cursor-col-resize touch-none items-center justify-center outline-none select-none after:h-9 after:w-1 after:rounded-full after:bg-muted-foreground/40 hover:after:bg-sky-500 focus-visible:after:bg-sky-500 active:after:bg-sky-500 md:flex"
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary) return
          event.preventDefault()
          event.currentTarget.setPointerCapture(event.pointerId)
          drag.current = { x: event.clientX, width: current }
        }}
        onPointerMove={(event) => {
          if (
            !drag.current ||
            !event.currentTarget.hasPointerCapture(event.pointerId)
          )
            return
          setWidth(clamp(drag.current.width + drag.current.x - event.clientX))
        }}
        onLostPointerCapture={() => {
          drag.current = null
        }}
        onDoubleClick={() => setWidth(null)}
        onKeyDown={(event) => {
          let next: number | null
          switch (event.key) {
            case "ArrowLeft":
              next = clamp(current + 16)
              break
            case "ArrowRight":
              next = clamp(current - 16)
              break
            case "Home":
              next = min
              break
            case "End":
              next = max
              break
            case "Enter":
              next = null
              break
            default:
              return
          }
          event.preventDefault()
          event.stopPropagation()
          setWidth(next)
        }}
      />
      {children}
    </div>
  )
}

export function MarketChartCalendarPanel({
  allEvents,
  upcomingEvents,
  currentTimestamp,
  selectedImpacts,
  selectedEventGroup,
  countdown,
  loading,
  loadError,
  onRefresh,
  onClose,
  onSelectEvent,
}: MarketChartCalendarPanelProps) {
  const { dictionary, formatDateTime } = useLocalization()
  const [tab, setTab] = useState<CalendarTab>("all")
  const [expanded, setExpanded] = useState<string[]>([])
  const viewportRef = useRef<HTMLDivElement>(null)
  const nowRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const rows = useMemo(
    () =>
      groupCalendarRows(
        tab === "all" ? allEvents : upcomingEvents,
        currentTimestamp
      ),
    [allEvents, tab, upcomingEvents, currentTimestamp]
  )
  const hasCachedEvents = allEvents.length > 0
  const selectedKeys = new Set(
    selectedEventGroup.map(getMarketChartCalendarEventKey)
  )
  useEffect(() => {
    if (selectedEventGroup.length) {
      panelRef.current
        ?.querySelector<HTMLElement>('[data-event-key][aria-pressed="true"]')
        ?.scrollIntoView?.({ block: "nearest" })
    }
  }, [selectedEventGroup, tab])
  function getDayLabel(timestamp: number | null) {
    if (timestamp === null) {
      return dictionary.economicCalendar.unscheduledGroup
    }

    const date = new Date(timestamp)
    const today = new Date(currentTimestamp)
    const sameDay =
      date.getFullYear() === today.getFullYear() &&
      date.getMonth() === today.getMonth() &&
      date.getDate() === today.getDate()
    const dateLabel = formatDateTime(
      timestamp,
      {
        weekday: "short",
        month: "short",
        day: "numeric",
        ...(date.getFullYear() === today.getFullYear()
          ? {}
          : { year: "numeric" as const }),
      },
      dictionary.marketCharts.format.notAvailable
    )

    return sameDay
      ? `${dictionary.economicCalendar.today}, ${formatDateTime(
          timestamp,
          { month: "short", day: "numeric" },
          dictionary.marketCharts.format.notAvailable
        )}`
      : dateLabel
  }

  function renderEvent(
    { event, currency, showTime, showCurrency }: (typeof rows)[number],
    lastInGroup: boolean
  ) {
    const eventKey = getMarketChartCalendarEventKey(event)
    const timestamp = getMarketChartCalendarEventTimestamp(event)
    const direction = getMarketChartCalendarActualDirection(
      event.actualValue,
      event.forecastValue
    )
    const values = [
      {
        key: "actualValue",
        label: dictionary.marketCharts.calendar.actual,
        value: event.actualValue,
      },
      {
        key: "forecastValue",
        label: dictionary.marketCharts.calendar.forecast,
        value: event.forecastValue,
      },
      {
        key: "previousValue",
        label: dictionary.marketCharts.calendar.previous,
        value: event.previousValue,
      },
    ]

    const selected = selectedKeys.has(eventKey)
    const open = expanded.includes(eventKey)
    const title = getEventTitle(
      event,
      dictionary.marketCharts.calendar.eventFallback
    )
    return (
      <article
        key={eventKey}
        className={cn(
          "relative",
          lastInGroup
            ? "border-b"
            : "after:ml-20 after:block after:h-px after:bg-border",
          !selected && "hover:bg-muted/60",
          selected &&
            "bg-sky-500/10 text-sky-700 shadow-[inset_3px_0_currentColor] dark:text-sky-400"
        )}
      >
        <button
          type="button"
          aria-pressed={selected}
          data-testid="market-chart-calendar-event-row"
          data-event-key={eventKey}
          className="grid w-full scroll-mt-6 grid-cols-[3.5rem_minmax(0,1fr)] items-start gap-2 px-4 py-2.5 text-left text-sm leading-5 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          onClick={() => onSelectEvent(event)}
        >
          <span
            className={cn(
              "flex flex-col gap-1 font-normal wrap-anywhere tabular-nums",
              !selected && "text-muted-foreground"
            )}
          >
            <span className={showTime ? undefined : "sr-only"}>
              {timestamp === null
                ? dictionary.economicCalendar.scheduledTimeUnavailable
                : formatDateTime(
                    timestamp,
                    { hour: "2-digit", minute: "2-digit", hour12: false },
                    dictionary.marketCharts.format.notAvailable
                  )}
            </span>
            <span
              className={
                showCurrency
                  ? "flex items-center gap-1 text-[11px] leading-4 font-normal text-muted-foreground"
                  : "sr-only"
              }
            >
              {showCurrency && <CurrencyFlag compact code={currency} />}{" "}
              {currency}
            </span>
          </span>
          <span className="min-w-0 text-foreground">
            <span className="flex items-start justify-between gap-2 pr-8">
              <span className="min-w-0 font-semibold wrap-anywhere">
                {title}
              </span>
              {event.impact?.trim() ? (
                <Badge {...getEconomicCalendarImpactBadgeProps(event.impact)}>
                  {getEconomicCalendarImpactLabel(event.impact, dictionary)}
                </Badge>
              ) : null}
            </span>
            <span className="grid grid-cols-3 gap-1 pt-1">
              {values.map((item) => {
                const value = item.value?.trim() || "—"
                const valueTone =
                  item.key === "actualValue"
                    ? direction === "higher"
                      ? "text-green-600 dark:text-green-400"
                      : direction === "lower"
                        ? "text-red-600 dark:text-red-400"
                        : "text-foreground"
                    : "text-foreground"

                return (
                  <span key={item.key} className="min-w-0">
                    <span className="block text-xs text-muted-foreground">
                      {item.label}
                    </span>
                    <span
                      className={cn(
                        "flex max-w-full items-center gap-0.5 text-sm leading-5 font-medium wrap-anywhere tabular-nums",
                        valueTone
                      )}
                    >
                      {item.key === "actualValue" && direction ? (
                        <>
                          <span className="sr-only">
                            {direction === "higher"
                              ? dictionary.marketCharts.calendar
                                  .higherThanForecast
                              : dictionary.marketCharts.calendar
                                  .lowerThanForecast}
                          </span>
                          <span
                            aria-hidden="true"
                            data-icon=""
                            className="inline-flex shrink-0"
                          >
                            {direction === "higher" ? (
                              <ArrowUp className="size-3" />
                            ) : (
                              <ArrowDown className="size-3" />
                            )}
                          </span>
                        </>
                      ) : null}
                      {value}
                    </span>
                  </span>
                )
              })}
            </span>
          </span>
        </button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute top-1.5 right-1.5 text-muted-foreground"
          aria-expanded={open}
          aria-label={
            dictionary.marketCharts.calendar.descriptionLabel + " · " + title
          }
          onClick={() => {
            setExpanded((keys) =>
              open
                ? keys.filter((key) => key !== eventKey)
                : [...keys, eventKey]
            )
            if (!open && !selected) onSelectEvent(event)
          }}
        >
          <ChevronDown className={cn("size-4", open && "rotate-180")} />
        </Button>
        {open && (
          <p className="pr-4 pb-3 pl-20 text-xs leading-[18px] wrap-anywhere whitespace-pre-wrap text-muted-foreground">
            {event.description?.trim() || dictionary.common.notAvailable}
          </p>
        )}
      </article>
    )
  }

  function renderEventList() {
    if (!selectedImpacts.length) {
      return (
        <p className="p-4 text-sm text-muted-foreground" role="status">
          {dictionary.marketCharts.calendar.noSelectedImpacts}
        </p>
      )
    }

    if (!rows.length && loading) {
      return (
        <p className="p-4 text-sm text-muted-foreground" role="status">
          {dictionary.marketCharts.calendar.loadingEvents}
        </p>
      )
    }

    if (!rows.length) {
      return (
        <p className="p-4 text-sm text-muted-foreground" role="status">
          {tab === "upcoming"
            ? dictionary.marketCharts.calendar.noUpcomingEvents
            : dictionary.marketCharts.calendar.noLoadedEvents}
        </p>
      )
    }

    const nowIndex = rows.findIndex(({ event }) => {
      const timestamp = getMarketChartCalendarEventTimestamp(event)

      return timestamp === null || timestamp > currentTimestamp
    })
    const items: React.ReactNode[] = []
    let previousDay: string | null = null

    const nowRow = (
      <div
        key="now"
        ref={nowRef}
        data-testid="market-chart-calendar-now"
        className="flex h-5 items-center gap-2 bg-sky-500/10 px-4 text-[10px] leading-[14px] font-medium text-sky-700 dark:text-sky-400"
      >
        <span className="rounded-full bg-sky-400 px-1.5 py-px text-sky-950">
          ● {dictionary.marketCharts.calendar.now} ·{" "}
          {formatDateTime(
            currentTimestamp,
            { hour: "2-digit", minute: "2-digit", hour12: false },
            dictionary.marketCharts.format.notAvailable
          )}
        </span>
        <Separator className="flex-1 bg-current" />
        {countdown && (
          <span>
            {dictionary.marketCharts.calendar.remainingLabel} {countdown}
          </span>
        )}
      </div>
    )
    rows.forEach((row, index) => {
      const { event } = row
      if (index === nowIndex) items.push(nowRow)
      const timestamp = getMarketChartCalendarEventTimestamp(event)
      const date = timestamp === null ? null : new Date(timestamp)
      const dayKey = date
        ? `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
        : "unscheduled"

      if (dayKey !== previousDay) {
        items.push(
          <h3
            key={`day-${dayKey}`}
            className="sticky top-0 z-[1] flex h-6 items-center bg-muted px-4 text-xs font-medium text-foreground/75"
          >
            {getDayLabel(timestamp)}
          </h3>
        )
        previousDay = dayKey
      }

      items.push(renderEvent(row, rows[index + 1]?.showTime ?? true))
    })

    if (nowIndex === -1) items.push(nowRow)
    return <div className="flex min-w-0 flex-col">{items}</div>
  }

  return (
    <section
      ref={panelRef}
      id="market-chart-calendar-panel"
      data-testid="market-chart-calendar-panel"
      aria-label={dictionary.marketCharts.calendar.legendLabel}
      className="flex h-full min-h-0 min-w-0 flex-col border-t bg-card min-[768px]:border-t-0 min-[768px]:border-l"
    >
      <Tabs
        value={tab}
        onValueChange={(value) => {
          if (value === "all" || value === "upcoming") {
            setTab(value)
          }
        }}
        className="min-h-0 flex-1 gap-0"
      >
        <header className="flex h-10 shrink-0 items-center justify-between border-b pr-1 pl-4">
          <TabsList
            variant="line"
            aria-label={dictionary.marketCharts.calendar.listModes}
            className="gap-3 p-0 [&_button]:flex-none [&_button]:px-0 [&_button]:after:hidden"
          >
            <TabsTrigger value="all">
              {dictionary.marketCharts.calendar.allEvents}
            </TabsTrigger>
            <TabsTrigger value="upcoming">
              {dictionary.marketCharts.calendar.upcoming}
            </TabsTrigger>
          </TabsList>
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={!rows.length || !selectedImpacts.length}
              className="text-sky-500 hover:text-sky-500"
              title={dictionary.marketCharts.calendar.locateNow}
              aria-label={dictionary.marketCharts.calendar.locateNow}
              onClick={() => {
                const viewport = viewportRef.current
                const now = nowRef.current
                if (!viewport || !now) return
                viewport.scrollTo({
                  top:
                    viewport.scrollTop +
                    now.getBoundingClientRect().top -
                    viewport.getBoundingClientRect().top -
                    (viewport.clientHeight - now.offsetHeight) / 2,
                  behavior: window.matchMedia(
                    "(prefers-reduced-motion: reduce)"
                  ).matches
                    ? "instant"
                    : "smooth",
                })
              }}
            >
              <LocateFixed aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={dictionary.common.close}
              onClick={onClose}
            >
              <X aria-hidden="true" />
            </Button>
          </div>
        </header>
        {loadError ? (
          <div
            role={hasCachedEvents ? "status" : "alert"}
            className={cn(
              "flex items-center justify-between gap-2 border-b px-3 py-2 text-xs",
              hasCachedEvents ? "text-muted-foreground" : "text-destructive"
            )}
          >
            <span className="min-w-0 break-words">
              {hasCachedEvents
                ? dictionary.marketCharts.calendar.stale
                : loadError}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={onRefresh}
            >
              {dictionary.marketCharts.calendar.retry}
            </Button>
          </div>
        ) : null}
        <TabsContent value={tab} className="min-h-0 flex-1">
          <ScrollArea
            className="h-full min-h-0"
            viewportProps={{ ref: viewportRef }}
          >
            {renderEventList()}
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </section>
  )
}
