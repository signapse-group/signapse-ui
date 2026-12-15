"use client"

import {
  AU,
  CA,
  CH,
  CN,
  EU,
  GB,
  JP,
  NZ,
  US,
} from "country-flag-icons/react/3x2"
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LocateFixed,
} from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  Fragment,
  useEffect,
  useMemo,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  useTransition,
  type MouseEvent as ReactMouseEvent,
} from "react"
import { LocalizedLink as Link } from "@/components/localized-link"

import { useLocalization } from "@/app/lib/i18n/provider"
import {
  EconomicCalendarListResponse,
  formatEconomicCalendarValue,
  getEconomicCalendarImpactLevel,
  getEconomicCalendarImpactLabel,
  getEconomicCalendarStatusLabel,
} from "@/app/lib/economic-calendar/definitions"
import {
  AppListToolbar,
  AppListToolbarLeading,
  AppListToolbarTrailing,
} from "@/components/app-list-toolbar"
import {
  AppListTable,
  AppListTableHead,
  AppListTableHeaderRow,
} from "@/components/app-list-table"
import { SortSelect } from "@/components/sort-select"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"

import { EconomicCalendarFilters } from "./economic-calendar-filters"
import { EconomicCalendarSearch } from "./economic-calendar-search"
import { EconomicCalendarSyncButton } from "./economic-calendar-sync-button"
import {
  ECONOMIC_CALENDAR_FILTER_PARAMS,
  EconomicCalendarDateState,
  type EconomicCalendarScheduledSort,
  addUtc7Days,
  buildEconomicCalendarEntryPath,
  buildEconomicCalendarListPath,
  formatUtc7DayTimestamp,
  formatUtc7TimeLabel,
  getUtc7DateKey,
  getUtc7DateKeyFromTimestamp,
  getUtc7TimeKeyFromTimestamp,
} from "./economic-calendar-date"

interface EconomicCalendarListProps {
  dateState: EconomicCalendarDateState
  economicCalendarEntries: EconomicCalendarListResponse[]
  sort: EconomicCalendarScheduledSort
}

interface EconomicCalendarCurrencyGroup {
  entries: EconomicCalendarListResponse[]
  key: string
  label: string
}

interface EconomicCalendarTimeGroup {
  currencyGroups: EconomicCalendarCurrencyGroup[]
  key: string
  label: string
}

interface EconomicCalendarDayGroup {
  dateKey: string
  key: string
  label: string
  timeGroups: EconomicCalendarTimeGroup[]
}

type DateTimeFormatter = ReturnType<typeof useLocalization>["formatDateTime"]
const CALENDAR_TIME_ZONE = "Asia/Ho_Chi_Minh"
const READING_POSITION_KEY = "economic-calendar-reading-position"
const flagProps = {
  "aria-hidden": true,
  preserveAspectRatio: "xMidYMid slice",
  className: "size-4 shrink-0 rounded-full ring-1 ring-border md:size-[18px]",
} as const
const CURRENCY_FLAGS = new Map(
  Object.entries({
    AUD: <AU {...flagProps} />,
    CAD: <CA {...flagProps} />,
    CHF: <CH {...flagProps} />,
    CNY: <CN {...flagProps} />,
    EUR: <EU {...flagProps} />,
    GBP: <GB {...flagProps} />,
    JPY: <JP {...flagProps} />,
    NZD: <NZ {...flagProps} />,
    USD: <US {...flagProps} />,
  })
)

interface ReadingPosition {
  entryId: string
  focusId: string
  listPath: string
  scrollY: number
}

function subscribeToMinute(callback: () => void) {
  let timeoutId: number

  function scheduleNextMinute() {
    const delay = 60_000 - (Date.now() % 60_000)
    timeoutId = window.setTimeout(() => {
      scheduleNextMinute()
      callback()
    }, delay)
  }

  scheduleNextMinute()

  return () => window.clearTimeout(timeoutId)
}

function getMinuteSnapshot() {
  return Math.floor(Date.now() / 60_000)
}

function getServerMinuteSnapshot() {
  return 0
}

function useCurrentMinuteDate() {
  const minute = useSyncExternalStore(
    subscribeToMinute,
    getMinuteSnapshot,
    getServerMinuteSnapshot
  )

  return useMemo(
    () => (minute > 0 ? new Date(minute * 60_000) : null),
    [minute]
  )
}

function updateDateQuery(
  searchParams: URLSearchParams,
  date: string,
  todayDate: string
) {
  const params = new URLSearchParams(searchParams)

  if (date === todayDate) {
    params.delete("date")
  } else {
    params.set("date", date)
  }
  params.delete("page")
  params.delete("size")
  params.delete("week")

  return params
}

function getEconomicCalendarListPath(
  searchParams: URLSearchParams,
  selectedDate: string
) {
  return buildEconomicCalendarListPath({
    ...Object.fromEntries(searchParams.entries()),
    date: searchParams.get("date") ?? selectedDate,
  })
}

