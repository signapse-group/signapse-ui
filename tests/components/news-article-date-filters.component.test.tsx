// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

import { NewsArticleFilters } from "@/app/[lang]/(main)/news-articles/news-article-filters"
import { vi as dictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"

const navigation = vi.hoisted(() => ({ search: "", replace: vi.fn() }))
vi.mock("next/navigation", () => ({
  usePathname: () => "/vi/news-articles",
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}))
vi.mock("@/app/api/news-articles/action", () => ({
  getNewsArticlePublisherOptions: vi.fn(),
}))

afterEach(cleanup)

it.each([
  {
    key: "publishedFrom",
    other: "publishedTo",
    label: dictionary.newsArticles.startDateLabel,
    blockedDay: "16",
  },
  {
    key: "publishedTo",
    other: "publishedFrom",
    label: dictionary.newsArticles.endDateLabel,
    blockedDay: "14",
  },
])(
  "selects a $key without crossing or replacing the other bound",
  async ({ key, other, label, blockedDay }) => {
    navigation.search = `page=3&${other}=2026-12-15`
    const user = userEvent.setup()
    render(
      <LocalizationProvider locale="vi" dictionary={dictionary}>
        <NewsArticleFilters timeZone="Asia/Bangkok" />
      </LocalizationProvider>
    )
    await user.click(screen.getByRole("button", { name: label }))
    const calendar = within(await screen.findByRole("grid"))
    expect(calendar.getByText(blockedDay).closest("button")).toBeDisabled()
    await user.click(calendar.getByText("15"))
    const href = navigation.replace.mock.lastCall?.[0]
    const params = new URL(href, "http://localhost").searchParams
    expect(params.get(other)).toBe("2026-12-15")
    expect(params.get(key)).toBe("2026-12-15")
    expect(params.get("page")).toBe("1")
  }
)
