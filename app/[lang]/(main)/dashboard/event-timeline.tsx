"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  ArrowRightIcon,
  CalendarClockIcon,
  CircleSlashIcon,
  FileTextIcon,
  ShieldAlertIcon,
  ActivityIcon,
  type LucideIcon,
} from "lucide-react"

import type {
  DashboardRecentEventsMetricResponse,
  DashboardSummaryResponse,
} from "@/app/lib/dashboard/definitions"
import { retryDashboardRecentEvents } from "@/app/api/dashboard/action"
import type { AppLocale } from "@/app/lib/i18n/config"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import { formatPercent } from "@/app/lib/i18n/format"
import { useLocalization } from "@/app/lib/i18n/provider"
import { LocalizedLink } from "@/components/localized-link"
import { AppTimeMetadata } from "@/components/app-time-metadata"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "@/components/ui/item"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"

import { DashboardQuickDetailButton } from "./dashboard-quick-detail"
import {
  OverviewModuleAction,
  OverviewModuleHeader,
} from "./overview-module-header"

export function EventTimeline({
  denied = false,
  error,
  metric,
  workspaceId,
}: {
  denied?: boolean
  error: string | null
  metric: DashboardRecentEventsMetricResponse | null
  workspaceId: number | null
}) {
  const router = useRouter()
  const { dictionary, locale } = useLocalization()
  const t = dictionary.workspaceOverview.eventTimeline
  const [override, setOverride] = React.useState<{
    sourceMetric: DashboardRecentEventsMetricResponse | null
    sourceError: string | null
    metric: DashboardRecentEventsMetricResponse | null
    error: string | null
  } | null>(null)
  const [isRetrying, setIsRetrying] = React.useState(false)
  const headingRef = React.useRef<HTMLHeadingElement>(null)
  const hasOverride =
    override?.sourceMetric === metric && override.sourceError === error
  const currentMetric = hasOverride ? override.metric : metric
  const currentError = hasOverride ? override.error : error

  function setLocalResult(
    nextMetric: DashboardRecentEventsMetricResponse | null,
    nextError: string | null
  ) {
    setOverride({
      sourceMetric: metric,
      sourceError: error,
      metric: nextMetric,
      error: nextError,
    })
  }

  const visibleItems =
    currentMetric?.state === "AVAILABLE" ? currentMetric.items.slice(0, 5) : []
  const hasItems = visibleItems.length > 0
  const canRetry =
    !denied &&
    workspaceId !== null &&
    (currentError !== null || currentMetric?.state === "ERROR")

  async function retry() {
    if (!canRetry || workspaceId === null || isRetrying) return
    setIsRetrying(true)
    try {
      const result = await retryDashboardRecentEvents(workspaceId)
      if (result.status === "success") {
        setLocalResult(result.metric, null)
        headingRef.current?.focus()
      } else if (result.status === "denied") {
        setLocalResult({ state: "DENIED", items: [], errorCode: null }, null)
      } else if (result.status === "changed") {
        router.refresh()
      } else {
        setLocalResult(currentMetric, result.error)
      }
    } catch {
      setLocalResult(currentMetric, t.errorDescription)
    } finally {
      setIsRetrying(false)
    }
  }

  const retryAction = canRetry ? (
    <Button
      type="button"
      variant="outline"
      disabled={isRetrying}
      onClick={retry}
    >
      {isRetrying ? (
        <>
          <Spinner data-icon="inline-start" />
          {t.retrying}
        </>
      ) : (
        t.retry
      )}
    </Button>
  ) : null

  return (
    <section aria-labelledby="dashboard-event-timeline-title">
      <Card className="min-w-0">
        <OverviewModuleHeader>
          <CardTitle>
            <h2
              id="dashboard-event-timeline-title"
              ref={headingRef}
              tabIndex={-1}
              className="outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4"
            >
              {t.title}
            </h2>
          </CardTitle>
          <CardDescription>{t.description}</CardDescription>
          {!denied && currentMetric?.state !== "DENIED" ? (
            <OverviewModuleAction>
              <LocalizedLink
                href="/events"
                aria-label={t.viewAll}
                className={buttonVariants({ variant: "ghost" })}
              >
                {t.viewAll}
                <ArrowRightIcon data-icon="inline-end" />
              </LocalizedLink>
            </OverviewModuleAction>
          ) : null}
        </OverviewModuleHeader>
        <CardContent aria-busy={isRetrying} aria-live="polite">
          {denied ? (
            <TimelineState
              description={t.deniedDescription}
              icon={ShieldAlertIcon}
              title={t.deniedTitle}
            />
          ) : currentError || !currentMetric ? (
            <TimelineState
              description={currentError ?? t.errorDescription}
              icon={CircleSlashIcon}
              title={t.errorTitle}
              action={retryAction}
            />
          ) : currentMetric.state === "DENIED" ? (
            <TimelineState
              description={t.deniedDescription}
              icon={ShieldAlertIcon}
              title={t.deniedTitle}
            />
          ) : currentMetric.state === "ERROR" ? (
            <TimelineState
              description={t.errorDescription}
              icon={CircleSlashIcon}
              title={t.errorTitle}
              action={retryAction}
            />
          ) : hasItems ? (
            <EventTimelineItems
              dictionary={dictionary}
              items={visibleItems}
              locale={locale}
            />
          ) : (
            <EmptyEventTimeline dictionary={dictionary} />
          )}
        </CardContent>
      </Card>
    </section>
  )
}

