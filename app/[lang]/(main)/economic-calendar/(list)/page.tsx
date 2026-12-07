import { Suspense } from "react"
import { EconomicCalendarListSkeleton } from "./page-skeleton"

import { getAllEconomicCalendarEntries } from "@/app/api/economic-calendar/action"
import { ECONOMIC_CALENDAR_READ_PERMISSIONS } from "@/app/lib/economic-calendar/permissions"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { hasAnyPermission } from "@/app/lib/permissions"
import { getCurrentPermissions } from "@/app/lib/permissions-server"
import { buildSortQuery } from "@/app/lib/utils"
import { AccessDenied } from "@/components/access-denied"

import {
  type EconomicCalendarScheduledSort,
  buildEconomicCalendarFilter,
  getEconomicCalendarDateState,
  normalizeEconomicCalendarSort,
} from "../economic-calendar-date"
import { EconomicCalendarList } from "../economic-calendar-list"

interface EconomicCalendarPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function EconomicCalendarPage({
  searchParams,
}: EconomicCalendarPageProps) {
  const permissions = await getCurrentPermissions()
  const dictionary = await getServerDictionary()

  if (!hasAnyPermission(permissions, ECONOMIC_CALENDAR_READ_PERMISSIONS)) {
    return (
      <AccessDenied
        description={dictionary.economicCalendar.readDenied}
        permission={ECONOMIC_CALENDAR_READ_PERMISSIONS[0]}
      />
    )
  }

  const params = await searchParams
  const sort = normalizeEconomicCalendarSort(params.sort)
  const dateState = getEconomicCalendarDateState(params.date)

  return (
    <Suspense
      fallback={<EconomicCalendarListSkeleton dictionary={dictionary} />}
    >
      <EconomicCalendarListContent
        sort={sort}
        searchParams={params}
        dateState={dateState}
      />
    </Suspense>
  )
}

async function EconomicCalendarListContent({
  sort,
  searchParams,
  dateState,
}: {
  sort: EconomicCalendarScheduledSort
  searchParams: { [key: string]: string | string[] | undefined }
  dateState: ReturnType<typeof getEconomicCalendarDateState>
}) {
  const filter = buildEconomicCalendarFilter(
    dateState.selectedDate,
    searchParams
  )
  const economicCalendarEntries = await getAllEconomicCalendarEntries({
    filter,
    sort: buildSortQuery(sort),
  })

  return (
    <EconomicCalendarList
      economicCalendarEntries={economicCalendarEntries}
      sort={sort}
      dateState={dateState}
    />
  )
}
