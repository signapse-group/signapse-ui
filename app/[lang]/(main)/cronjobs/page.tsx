import { Suspense } from "react"
import { CronjobListSkeleton } from "./page-skeleton"

import { getCronjobs } from "@/app/api/cronjobs/action"
import type {
  CronjobListResponse,
  CronjobPageResponse,
} from "@/app/lib/cronjobs/definitions"
import type { Page as PaginationPage } from "@/app/lib/definitions"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { parsePaginationQuery } from "@/app/lib/pagination/query"
import { hasPermission } from "@/app/lib/permissions"
import { getCurrentPermissions } from "@/app/lib/permissions-server"
import { buildFilterQuery, buildSortQuery } from "@/app/lib/utils"
import { AccessDenied } from "@/components/access-denied"

import { CronjobDetailContent, CronjobDetailSkeleton } from "./cronjob-detail"
import { CronjobListPage } from "./cronjob-list"

type CronjobSearchParams = {
  [key: string]: string | string[] | undefined
}

interface CronjobPageProps {
  searchParams: Promise<CronjobSearchParams>
}

export default async function Page({ searchParams }: CronjobPageProps) {
  const [permissions, dictionary] = await Promise.all([
    getCurrentPermissions(),
    getServerDictionary(),
  ])

  if (!hasPermission(permissions, "cronjob:read")) {
    return (
      <AccessDenied
        description={dictionary.cronjobs.readDenied}
        permission="cronjob:read"
      />
    )
  }

  return (
    <Suspense
      fallback={<CronjobListSkeleton label={dictionary.cronjobs.loadingList} />}
    >
      <CronjobListContent
        searchParamsPromise={searchParams}
        dictionary={dictionary}
      />
    </Suspense>
  )
}

async function CronjobListContent({
  searchParamsPromise,
  dictionary,
}: {
  searchParamsPromise: Promise<CronjobSearchParams>
  dictionary: Dictionary
}) {
  const resolvedParams = await searchParamsPromise
  const {
    page: pageParam,
    size: sizeParam,
    sort = "",
    detail,
    ...filterParams
  } = resolvedParams
  const { page, size } = parsePaginationQuery({
    page: pageParam,
    size: sizeParam,
  })

  let cronjobResponse: CronjobPageResponse
  try {
    cronjobResponse = await getCronjobs({
      filter: buildFilterQuery(filterParams),
      page: page - 1,
      size,
      sort: buildSortQuery(sort as string),
    })
  } catch (error) {
    if (getBackendStatus(error) === 403) {
      return (
        <AccessDenied
          description={dictionary.cronjobs.readDenied}
          permission="cronjob:read"
        />
      )
    }
    throw error
  }

  if (cronjobResponse.content === undefined) {
    throw new Error("Cronjob list response omitted content")
  }

  const selectedDetailId = Array.isArray(detail) ? detail[0] : detail
  const closeHref = buildCloseDetailHref(resolvedParams)

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {selectedDetailId ? (
        <Suspense
          fallback={
            <CronjobDetailSkeleton label={dictionary.cronjobs.detailLoading} />
          }
        >
          <CronjobDetailContent id={selectedDetailId} closeHref={closeHref} />
        </Suspense>
      ) : null}
      <CronjobListPage
        cronjobPage={{
          content: cronjobResponse.content,
          pagination: getCronjobPagination(cronjobResponse),
        }}
      />
    </div>
  )
}

function getCronjobPagination(
  page: CronjobPageResponse
):
  | Pick<
      PaginationPage<CronjobListResponse>,
      "number" | "numberOfElements" | "size" | "totalElements" | "totalPages"
    >
  | undefined {
  const { number, numberOfElements, size, totalElements, totalPages } = page
  if (
    number === undefined ||
    numberOfElements === undefined ||
    size === undefined ||
    totalElements === undefined ||
    totalPages === undefined
  ) {
    return undefined
  }

  return { number, numberOfElements, size, totalElements, totalPages }
}

function getBackendStatus(error: unknown): number | undefined {
  return error instanceof Error &&
    "status" in error &&
    typeof error.status === "number"
    ? error.status
    : undefined
}

function buildCloseDetailHref(searchParams: CronjobSearchParams): string {
  const query = new URLSearchParams()

  Object.entries(searchParams).forEach(([key, value]) => {
    if (key === "detail") {
      return
    }
    if (Array.isArray(value)) {
      value.forEach((entry) => query.append(key, entry))
    } else if (value !== undefined) {
      query.append(key, value)
    }
  })

  const suffix = query.toString()
  return `/cronjobs${suffix ? `?${suffix}` : ""}#cronjob-list`
}
