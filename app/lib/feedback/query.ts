import type { FeedbackStatus } from "./definitions"
import { FEEDBACK_PAGE_SIZE, isFeedbackStatus } from "./definitions"
import { parsePaginationQuery } from "@/app/lib/pagination/query"
import { buildPageParams, firstQueryValue } from "@/app/lib/utils"

export const FEEDBACK_DEFAULT_SORT = "createdDate_desc"

export interface FeedbackPersonalQuery {
  q?: string
  status?: FeedbackStatus
  page: number
  size?: number
}

export interface FeedbackModerationQuery {
  q: string
  status: FeedbackStatus
  sort: "createdDate_asc" | "createdDate_desc"
  page: number
  size: number
}

export function parseFeedbackPersonalQuery(
  input: URLSearchParams | Record<string, string | string[] | undefined>
): FeedbackPersonalQuery {
  const get = (key: string) =>
    input instanceof URLSearchParams
      ? input.get(key)
      : firstQueryValue(input[key])
  const status = get("status")
  return {
    ...parsePaginationQuery(input),
    q: get("q")?.trim() || undefined,
    status: isFeedbackStatus(status) ? status : undefined,
  }
}

export function parseFeedbackModerationQuery(
  input: URLSearchParams | Record<string, string | string[] | undefined>
): FeedbackModerationQuery {
  const get = (key: string) =>
    input instanceof URLSearchParams
      ? (input.get(key) ?? undefined)
      : firstQueryValue(input[key])
  const pagination = parsePaginationQuery(input)
  const requestedStatus = get("status")
  const requestedSort = get("sort")

  return {
    q: (get("q") ?? "").trim(),
    status: isFeedbackStatus(requestedStatus)
      ? requestedStatus
      : "PENDING_REVIEW",
    sort:
      requestedSort === "createdDate_asc"
        ? "createdDate_asc"
        : FEEDBACK_DEFAULT_SORT,
    page: pagination.page,
    size: pagination.size,
  }
}

function feedbackPageParams(
  query: FeedbackPersonalQuery,
  direction: "asc" | "desc"
) {
  return buildPageParams({
    page: Math.max(0, query.page - 1),
    size: query.size ?? FEEDBACK_PAGE_SIZE,
    sort: [
      { field: "createdDate", direction },
      { field: "id", direction },
    ],
  })
}

export function serializeFeedbackModerationQuery(
  query: FeedbackModerationQuery
): string {
  const params = feedbackPageParams(
    query,
    query.sort === "createdDate_asc" ? "asc" : "desc"
  )
  const q = query.q.trim()
  if (q) params.set("q", q)
  params.set("status", query.status)
  return params.toString()
}

export function serializeFeedbackPersonalQuery(
  query: FeedbackPersonalQuery
): string {
  const params = feedbackPageParams(query, "desc")
  const q = query.q?.trim()
  if (q) params.set("q", q)
  if (query.status) params.set("status", query.status)
  return params.toString()
}

export function serializeFeedbackModerationUrlQuery(
  query: FeedbackModerationQuery,
  currentParams?: URLSearchParams
): string {
  const params = new URLSearchParams()
  if (query.q) params.set("q", query.q)
  params.set("status", query.status)
  params.set("sort", query.sort)
  params.set("page", String(query.page))
  params.set("size", String(query.size))

  const paginationParams = new Set(["q", "status", "sort", "page", "size"])
  for (const [key, value] of currentParams ?? []) {
    if (!paginationParams.has(key)) params.append(key, value)
  }

  return params.toString()
}
