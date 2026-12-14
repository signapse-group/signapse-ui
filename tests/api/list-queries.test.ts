import { expect, it, vi } from "vitest"

import { getAiProviderConfigsRaw } from "@/app/api/ai-provider-configs/action"
import { getAssets } from "@/app/api/assets/action"
import { fetchAuthenticated } from "@/app/api/auth/action"
import { getBlogs } from "@/app/api/blogs/action"
import { getCronjobs } from "@/app/api/cronjobs/action"
import { getEconomicCalendarEntries } from "@/app/api/economic-calendar/action"
import { getEvents } from "@/app/api/events/action"
import {
  getModerationFeedback,
  getPersonalFeedback,
} from "@/app/api/feedback/action"
import { getMarketConversations } from "@/app/api/market-conversations/action"
import { getNarratives } from "@/app/api/narratives/action"
import {
  getNewsArticles,
  getNewsArticlePublisherOptions,
} from "@/app/api/news-articles/action"
import {
  getActiveNewsOutlets,
  getNewsOutlets,
} from "@/app/api/news-outlets/action"
import { getPersonalNotes } from "@/app/api/personal-notes/action"
import { getSystemPrompts } from "@/app/api/system-prompts/action"
import { getTelegramFeatureSettings } from "@/app/api/telegram/action"
import { getUsers } from "@/app/api/user/action"
import { getWorkspaceWatchlistAssets } from "@/app/api/watchlists/action"
import { getMyWorkspaces } from "@/app/api/workspaces/action"

vi.mock("@/app/api/auth/action", () => ({ fetchAuthenticated: vi.fn() }))
vi.mock("@/app/lib/permissions-server", () => ({
  getCurrentPermissions: async () => ["system-prompt:read"],
}))
vi.mock("@/app/lib/i18n/server", () => ({
  getRequestLocale: async () => "en",
  getServerDictionary: async () => ({}),
}))
vi.mock("@/app/lib/i18n/dictionaries", () => ({
  getDictionary: async () => ({}),
}))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

const page = { page: 1, size: 20, sort: [] }
const paging = { page: "1", size: "20" }
const q = "O'Brien & 50%_+Đ"
const search = { ...page, q: "  " + q + "  ", unexpected: "ignore" }
const feedback = {
  page: 2,
  size: 20,
  q: search.q,
  sort: "createdDate_desc",
  status: "PENDING_REVIEW",
} as const
const feedbackParams = { ...paging, sort: "id,desc" }
const scheduledFrom = "2026-11-21T00:00:00+07:00"
const scheduledBefore = "2026-11-22T00:00:00+07:00"
const publishedFrom = "2026-03-08T05:00:00Z"
const publishedBefore = "2026-03-09T04:00:00Z"
const email = "user+tag@example.org"
const sourceName = "Today's News & Co"

const cases: [string, () => Promise<unknown>, Record<string, string>][] = [
  ["/users", () => getUsers({ ...search, email }), { ...paging, q, email }],
  [
    "/users",
    () => getUsers({ ...search, email, roleId: 7, active: false }),
    { ...paging, q, email, roleId: "7", active: "false" },
  ],
  ["/cronjobs", () => getCronjobs(search), { ...paging, q }],
  [
    "/assets",
    () => getAssets({ ...search, name: "Gold", symbol: "XAU" }),
    { ...paging, q, name: "Gold", symbol: "XAU" },
  ],
  [
    "/blogs",
    () => getBlogs({ ...search, status: "DRAFT" }),
    { ...paging, q, status: "DRAFT" },
  ],
  [
    "/feedback-submissions",
    () => getModerationFeedback(feedback),
    { ...feedbackParams, q, status: feedback.status },
  ],
  ["/news-outlets", () => getNewsOutlets(search), { ...paging, q }],
  [
    "/news-outlets/active",
    () => getActiveNewsOutlets(search),
    { ...paging, q },
  ],
  ["/events", () => getEvents(search), { ...paging, q }],
  [
    "/market-conversations",
    () =>
      getMarketConversations({
        ...search,
        assetId: 8,
        sort: [
          { field: "lastModifiedDate", direction: "desc" },
          { field: "id", direction: "desc" },
        ],
      }),
    { ...paging, q, assetId: "8", sort: "id,desc" },
  ],
  [
    "/telegram/feature-settings",
    () =>
      getTelegramFeatureSettings({
        workspaceId: 7,
        featureKey: "SIGNAL_ENGINE",
      }),
    { workspaceId: "7", featureKey: "SIGNAL_ENGINE" },
  ],
  [
    "/economic-calendar",
    () =>
      getEconomicCalendarEntries({
        ...search,
        currencyCode: "USD",
        impact: "HIGH",
        scheduledFrom,
        scheduledBefore,
      }),
    {
      ...paging,
      q,
      currencyCode: "USD",
      impact: "HIGH",
      scheduledFrom,
      scheduledBefore,
    },
  ],
  [
    "/news-articles",
    () =>
      getNewsArticles({
        ...search,
        status: "INGESTED",
        sourceName,
        publishedFrom,
        publishedBefore,
      }),
    {
      ...paging,
      q,
      status: "INGESTED",
      sourceName,
      publishedFrom,
      publishedBefore,
    },
  ],
  [
    "/news-articles/publisher-options",
    () => getNewsArticlePublisherOptions(search.q),
    { q },
  ],
  ["/me/workspaces", () => getMyWorkspaces(search), paging],
  ["/watchlists", () => getWorkspaceWatchlistAssets(search), paging],
  ["/me/notes", () => getPersonalNotes(search), paging],
  [
    "/me/feedback-submissions",
    () => getPersonalFeedback(feedback),
    { ...feedbackParams, q, status: feedback.status },
  ],
  ["/ai-provider-configs", () => getAiProviderConfigsRaw(page), paging],
  ["/system-prompts", () => getSystemPrompts(), { page: "0", size: "100" }],
  ["/narratives", () => getNarratives(search), paging],
  ["/cronjobs", () => getCronjobs({ ...page, q: "   " }), paging],
  [
    "/news-articles/publisher-options",
    () => getNewsArticlePublisherOptions(" "),
    {},
  ],
  ["/telegram/feature-settings", () => getTelegramFeatureSettings(), {}],
]

it.each(cases)(
  "GET %s sends only its published query parameters",
  async (path, read, expected) => {
    // Stop at the HTTP boundary, before feature-specific response decoding.
    const stop = new Error("Request captured")
    vi.mocked(fetchAuthenticated).mockRejectedValueOnce(stop)
    await expect(read()).rejects.toBe(stop)
    expect(fetchAuthenticated).toHaveBeenCalledTimes(1)
    const url = new URL(
      vi.mocked(fetchAuthenticated).mock.calls[0][0],
      "https://api.example.test"
    )
    expect(url.pathname).toBe(path)
    expect(url.searchParams.has("$filter")).toBe(false)
    expect(Object.fromEntries(url.searchParams)).toEqual(expected)
    if (path.endsWith("feedback-submissions")) {
      expect(url.searchParams.getAll("sort")).toEqual([
        "createdDate,desc",
        "id,desc",
      ])
    }
    if (path === "/market-conversations") {
      expect(url.searchParams.getAll("sort")).toEqual([
        "lastModifiedDate,desc",
        "id,desc",
      ])
    }
  }
)
