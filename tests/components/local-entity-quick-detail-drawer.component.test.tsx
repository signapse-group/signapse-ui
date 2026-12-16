// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cloneElement,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react"

const {
  getEventByIdForQuickDetail,
  getNewsArticleByIdForQuickDetail,
  useHasAnyPermission,
} = vi.hoisted(() => ({
  getEventByIdForQuickDetail: vi.fn(),
  getNewsArticleByIdForQuickDetail: vi.fn(),
  useHasAnyPermission: vi.fn(() => true),
}))

vi.mock("@/app/api/events/action", () => ({
  getEventByIdForQuickDetail,
}))

vi.mock("@/app/api/news-articles/action", () => ({
  getNewsArticleByIdForQuickDetail,
}))

vi.mock("@/components/permission-provider", () => ({
  useHasAnyPermission,
}))

vi.mock("@/components/ui/drawer", () => ({
  DrawerHeader: ({ children }: { children: ReactNode }) => (
    <header>{children}</header>
  ),
  DrawerTitle: ({
    children,
    className,
  }: {
    children: ReactNode
    className?: string
  }) => <h2 className={className}>{children}</h2>,
}))

vi.mock("@/components/ui/drawer-content-in-overlay", () => ({
  DrawerInOverlay: ({
    open,
    children,
  }: {
    open?: boolean
    children: ReactNode
  }) => (open ? <div role="dialog">{children}</div> : null),
  DrawerContentInOverlay: ({
    children,
    "data-quick-detail-placement": placement,
    "data-quick-detail-profile": profile,
  }: {
    children: ReactNode
    "data-quick-detail-placement"?: string
    "data-quick-detail-profile"?: string
  }) => (
    <div
      data-quick-detail-placement={placement}
      data-quick-detail-profile={profile}
    >
      {children}
    </div>
  ),
}))

vi.mock("@/components/ui/badge", () => ({
  Badge: ({
    children,
    render,
  }: {
    children: ReactNode
    render?: ReactElement
  }) => (render ? cloneElement(render, {}, children) : <span>{children}</span>),
}))

vi.mock("next/image", () => ({
  default: (props: ComponentProps<"img">) => (
    <img {...props} alt={props.alt ?? ""} />
  ),
}))

import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { en as enDictionary } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { EventResponse } from "@/app/lib/events/definitions"
import { formatNewsArticleDateTime } from "@/app/lib/news-articles/date-time"
import type { NewsArticleResponse } from "@/app/lib/news-articles/definitions"

import {
  DashboardQuickDetailButton,
  DashboardQuickDetailProvider,
} from "@/app/[lang]/(main)/dashboard/dashboard-quick-detail"
import { LocalEntityQuickDetailDrawer } from "@/app/[lang]/(main)/local-entity-quick-detail-drawer"

const article: NewsArticleResponse = {
  id: 42,
  title: "Bài viết mẫu",
  description: "Tóm tắt bài viết.",
  url: "https://example.com/articles/42",
  sourceName: "Reuters",
  publishedAt: "2026-08-19T12:30:00.000Z",
  status: "INGESTED",
  createdDate: "2026-08-19T12:00:00.000Z",
  content: "# Nội dung\n\nMột đoạn Markdown.",
  featureImage: {
    id: 7,
    name: "article-image.jpg",
    altText: "Ảnh minh họa bài viết",
    urlOriginal: "/images/article-original.jpg",
    urlMedium: "/images/article-medium.jpg",
  },
  linkedEvents: [
    {
      eventId: 9,
      eventTitle: "Sự kiện liên quan không hiển thị",
    },
  ],
}

const event = {
  id: 73,
  title: "Sự kiện được chọn trong dòng thời gian",
  canonicalKey: null,
  description: null,
  status: "ENRICHED",
  confidence: null,
  occurredAt: null,
  createdDate: "2026-08-19T12:00:00.000Z",
  assets: [],
  themes: [],
  evidence: [],
  marketReactions: [],
} satisfies EventResponse