function rememberReadingPosition(
  event: ReactMouseEvent<HTMLAnchorElement>,
  listPath: string
) {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return
  }

  const { currentTarget } = event
  const entryId = currentTarget.dataset.economicCalendarEntryId

  if (!entryId) {
    return
  }

  try {
    window.sessionStorage.setItem(
      READING_POSITION_KEY,
      JSON.stringify({
        entryId,
        focusId: currentTarget.id,
        listPath,
        scrollY: window.scrollY,
      } satisfies ReadingPosition)
    )
  } catch {
    // Storage can be unavailable; navigation still works without restoration.
  }
}

function useRestoreReadingPosition(listPath: string) {
  useEffect(() => {
    let savedPosition: ReadingPosition | null = null

    try {
      const storedPosition = window.sessionStorage.getItem(READING_POSITION_KEY)
      const parsedPosition = storedPosition
        ? (JSON.parse(storedPosition) as Partial<ReadingPosition>)
        : null

      if (
        parsedPosition &&
        typeof parsedPosition.entryId === "string" &&
        typeof parsedPosition.focusId === "string" &&
        typeof parsedPosition.listPath === "string" &&
        typeof parsedPosition.scrollY === "number" &&
        Number.isFinite(parsedPosition.scrollY)
      ) {
        savedPosition = parsedPosition as ReadingPosition
      }
      window.sessionStorage.removeItem(READING_POSITION_KEY)
    } catch {
      return
    }

    if (!savedPosition || savedPosition.listPath !== listPath) {
      return
    }

    const position = savedPosition
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: Math.max(0, position.scrollY), behavior: "auto" })
      const visibleTargets = Array.from(
        document.querySelectorAll<HTMLElement>(
          "[data-economic-calendar-entry-id]"
        )
      ).filter(
        (target) =>
          target.dataset.economicCalendarEntryId === position.entryId &&
          target.getClientRects().length > 0
      )
      const focusTarget =
        visibleTargets.find((target) => target.id === position.focusId) ??
        visibleTargets[0]

      focusTarget?.focus({ preventScroll: true })
    })
  }, [listPath])
}

function formatCurrency(value: string | null | undefined, fallback: string) {
  return value?.trim().toUpperCase() || fallback
}

function getEntryTitle(entry: EconomicCalendarListResponse, fallback: string) {
  return formatEconomicCalendarValue(entry.title, fallback)
}

function getScheduledDayLabel(
  dateKey: string,
  formatDateTime: DateTimeFormatter,
  fallback: string
) {
  return formatDateTime(
    formatUtc7DayTimestamp(dateKey),
    {
      timeZone: CALENDAR_TIME_ZONE,
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "long",
    },
    fallback
  )
}

function createDayGroup(
  dateKey: string,
  label: string
): EconomicCalendarDayGroup {
  return {
    dateKey,
    key: dateKey,
    label,
    timeGroups: [],
  }
}

function getOrCreateTimeGroup(
  dayGroup: EconomicCalendarDayGroup,
  key: string,
  label: string
) {
  const existingGroup = dayGroup.timeGroups.find((group) => group.key === key)

  if (existingGroup) {
    return existingGroup
  }

  const group: EconomicCalendarTimeGroup = {
    currencyGroups: [],
    key,
    label,
  }

  dayGroup.timeGroups.push(group)

  return group
}

function getOrCreateCurrencyGroup(
  timeGroup: EconomicCalendarTimeGroup,
  key: string,
  label: string
) {
  const existingGroup = timeGroup.currencyGroups.find(
    (group) => group.key === key
  )

  if (existingGroup) {
    return existingGroup
  }

  const group: EconomicCalendarCurrencyGroup = {
    entries: [],
    key,
    label,
  }

  timeGroup.currencyGroups.push(group)

  return group
}

function groupEconomicCalendarEntries(
  entries: EconomicCalendarListResponse[],
  formatDateTime: DateTimeFormatter,
  dateState: EconomicCalendarDateState,
  dayFallback: string,
  timeFallback: string,
  currencyFallback: string
): EconomicCalendarDayGroup[] {
  const selectedGroup = createDayGroup(
    dateState.selectedDate,
    getScheduledDayLabel(dateState.selectedDate, formatDateTime, dayFallback)
  )
  const groups = new Map<string, EconomicCalendarDayGroup>()

  groups.set(dateState.selectedDate, selectedGroup)

  for (const entry of entries) {
    const dateKey =
      getUtc7DateKeyFromTimestamp(entry.scheduledAt) ?? dateState.selectedDate
    const dayGroup = groups.get(dateKey) ?? selectedGroup

    const timeKey =
      getUtc7TimeKeyFromTimestamp(entry.scheduledAt) ?? "unscheduled-time"
    const timeLabel = timeKey === "unscheduled-time" ? timeFallback : timeKey
    const currencyKey = formatCurrency(entry.currencyCode, "unavailable")
    const currencyLabel =
      currencyKey === "unavailable" ? currencyFallback : currencyKey
    const timeGroup = getOrCreateTimeGroup(dayGroup, timeKey, timeLabel)
    const currencyGroup = getOrCreateCurrencyGroup(
      timeGroup,
      currencyKey,
      currencyLabel
    )

    currencyGroup.entries.push(entry)
  }

  return [selectedGroup]
}

