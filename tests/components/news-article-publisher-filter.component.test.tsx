// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { NewsArticleFilters } from "@/app/[lang]/(main)/news-articles/news-article-filters"
import { getNewsArticlePublisherOptions } from "@/app/api/news-articles/action"
import { vi as dictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"

const replace = vi.hoisted(() => vi.fn())
vi.mock("next/navigation", () => ({
  usePathname: () => "/vi/news-articles",
  useRouter: () => ({ replace }),
  useSearchParams: () => new URLSearchParams("page=3&publishedFrom=2026-12-01"),
}))
vi.mock("@/app/api/news-articles/action", () => ({
  getNewsArticlePublisherOptions: vi.fn(),
}))
afterEach(cleanup)

it("searches publishers without filtering articles until an exact option is chosen", async () => {
  const user = userEvent.setup()
  vi.mocked(getNewsArticlePublisherOptions).mockResolvedValue([
    "CNBC",
    "CNBC Indonesia",
  ])
  render(
    <LocalizationProvider locale="vi" dictionary={dictionary}>
      <NewsArticleFilters timeZone="Asia/Bangkok" />
    </LocalizationProvider>
  )
  const input = screen.getByRole("combobox", {
    name: dictionary.newsArticles.publisherFilterLabel,
  })
  await user.type(input, "cnbc")
  const option = await screen.findByRole("option", { name: "CNBC Indonesia" })
  expect(getNewsArticlePublisherOptions).toHaveBeenCalledWith("cnbc")
  expect(replace).not.toHaveBeenCalled()
  await user.click(option)
  const params = new URL(replace.mock.lastCall?.[0], "http://localhost")
    .searchParams
  expect(params.get("sourceName[eq]")).toBe("CNBC Indonesia")
  expect(params.get("publishedFrom")).toBe("2026-12-01")
  expect(params.get("page")).toBe("1")
})
