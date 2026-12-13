import { describe, expect, it } from "vitest"

import {
  buildNewsArticleQuery,
  clearNewsArticleFilters,
  getNewsArticleDateRange,
  getNewsArticleDateValue,
  removeNewsArticleFilter,
  resolveNewsArticleSort,
} from "@/app/lib/news-articles/query"
import { buildSortQuery, buildPageParams } from "@/app/lib/utils"

describe("news article query", () => {
  it("serializes keyword, exact snapshot source, status, and inclusive local days as AND filters", () => {
    expect(
      buildNewsArticleQuery(
        {
          q: " inflation ",
          status: "CONTENT_FAILED",
          sourceName: "CNBC",
          publishedFrom: "2026-09-25",
          publishedTo: "2026-09-26",
        },
        "Asia/Bangkok"
      )
    ).toEqual({
      q: "inflation",
      status: "CONTENT_FAILED",
      sourceName: "CNBC",
      publishedFrom: "2026-09-24T17:00:00.000Z",
      publishedBefore: "2026-09-26T17:00:00.000Z",
    })
  })

  it("uses the IANA zone's actual day boundaries across a daylight-saving change", () => {
    expect(
      getNewsArticleDateRange("2026-03-08", "2026-03-08", "America/New_York")
    ).toEqual({
      from: "2026-03-08T05:00:00.000Z",
      toExclusive: "2026-03-09T04:00:00.000Z",
    })
  })

  it("keeps an instant just before UTC midnight in the browser's next calendar day", () => {
    expect(
      getNewsArticleDateValue("2026-09-24T17:00:00Z", "Asia/Bangkok")
    ).toBe("2026-09-25")
  })

  it("treats publisher names as exact source snapshots rather than prefix filters", () => {
    expect(
      buildNewsArticleQuery({ sourceName: "CNBC" }, "UTC").sourceName
    ).toBe("CNBC")
    expect(
      buildNewsArticleQuery({ sourceName: "CNBC Indonesia" }, "UTC").sourceName
    ).toBe("CNBC Indonesia")
  })

  it("supports only the three producer sort options and sends one sort expression", () => {
    expect(resolveNewsArticleSort(undefined)).toBe("publishedAt_desc")

    const sort = buildSortQuery(resolveNewsArticleSort("publishedAt_asc"))
    expect(buildPageParams({ page: 1, size: 10, sort }).toString()).toContain(
      "sort=publishedAt%2Casc"
    )
    expect(resolveNewsArticleSort("createdDate_desc")).toBe("createdDate_desc")
    expect(() => resolveNewsArticleSort("title_asc")).toThrow()
  })

  it("removes one condition or clears filters while preserving keyword and sort", () => {
    const current = new URLSearchParams(
      "page=4&size=20&q=market&sort=publishedAt_asc&status=INGESTED&sourceName=CNBC&publishedFrom=2026-09-25&publishedTo=2026-09-26"
    )

    const withoutPublisher = removeNewsArticleFilter(current, "sourceName")
    expect(withoutPublisher.get("sourceName")).toBeNull()
    expect(withoutPublisher.get("status")).toBe("INGESTED")
    expect(withoutPublisher.get("q")).toBe("market")
    expect(withoutPublisher.get("sort")).toBe("publishedAt_asc")
    expect(withoutPublisher.get("page")).toBe("1")

    const cleared = clearNewsArticleFilters(current)
    expect(cleared.get("status")).toBeNull()
    expect(cleared.get("sourceName")).toBeNull()
    expect(cleared.get("publishedFrom")).toBeNull()
    expect(cleared.get("publishedTo")).toBeNull()
    expect(cleared.get("q")).toBe("market")
    expect(cleared.get("sort")).toBe("publishedAt_asc")
    expect(cleared.get("size")).toBe("20")
    expect(cleared.get("page")).toBe("1")
  })

  it("rejects malformed date and status conditions instead of sending guessed filters", () => {
    expect(() =>
      buildNewsArticleQuery({ publishedFrom: "2026-02-30" }, "UTC")
    ).toThrow()
    expect(() => buildNewsArticleQuery({ status: "UNKNOWN" }, "UTC")).toThrow()
  })
})