function getTimeGroupRowCount(timeGroup: EconomicCalendarTimeGroup) {
  return timeGroup.currencyGroups.reduce(
    (count, currencyGroup) => count + currencyGroup.entries.length,
    0
  )
}

function shouldRenderCurrentTimeLineBeforeGroup(
  timeGroup: EconomicCalendarTimeGroup,
  nowTimeKey: string,
  sort: EconomicCalendarScheduledSort
) {
  if (timeGroup.key === "unscheduled-time") {
    return false
  }

  return sort === "scheduledAt_desc"
    ? timeGroup.key < nowTimeKey
    : timeGroup.key > nowTimeKey
}

function MissingValue() {
  return <span className="font-normal text-muted-foreground">-</span>
}

function ImpactBadge({ entry }: { entry: EconomicCalendarListResponse }) {
  const { dictionary } = useLocalization()
  if (!entry.impact?.trim()) return <MissingValue />
  const level = getEconomicCalendarImpactLevel(entry.impact)
  return (
    <Badge
      variant={
        level
          ? ({ HIGH: "destructive", MEDIUM: "emerging", LOW: "info" } as const)[
              level
            ]
          : "outline"
      }
      className={
        level === "HIGH"
          ? "text-negative-action dark:text-destructive"
          : undefined
      }
    >
      {getEconomicCalendarImpactLabel(entry.impact, dictionary)}
    </Badge>
  )
}

function StatusBadge({ entry }: { entry: EconomicCalendarListResponse }) {
  const { dictionary } = useLocalization()
  return (
    <Badge
      variant={
        entry.status === "AVAILABLE"
          ? "success"
          : entry.status === "PENDING"
            ? "warning"
            : "outline"
      }
    >
      {getEconomicCalendarStatusLabel(entry.status, dictionary)}
    </Badge>
  )
}

function getComparableValue(value: string | null | undefined) {
  const formatted = formatEconomicCalendarValue(value, "")

  if (!formatted || formatted.toUpperCase() === "N/A") {
    return null
  }

  const match = formatted.match(
    /^([^\d+-]*)([+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+))(.*)$/
  )

  if (!match || /[0-9]/.test(match[3]) || /[−–]/.test(match[1])) {
    return null
  }

  const numeric = Number(match[2].replace(/,/g, ""))

  return Number.isFinite(numeric)
    ? {
        unit: `${match[1]} ${match[3]}`
          .trim()
          .replace(/\s+/g, " ")
          .toUpperCase(),
        value: numeric,
      }
    : null
}

function compareActualWithForecast(
  actual: string | null | undefined,
  forecast: string | null | undefined
) {
  const actualValue = getComparableValue(actual)
  const forecastValue = getComparableValue(forecast)

  if (
    !actualValue ||
    !forecastValue ||
    actualValue.unit !== forecastValue.unit
  ) {
    return 0
  }

  return Math.sign(actualValue.value - forecastValue.value)
}

function Metric({
  value,
  forecast,
  actual = false,
}: {
  value: string | null | undefined
  forecast?: string | null
  actual?: boolean
}) {
  const formatted = formatEconomicCalendarValue(value, "")
  if (!formatted || formatted.toUpperCase() === "N/A") return <MissingValue />
  const comparison = actual ? compareActualWithForecast(value, forecast) : 0

  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-0.5 wrap-anywhere whitespace-normal tabular-nums",
        actual && "font-semibold",
        comparison > 0 && "text-(color:--badge-success-fg)",
        comparison < 0 && "text-negative-action dark:text-destructive"
      )}
    >
      {comparison > 0 ? (
        <ArrowUp aria-hidden="true" className="size-3.5 shrink-0" />
      ) : comparison < 0 ? (
        <ArrowDown aria-hidden="true" className="size-3.5 shrink-0" />
      ) : null}
      {formatted}
    </span>
  )
}

function getMinutesUntilNextRelease(
  entries: EconomicCalendarListResponse[],
  now: Date
) {
  const nextTimestamp = entries
    .map((entry) => (entry.scheduledAt ? Date.parse(entry.scheduledAt) : NaN))
    .filter(
      (timestamp) => Number.isFinite(timestamp) && timestamp > now.getTime()
    )
    .sort((left, right) => left - right)[0]

  return nextTimestamp === undefined
    ? null
    : Math.max(1, Math.ceil((nextTimestamp - now.getTime()) / 60_000))
}

function NextReleaseLabel({ minutes }: { minutes: number | null }) {
  const { dictionary, formatMessage } = useLocalization()

  if (minutes === null) {
    return dictionary.economicCalendar.noUpcomingEventsToday
  }

  if (minutes < 60) {
    return formatMessage(dictionary.economicCalendar.nextEventInMinutes, {
      minutes,
    })
  }

  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60

  return remainingMinutes
    ? formatMessage(dictionary.economicCalendar.nextEventInHoursMinutes, {
        hours,
        minutes: remainingMinutes,
      })
    : formatMessage(dictionary.economicCalendar.nextEventInHours, { hours })
}

