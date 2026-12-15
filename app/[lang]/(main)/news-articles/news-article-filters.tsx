"use client"

import { CalendarDays, ChevronDown, Filter, X } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useRef, useState, useTransition } from "react"
import { enUS, vi } from "react-day-picker/locale"

import { getNewsArticlePublisherOptions } from "@/app/api/news-articles/action"
import {
  formatTimeZoneOffset,
  getBrowserTimeZone,
  setBrowserTimeZoneCookie,
} from "@/app/lib/i18n/time-zone"
import {
  NEWS_ARTICLE_STATUSES,
  type NewsArticleStatus,
} from "@/app/lib/news-articles/definitions"
import {
  clearNewsArticleFilters,
  NEWS_ARTICLE_SEARCH_PARAMS,
  removeNewsArticleFilter,
  type NewsArticleFilterKey,
} from "@/app/lib/news-articles/query"
import { useLocalization } from "@/app/lib/i18n/provider"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SortSelect } from "@/components/sort-select"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import { formatDateOnly, parseDateOnly } from "@/lib/calendar-date"

import { NewsArticleSearch } from "./news-article-search"

const PUBLISHER_SEARCH_DEBOUNCE_MS = 250
const controlHeight = "min-h-11 md:min-h-8"
const fieldLabel = "text-xs font-normal text-muted-foreground"

function formatCalendarDate(value: string, locale: string) {
  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day, 12))

  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
    year: "numeric",
  }).format(date)
}

