"use server"

import { revalidatePath } from "next/cache"

import { fetchAuthenticated } from "@/app/api/auth/action"
import { ActionResult, Page } from "@/app/lib/definitions"
import { getDictionary } from "@/app/lib/i18n/dictionaries"
import { getRequestLocale } from "@/app/lib/i18n/server"
import { reportValidationFailure } from "@/app/lib/observability/server"
import { OBSERVABILITY_OPERATIONS } from "@/app/lib/observability/semantic"
import {
  MediaReferenceRequest,
  NewsArticleListResponse,
  NewsArticleQuery,
  NewsArticleResponse,
  NewsPrimaryEventDerivationResult,
  PendingNewsEventDerivationBatchResult,
  newsArticleResponseSchema,
} from "@/app/lib/news-articles/definitions"
import { buildKeywordParams } from "@/app/lib/utils"

function revalidateNewsArticleRoutes(id?: number) {
  revalidatePath("/news-articles")

  if (typeof id === "number") {
    revalidatePath(`/news-articles/${id}`)
    return
  }

  revalidatePath("/news-articles/[id]", "page")
}

export async function getNewsArticles(
  searchParams: NewsArticleQuery
): Promise<Page<NewsArticleListResponse>> {
  const query = buildKeywordParams(searchParams)
  if (searchParams.status) query.set("status", searchParams.status)
  if (searchParams.sourceName) query.set("sourceName", searchParams.sourceName)
  if (searchParams.publishedFrom)
    query.set("publishedFrom", searchParams.publishedFrom)
  if (searchParams.publishedBefore)
    query.set("publishedBefore", searchParams.publishedBefore)
  return fetchAuthenticated<Page<NewsArticleListResponse>>(
    `/news-articles?${query}`
  )
}

export async function getNewsArticleById(
  id: number
): Promise<NewsArticleResponse> {
  const dictionary = await getDictionary(await getRequestLocale())
  const response = await fetchAuthenticated<unknown>(`/news-articles/${id}`)
  const parsed = newsArticleResponseSchema.safeParse(response)

  if (!parsed.success) {
    reportValidationFailure(
      OBSERVABILITY_OPERATIONS.backendRequest,
      { feature: "news_articles", route: "/news-articles/:id" },
      parsed.error.issues
    )
    throw new Error(dictionary.newsArticles.errorDescription)
  }

  if (parsed.data.id !== undefined && parsed.data.id !== id) {
    reportValidationFailure(
      OBSERVABILITY_OPERATIONS.backendRequest,
      { feature: "news_articles", route: "/news-articles/:id" },
      [
        {
          code: "custom",
          path: ["id"],
        },
      ]
    )
    throw new Error(dictionary.newsArticles.errorDescription)
  }

  // The request path remains the identity when the response omits its optional ID.
  return { ...parsed.data, id }
}

function getQuickDetailErrorStatus(error: unknown): number | null {
  if (typeof error !== "object" || error === null || !("status" in error)) {
    return null
  }

  return typeof error.status === "number" ? error.status : null
}

export async function getNewsArticleByIdForQuickDetail(
  id: number
): Promise<
  | { success: true; data: NewsArticleResponse }
  | { success: false; status: number | null }
> {
  try {
    return { success: true, data: await getNewsArticleById(id) }
  } catch (error: unknown) {
    return { success: false, status: getQuickDetailErrorStatus(error) }
  }
}

export async function getNewsArticlePublisherOptions(
  searchTerm = ""
): Promise<string[]> {
  const q = searchTerm.trim()
  const query = q ? new URLSearchParams({ q }).toString() : ""

  return fetchAuthenticated<string[]>(
    `/news-articles/publisher-options${query ? `?${query}` : ""}`
  )
}

export async function deleteNewsArticle(id: number): Promise<ActionResult> {
  try {
    await fetchAuthenticated<void>(`/news-articles/${id}`, {
      method: "DELETE",
    })

    revalidateNewsArticleRoutes(id)

    return { success: true, data: undefined }
  } catch (error: unknown) {
    const dictionary = await getDictionary(await getRequestLocale())
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : dictionary.newsArticles.deleteError,
    }
  }
}

export async function crawlNewsArticleFullContent(
  id: number
): Promise<ActionResult<NewsArticleResponse>> {
  try {
    const data = await fetchAuthenticated<NewsArticleResponse>(
      `/news-articles/${id}/crawl-full-content`,
      {
        method: "POST",
      }
    )

    revalidateNewsArticleRoutes(id)

    return { success: true, data }
  } catch (error: unknown) {
    const dictionary = await getDictionary(await getRequestLocale())
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : dictionary.newsArticles.featureImageError,
    }
  }
}

export async function derivePrimaryEventFromNewsArticle(
  id: number
): Promise<ActionResult<NewsPrimaryEventDerivationResult>> {
  try {
    const data = await fetchAuthenticated<NewsPrimaryEventDerivationResult>(
      `/news-articles/${id}/derive-primary-event`,
      {
        method: "POST",
      }
    )

    revalidateNewsArticleRoutes(id)

    return { success: true, data }
  } catch (error: unknown) {
    const dictionary = await getDictionary(await getRequestLocale())
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : dictionary.newsArticles.deriveEventError,
    }
  }
}

export async function derivePendingNewsArticleEvents(
  batchSize?: number
): Promise<ActionResult<PendingNewsEventDerivationBatchResult>> {
  try {
    const query = typeof batchSize === "number" ? `?batchSize=${batchSize}` : ""
    const data =
      await fetchAuthenticated<PendingNewsEventDerivationBatchResult>(
        `/news-articles/derive-pending-news-events${query}`,
        {
          method: "POST",
        }
      )

    revalidateNewsArticleRoutes()

    return { success: true, data }
  } catch (error: unknown) {
    const dictionary = await getDictionary(await getRequestLocale())
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : dictionary.newsArticles.derivePendingError,
    }
  }
}

export async function updateNewsArticleFeatureImage(
  id: number,
  request: MediaReferenceRequest
): Promise<ActionResult<NewsArticleResponse>> {
  try {
    const data = await fetchAuthenticated<NewsArticleResponse>(
      `/news-articles/${id}/feature-image`,
      {
        method: "PATCH",
        body: JSON.stringify(request),
      }
    )

    revalidateNewsArticleRoutes(id)

    return { success: true, data }
  } catch (error: unknown) {
    const dictionary = await getDictionary(await getRequestLocale())
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : dictionary.newsArticles.reloadContentError,
    }
  }
}