function renderDrawer(selectedArticle: NewsArticleResponse = article) {
  getNewsArticleByIdForQuickDetail.mockResolvedValueOnce({
    success: true,
    data: selectedArticle,
  })

  return render(
    <LocalizationProvider locale="vi" dictionary={viDictionary}>
      <LocalEntityQuickDetailDrawer
        entity={{ id: selectedArticle.id, kind: "news-article" }}
        onClose={vi.fn()}
        owner="dashboard"
      />
    </LocalizationProvider>
  )
}

function renderEventDrawer(selectedEvent: EventResponse = event) {
  getEventByIdForQuickDetail.mockResolvedValueOnce({
    success: true,
    data: selectedEvent,
  })

  return render(
    <LocalizationProvider locale="vi" dictionary={viDictionary}>
      <LocalEntityQuickDetailDrawer
        entity={{ id: selectedEvent.id, kind: "event" }}
        onClose={vi.fn()}
        owner="dashboard"
      />
    </LocalizationProvider>
  )
}

describe("LocalEntityQuickDetailDrawer news article reading surface", () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.clearAllMocks()
    useHasAnyPermission.mockImplementation(() => true)
  })

  it("renders the current reader hierarchy without linked-event content", async () => {
    renderDrawer()

    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: article.title ?? "",
        })
      ).toBeInTheDocument()
    })

    const heading = screen.getByRole("heading", {
      level: 2,
      name: article.title ?? "",
    })
    expect(heading.closest("header")).not.toBeNull()
    expect(heading.closest("header")?.querySelector("p")).toBeNull()

    expect(screen.getByText(article.description!)).toBeInTheDocument()
    expect(
      screen.getByText(viDictionary.newsArticles.statusLabels[article.status!])
    ).toBeInTheDocument()
    expect(screen.getByText(article.sourceName!)).toBeInTheDocument()
    expect(useHasAnyPermission).toHaveBeenCalledWith(["news-article:read"])
    expect(
      screen.getByRole("link", {
        name: viDictionary.newsArticles.openOriginalLink,
      })
    ).toHaveAttribute("href", article.url)
    expect(
      screen.getByRole("img", { name: article.featureImage!.altText! })
    ).toHaveClass("max-w-full")
    expect(
      screen.getByRole("heading", { level: 2, name: "Nội dung" })
    ).toBeInTheDocument()
    expect(
      screen.queryByText("Sự kiện liên quan không hiển thị")
    ).not.toBeInTheDocument()
  })

  it("omits the original-source action and media when optional values are absent", async () => {
    const articleWithoutOptionalRegions: NewsArticleResponse = {
      ...article,
      id: 43,
      title: "Bài viết không có URL",
      description: null,
      url: "",
      featureImage: null,
      sourceName: undefined,
    }

    renderDrawer(articleWithoutOptionalRegions)

    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: articleWithoutOptionalRegions.title ?? "",
        })
      ).toBeInTheDocument()
    })

    expect(
      screen.queryByRole("link", {
        name: viDictionary.newsArticles.openOriginalLink,
      })
    ).not.toBeInTheDocument()
    expect(
      screen.getByText(viDictionary.newsArticles.noOutlet)
    ).toBeInTheDocument()
    expect(screen.queryByRole("img")).not.toBeInTheDocument()
    expect(
      screen.getByText(viDictionary.newsArticles.descriptionUnavailable)
    ).toBeInTheDocument()
    expect(
      screen.queryByText("Sự kiện liên quan không hiển thị")
    ).not.toBeInTheDocument()
  })

  it("formats the quick reader timestamp with the browser IANA timezone", async () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
      locale: "en-US",
      calendar: "gregory",
      numberingSystem: "latn",
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      weekday: "long",
      era: "AD",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      timeZoneName: "long",
      hourCycle: "h12",
    })

    renderDrawer()

    const expected = formatNewsArticleDateTime(
      article.publishedAt,
      "vi",
      "Asia/Bangkok",
      viDictionary.common.notAvailable
    )
    await waitFor(() => expect(screen.getByText(expected)).toBeInTheDocument())
  })

  it("keeps the canonical action during transient errors and retries the snapshot", async () => {
    const backendError = new Error("internal Article service detail")
    getNewsArticleByIdForQuickDetail
      .mockRejectedValueOnce(backendError)
      .mockResolvedValueOnce({
        success: true,
        data: {
          ...article,
          title: "Bài viết sau khi thử lại",
        },
      })

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <LocalEntityQuickDetailDrawer
          entity={{ id: article.id, kind: "news-article" }}
          onClose={vi.fn()}
          owner="dashboard"
        />
      </LocalizationProvider>
    )

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument()
    })
    expect(
      screen.getByText(viDictionary.quickDetail.errorDescription)
    ).toBeInTheDocument()
    expect(screen.queryByText(backendError.message)).not.toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: viDictionary.common.openFullPage })
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole("button", { name: viDictionary.common.retry })
    )

    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: /Bài viết sau khi thử lại/,
        })
      ).toBeInTheDocument()
    })
    expect(getNewsArticleByIdForQuickDetail).toHaveBeenCalledTimes(2)
  })

  it("does not show a previous snapshot while another entity opens", async () => {
    const nextArticle: NewsArticleResponse = {
      ...article,
      id: 43,
      title: "Bài viết thứ hai",
    }
    let resolveNextArticle:
      | ((value: { success: true; data: NewsArticleResponse }) => void)
      | undefined

    getNewsArticleByIdForQuickDetail
      .mockResolvedValueOnce({ success: true, data: article })
      .mockImplementationOnce(
        () =>
          new Promise<{ success: true; data: NewsArticleResponse }>(
            (resolve) => {
              resolveNextArticle = resolve
            }
          )
      )

    const view = render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <LocalEntityQuickDetailDrawer
          entity={{ id: article.id, kind: "news-article" }}
          onClose={vi.fn()}
          owner="dashboard"
        />
      </LocalizationProvider>
    )

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: new RegExp(article.title ?? "") })
      ).toBeInTheDocument()
    })

    view.rerender(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <LocalEntityQuickDetailDrawer
          entity={{ id: nextArticle.id, kind: "news-article" }}
          onClose={vi.fn()}
          owner="dashboard"
        />
      </LocalizationProvider>
    )

    await waitFor(() => {
      expect(
        screen.getByText(viDictionary.common.loading, { selector: "span" })
      ).toBeInTheDocument()
    })
    expect(
      screen.queryByRole("heading", { name: new RegExp(article.title ?? "") })
    ).not.toBeInTheDocument()

    resolveNextArticle?.({ success: true, data: nextArticle })

    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          name: new RegExp(nextArticle.title ?? ""),
        })
      ).toBeInTheDocument()
    })
  })

  it("ignores a response that arrives after the selected Article changes", async () => {
    const nextArticle: NewsArticleResponse = {
      ...article,
      id: 43,
      title: "Bài viết thứ hai",
      content: "Nội dung của bài thứ hai.",
    }
    let resolveFirstArticle:
      | ((value: { success: true; data: NewsArticleResponse }) => void)
      | undefined

    getNewsArticleByIdForQuickDetail
      .mockImplementationOnce(
        () =>
          new Promise<{ success: true; data: NewsArticleResponse }>(
            (resolve) => {
              resolveFirstArticle = resolve
            }
          )
      )
      .mockResolvedValueOnce({ success: true, data: nextArticle })

    const view = render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <LocalEntityQuickDetailDrawer
          entity={{ id: article.id, kind: "news-article" }}
          onClose={vi.fn()}
          owner="dashboard"
        />
      </LocalizationProvider>
    )

    await waitFor(() => {
      expect(getNewsArticleByIdForQuickDetail).toHaveBeenCalledTimes(1)
    })

    view.rerender(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <LocalEntityQuickDetailDrawer
          entity={{ id: nextArticle.id, kind: "news-article" }}
          onClose={vi.fn()}
          owner="dashboard"
        />
      </LocalizationProvider>
    )

    await waitFor(() => {
      expect(screen.getByText("Nội dung của bài thứ hai.")).toBeInTheDocument()
    })
    resolveFirstArticle?.({ success: true, data: article })

    await waitFor(() => {
      expect(screen.getByText("Nội dung của bài thứ hai.")).toBeInTheDocument()
    })
    expect(
      screen.queryByRole("heading", { name: "Nội dung" })
    ).not.toBeInTheDocument()
    expect(screen.getByText("Nội dung của bài thứ hai.")).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: viDictionary.common.openFullPage })
    ).toHaveAttribute("href", `/vi/news-articles/${nextArticle.id}`)
  })

  it("omits recovery and canonical actions for missing content", async () => {
    getNewsArticleByIdForQuickDetail.mockResolvedValueOnce({
      success: false,
      status: 404,
    })

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <LocalEntityQuickDetailDrawer
          entity={{ id: article.id, kind: "news-article" }}
          onClose={vi.fn()}
          owner="dashboard"
        />
      </LocalizationProvider>
    )

    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: /Không tìm thấy chi tiết/,
        })
      ).toBeInTheDocument()
    })
    expect(
      screen.queryByRole("button", { name: viDictionary.common.retry })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("link", { name: viDictionary.common.openFullPage })
    ).not.toBeInTheDocument()
  })

  it("renders access denial without a retry or canonical action", async () => {
    useHasAnyPermission.mockReturnValue(false)

    renderDrawer()

    await waitFor(() => {
      expect(
        screen.getByText(viDictionary.newsArticles.detailDenied, {
          exact: false,
        })
      ).toBeInTheDocument()
    })
    expect(getNewsArticleByIdForQuickDetail).not.toHaveBeenCalled()
    expect(
      screen.queryByRole("button", { name: viDictionary.common.retry })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("link", { name: viDictionary.common.openFullPage })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("link", {
        name: viDictionary.newsArticles.openOriginalLink,
      })
    ).not.toBeInTheDocument()
  })

  it("reads an Article with article-read without requiring outlet-read", async () => {
    useHasAnyPermission.mockReturnValueOnce(false).mockReturnValueOnce(true)

    renderDrawer()

    await waitFor(() => {
      expect(screen.getByText("Reuters")).toBeInTheDocument()
    })
    expect(useHasAnyPermission).toHaveBeenNthCalledWith(2, [
      "news-article:read",
    ])
    expect(
      screen.getByRole("link", {
        name: viDictionary.newsArticles.openOriginalLink,
      })
    ).toHaveAttribute("href", article.url)
  })

  it("does not expose Article data or actions after the API denies access", async () => {
    getNewsArticleByIdForQuickDetail.mockResolvedValueOnce({
      success: false,
      status: 403,
    })

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <LocalEntityQuickDetailDrawer
          entity={{ id: article.id, kind: "news-article" }}
          onClose={vi.fn()}
          owner="dashboard"
        />
      </LocalizationProvider>
    )

    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: viDictionary.newsArticles.quickAccessDeniedTitle,
        })
      ).toBeInTheDocument()
      expect(
        screen.getByText(viDictionary.newsArticles.detailDenied, {
          exact: false,
        })
      ).toBeInTheDocument()
    })
    expect(screen.queryByText(article.sourceName!)).not.toBeInTheDocument()
    expect(screen.queryByText(article.content!)).not.toBeInTheDocument()
    expect(
      screen.queryByRole("link", { name: viDictionary.common.openFullPage })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("link", {
        name: viDictionary.newsArticles.openOriginalLink,
      })
    ).not.toBeInTheDocument()
  })

  it("keeps the full localized body, snapshot, and actions across placements", async () => {
    const originalWidth = window.innerWidth
    const longBody = [
      "    indented code remains a code block",
      "",
      ...Array.from({ length: 80 }, (_, index) => `Paragraph ${index + 1}.`),
      "",
      "| A very wide header | Another long header for horizontal scrolling |",
      "| --- | --- |",
      "| Source value | A long value stays inside the table surface |",
      "",
      "Final paragraph remains available.",
    ].join("\n")
    const longArticle: NewsArticleResponse = {
      ...article,
      content: longBody,
      status: "DERIVATION_FAILED",
    }

    try {
      for (const [width, expectedPlacement] of [
        [1600, "right"],
        [1024, "bottom"],
        [390, "bottom"],
      ] as const) {
        Object.defineProperty(window, "innerWidth", {
          configurable: true,
          value: width,
        })
        const view = renderDrawer(longArticle)
        const overlay = screen
          .getByRole("dialog")
          .querySelector("[data-quick-detail-placement]")

        await waitFor(() => {
          expect(
            screen.getByText("Final paragraph remains available.")
          ).toBeInTheDocument()
        })

        expect(screen.getByRole("dialog")).toBeInTheDocument()
        expect(overlay).toHaveAttribute(
          "data-quick-detail-placement",
          expectedPlacement
        )
        expect(overlay).toHaveAttribute(
          "data-quick-detail-profile",
          "news-article"
        )
        expect(
          screen.getByRole("link", {
            name: viDictionary.newsArticles.openOriginalLink,
          })
        ).toHaveAttribute("href", article.url)
        expect(
          screen.getByRole("link", { name: viDictionary.common.openFullPage })
        ).toHaveAttribute("href", `/vi/news-articles/${article.id}`)
        expect(screen.getByText("Reuters")).toBeInTheDocument()
        expect(
          screen.getByText("Paragraph 80.", { exact: false })
        ).toBeInTheDocument()
        expect(
          screen.getByText(/indented code remains a code block/).closest("pre")
        ).not.toBeNull()
        expect(
          document.querySelector(".typeset-scroll table")
        ).toBeInTheDocument()
        expect(
          screen.queryByText(viDictionary.newsArticles.contentProcessingFailed)
        ).not.toBeInTheDocument()
        view.unmount()
        cleanup()
      }
    } finally {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        value: originalWidth,
      })
    }
  })

  it("reports missing localized content without guessing its cause", async () => {
    const missingContent: NewsArticleResponse = {
      ...article,
      title: null,
      description: null,
      publishedAt: null,
      featureImage: null,
      content: null,
      status: "DERIVATION_FAILED",
      url: undefined,
      sourceName: "Reuters",
    }

    renderDrawer(missingContent)

    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          name: viDictionary.newsArticles.titleUnavailable,
        })
      ).toBeInTheDocument()
    })
    expect(
      screen.getByText(viDictionary.newsArticles.contentUnavailable)
    ).toHaveAttribute("role", "status")
    expect(
      screen.getByText(viDictionary.newsArticles.sourceUrlUnavailable)
    ).toHaveAttribute("role", "status")
    expect(screen.getByText("Reuters")).toBeInTheDocument()
    expect(
      screen.queryByText(viDictionary.newsArticles.contentProcessingFailed)
    ).not.toBeInTheDocument()
    expect(
      screen.getByText(viDictionary.common.notAvailable)
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("link", {
        name: viDictionary.newsArticles.openOriginalLink,
      })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: viDictionary.common.openFullPage })
    ).toHaveAttribute("href", `/vi/news-articles/${article.id}`)
  })

  it("uses the producer's content-failure signal and keeps any supplied body", async () => {
    const failedContent: NewsArticleResponse = {
      ...article,
      content: "# Available part\n\nThis content remains readable.",
      status: "CONTENT_FAILED",
    }

    renderDrawer(failedContent)

    await waitFor(() => {
      expect(
        screen.getByText(viDictionary.newsArticles.contentProcessingFailed)
      ).toBeInTheDocument()
    })
    expect(
      screen.getByRole("heading", { name: "Available part" })
    ).toBeInTheDocument()
    expect(
      screen.getByText("This content remains readable.")
    ).toBeInTheDocument()
  })

  it("explains missing content only when the producer signals CONTENT_FAILED", async () => {
    const failedWithoutBody: NewsArticleResponse = {
      ...article,
      content: null,
      status: "CONTENT_FAILED",
    }

    renderDrawer(failedWithoutBody)

    await waitFor(() => {
      expect(
        screen.getByText(viDictionary.newsArticles.contentProcessingFailed)
      ).toBeInTheDocument()
    })
    expect(
      screen.queryByText(viDictionary.newsArticles.contentUnavailable)
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("heading", { name: "Nội dung" })
    ).not.toBeInTheDocument()
  })
})

