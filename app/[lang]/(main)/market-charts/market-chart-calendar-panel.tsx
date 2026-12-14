"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowDown,
  ArrowUp,
  RefreshCw,
  SlidersHorizontal,
  X,
} from "lucide-react"

import {
  ECONOMIC_CALENDAR_IMPACT_LEVELS,
  getEconomicCalendarImpactBadgeProps,
  getEconomicCalendarImpactLabel,
  type EconomicCalendarImpactLevel,
} from "@/app/lib/economic-calendar/definitions"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { MarketChartEconomicCalendarEventResponse } from "@/app/lib/market-charts/definitions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field"
import { Popover, PopoverTrigger } from "@/components/ui/popover"
import { PopoverContentInOverlay } from "@/components/ui/popover-content-in-overlay"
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
import { MarketChartCalendarEventList } from "./market-chart-canvas"

type CalendarTab = "all" | "upcoming"

interface MarketChartCalendarPanelProps {
  allEvents: MarketChartEconomicCalendarEventResponse[]
  upcomingEvents: MarketChartEconomicCalendarEventResponse[]
  currentTimestamp: number
  selectedImpacts: EconomicCalendarImpactLevel[]
  selectedEvent: MarketChartEconomicCalendarEventResponse | null
  selectedEventGroup: MarketChartEconomicCalendarEventResponse[]
  selectedEventKey: string | null
  detailInChart: boolean
  loading: boolean
  refreshing: boolean
  loadError: string | null
  onImpactChange: (
    impact: EconomicCalendarImpactLevel,
    checked: boolean
  ) => void
  onRefresh: () => void
  onClose: () => void
  onBackToList: () => void
  onSelectEvent: (
    event: MarketChartEconomicCalendarEventResponse,
    groupEvents?: MarketChartEconomicCalendarEventResponse[]
  ) => void
}

function getEventTitle(
  event: MarketChartEconomicCalendarEventResponse,
  fallback: string
) {
  return event.title?.trim() || event.type?.trim() || fallback
}