export function NewsArticleFilters({ timeZone }: { timeZone: string }) {
  const { dictionary, formatMessage, intlLocale } = useLocalization()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const [publisherOpen, setPublisherOpen] = useState(false)
  const [publisherSearch, setPublisherSearch] = useState<string | null>(null)
  const [publisherOptions, setPublisherOptions] = useState<string[]>([])
  const [isLoadingPublishers, setIsLoadingPublishers] = useState(false)
  const [publisherLoadError, setPublisherLoadError] = useState(false)
  const [dateRangeInvalid, setDateRangeInvalid] = useState(false)
  const publisherRequestId = useRef(0)

  const status = searchParams.get(NEWS_ARTICLE_SEARCH_PARAMS.status) ?? ""
  const sourceName =
    searchParams.get(NEWS_ARTICLE_SEARCH_PARAMS.sourceName) ?? ""
  const publishedFrom =
    searchParams.get(NEWS_ARTICLE_SEARCH_PARAMS.publishedFrom) ?? ""
  const publishedTo =
    searchParams.get(NEWS_ARTICLE_SEARCH_PARAMS.publishedTo) ?? ""
  const activeFilterCount =
    Number(Boolean(status)) +
    Number(Boolean(sourceName)) +
    Number(Boolean(publishedFrom || publishedTo))

  const navigateWithParams = useCallback(
    (params: URLSearchParams) => {
      const query = params.toString()
      startTransition(() => {
        router.replace(query ? `${pathname}?${query}` : pathname, {
          scroll: false,
        })
      })
    },
    [pathname, router]
  )

  const setFilter = (key: NewsArticleFilterKey, value: string) => {
    const params = new URLSearchParams(searchParams)
    if (value) {
      params.set(key, value)
    } else {
      params.delete(key)
    }
    params.set("page", "1")
    navigateWithParams(params)
  }

  const loadPublisherOptions = useCallback(async (searchTerm: string) => {
    const requestId = ++publisherRequestId.current
    setIsLoadingPublishers(true)
    setPublisherLoadError(false)
    setPublisherOptions([])

    try {
      const options = await getNewsArticlePublisherOptions(searchTerm)
      if (requestId === publisherRequestId.current) {
        setPublisherOptions(options)
      }
    } catch {
      if (requestId === publisherRequestId.current) {
        setPublisherLoadError(true)
      }
    } finally {
      if (requestId === publisherRequestId.current) {
        setIsLoadingPublishers(false)
      }
    }
  }, [])

  useEffect(() => {
    if (!publisherOpen) return

    const timeoutId = window.setTimeout(
      () => void loadPublisherOptions(publisherSearch?.trim() ?? ""),
      PUBLISHER_SEARCH_DEBOUNCE_MS
    )

    return () => {
      window.clearTimeout(timeoutId)
      publisherRequestId.current += 1
    }
  }, [loadPublisherOptions, publisherOpen, publisherSearch])

  const preparePublisherSearch = (query: string | null) => {
    setPublisherSearch(query)
    setPublisherOptions([])
    setIsLoadingPublishers(true)
    setPublisherLoadError(false)
  }

  const updateDate = (
    key:
      | typeof NEWS_ARTICLE_SEARCH_PARAMS.publishedFrom
      | typeof NEWS_ARTICLE_SEARCH_PARAMS.publishedTo,
    value: string
  ) => {
    const nextFrom =
      key === NEWS_ARTICLE_SEARCH_PARAMS.publishedFrom ? value : publishedFrom
    const nextTo =
      key === NEWS_ARTICLE_SEARCH_PARAMS.publishedTo ? value : publishedTo

    if (nextFrom && nextTo && nextFrom > nextTo) {
      setDateRangeInvalid(true)
      return
    }

    setDateRangeInvalid(false)
    setBrowserTimeZoneCookie(getBrowserTimeZone())
    setFilter(key, value)
  }

  const removeFilter = (key: NewsArticleFilterKey) => {
    navigateWithParams(
      removeNewsArticleFilter(new URLSearchParams(searchParams), key)
    )
  }

  const clearFilters = () => {
    setDateRangeInvalid(false)
    navigateWithParams(
      clearNewsArticleFilters(new URLSearchParams(searchParams))
    )
  }

  const offset = formatTimeZoneOffset(
    publishedFrom || publishedTo || new Date().toISOString(),
    timeZone
  )
  const zoneLabel = offset ? `${timeZone} (${offset})` : timeZone
  const datesTimeZone = formatMessage(
    dictionary.newsArticles.publishedDatesTimeZone,
    { timeZone }
  )

  return (
    <div className="mb-4 flex flex-col gap-3">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,42%)] items-center gap-2 md:grid-cols-[minmax(0,1fr)_180px] md:gap-3">
        <NewsArticleSearch className="col-span-2 md:col-span-1" />
        <Button
          type="button"
          variant="outline"
          className="min-h-11 md:hidden"
          aria-controls="news-article-filter-fields"
          aria-expanded={mobileFiltersOpen}
          onClick={() => setMobileFiltersOpen((open) => !open)}
        >
          <Filter data-icon="inline-start" />
          {dictionary.newsArticles.filtersLabel}
          <span>({activeFilterCount})</span>
          <ChevronDown
            data-icon="inline-end"
            className={cn(
              "transition-transform",
              mobileFiltersOpen && "rotate-180"
            )}
          />
        </Button>

        <SortSelect
          className="min-w-0"
          defaultValue="publishedAt_desc"
          options={[
            {
              label: dictionary.newsArticles.newest,
              value: "publishedAt_desc",
            },
            {
              label: dictionary.newsArticles.oldest,
              value: "publishedAt_asc",
            },
            {
              label: dictionary.newsArticles.createdDateSort,
              value: "createdDate_desc",
            },
          ]}
          triggerClassName={cn("w-full sm:w-full", controlHeight)}
        />
      </div>
      <div
        id="news-article-filter-fields"
        className={cn(
          "grid min-w-0 gap-3 md:flex md:flex-wrap md:items-start",
          !mobileFiltersOpen && "hidden"
        )}
      >
        <div className="grid min-w-0 gap-1 md:w-[168px]">
          <Label htmlFor="news-filter-status" className={fieldLabel}>
            {dictionary.newsArticles.statusFilterLabel}
          </Label>
          <Select
            items={[
              {
                label: dictionary.newsArticles.allStatuses,
                value: "all",
              },
              ...NEWS_ARTICLE_STATUSES.map((articleStatus) => ({
                label: dictionary.newsArticles.statusLabels[articleStatus],
                value: articleStatus,
              })),
            ]}
            value={status || "all"}
            onValueChange={(value) =>
              setFilter(
                NEWS_ARTICLE_SEARCH_PARAMS.status,
                value === "all" ? "" : (value ?? "")
              )
            }
            disabled={isPending}
          >
            <SelectTrigger
              id="news-filter-status"
              className={cn("w-full min-w-0", controlHeight)}
              aria-label={dictionary.newsArticles.statusFilterLabel}
              aria-busy={isPending}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">
                  {dictionary.newsArticles.allStatuses}
                </SelectItem>
                {NEWS_ARTICLE_STATUSES.map((articleStatus) => (
                  <SelectItem key={articleStatus} value={articleStatus}>
                    {dictionary.newsArticles.statusLabels[articleStatus]}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
        <div className="grid min-w-0 gap-1 md:w-[200px]">
          <Label htmlFor="news-filter-publisher" className={fieldLabel}>
            {dictionary.newsArticles.publisherFilterLabel}
          </Label>
          <Combobox
            items={
              publisherSearch?.trim()
                ? publisherOptions
                : ["", ...publisherOptions]
            }
            filter={null}
            value={sourceName || null}
            inputValue={publisherSearch ?? sourceName}
            itemToStringLabel={(name) =>
              name || dictionary.newsArticles.allPublishers
            }
            open={publisherOpen}
            onOpenChange={(open, details) => {
              setPublisherOpen(open)
              if (!open) setPublisherSearch(null)
              else if (details.reason !== "input-change")
                preparePublisherSearch(null)
            }}
            onInputValueChange={(query, details) => {
              if (details.reason === "input-change")
                preparePublisherSearch(query)
            }}
            onValueChange={(name, details) => {
              if (
                details.reason === "item-press" ||
                details.reason === "clear-press"
              ) {
                setPublisherSearch(null)
                setFilter(NEWS_ARTICLE_SEARCH_PARAMS.sourceName, name ?? "")
              }
            }}
            disabled={isPending}
          >
            <ComboboxInput
              id="news-filter-publisher"
              placeholder={dictionary.newsArticles.allPublishers}
              className={cn("w-full min-w-0", controlHeight)}
              disabled={isPending}
              showClear={Boolean(sourceName)}
              clearButtonProps={{
                "aria-label": formatMessage(
                  dictionary.newsArticles.removeFilter,
                  { value: sourceName }
                ),
                tabIndex: 0,
              }}
            />
            <ComboboxContent>
              {isLoadingPublishers && (
                <div
                  role="status"
                  className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground"
                >
                  <Spinner />
                  {dictionary.newsArticles.publisherOptionsLoading}
                </div>
              )}
              {publisherLoadError && (
                <div role="alert" className="grid gap-2 px-3 py-2 text-sm">
                  {dictionary.newsArticles.publisherOptionsError}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-fit"
                    onClick={() =>
                      void loadPublisherOptions(publisherSearch?.trim() ?? "")
                    }
                  >
                    {dictionary.newsArticles.publisherOptionsRetry}
                  </Button>
                </div>
              )}
              {!isLoadingPublishers && !publisherLoadError && (
                <ComboboxEmpty>
                  {dictionary.newsArticles.publisherOptionsEmpty}
                </ComboboxEmpty>
              )}
              <ComboboxList aria-busy={isLoadingPublishers}>
                {(name: string) => (
                  <ComboboxItem key={name} value={name}>
                    {name || dictionary.newsArticles.allPublishers}
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
        </div>
        <div className="grid min-w-0 gap-1 md:w-[300px]">
          <div className="grid grid-cols-2 gap-2">
            <PublishedDatePicker
              label={dictionary.newsArticles.fromDate}
              placeholder={dictionary.newsArticles.startDateLabel}
              clearLabel={dictionary.newsArticles.clearStartDate}
              value={publishedFrom}
              to={publishedTo}
              pending={isPending}
              onChange={(value) =>
                updateDate(NEWS_ARTICLE_SEARCH_PARAMS.publishedFrom, value)
              }
            />
            <PublishedDatePicker
              label={dictionary.newsArticles.toDate}
              placeholder={dictionary.newsArticles.endDateLabel}
              clearLabel={dictionary.newsArticles.clearEndDate}
              value={publishedTo}
              from={publishedFrom}
              pending={isPending}
              onChange={(value) =>
                updateDate(NEWS_ARTICLE_SEARCH_PARAMS.publishedTo, value)
              }
            />
          </div>
          <p title={datesTimeZone} className="text-xs text-muted-foreground">
            {zoneLabel}
          </p>
        </div>
        {activeFilterCount > 0 && (
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 justify-self-start md:hidden"
            onClick={clearFilters}
          >
            <X data-icon="inline-start" />
            {dictionary.newsArticles.clearFilters}
          </Button>
        )}
      </div>

      {dateRangeInvalid ? (
        <p
          id="news-article-date-range-error"
          role="alert"
          className="text-sm text-destructive"
        >
          {dictionary.newsArticles.dateRangeInvalid}
        </p>
      ) : null}

      {activeFilterCount > 0 && (
        <div
          className={cn(
            "flex flex-wrap items-center gap-2 text-xs text-muted-foreground md:flex",
            mobileFiltersOpen && "hidden"
          )}
        >
          {status ? (
            <FilterChip
              label={
                dictionary.newsArticles.statusLabels[
                  status as NewsArticleStatus
                ]
              }
              removeLabel={formatMessage(dictionary.newsArticles.removeFilter, {
                value:
                  dictionary.newsArticles.statusLabels[
                    status as NewsArticleStatus
                  ],
              })}
              onRemove={() => removeFilter(NEWS_ARTICLE_SEARCH_PARAMS.status)}
            />
          ) : null}
          {sourceName ? (
            <FilterChip
              label={sourceName}
              removeLabel={formatMessage(dictionary.newsArticles.removeFilter, {
                value: `${dictionary.newsArticles.publisherFilterLabel}: ${sourceName}`,
              })}
              onRemove={() =>
                removeFilter(NEWS_ARTICLE_SEARCH_PARAMS.sourceName)
              }
            />
          ) : null}
          {publishedFrom ? (
            <FilterChip
              label={`${dictionary.newsArticles.fromDate}: ${formatCalendarDate(publishedFrom, intlLocale)}`}
              removeLabel={dictionary.newsArticles.clearStartDate}
              onRemove={() =>
                removeFilter(NEWS_ARTICLE_SEARCH_PARAMS.publishedFrom)
              }
            />
          ) : null}
          {publishedTo ? (
            <FilterChip
              label={`${dictionary.newsArticles.toDate}: ${formatCalendarDate(publishedTo, intlLocale)}`}
              removeLabel={dictionary.newsArticles.clearEndDate}
              onRemove={() =>
                removeFilter(NEWS_ARTICLE_SEARCH_PARAMS.publishedTo)
              }
            />
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="hidden h-7 px-2 text-xs md:inline-flex"
            disabled={isPending}
            onClick={clearFilters}
          >
            {dictionary.newsArticles.clearFilters}
          </Button>
          <span className="w-full md:hidden" title={datesTimeZone}>
            {zoneLabel}
          </span>
        </div>
      )}
    </div>
  )
}

function PublishedDatePicker({
  label,
  placeholder,
  clearLabel,
  value,
  from,
  to,
  pending,
  onChange,
}: {
  label: string
  placeholder: string
  clearLabel: string
  value: string
  from?: string
  to?: string
  pending: boolean
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const { intlLocale, locale } = useLocalization()
  const selected = parseDateOnly(value)
  const earliest = parseDateOnly(from ?? "")
  const latest = parseDateOnly(to ?? "")
  const displayDate = selected ? formatCalendarDate(value, intlLocale) : ""

  const id =
    from === undefined
      ? "news-article-published-from"
      : "news-article-published-to"
  return (
    <div className="grid min-w-0 gap-1">
      <Label htmlFor={id} className={fieldLabel}>
        {label}
      </Label>
      <div className="flex min-w-0 items-center gap-1">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                id={id}
                aria-label={
                  displayDate ? `${label}: ${displayDate}` : placeholder
                }
                className={cn(
                  "min-w-0 flex-1 justify-start px-2 font-normal",
                  controlHeight
                )}
              />
            }
          >
            <CalendarDays data-icon="inline-start" aria-hidden="true" />
            <span className="truncate">{displayDate || placeholder}</span>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="w-auto p-0"
            aria-label={label}
          >
            <Calendar
              mode="single"
              locale={locale === "vi" ? vi : enUS}
              autoFocus
              selected={selected}
              defaultMonth={selected ?? earliest ?? latest}
              disabled={
                earliest
                  ? { before: earliest }
                  : latest
                    ? { after: latest }
                    : undefined
              }
              onSelect={(date) => {
                onChange(date ? formatDateOnly(date) : "")
                setOpen(false)
              }}
            />
          </PopoverContent>
        </Popover>
        {selected && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11 shrink-0 md:hidden"
            disabled={pending}
            aria-label={clearLabel}
            onClick={() => onChange("")}
          >
            <X />
          </Button>
        )}
      </div>
    </div>
  )
}

function FilterChip({
  label,
  removeLabel,
  onRemove,
}: {
  label: string
  removeLabel: string
  onRemove: () => void
}) {
  return (
    <span className="inline-flex min-h-7 max-w-full items-center gap-1 rounded-md border border-border px-2 py-1 text-foreground">
      <span className="truncate">{label}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="size-6 shrink-0"
        aria-label={removeLabel}
        onClick={onRemove}
      >
        <X aria-hidden="true" />
      </Button>
    </span>
  )
}