describe("LocalEntityQuickDetailDrawer event navigation", () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    useHasAnyPermission.mockImplementation(() => true)
  })

  it("loads and opens the selected Event ID on its canonical page", async () => {
    renderEventDrawer()

    await waitFor(() => {
      expect(getEventByIdForQuickDetail).toHaveBeenCalledWith(event.id)
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: event.title ?? viDictionary.events.untitled,
        })
      ).toBeInTheDocument()
    })

    const canonicalAction = screen.getByRole("link", {
      name: viDictionary.common.openFullPage,
    })
    const closeAction = screen.getByRole("button", {
      name: viDictionary.common.close,
    })

    expect(canonicalAction).toHaveAttribute("href", `/vi/events/${event.id}`)
    expect(canonicalAction.parentElement).toBe(closeAction.parentElement)
    expect(canonicalAction).not.toHaveTextContent(
      viDictionary.common.openFullPage
    )
    expect(canonicalAction.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true"
    )
    expect(
      screen.getByRole("heading", { level: 2, name: event.title })
    ).not.toHaveClass("truncate")
  })

  it("shows a localized fallback title and hides canonical navigation when access is denied", async () => {
    const eventWithoutTitle = { ...event, title: null }
    getEventByIdForQuickDetail.mockResolvedValueOnce({
      success: true,
      data: eventWithoutTitle,
    })

    render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <LocalEntityQuickDetailDrawer
          entity={{ id: event.id, kind: "event" }}
          onClose={vi.fn()}
          owner="dashboard"
        />
      </LocalizationProvider>
    )

    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: viDictionary.events.untitled,
        })
      ).toBeInTheDocument()
    })

    cleanup()
    vi.clearAllMocks()
    useHasAnyPermission.mockReturnValue(false)
    getEventByIdForQuickDetail.mockResolvedValueOnce({
      success: true,
      data: event,
    })
    renderEventDrawer()

    await waitFor(() => {
      expect(
        screen.getByText(viDictionary.events.detailDenied, { exact: false })
      ).toBeVisible()
    })
    expect(
      screen.queryByRole("link", { name: viDictionary.common.openFullPage })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: viDictionary.common.close })
    ).toBeInTheDocument()
  })

  it("uses a localized denied title when the Event API rejects access", async () => {
    getEventByIdForQuickDetail.mockResolvedValueOnce({
      success: false,
      status: 403,
    })

    renderEventDrawer()

    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: viDictionary.events.quickAccessDeniedTitle,
        })
      ).toBeInTheDocument()
      expect(
        screen.getByText(viDictionary.events.detailDenied, { exact: false })
      ).toBeVisible()
    })
    expect(
      screen.queryByRole("link", { name: viDictionary.common.openFullPage })
    ).not.toBeInTheDocument()
  })

  it("ignores an Event response that arrives after selection changes", async () => {
    const nextEvent = {
      ...event,
      id: 74,
      title: "Nội dung của sự kiện thứ hai",
    } satisfies EventResponse
    let resolveFirstEvent:
      ((value: { success: true; data: EventResponse }) => void) | undefined

    getEventByIdForQuickDetail
      .mockImplementationOnce(
        () =>
          new Promise<{ success: true; data: EventResponse }>((resolve) => {
            resolveFirstEvent = resolve
          })
      )
      .mockResolvedValueOnce({ success: true, data: nextEvent })

    const view = render(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <LocalEntityQuickDetailDrawer
          entity={{ id: event.id, kind: "event" }}
          onClose={vi.fn()}
          owner="dashboard"
        />
      </LocalizationProvider>
    )

    await waitFor(() => {
      expect(getEventByIdForQuickDetail).toHaveBeenCalledTimes(1)
    })

    view.rerender(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <LocalEntityQuickDetailDrawer
          entity={{ id: nextEvent.id, kind: "event" }}
          onClose={vi.fn()}
          owner="dashboard"
        />
      </LocalizationProvider>
    )

    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: nextEvent.title,
        })
      ).toBeInTheDocument()
    })
    resolveFirstEvent?.({ success: true, data: event })

    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: nextEvent.title,
        })
      ).toBeInTheDocument()
    })
    expect(
      screen.queryByRole("heading", { level: 2, name: event.title })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: viDictionary.common.openFullPage })
    ).toHaveAttribute("href", `/vi/events/${nextEvent.id}`)
  })

  it("uses the localized untitled label when the selected Event has no title", async () => {
    renderEventDrawer({ ...event, title: null })

    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: viDictionary.events.untitled,
        })
      ).toBeInTheDocument()
    })
  })
})

