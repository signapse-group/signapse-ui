import { Suspense } from "react"
import { EventListSkeleton } from "./page-skeleton"

import { getEvents } from "@/app/api/events/action"
import { EVENT_READ_PERMISSIONS } from "@/app/lib/events/permissions"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { parsePaginationQuery } from "@/app/lib/pagination/query"
import { hasAnyPermission } from "@/app/lib/permissions"
import { getCurrentPermissions } from "@/app/lib/permissions-server"
import { buildFilterQuery, buildSortQuery } from "@/app/lib/utils"
import { AccessDenied } from "@/components/access-denied"

import { EventList } from "../event-list"

interface PageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function EventsPage({ searchParams }: PageProps) {
  const permissions = await getCurrentPermissions()
  const dictionary = await getServerDictionary()
  const pageHeading = (
    <h1 className="sr-only">{dictionary.navigation.events}</h1>
  )

  if (!hasAnyPermission(permissions, EVENT_READ_PERMISSIONS)) {
    return (
      <>
        {pageHeading}
        <div role="alert" aria-live="assertive">
          <AccessDenied
            description={dictionary.events.readDenied}
            permission={EVENT_READ_PERMISSIONS[0]}
          />
        </div>
      </>
    )
  }

  const params = await searchParams
  const { page, size } = parsePaginationQuery(params)
  const sort = typeof params.sort === "string" ? params.sort : "occurredAt_desc"

  return (
    <>
      {pageHeading}
      <Suspense fallback={<EventListSkeleton dictionary={dictionary} />}>
        <EventListContent
          page={page}
          size={size}
          sort={sort}
          searchParams={params}
          dictionary={dictionary}
        />
      </Suspense>
    </>
  )
}

async function EventListContent({
  page,
  size,
  sort,
  searchParams,
  dictionary,
}: {
  page: number
  size: number
  sort: string
  searchParams: { [key: string]: string | string[] | undefined }
  dictionary: Dictionary
}) {
  const filter = buildFilterQuery(searchParams)
  const sortQuery = buildSortQuery(sort)
  const result = await loadEventPage({
    page: page - 1,
    size,
    filter,
    sort: sortQuery,
  })

  if (result.kind === "error") {
    const error = result.error
    if (error instanceof Error && "status" in error && error.status === 403) {
      return (
        <div role="alert" aria-live="assertive">
          <AccessDenied
            description={dictionary.events.readDenied}
            permission={EVENT_READ_PERMISSIONS[0]}
          />
        </div>
      )
    }

    throw error
  }

  return <EventList eventPage={result.eventPage} hasSearch={Boolean(filter)} />
}

async function loadEventPage(input: Parameters<typeof getEvents>[0]) {
  try {
    return { kind: "success" as const, eventPage: await getEvents(input) }
  } catch (error) {
    return { kind: "error" as const, error }
  }
}