function CurrentTimeLineContent({
  now,
  minutesUntilNextRelease,
}: {
  now: Date
  minutesUntilNextRelease: number | null
}) {
  const { dictionary, formatMessage } = useLocalization()

  return (
    <div className="flex min-w-0 items-center gap-2 bg-(--badge-success-bg)/60 px-3 py-1 text-(color:--badge-success-fg)">
      <Badge variant="success" className="shrink-0 gap-1">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
        {formatMessage(dictionary.economicCalendar.currentTimeMarker, {
          time: formatUtc7TimeLabel(now),
        })}
      </Badge>
      <span
        aria-hidden="true"
        className="h-px min-w-4 flex-1 bg-(--badge-success-fg)"
      />
      <span className="text-right text-xs font-medium">
        <NextReleaseLabel minutes={minutesUntilNextRelease} />
      </span>
    </div>
  )
}

function CurrentTimeLine({
  now,
  minutesUntilNextRelease,
  mobile = false,
}: {
  now: Date
  minutesUntilNextRelease: number | null
  mobile?: boolean
}) {
  const id = mobile ? "economic-calendar-now-mobile" : "economic-calendar-now"

  if (mobile) {
    return (
      <div
        id={id}
        data-current-time-marker="mobile"
        tabIndex={-1}
        className="scroll-mt-4 border-y border-(--badge-success-fg)/30"
      >
        <CurrentTimeLineContent
          now={now}
          minutesUntilNextRelease={minutesUntilNextRelease}
        />
      </div>
    )
  }

  return (
    <>
      <TableRow
        id={id}
        data-current-time-marker="compact"
        tabIndex={-1}
        className="scroll-mt-4 hover:bg-transparent min-[980px]:hidden"
      >
        <TableCell colSpan={7} className="p-0">
          <CurrentTimeLineContent
            now={now}
            minutesUntilNextRelease={minutesUntilNextRelease}
          />
        </TableCell>
      </TableRow>
      <TableRow
        id="economic-calendar-now-wide"
        data-current-time-marker="wide"
        tabIndex={-1}
        className="hidden scroll-mt-4 hover:bg-transparent min-[980px]:table-row"
      >
        <TableCell colSpan={8} className="p-0">
          <CurrentTimeLineContent
            now={now}
            minutesUntilNextRelease={minutesUntilNextRelease}
          />
        </TableCell>
      </TableRow>
    </>
  )
}

