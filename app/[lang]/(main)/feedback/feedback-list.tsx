"use client"

import * as React from "react"
import { Plus } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import { useDebouncedCallback } from "use-debounce"

import type { FeedbackListItemViewModel } from "@/app/lib/feedback/mappers"
import { useLocalization } from "@/app/lib/i18n/provider"
import { parseFeedbackPersonalQuery } from "@/app/lib/feedback/query"
import { FEEDBACK_STATUSES } from "@/app/lib/feedback/definitions"
import {
  AppListToolbar,
  AppListToolbarLeading,
  AppListToolbarTrailing,
} from "@/components/app-list-toolbar"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { LocalizedLink as Link } from "@/components/localized-link"
import { FeedbackComposeDialog } from "@/components/feedback/feedback-compose-dialog"
import { AppPaginationFooter } from "@/components/app-pagination-controls"
import { getVisibleItemRange } from "@/components/app-pagination-utils"
import { useAppPaginationQuery } from "@/components/use-app-pagination-query"
import {
  AppListTable,
  AppListTableHead,
  AppListTableHeaderRow,
} from "@/components/app-list-table"
import {
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Empty,
} from "@/components/ui/empty"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

import {
  FeedbackScreenshotView,
  FeedbackStatusBadge,
} from "./feedback-presentation"

interface FeedbackListPageProps {
  initialPage: {
    content: FeedbackListItemViewModel[]
    totalElements: number
    totalPages: number
    number: number
    size: number
    numberOfElements: number
  } | null
  initialError?: string
  initialErrorTitle?: string
}