describe("dashboard quick detail URL behavior", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/en/dashboard")
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    useHasAnyPermission.mockImplementation(() => true)
    window.history.replaceState({}, "", "/")
  })

  function renderOverview() {
    return render(
      <LocalizationProvider locale="en" dictionary={enDictionary}>
        <DashboardQuickDetailProvider watchlistAssetIds={[]}>
          <DashboardQuickDetailButton entity={{ id: event.id, kind: "event" }}>
            Open Event
          </DashboardQuickDetailButton>
          <DashboardQuickDetailButton
            entity={{ id: article.id, kind: "news-article" }}
          >
            Open Article
          </DashboardQuickDetailButton>
        </DashboardQuickDetailProvider>
      </LocalizationProvider>
    )
  }

  it("keeps /en/dashboard unchanged when an Event quick detail opens and closes", async () => {
    getEventByIdForQuickDetail.mockResolvedValueOnce({
      success: true,
      data: event,
    })
    renderOverview()

    fireEvent.click(screen.getByRole("button", { name: "Open Event" }))

    await waitFor(() => {
      expect(getEventByIdForQuickDetail).toHaveBeenCalledWith(event.id)
      expect(screen.getByRole("dialog")).toBeInTheDocument()
    })
    expect(window.location.pathname).toBe("/en/dashboard")

    fireEvent.click(
      screen.getByRole("button", { name: enDictionary.common.close })
    )

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    })
    expect(window.location.pathname).toBe("/en/dashboard")
  })

  it("keeps /en/dashboard unchanged when an Article quick detail opens and closes", async () => {
    getNewsArticleByIdForQuickDetail.mockResolvedValueOnce({
      success: true,
      data: article,
    })
    renderOverview()

    fireEvent.click(screen.getByRole("button", { name: "Open Article" }))

    await waitFor(() => {
      expect(getNewsArticleByIdForQuickDetail).toHaveBeenCalledWith(article.id)
      expect(screen.getByRole("dialog")).toBeInTheDocument()
    })
    expect(window.location.pathname).toBe("/en/dashboard")

    fireEvent.click(
      screen.getByRole("button", { name: enDictionary.common.close })
    )

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    })
    expect(window.location.pathname).toBe("/en/dashboard")
  })
})