function EconomicCalendarDateStrip({
  dateState,
  eventCount,
  showNow,
  onJumpToNow,
}: {
  dateState: EconomicCalendarDateState
  eventCount: number
  showNow: boolean
  onJumpToNow: () => void
}) {
  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { dictionary, formatDateTime, formatMessage } = useLocalization()
  const [isPending, startTransition] = useTransition()

  const updateDate = (date: string) => {
    const params = updateDateQuery(searchParams, date, dateState.todayDate)
    const query = params.toString()

    startTransition(() => {
      router.push(query ? `${pathname}?${query}` : pathname)
    })
  }

  const rangeLabel = formatMessage(dictionary.economicCalendar.weekRange, {
    start: formatDateTime(
      formatUtc7DayTimestamp(dateState.days[0].date),
      {
        timeZone: CALENDAR_TIME_ZONE,
        day: "2-digit",
        month: "short",
      },
      dateState.days[0].date
    ),
    end: formatDateTime(
      formatUtc7DayTimestamp(dateState.days[dateState.days.length - 1].date),
      {
        timeZone: CALENDAR_TIME_ZONE,
        day: "2-digit",
        month: "short",
        year: "numeric",
      },
      dateState.days[dateState.days.length - 1].date
    ),
  })

  const selectedDateTimestamp = formatUtc7DayTimestamp(dateState.selectedDate)
  const strip = useRef<HTMLDivElement>(null)
  const restoreFocus = useRef(false)
  useLayoutEffect(() => {
    const node = strip.current
    const selected = node?.querySelector<HTMLButtonElement>(
      "[aria-current=date]"
    )
    if (!node || !selected) return
    const center = () => {
      node.scrollLeft =
        selected.offsetLeft + selected.offsetWidth / 2 - node.clientWidth / 2
    }
    center()
    if (restoreFocus.current) {
      selected.focus({ preventScroll: true })
      restoreFocus.current = false
    }
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(center)
    observer.observe(node)
    return () => observer.disconnect()
  }, [dateState.selectedDate])
  const selectedDateLong = formatDateTime(
    selectedDateTimestamp,
    {
      timeZone: CALENDAR_TIME_ZONE,
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "long",
    },
    dateState.selectedDate
  )

  return (
    <section className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-y-2 md:grid-cols-[auto_minmax(0,1fr)_auto]">
      <h1
        className="text-base font-semibold tracking-tight first-letter:uppercase max-[390px]:text-sm"
        aria-live="polite"
        aria-label={selectedDateLong}
      >
        {formatDateTime(
          selectedDateTimestamp,
          { timeZone: CALENDAR_TIME_ZONE, month: "long", year: "numeric" },
          dateState.selectedDate
        )}
      </h1>
      <div className="col-span-full row-start-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground md:col-span-1 md:col-start-2 md:row-start-1 md:ml-4 md:gap-3 md:border-l md:pl-4">
        <span aria-live="polite">
          {formatMessage(dictionary.economicCalendar.eventCount, {
            count: eventCount,
          })}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock3 aria-hidden className="size-4" />
          {dictionary.economicCalendar.calendarTimeZone}
        </span>
      </div>
      <div className="flex items-center gap-1">
        {showNow && (
          <Button
            variant="outline"
            aria-label={dictionary.economicCalendar.jumpToNow}
            className="max-sm:size-8 max-sm:p-0"
            onClick={onJumpToNow}
          >
            <span className="inline-flex items-center gap-1.5 text-(color:--badge-success-fg)">
              <LocateFixed aria-hidden />
              <span className="max-sm:sr-only">
                {dictionary.economicCalendar.jumpToNow}
              </span>
            </span>
          </Button>
        )}
        <Button
          variant="outline"
          onClick={() => updateDate(dateState.todayDate)}
          disabled={isPending}
        >
          {dictionary.economicCalendar.today}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={dictionary.economicCalendar.previousDay}
          onClick={() => updateDate(dateState.previousDate)}
          disabled={isPending}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={dictionary.economicCalendar.nextDay}
          onClick={() => updateDate(dateState.nextDate)}
          disabled={isPending}
        >
          <ChevronRight />
        </Button>
      </div>
      <div
        ref={strip}
        className="relative col-span-full row-start-2 scrollbar-hide flex overflow-x-auto rounded-xl bg-muted/50 py-0.5"
        aria-label={rangeLabel}
        role="group"
      >
        {dateState.days.map((day) => {
          const weekend = [0, 6].includes(new Date(day.date).getUTCDay())
          const isSelected = day.date === dateState.selectedDate

          return (
            <button
              key={day.date}
              type="button"
              tabIndex={isSelected ? 0 : -1}
              className={cn(
                "flex h-[60px] min-w-11 shrink-0 basis-1/7 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg text-xs hover:bg-foreground/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring min-[980px]:basis-1/15 md:basis-1/11 xl:basis-1/19",
                isSelected
                  ? "bg-foreground/10 font-bold"
                  : weekend
                    ? "text-muted-foreground"
                    : "text-foreground"
              )}
              onKeyDown={(event) => {
                const offset = (
                  {
                    ArrowLeft: -1,
                    ArrowRight: 1,
                    PageUp: -7,
                    PageDown: 7,
                  } as Record<string, number>
                )[event.key]
                if (offset) {
                  event.preventDefault()
                  restoreFocus.current = true
                  updateDate(addUtc7Days(day.date, offset))
                }
              }}
              onClick={() => updateDate(day.date)}
              aria-current={isSelected ? "date" : undefined}
              aria-label={formatMessage(
                dictionary.economicCalendar.weekDayNavigationLabel,
                {
                  date: formatDateTime(
                    day.timestamp,
                    {
                      timeZone: CALENDAR_TIME_ZONE,
                      day: "2-digit",
                      month: "short",
                      weekday: "long",
                    },
                    day.date
                  ),
                }
              )}
            >
              <span className={isSelected ? "" : "text-muted-foreground"}>
                {formatDateTime(
                  day.timestamp,
                  {
                    timeZone: CALENDAR_TIME_ZONE,
                    weekday: "short",
                  },
                  day.date
                )}
              </span>
              <span
                className={cn(
                  "text-base leading-5",
                  !isSelected && !weekend && "font-semibold"
                )}
              >
                {formatDateTime(
                  day.timestamp,
                  {
                    timeZone: CALENDAR_TIME_ZONE,
                    day: "numeric",
                  },
                  day.date
                )}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function AdjacentDayButton({
  date,
  todayDate,
}: {
  date: string
  todayDate: string
}) {
  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { dictionary } = useLocalization()
  const [isPending, startTransition] = useTransition()
  return (
    <div className="mt-4 flex justify-center">
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          const params = updateDateQuery(searchParams, date, todayDate)
          const query = params.toString()

          startTransition(() => {
            router.push(query ? `${pathname}?${query}` : pathname)
          })
        }}
        disabled={isPending}
      >
        <ChevronDown data-icon="inline-start" />
        {dictionary.economicCalendar.loadNextDay}
      </Button>
    </div>
  )
}

export function EconomicCalendarList({
  dateState,
  economicCalendarEntries,
  sort,
}: EconomicCalendarListProps) {
  const { dictionary, formatDateTime } = useLocalization()
  const router = useRouter()
  const searchParams = useSearchParams()
  const now = useCurrentMinuteDate()
  const entries = economicCalendarEntries
  const searchParamValues = Object.fromEntries(searchParams.entries())
  const listPath = getEconomicCalendarListPath(
    searchParams,
    dateState.selectedDate
  )
  useRestoreReadingPosition(listPath)

  const todayForNow = now ? getUtc7DateKey(now) : null
  const lastRefreshedDate = useRef<string | null>(null)
  useEffect(() => {
    if (
      !todayForNow ||
      searchParams.has("date") ||
      todayForNow === dateState.todayDate ||
      lastRefreshedDate.current === todayForNow
    ) {
      return
    }

    lastRefreshedDate.current = todayForNow
    router.refresh()
  }, [dateState.todayDate, router, searchParams, todayForNow])

  const currencyCodes = useMemo(
    () =>
      Array.from(
        new Set(
          entries
            .map((entry) => entry.currencyCode?.trim())
            .filter((currencyCode): currencyCode is string =>
              Boolean(currencyCode)
            )
        )
      ),
    [entries]
  )
  const hasActiveFilters = [
    ECONOMIC_CALENDAR_FILTER_PARAMS.title,
    ECONOMIC_CALENDAR_FILTER_PARAMS.currencyCode,
    ECONOMIC_CALENDAR_FILTER_PARAMS.impact,
  ].some((key) => Boolean(searchParams.get(key)))
  const groups = useMemo(
    () =>
      groupEconomicCalendarEntries(
        entries,
        formatDateTime,
        dateState,
        dictionary.economicCalendar.unscheduledGroup,
        dictionary.economicCalendar.scheduledTimeUnavailable,
        dictionary.economicCalendar.currencyRegionUnavailable
      ),
    [
      dictionary.economicCalendar.currencyRegionUnavailable,
      dictionary.economicCalendar.scheduledTimeUnavailable,
      dictionary.economicCalendar.unscheduledGroup,
      dateState,
      entries,
      formatDateTime,
    ]
  )
  const nowDateKey = now ? getUtc7DateKey(now) : null
  const nowTimeKey = now ? formatUtc7TimeLabel(now) : null
  const group = groups[0]
  const showNow = Boolean(
    now && nowDateKey === dateState.selectedDate && entries.length > 0
  )
  const minutesUntilNextRelease =
    now && showNow ? getMinutesUntilNextRelease(entries, now) : null
  const nowInsertionIndex =
    showNow && nowTimeKey && group
      ? group.timeGroups.findIndex((timeGroup) =>
          shouldRenderCurrentTimeLineBeforeGroup(timeGroup, nowTimeKey, sort)
        )
      : -1

  const jumpToNow = () => {
    const isMobile =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(max-width: 767px)").matches
    const isWide =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(min-width: 980px)").matches
    const markerId = isMobile
      ? "economic-calendar-now-mobile"
      : isWide
        ? "economic-calendar-now-wide"
        : "economic-calendar-now"
    const marker = document.getElementById(markerId)

    if (!marker) return

    marker.focus({ preventScroll: true })
    marker.scrollIntoView?.({
      behavior:
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      block: "center",
    })
  }

  const emptyMessage = hasActiveFilters
    ? dictionary.economicCalendar.emptyDescription
    : dictionary.economicCalendar.emptyDay

  const currentEntryPath = (id: number) =>
    buildEconomicCalendarEntryPath(id, {
      ...searchParamValues,
      date: dateState.selectedDate,
    })

  const mobileNowLine = () =>
    now && showNow ? (
      <CurrentTimeLine
        mobile
        now={now}
        minutesUntilNextRelease={minutesUntilNextRelease}
      />
    ) : null

  const tableNowLine = () =>
    now && showNow ? (
      <CurrentTimeLine
        now={now}
        minutesUntilNextRelease={minutesUntilNextRelease}
      />
    ) : null

  return (
    <div className="w-full min-w-0">
      <EconomicCalendarDateStrip
        dateState={dateState}
        eventCount={entries.length}
        showNow={showNow}
        onJumpToNow={jumpToNow}
      />

      <AppListToolbar className="mt-4 gap-2 max-[1023px]:w-full max-[1023px]:!flex-col min-[1024px]:!flex-row">
        <AppListToolbarLeading className="max-[1023px]:!w-full max-[767px]:!flex-col min-[768px]:flex-row">
          <div className="hidden min-[768px]:block">
            <EconomicCalendarSyncButton compact />
          </div>
          <EconomicCalendarSearch />
        </AppListToolbarLeading>
        <AppListToolbarTrailing className="max-[1023px]:!w-full max-[1023px]:!flex-row max-[1023px]:flex-wrap max-[1023px]:items-center max-[1023px]:justify-between max-md:gap-1.5 min-[1024px]:flex-nowrap">
          <EconomicCalendarFilters currencyCodes={currencyCodes} />
          <SortSelect
            className="order-2 w-auto"
            defaultValue={sort}
            label={dictionary.economicCalendar.sortLabel}
            placeholder={dictionary.lists.sortPlaceholder}
            resetParamsOnChange={["page", "size", "week"]}
            resetPageOnChange={false}
            options={[
              {
                label: dictionary.economicCalendar.scheduledNewest,
                value: "scheduledAt_desc",
              },
              {
                label: dictionary.economicCalendar.scheduledOldest,
                value: "scheduledAt_asc",
              },
            ]}
            triggerClassName="max-[767px]:!w-[128px] max-[767px]:min-h-11 sm:w-[148px]"
          />
          <div className="order-3 min-[768px]:hidden [&_button]:min-h-11">
            <EconomicCalendarSyncButton compact />
          </div>
        </AppListToolbarTrailing>
      </AppListToolbar>

      <div className="min-[768px]:hidden">
        {entries.length === 0 ? (
          <div
            role="status"
            className="mt-4 rounded-xl border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground"
          >
            {emptyMessage}
          </div>
        ) : (
          <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
            {group?.timeGroups.map((timeGroup, timeGroupIndex) => (
              <Fragment key={timeGroup.key}>
                {showNow && timeGroupIndex === nowInsertionIndex
                  ? mobileNowLine()
                  : null}
                {timeGroup.currencyGroups.map((currencyGroup) => (
                  <section
                    key={`${timeGroup.key}-${currencyGroup.key}`}
                    className="min-w-0"
                  >
                    <h2 className="flex items-center gap-2 border-b border-border bg-muted/60 px-3 py-1.5 text-sm font-normal tabular-nums">
                      <span className="text-xs text-muted-foreground">
                        {timeGroup.label}
                      </span>
                      {CURRENCY_FLAGS.get(currencyGroup.label)}
                      <span>{currencyGroup.label}</span>
                    </h2>
                    <div role="list">
                      {currencyGroup.entries.map((entry) => {
                        const entryTitle = getEntryTitle(
                          entry,
                          dictionary.economicCalendar.untitled
                        )

                        return (
                          <article
                            key={entry.id}
                            role="listitem"
                            className="min-w-0 border-b border-border px-3 py-2 last:border-b-0"
                          >
                            <Link
                              id={`economic-calendar-entry-mobile-${entry.id}`}
                              data-economic-calendar-entry-id={entry.id}

                              href={currentEntryPath(entry.id)}
                              onClick={(event) =>
                                rememberReadingPosition(event, listPath)
                              }
                              className="text-sm font-medium wrap-anywhere hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                            >
                              {entryTitle}
                            </Link>
                            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                              <ImpactBadge entry={entry} />
                              <StatusBadge entry={entry} />
                            </div>
                            <dl className="mt-1 grid min-w-0 grid-cols-3 gap-2">
                              <div className="min-w-0">
                                <dt className="text-xs text-muted-foreground">
                                  {dictionary.economicCalendar.actual}
                                </dt>
                                <dd className="mt-0.5 text-sm">
                                  <Metric
                                    actual
                                    value={entry.actualValue}
                                    forecast={entry.forecastValue}
                                  />
                                </dd>
                              </div>
                              <div className="min-w-0">
                                <dt className="text-xs text-muted-foreground">
                                  {dictionary.economicCalendar.forecast}
                                </dt>
                                <dd className="mt-0.5 text-sm tabular-nums">
                                  <Metric value={entry.forecastValue} />
                                </dd>
                              </div>
                              <div className="min-w-0">
                                <dt className="text-xs text-muted-foreground">
                                  {dictionary.economicCalendar.previous}
                                </dt>
                                <dd className="mt-0.5 text-sm tabular-nums">
                                  <Metric value={entry.previousValue} />
                                </dd>
                              </div>
                            </dl>
                          </article>
                        )
                      })}
                    </div>
                  </section>
                ))}
              </Fragment>
            ))}
            {showNow && nowInsertionIndex < 0 ? mobileNowLine() : null}
          </div>
        )}
      </div>

      <AppListTable className="hidden min-[768px]:block">
        <Table
          aria-label={dictionary.navigation.economicCalendar}
          className="table-fixed leading-5 [&_td]:wrap-anywhere [&_td]:whitespace-normal [&_th]:wrap-anywhere [&_th]:whitespace-normal"
        >
          <TableCaption className="sr-only">
            {dictionary.navigation.economicCalendar}
          </TableCaption>
          <TableHeader>
            <AppListTableHeaderRow>
              <AppListTableHead
                id="economic-calendar-column-time"
                scope="col"
                className="w-[84px] min-[1440px]:w-[8%]"
              >
                {dictionary.economicCalendar.timeColumn}
              </AppListTableHead>
              <AppListTableHead
                id="economic-calendar-column-currency"
                scope="col"
                className="w-[84px] min-[980px]:w-[10%]"
              >
                {dictionary.economicCalendar.currencyColumn}
              </AppListTableHead>
              <AppListTableHead
                id="economic-calendar-column-impact"
                scope="col"
                className="hidden w-28 min-[980px]:table-cell min-[1440px]:w-[10%]"
              >
                {dictionary.economicCalendar.impactColumn}
              </AppListTableHead>
              <AppListTableHead
                id="economic-calendar-column-event"
                scope="col"
                className="text-left"
              >
                {dictionary.economicCalendar.eventColumn}
              </AppListTableHead>
              <AppListTableHead
                id="economic-calendar-column-actual"
                scope="col"
                className="w-20 text-right min-[980px]:w-[10%]"
              >
                {dictionary.economicCalendar.actual}
              </AppListTableHead>
              <AppListTableHead
                id="economic-calendar-column-forecast"
                scope="col"
                className="w-20 text-right min-[980px]:w-[10%]"
              >
                {dictionary.economicCalendar.forecast}
              </AppListTableHead>
              <AppListTableHead
                id="economic-calendar-column-previous"
                scope="col"
                className="w-20 text-right min-[980px]:w-[10%]"
              >
                {dictionary.economicCalendar.previous}
              </AppListTableHead>
              <AppListTableHead
                id="economic-calendar-column-status"
                scope="col"
                className="w-[100px] text-center min-[980px]:w-[11%]"
              >
                {dictionary.economicCalendar.status}
              </AppListTableHead>
            </AppListTableHeaderRow>
          </TableHeader>
          <TableBody>
            {entries.length === 0 ? (
              <>
                <TableRow className="hover:bg-transparent min-[980px]:hidden">
                  <TableCell colSpan={7} className="px-3 py-8 text-center">
                    <div
                      role="status"
                      className="text-sm text-muted-foreground"
                    >
                      {emptyMessage}
                    </div>
                  </TableCell>
                </TableRow>
                <TableRow className="hidden hover:bg-transparent min-[980px]:table-row">
                  <TableCell colSpan={8} className="px-3 py-8 text-center">
                    <div
                      role="status"
                      className="text-sm text-muted-foreground"
                    >
                      {emptyMessage}
                    </div>
                  </TableCell>
                </TableRow>
              </>
            ) : (
              <>
                {group?.timeGroups.map((timeGroup, timeGroupIndex) => (
                  <Fragment key={timeGroup.key}>
                    {showNow && timeGroupIndex === nowInsertionIndex
                      ? tableNowLine()
                      : null}
                    {timeGroup.currencyGroups.map(
                      (currencyGroup, currencyGroupIndex) => (
                        <Fragment key={`${timeGroup.key}-${currencyGroup.key}`}>
                          {currencyGroup.entries.map((entry, entryIndex) => {
                            const isFirstTimeRow =
                              currencyGroupIndex === 0 && entryIndex === 0
                            const isFirstCurrencyRow = entryIndex === 0
                            const timeHeaderId = `economic-calendar-time-${timeGroupIndex}`
                            const currencyHeaderId = `economic-calendar-currency-${timeGroupIndex}-${currencyGroupIndex}`
                            const rowHeaderIds = `${timeHeaderId} ${currencyHeaderId}`
                            const entryTitle = getEntryTitle(
                              entry,
                              dictionary.economicCalendar.untitled
                            )
                            const detailPath = currentEntryPath(entry.id)

                            return (
                              <TableRow key={entry.id} className="h-11">
                                {isFirstTimeRow ? (
                                  <TableHead
                                    id={timeHeaderId}
                                    scope="row"
                                    rowSpan={getTimeGroupRowCount(timeGroup)}
                                    className="pt-3 align-top text-xs font-normal text-muted-foreground tabular-nums"
                                  >
                                    {timeGroup.label}
                                  </TableHead>
                                ) : null}
                                {isFirstCurrencyRow ? (
                                  <TableHead
                                    id={currencyHeaderId}
                                    scope="row"
                                    rowSpan={currencyGroup.entries.length}
                                    className="pt-3 align-top text-sm font-normal"
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      {CURRENCY_FLAGS.get(currencyGroup.label)}
                                      {currencyGroup.label}
                                    </span>
                                  </TableHead>
                                ) : null}
                                <TableCell
                                  headers={`${rowHeaderIds} economic-calendar-column-impact`}
                                  className="hidden min-[980px]:table-cell"
                                >
                                  <ImpactBadge entry={entry} />
                                </TableCell>
                                <TableCell
                                  headers={`${rowHeaderIds} economic-calendar-column-event`}
                                  className="whitespace-normal"
                                >
                                  <div className="flex min-w-0 flex-col items-start gap-1">
                                    <Link
                                      id={`economic-calendar-entry-table-${entry.id}`}
                                      data-economic-calendar-entry-id={entry.id}

                                      href={detailPath}
                                      onClick={(event) =>
                                        rememberReadingPosition(event, listPath)
                                      }
                                      className="min-w-0 font-medium wrap-anywhere hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                                    >
                                      {entryTitle}
                                    </Link>
                                    <div className="min-[980px]:hidden">
                                      <ImpactBadge entry={entry} />
                                    </div>
                                  </div>
                                </TableCell>
                                <TableCell
                                  headers={`${rowHeaderIds} economic-calendar-column-actual`}
                                  data-value-column="actual"
                                  className="text-right tabular-nums"
                                >
                                  <Metric
                                    actual
                                    value={entry.actualValue}
                                    forecast={entry.forecastValue}
                                  />
                                </TableCell>
                                <TableCell
                                  headers={`${rowHeaderIds} economic-calendar-column-forecast`}
                                  data-value-column="forecast"
                                  className="text-right tabular-nums"
                                >
                                  <Metric value={entry.forecastValue} />
                                </TableCell>
                                <TableCell
                                  headers={`${rowHeaderIds} economic-calendar-column-previous`}
                                  data-value-column="previous"
                                  className="text-right tabular-nums"
                                >
                                  <Metric value={entry.previousValue} />
                                </TableCell>
                                <TableCell
                                  headers={`${rowHeaderIds} economic-calendar-column-status`}
                                  className="text-center"
                                >
                                  <StatusBadge entry={entry} />
                                </TableCell>
                              </TableRow>
                            )
                          })}
                        </Fragment>
                      )
                    )}
                  </Fragment>
                ))}
                {showNow && nowInsertionIndex < 0 ? tableNowLine() : null}
              </>
            )}
          </TableBody>
        </Table>
      </AppListTable>

      <AdjacentDayButton
        date={dateState.nextDate}
        todayDate={dateState.todayDate}
      />
    </div>
  )
}