export function FeedbackListPage({
  initialPage,
  initialError,
  initialErrorTitle,
}: FeedbackListPageProps) {
  const { dictionary, formatDateTime } = useLocalization()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const router = useRouter()
  const [composeOpen, setComposeOpen] = React.useState(false)
  const { page, q, status } = parseFeedbackPersonalQuery(searchParams)
  const t = dictionary.feedback
  const search = React.useRef<HTMLInputElement>(null)
  const options = [
    { value: "all", label: t.queueAllStatuses },
    ...FEEDBACK_STATUSES.map((value) => ({ value, label: t.statuses[value] })),
  ]

  function filter(term: string, selected?: string | null) {
    const next = new URLSearchParams(searchParams)
    if (term.trim()) next.set("q", term.trim())
    else next.delete("q")
    if (selected && selected !== "all") next.set("status", selected)
    else next.delete("status")
    next.set("page", "1")
    router.replace(pathname + "?" + next.toString())
  }
  const submitSearch = useDebouncedCallback(
    (term: string) => filter(term, status),
    300
  )

  React.useEffect(() => {
    if (search.current && !submitSearch.isPending())
      search.current.value = q ?? ""
  }, [q, submitSearch])

  function resetFilters() {
    submitSearch.cancel()
    if (search.current) search.current.value = ""
    filter("")
  }
  const { isPending, pageSize, setPage, setPageSize } = useAppPaginationQuery({
    totalPages: initialPage?.totalPages,
  })
  const records = initialPage?.content ?? []
  const hasNoPageResults =
    Boolean(initialPage) && records.length === 0 && page > 1

  function openCompose() {
    setComposeOpen(true)
  }

  function retry() {
    router.refresh()
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {dictionary.feedback.pageTitle}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {dictionary.feedback.pageDescription}
          </p>
        </div>
        <Button type="button" className="shrink-0" onClick={openCompose}>
          <Plus data-icon="inline-start" />
          {dictionary.feedback.newAction}
        </Button>
      </div>

      <AppListToolbar>
        <AppListToolbarLeading>
          <Input
            ref={search}
            type="search"
            defaultValue={q ?? ""}
            aria-label={t.queueSearchLabel}
            placeholder={t.queueSearchPlaceholder}
            className="w-full sm:max-w-sm"
            onChange={(event) => submitSearch(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") submitSearch.flush()
            }}
          />
        </AppListToolbarLeading>
        <AppListToolbarTrailing>
          <Select
            items={options}
            value={status ?? "all"}
            onValueChange={(value) => {
              submitSearch.cancel()
              filter(search.current?.value ?? "", value)
            }}
          >
            <SelectTrigger
              aria-label={t.queueStatusLabel}
              className="w-full sm:w-48"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </AppListToolbarTrailing>
      </AppListToolbar>

      {initialError ? (
        <EmptyState
          title={initialErrorTitle ?? dictionary.feedback.historyErrorTitle}
          description={initialError}
          actionLabel={dictionary.feedback.historyRetry}
          onAction={retry}
        />
      ) : records.length === 0 && (q || status) ? (
        <EmptyState
          title={t.queueNoResultsTitle}
          description={t.queueNoResultsDescription}
          actionLabel={dictionary.common.reset}
          onAction={resetFilters}
        />
      ) : records.length === 0 && !hasNoPageResults ? (
        <EmptyState
          title={dictionary.feedback.historyEmptyTitle}
          description={dictionary.feedback.historyEmptyDescription}
          actionLabel={dictionary.feedback.newAction}
          onAction={openCompose}
        />
      ) : hasNoPageResults ? (
        <EmptyState
          title={dictionary.feedback.queueNoResultsTitle}
          description={dictionary.feedback.queueNoResultsDescription}
          actionLabel={dictionary.common.back}
          onAction={() => {
            const next = new URLSearchParams(searchParams)
            next.set("page", "1")
            router.push(`${pathname}?${next.toString()}`)
          }}
        />
      ) : (
        <AppListTable>
          <Table>
            <TableHeader>
              <AppListTableHeaderRow>
                <AppListTableHead>
                  {dictionary.feedback.contentColumn}
                </AppListTableHead>
                <AppListTableHead className="w-48">
                  {dictionary.feedback.statusColumn}
                </AppListTableHead>
                <AppListTableHead className="w-48">
                  {dictionary.feedback.submittedColumn}
                </AppListTableHead>
                <AppListTableHead className="w-28">
                  {dictionary.feedback.screenshotColumn}
                </AppListTableHead>
              </AppListTableHeaderRow>
            </TableHeader>
            <TableBody>
              {records.map((record) => (
                <TableRow key={record.id}>
                  <TableCell className="max-w-0 align-top whitespace-normal">
                    <Link
                      href={`/feedback/${record.id}`}
                      className="line-clamp-2 font-medium break-words text-foreground hover:underline"
                    >
                      {record.content}
                    </Link>
                  </TableCell>
                  <TableCell className="align-top">
                    <FeedbackStatusBadge status={record.status} />
                  </TableCell>
                  <TableCell className="align-top text-sm text-muted-foreground">
                    {formatDateTime(record.createdAt, {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </TableCell>
                  <TableCell className="align-top">
                    <FeedbackScreenshotView
                      screenshot={record.screenshot}
                      compact
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </AppListTable>
      )}

      {initialPage ? (
        <FeedbackPaginationFooter
          page={initialPage}
          pageSize={pageSize}
          isPending={isPending}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      ) : null}

      <FeedbackComposeDialog open={composeOpen} onOpenChange={setComposeOpen} />
    </div>
  )
}

function FeedbackPaginationFooter({
  page,
  pageSize,
  isPending,
  onPageChange,
  onPageSizeChange,
}: {
  page: NonNullable<FeedbackListPageProps["initialPage"]>
  pageSize: number
  isPending: boolean
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
}) {
  const { dictionary, formatMessage, formatNumber } = useLocalization()
  const currentPage = page.number + 1
  const visibleItems = getVisibleItemRange({
    currentItemCount: page.numberOfElements,
    currentPage,
    itemsPerPage: page.size,
    totalElements: page.totalElements,
  })
  const summary =
    page.totalElements > 0
      ? formatMessage(dictionary.pagination.displayedResults, {
          from: formatNumber(visibleItems.start),
          to: formatNumber(visibleItems.end),
          total: formatNumber(page.totalElements),
        })
      : dictionary.pagination.noResults

  return (
    <AppPaginationFooter
      currentPage={currentPage}
      pageSize={pageSize}
      totalElements={page.totalElements}
      totalPages={page.totalPages}
      summary={summary}
      isPending={isPending}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
    />
  )
}

function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string
  description: string
  actionLabel: string
  onAction: () => void
}) {
  return (
    <Empty className="min-h-[280px] border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Plus />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <Button type="button" onClick={onAction}>
        {actionLabel}
      </Button>
    </Empty>
  )
}