export function EventTimelineSkeleton() {
  return (
    <section aria-hidden="true">
      <Card className="min-w-0">
        <OverviewModuleHeader>
          <CardTitle>
            <Skeleton className="h-5 w-36 motion-reduce:animate-none" />
          </CardTitle>
          <CardDescription>
            <Skeleton className="h-4 w-56 max-w-full motion-reduce:animate-none" />
          </CardDescription>
          <OverviewModuleAction>
            <Skeleton className="h-9 w-28 motion-reduce:animate-none" />
          </OverviewModuleAction>
        </OverviewModuleHeader>
        <CardContent>
          <div className="flex flex-col gap-4">
            {Array.from({ length: 6 }, (_, index) => (
              <div className="flex items-start gap-3" key={index}>
                <Skeleton className="size-8 shrink-0 motion-reduce:animate-none" />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-3/4 motion-reduce:animate-none" />
                  <Skeleton className="h-3 w-full max-w-xl motion-reduce:animate-none" />
                  <Skeleton className="h-3 w-2/3 motion-reduce:animate-none" />
                  <div className="flex flex-wrap gap-2">
                    <Skeleton className="h-5 w-32 motion-reduce:animate-none" />
                    <Skeleton className="h-5 w-24 motion-reduce:animate-none" />
                  </div>
                  <div className="flex flex-wrap justify-between gap-2">
                    <Skeleton className="h-3 w-28 motion-reduce:animate-none" />
                    <Skeleton className="h-3 w-20 motion-reduce:animate-none" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </section>
  )
}

function EventTimelineItems({
  dictionary,
  items,
  locale,
}: {
  dictionary: Dictionary
  items: DashboardSummaryResponse["recentEvents"]["items"]
  locale: AppLocale
}) {
  const { formatDateTime } = useLocalization()
  const t = dictionary.workspaceOverview.eventTimeline
  const titledItems = items.map((item) => ({
    ...item,
    title: item.title?.trim() ? item.title : t.untitledEvent,
  }))

  return (
    <ItemGroup className="gap-0">
      {titledItems.map((item, index) => (
        <div key={item.id} role="listitem">
          {index > 0 ? <ItemSeparator /> : null}
          <Item>
            <ItemMedia className="self-start" variant="icon">
              <ActivityIcon aria-hidden="true" />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>
                <h3>
                  <DashboardQuickDetailButton
                    className="cursor-pointer text-left font-medium underline-offset-4 transition-colors outline-none hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
                    entity={{ id: item.id, kind: "event" }}
                    aria-label={`${t.openEvent}: ${item.title}`}
                  >
                    {item.title}
                  </DashboardQuickDetailButton>
                </h3>
              </ItemTitle>
              <ItemDescription className="line-clamp-2">
                {item.description ?? dictionary.common.notAvailable}
              </ItemDescription>
            </ItemContent>
            <ItemFooter className="flex-col items-start gap-2">
              <EventContext
                affectedAssets={item.affectedAssets}
                dictionary={dictionary}
                themes={item.themes}
              />
              <div className="flex w-full flex-wrap justify-between gap-2">
                <AppTimeMetadata icon={CalendarClockIcon}>
                  {formatDateTime(
                    item.occurredAt,
                    { dateStyle: "medium", timeStyle: "short" },
                    t.invalidDate
                  )}
                </AppTimeMetadata>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {t.confidence}:{" "}
                  {item.confidence === null
                    ? dictionary.common.notAvailable
                    : formatConfidence(item.confidence, locale)}
                </span>
              </div>
            </ItemFooter>
          </Item>
        </div>
      ))}
    </ItemGroup>
  )
}

function EventContext({
  affectedAssets,
  dictionary,
  themes,
}: {
  affectedAssets: DashboardSummaryResponse["recentEvents"]["items"][number]["affectedAssets"]
  dictionary: Dictionary
  themes: DashboardSummaryResponse["recentEvents"]["items"][number]["themes"]
}) {
  const t = dictionary.workspaceOverview.eventTimeline
  const themeLabels = themes
    .map((theme) => theme.themeTitle?.trim())
    .filter((title): title is string => Boolean(title))
  const assetLabels = affectedAssets
    .map((asset) => asset.assetSymbol?.trim() || asset.assetName?.trim())
    .filter((label): label is string => Boolean(label))

  if (themeLabels.length === 0 && assetLabels.length === 0) {
    return null
  }

  return (
    <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2">
      {themeLabels.length > 0 ? (
        <div className="flex min-w-0 flex-wrap items-center gap-1 text-xs">
          <span className="text-muted-foreground">{t.themes}:</span>
          <span>{themeLabels.join(" · ")}</span>
        </div>
      ) : null}
      {assetLabels.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-xs text-muted-foreground">
            {t.affectedAssets}:
          </span>
          {assetLabels.map((asset) => (
            <Badge key={asset} variant="outline">
              {asset}
            </Badge>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function EmptyEventTimeline({ dictionary }: { dictionary: Dictionary }) {
  const t = dictionary.workspaceOverview.eventTimeline

  return (
    <Empty className="min-h-40 border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileTextIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>{t.emptyTitle}</EmptyTitle>
        <EmptyDescription>{t.emptyDescription}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

function TimelineState({
  description,
  icon: Icon,
  title,
  action,
}: {
  description: string
  icon: LucideIcon
  title: string
  action?: React.ReactNode
}) {
  return (
    <Empty className="min-h-40 border" role="alert">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {action ? (
        <div className="flex justify-center px-4 pb-4">{action}</div>
      ) : null}
    </Empty>
  )
}

function formatConfidence(value: number, locale: AppLocale) {
  return formatPercent(value <= 1 ? value : value / 100, locale, {
    maximumFractionDigits: 0,
  })
}