export function MarketChartCalendarPanel({
  allEvents,
  upcomingEvents,
  currentTimestamp,
  selectedImpacts,
  selectedEvent,
  selectedEventGroup,
  selectedEventKey,
  detailInChart,
  loading,
  refreshing,
  loadError,
  onImpactChange,
  onRefresh,
  onClose,
  onBackToList,
  onSelectEvent,
}: MarketChartCalendarPanelProps) {
  const { dictionary, formatDateTime } = useLocalization()
  const [tab, setTab] = useState<CalendarTab>("all")
  const [filterOpen, setFilterOpen] = useState(false)
  const panelRef = useRef<HTMLElement>(null)
  const detailBackButtonRef = useRef<HTMLButtonElement>(null)
  const focusOriginRef = useRef<HTMLElement | null>(null)
  const focusOriginEventKeyRef = useRef<string | null>(null)
  const wasDetailOpenRef = useRef(false)
  const events = useMemo(
    () =>
      sortMarketChartCalendarEvents(tab === "all" ? allEvents : upcomingEvents),
    [allEvents, tab, upcomingEvents]
  )
  const hasCachedEvents = allEvents.length > 0
  const showDetail = Boolean(selectedEvent && !detailInChart)
  const impactSummary = selectedImpacts
    .map(
      (impact) => dictionary.marketCharts.controls.impactOptionLabels[impact]
    )
    .join(", ")

  useEffect(() => {
    if (showDetail && !wasDetailOpenRef.current) {
      if (
        !focusOriginRef.current &&
        document.activeElement instanceof HTMLElement
      ) {
        focusOriginRef.current = document.activeElement
        focusOriginEventKeyRef.current =
          document.activeElement.dataset.eventKey ?? null
      }
      detailBackButtonRef.current?.focus()
    } else if (!showDetail && wasDetailOpenRef.current) {
      const focusOrigin = focusOriginRef.current
      const eventKey = focusOriginEventKeyRef.current
      const eventRow = eventKey
        ? Array.from(
            panelRef.current?.querySelectorAll<HTMLButtonElement>(
              "[data-event-key]"
            ) ?? []
          ).find((row) => row.dataset.eventKey === eventKey)
        : undefined
      const activeTab = panelRef.current?.querySelector<HTMLButtonElement>(
        '[role="tab"][aria-selected="true"]'
      )

      if (focusOrigin?.isConnected) {
        focusOrigin.focus()
      } else {
        ;(eventRow ?? activeTab)?.focus()
      }

      focusOriginRef.current = null
      focusOriginEventKeyRef.current = null
    }

    wasDetailOpenRef.current = showDetail
  }, [showDetail])

  function handleSelectEvent(
    event: MarketChartEconomicCalendarEventResponse,
    groupEvents?: MarketChartEconomicCalendarEventResponse[]
  ) {
    if (!showDetail && document.activeElement instanceof HTMLElement) {
      focusOriginRef.current = document.activeElement
      focusOriginEventKeyRef.current =
        document.activeElement.dataset.eventKey ?? null
    }

    onSelectEvent(event, groupEvents)
  }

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

  function renderEvent(event: MarketChartEconomicCalendarEventResponse) {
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

    return (
      <button
        key={eventKey}
        type="button"
        aria-pressed={selectedEventKey === eventKey}
        data-testid="market-chart-calendar-event-row"
        data-event-key={eventKey}
        className={cn(
          "flex min-h-11 w-full flex-col gap-2 border-b px-3 py-3 text-left transition-colors outline-none hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          selectedEventKey === eventKey && "bg-muted/70"
        )}
        onClick={() => handleSelectEvent(event, [event])}
      >
        <span className="flex min-w-0 items-start justify-between gap-2">
          <span className="flex min-w-0 flex-col gap-1">
            <span className="text-xs text-muted-foreground tabular-nums">
              {timestamp === null
                ? dictionary.economicCalendar.scheduledTimeUnavailable
                : formatDateTime(
                    timestamp,
                    { hour: "2-digit", minute: "2-digit" },
                    dictionary.marketCharts.format.notAvailable
                  )}
            </span>
            <span className="text-sm font-semibold break-words text-foreground">
              {getEventTitle(
                event,
                dictionary.marketCharts.calendar.eventFallback
              )}
            </span>
          </span>
          {event.impact?.trim() ? (
            <Badge {...getEconomicCalendarImpactBadgeProps(event.impact)}>
              {getEconomicCalendarImpactLabel(event.impact, dictionary)}
            </Badge>
          ) : null}
        </span>
        <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {event.currencyCode?.trim() ? (
            <span>{event.currencyCode.trim()}</span>
          ) : null}
          {event.status ? (
            <Badge
              variant={event.status === "AVAILABLE" ? "secondary" : "outline"}
            >
              {dictionary.marketCharts.calendar.statusLabels[event.status]}
            </Badge>
          ) : null}
        </span>
        <span className="grid grid-cols-3 gap-2">
          {values.map((item) => {
            const value = item.value?.trim() || dictionary.common.notAvailable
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
                    "inline-flex min-h-5 items-center gap-0.5 text-sm font-medium break-words tabular-nums",
                    valueTone
                  )}
                >
                  {item.key === "actualValue" && direction ? (
                    <>
                      <span className="sr-only">
                        {direction === "higher"
                          ? dictionary.marketCharts.calendar.higherThanForecast
                          : dictionary.marketCharts.calendar.lowerThanForecast}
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
      </button>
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

    if (!events.length && loading) {
      return (
        <p className="p-4 text-sm text-muted-foreground" role="status">
          {dictionary.marketCharts.calendar.loadingEvents}
        </p>
      )
    }

    if (!events.length) {
      return (
        <p className="p-4 text-sm text-muted-foreground" role="status">
          {tab === "upcoming"
            ? dictionary.marketCharts.calendar.noUpcomingEvents
            : dictionary.marketCharts.calendar.noLoadedEvents}
        </p>
      )
    }

    const nowIndex = events.findIndex((event) => {
      const timestamp = getMarketChartCalendarEventTimestamp(event)

      return timestamp === null || timestamp > currentTimestamp
    })
    const items: React.ReactNode[] = []
    let previousDay: string | null = null

    events.forEach((event, index) => {
      if (index === nowIndex) {
        items.push(
          <div
            key="now"
            data-testid="market-chart-calendar-now"
            className="sticky z-[1] flex h-8 items-center gap-2 bg-background px-3 text-xs font-medium text-sky-700 dark:text-sky-300"
          >
            <span className="rounded-full bg-sky-500 px-2 py-0.5 text-sky-950">
              {dictionary.marketCharts.calendar.now}
            </span>
            <Separator className="flex-1 bg-sky-500/60" />
          </div>
        )
      }

      const timestamp = getMarketChartCalendarEventTimestamp(event)
      const date = timestamp === null ? null : new Date(timestamp)
      const dayKey = date
        ? `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
        : "unscheduled"

      if (dayKey !== previousDay) {
        items.push(
          <h3
            key={`day-${dayKey}`}
            className="sticky top-0 z-[1] border-y bg-muted px-3 py-1.5 text-xs font-semibold text-foreground"
          >
            {getDayLabel(timestamp)}
          </h3>
        )
        previousDay = dayKey
      }

      items.push(renderEvent(event))
    })

    if (nowIndex === -1 && events.length) {
      items.push(
        <div
          key="now"
          data-testid="market-chart-calendar-now"
          className="sticky z-[1] flex h-8 items-center gap-2 bg-background px-3 text-xs font-medium text-sky-700 dark:text-sky-300"
        >
          <span className="rounded-full bg-sky-500 px-2 py-0.5 text-sky-950">
            {dictionary.marketCharts.calendar.now}
          </span>
          <Separator className="flex-1 bg-sky-500/60" />
        </div>
      )
    }

    return <div className="flex min-w-0 flex-col">{items}</div>
  }

  return (
    <section
      ref={panelRef}
      id="market-chart-calendar-panel"
      data-testid="market-chart-calendar-panel"
      aria-label={dictionary.marketCharts.calendar.legendLabel}
      className="flex min-h-0 min-w-0 flex-col border-t bg-background min-[768px]:border-t-0 min-[768px]:border-l"
    >
      <header className="flex min-h-12 items-center justify-between gap-2 border-b px-3 py-2">
        <h2 className="min-w-0 truncate text-sm font-semibold">
          {dictionary.marketCharts.calendar.legendLabel}
        </h2>
        <div className="flex shrink-0 items-center gap-1">
          <Popover open={filterOpen} onOpenChange={setFilterOpen}>
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={dictionary.marketCharts.calendar.filterImpacts}
                />
              }
            >
              <SlidersHorizontal data-icon="inline-start" />
              <span className="max-w-24 truncate text-xs">
                {impactSummary ||
                  dictionary.marketCharts.calendar.filterImpacts}
              </span>
            </PopoverTrigger>
            <PopoverContentInOverlay
              align="end"
              className="w-[min(18rem,calc(100vw_-_1.5rem))]"
            >
              <FieldSet className="gap-2">
                <FieldLegend variant="label">
                  {dictionary.marketCharts.calendar.filterImpacts}
                </FieldLegend>
                <FieldGroup className="gap-1">
                  {ECONOMIC_CALENDAR_IMPACT_LEVELS.map((impact) => {
                    const id = `market-chart-calendar-panel-impact-${impact.toLowerCase()}`

                    return (
                      <Field
                        key={impact}
                        orientation="horizontal"
                        className="min-h-11"
                      >
                        <Checkbox
                          id={id}
                          checked={selectedImpacts.includes(impact)}
                          onCheckedChange={(checked) =>
                            onImpactChange(impact, checked === true)
                          }
                        />
                        <FieldLabel htmlFor={id}>
                          {
                            dictionary.marketCharts.controls.impactOptionLabels[
                              impact
                            ]
                          }
                        </FieldLabel>
                      </Field>
                    )
                  })}
                </FieldGroup>
              </FieldSet>
            </PopoverContentInOverlay>
          </Popover>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={dictionary.marketCharts.calendar.refreshCalendar}
            onClick={onRefresh}
          >
            <RefreshCw
              aria-hidden="true"
              className={refreshing ? "motion-safe:animate-spin" : undefined}
            />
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

      {showDetail && selectedEvent ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          <Button
            ref={detailBackButtonRef}
            type="button"
            variant="ghost"
            size="sm"
            className="mb-2 min-h-11"
            onClick={onBackToList}
          >
            {dictionary.marketCharts.calendar.backToList}
          </Button>
          <MarketChartCalendarEventList
            events={
              selectedEventGroup.length ? selectedEventGroup : [selectedEvent]
            }
            selectedEventKey={selectedEventKey}
            onSelectEvent={handleSelectEvent}
          />
        </div>
      ) : (
        <>
          <Tabs
            value={tab}
            onValueChange={(value) => {
              if (value === "all" || value === "upcoming") setTab(value)
            }}
            className="min-h-0 flex-1 gap-0"
          >
            <TabsList
              variant="line"
              aria-label={dictionary.marketCharts.calendar.listModes}
              className="h-10 w-full justify-start rounded-none border-b px-3"
            >
              <TabsTrigger value="all">
                {dictionary.marketCharts.calendar.allEvents}
              </TabsTrigger>
              <TabsTrigger value="upcoming">
                {dictionary.marketCharts.calendar.upcoming}
              </TabsTrigger>
            </TabsList>
            <TabsContent value={tab} className="min-h-0 flex-1">
              <ScrollArea className="h-full min-h-0">
                {renderEventList()}
              </ScrollArea>
            </TabsContent>
          </Tabs>
        </>
      )}
    </section>
  )
}
