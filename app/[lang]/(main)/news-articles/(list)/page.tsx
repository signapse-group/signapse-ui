import { Suspense } from "react"
import { NewsArticleListSkeleton } from "./page-skeleton"

import { getNewsArticles } from "@/app/api/news-articles/action"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { getRequestTimeZone } from "@/app/lib/i18n/time-zone-server"
import { NEWS_ARTICLE_READ_PERMISSIONS } from "@/app/lib/news-articles/permissions"
import {
  buildNewsArticleQuery,
  resolveNewsArticleSort,
} from "@/app/lib/news-articles/query"
import { parsePaginationQuery } from "@/app/lib/pagination/query"
import { hasAnyPermission } from "@/app/lib/permissions"
import { getCurrentPermissions } from "@/app/lib/permissions-server"
import { buildSortQuery } from "@/app/lib/utils"
import { AccessDenied } from "@/components/access-denied"

import { AppTimeZoneSync } from "@/components/app-time-zone-sync"
import { NewsArticleList } from "../news-article-list"
import { NewsArticleListError } from "../news-article-list-error"

interface PageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export default async function NewsArticlesPage({ searchParams }: PageProps) {
  const permissions = await getCurrentPermissions()
  const dictionary = await getServerDictionary()

  if (!hasAnyPermission(permissions, NEWS_ARTICLE_READ_PERMISSIONS)) {
    return (
      <AccessDenied
        description={dictionary.newsArticles.readDenied}
        permission={NEWS_ARTICLE_READ_PERMISSIONS[0]}
      />
    )
  }

  const params = await searchParams
  const { timeZone, known: timeZoneKnown } = await getRequestTimeZone()
  const { page, size } = parsePaginationQuery(params)

  return (
    <Suspense fallback={<NewsArticleListSkeleton dictionary={dictionary} />}>
      <AppTimeZoneSync
        timeZone={timeZone}
        timeZoneKnown={timeZoneKnown}
        fallback={<NewsArticleListSkeleton dictionary={dictionary} />}
      >
        <NewsArticleListContent
          page={page}
          size={size}
          searchParams={params}
          timeZone={timeZone}
          dictionary={dictionary}
        />
      </AppTimeZoneSync>
    </Suspense>
  )
}

async function NewsArticleListContent({
  page,
  size,
  searchParams,
  timeZone,
  dictionary,
}: {
  page: number
  size: number
  searchParams: { [key: string]: string | string[] | undefined }
  timeZone: string
  dictionary: Dictionary
}) {
  let query: ReturnType<typeof buildNewsArticleQuery>
  let sortQuery
  try {
    query = buildNewsArticleQuery(searchParams, timeZone)
    sortQuery = buildSortQuery(resolveNewsArticleSort(searchParams.sort))
  } catch {
    return <NewsArticleListError kind="query" dictionary={dictionary} />
  }

  let newsArticlePage: Awaited<ReturnType<typeof getNewsArticles>> | undefined
  let fetchError: unknown
  let fetchFailed = false
  try {
    newsArticlePage = await getNewsArticles({
      page: page - 1,
      size,
      ...query,
      sort: sortQuery,
    })
  } catch (error) {
    fetchError = error
    fetchFailed = true
  }

  if (fetchFailed || !newsArticlePage) {
    const status = getHttpStatus(fetchError)

    if (status === 401 || status === 403) {
      return (
        <AccessDenied
          description={dictionary.newsArticles.readDenied}
          permission={NEWS_ARTICLE_READ_PERMISSIONS[0]}
        />
      )
    }

    if (status === 400 || status === 422) {
      return <NewsArticleListError kind="query" dictionary={dictionary} />
    }

    return <NewsArticleListError kind="load" dictionary={dictionary} />
  }

  return (
    <NewsArticleList newsArticlePage={newsArticlePage} timeZone={timeZone} />
  )
}

function getHttpStatus(error: unknown) {
  if (typeof error !== "object" || error === null) return undefined
  const status = (error as { status?: unknown }).status
  return typeof status === "number" ? status : undefined
}
