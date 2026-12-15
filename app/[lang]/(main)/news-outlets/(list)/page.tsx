import { Suspense } from "react"
import { ListSkeleton } from "./page-skeleton"

import { getNewsOutlets } from "@/app/api/news-outlets/action"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { NEWS_OUTLET_READ_PERMISSION } from "@/app/lib/news-outlets/permissions"
import { parsePaginationQuery } from "@/app/lib/pagination/query"
import { hasPermission } from "@/app/lib/permissions"
import { getCurrentPermissions } from "@/app/lib/permissions-server"
import { buildSortQuery, firstQueryValue } from "@/app/lib/utils"
import { AccessDenied } from "@/components/access-denied"

import { NewsOutletListPage } from "../news-outlet-list"

interface PageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function NewsOutletsPage({ searchParams }: PageProps) {
  const permissions = await getCurrentPermissions()
  const dictionary = await getServerDictionary()

  if (!hasPermission(permissions, NEWS_OUTLET_READ_PERMISSION)) {
    return (
      <AccessDenied
        description={dictionary.newsOutlets.readDenied}
        permission={NEWS_OUTLET_READ_PERMISSION}
      />
    )
  }

  return (
    <Suspense fallback={<ListSkeleton dictionary={dictionary} />}>
      <NewsOutletContent
        dictionary={dictionary}
        searchParamsPromise={searchParams}
      />
    </Suspense>
  )
}

async function NewsOutletContent({
  dictionary,
  searchParamsPromise,
}: {
  dictionary: Dictionary
  searchParamsPromise: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const resolvedParams = await searchParamsPromise
  const {
    page: pageParam,
    size: sizeParam,
    sort = "id_desc",
    q,
  } = resolvedParams
  const { page, size } = parsePaginationQuery({
    page: pageParam,
    size: sizeParam,
  })
  const sortQuery = buildSortQuery(sort)
  const keyword = firstQueryValue(q)?.trim()

  let newsOutletPage: Awaited<ReturnType<typeof getNewsOutlets>>
  try {
    newsOutletPage = await getNewsOutlets({
      page: page - 1,
      size,
      sort: sortQuery,
      q: keyword,
    })
  } catch (error) {
    if (error instanceof Error && "status" in error && error.status === 403) {
      return (
        <AccessDenied
          description={dictionary.newsOutlets.readDenied}
          permission={NEWS_OUTLET_READ_PERMISSION}
        />
      )
    }

    throw error
  }

  return (
    <NewsOutletListPage
      newsOutletPage={newsOutletPage}
      hasSearch={Boolean(keyword)}
    />
  )
}
