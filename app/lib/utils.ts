import type { KeywordPageQuery, PageQuery, Sort } from "./definitions"

export const buildSortQuery = (
  sortString: string | string[] | undefined
): Sort[] => {
  if (!sortString) return []

  const sortArray = (
    typeof sortString === "string" ? sortString : sortString.join(",")
  )
    .split(",")
    .filter(Boolean)
    .map((item) => {
      const lastUnderscoreIndex = item.lastIndexOf("_")
      if (lastUnderscoreIndex === -1) {
        return { field: item, direction: "asc" as const }
      }
      const field = item.substring(0, lastUnderscoreIndex)
      const direction = item.substring(lastUnderscoreIndex + 1)
      const validDirection: "asc" | "desc" =
        direction === "asc" || direction === "desc" ? direction : "asc"
      return { field, direction: validDirection }
    })

  return sortArray
}

export function buildPageParams({ page, size, sort }: PageQuery) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  for (const { field, direction } of sort) {
    params.append("sort", `${field},${direction}`)
  }
  return params
}

export function buildKeywordParams(query: KeywordPageQuery) {
  const params = buildPageParams(query)
  const q = query.q?.trim()
  if (q) params.set("q", q)
  return params
}

export function firstQueryValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}
