import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import {
  AppListTable,
  AppListTableHead,
  AppListTableHeaderRow,
} from "@/components/app-list-table"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

function EconomicCalendarListPlaceholder({
  dictionary,
}: {
  dictionary: Dictionary
}) {
  return (
    <div
      aria-busy="true"
      aria-label={dictionary.navigation.economicCalendar}
      className="flex min-w-0 flex-col"
      role="region"
    >
      <div className="grid min-w-0 gap-2 min-[768px]:grid-cols-[auto_minmax(0,1fr)] min-[768px]:items-center">
        <div className="order-1 flex min-w-0 items-center gap-1">
          <Skeleton className="h-6 w-32 min-w-0 flex-1 min-[390px]:h-7 min-[390px]:w-40 min-[768px]:w-32 min-[768px]:flex-none" />
          <Skeleton className="size-11 shrink-0 min-[768px]:size-8" />
          <Skeleton className="size-11 shrink-0 min-[768px]:size-8" />
          <Skeleton className="h-8 w-20 shrink-0" />
        </div>
        <div className="order-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm min-[768px]:order-2 min-[768px]:justify-end">
          <Skeleton className="inline-flex h-4 w-16" />
          <div className="inline-flex items-center gap-1.5">
            <Skeleton className="size-4" />
            <Skeleton className="h-4 w-16" />
          </div>
          <Skeleton className="h-8 w-28" />
        </div>
        <div className="order-2 flex gap-1 overflow-hidden min-[768px]:order-3 min-[768px]:col-span-2">
          {Array.from({ length: 20 }).map((_, index) => (
            <Skeleton
              key={index}
              className="h-16 min-w-11 shrink-0 basis-1/7 md:basis-[max(58px,5%)]"
            />
          ))}
        </div>
      </div>

      <div className="mt-4 flex min-w-0 flex-col gap-2 min-[1024px]:flex-row">
        <div className="flex min-w-0 flex-col gap-2 min-[768px]:flex-row min-[768px]:items-center min-[1024px]:flex-1">
          <Skeleton className="hidden h-8 w-20 min-[768px]:block" />
          <Skeleton className="h-11 w-full min-[1024px]:max-w-96 md:h-8" />
        </div>
        <div className="flex w-full flex-wrap items-center justify-between gap-2 min-[768px]:flex-nowrap min-[1024px]:w-auto">
          <div className="flex w-full items-center justify-between gap-2 min-[768px]:hidden">
            <Skeleton className="h-11 w-24" />
            <Skeleton className="h-11 w-[132px]" />
            <Skeleton className="h-11 w-20" />
          </div>
          <div className="hidden w-full flex-wrap items-center justify-between gap-2 min-[768px]:flex min-[1024px]:w-auto">
            <div className="flex items-center gap-2">
              <Skeleton className="h-9 w-[140px]" />
              <Skeleton className="h-9 w-[140px]" />
            </div>
            <Skeleton className="h-9 w-[148px]" />
          </div>
        </div>
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card min-[768px]:hidden">
        <div className="border-b border-border bg-muted/40 px-3 py-2">
          <Skeleton className="h-4 w-24" />
        </div>
        {Array.from({ length: 2 }).map((_, index) => (
          <div key={index} className="border-b border-border px-3 py-2">
            <Skeleton className="h-4 w-4/5" />
            <div className="mt-1 flex justify-between gap-2">
              <Skeleton className="h-5 w-12 rounded-full" />
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <div className="mt-1 grid grid-cols-3 gap-2">
              {Array.from({ length: 3 }).map((__, valueIndex) => (
                <div key={valueIndex}>
                  <Skeleton className="h-3 w-14" />
                  <Skeleton className="mt-1 h-4 w-16" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <AppListTable className="hidden min-[768px]:block">
        <Table className="table-fixed [&_th]:wrap-anywhere [&_th]:whitespace-normal">
          <TableHeader>
            <AppListTableHeaderRow>
              <AppListTableHead
                scope="col"
                className="w-[84px] min-[1440px]:w-[8%]"
              >
                {dictionary.economicCalendar.timeColumn}
              </AppListTableHead>
              <AppListTableHead
                scope="col"
                className="w-[84px] min-[980px]:w-[10%]"
              >
                {dictionary.economicCalendar.currencyColumn}
              </AppListTableHead>
              <AppListTableHead
                scope="col"
                className="hidden w-28 min-[980px]:table-cell"
              >
                {dictionary.economicCalendar.impactColumn}
              </AppListTableHead>
              <AppListTableHead
                scope="col"
                className="min-w-40 min-[980px]:min-w-72"
              >
                {dictionary.economicCalendar.eventColumn}
              </AppListTableHead>
              <AppListTableHead
                scope="col"
                className="w-20 text-right min-[980px]:w-[10%]"
              >
                {dictionary.economicCalendar.actual}
              </AppListTableHead>
              <AppListTableHead
                scope="col"
                className="w-20 text-right min-[980px]:w-[10%]"
              >
                {dictionary.economicCalendar.forecast}
              </AppListTableHead>
              <AppListTableHead
                scope="col"
                className="w-20 text-right min-[980px]:w-[10%]"
              >
                {dictionary.economicCalendar.previous}
              </AppListTableHead>
              <AppListTableHead
                scope="col"
                className="w-[100px] text-center min-[980px]:w-[11%]"
              >
                {dictionary.economicCalendar.status}
              </AppListTableHead>
            </AppListTableHeaderRow>
          </TableHeader>
          <TableBody>
            <TableRow className="h-11">
              <TableCell rowSpan={2} className="align-top">
                <Skeleton className="h-4 w-12" />
              </TableCell>
              <TableCell rowSpan={2} className="align-top">
                <Skeleton className="h-4 w-12" />
              </TableCell>
              <TableCell className="hidden align-top min-[980px]:table-cell">
                <Skeleton className="h-5 w-12 rounded-full" />
              </TableCell>
              <TableCell className="align-top">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="mt-1 h-5 w-16 rounded-full min-[980px]:hidden" />
              </TableCell>
              <TableCell className="align-top">
                <Skeleton className="ml-auto h-4 w-16" />
              </TableCell>
              <TableCell className="align-top">
                <Skeleton className="ml-auto h-4 w-16" />
              </TableCell>
              <TableCell className="align-top">
                <Skeleton className="ml-auto h-4 w-16" />
              </TableCell>
              <TableCell className="text-right align-top">
                <Skeleton className="mx-auto h-5 w-16 rounded-full" />
              </TableCell>
            </TableRow>
            <TableRow className="h-11">
              <TableCell className="hidden align-top min-[980px]:table-cell">
                <Skeleton className="h-5 w-12 rounded-full" />
              </TableCell>
              <TableCell className="align-top">
                <Skeleton className="h-4 w-3/5" />
                <Skeleton className="mt-1 h-5 w-16 rounded-full min-[980px]:hidden" />
              </TableCell>
              <TableCell className="align-top">
                <Skeleton className="ml-auto h-4 w-16" />
              </TableCell>
              <TableCell className="align-top">
                <Skeleton className="ml-auto h-4 w-16" />
              </TableCell>
              <TableCell className="align-top">
                <Skeleton className="ml-auto h-4 w-16" />
              </TableCell>
              <TableCell className="text-right align-top">
                <Skeleton className="mx-auto h-5 w-16 rounded-full" />
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </AppListTable>

      <div className="mt-4 flex justify-center">
        <Skeleton className="h-8 w-36" />
      </div>
    </div>
  )
}

export function EconomicCalendarListSkeleton({
  dictionary,
}: {
  dictionary: Dictionary
}) {
  return (
    <>
      <span className="sr-only" role="status">
        {dictionary.economicCalendar.loadingAnnouncement}
      </span>
      <EconomicCalendarListPlaceholder dictionary={dictionary} />
    </>
  )
}
