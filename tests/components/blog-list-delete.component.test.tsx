// @vitest-environment jsdom

import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { BlogListPage } from "@/app/[lang]/(main)/blogs/blog-list"
import type {
  BlogPostListResponse,
  BlogPostStatus,
} from "@/app/lib/blogs/definitions"
import { en as englishDictionary } from "@/app/lib/i18n/dictionaries/en"
import { vi as vietnameseDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { ActionResult, Page } from "@/app/lib/definitions"
import { deleteBlog } from "@/app/api/blogs/action"
import { toast } from "sonner"

const mocks = vi.hoisted(() => ({
  router: {
    push: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
  },
  hasPermission: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  usePathname: () => "/en/blogs",
  useRouter: () => mocks.router,
  useSearchParams: () => new URLSearchParams(),
}))

vi.mock("@/components/permission-provider", () => ({
  useHasPermission: (permission: string) => mocks.hasPermission(permission),
}))

vi.mock("@/app/api/blogs/action", () => ({ deleteBlog: vi.fn() }))

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}))

const blogPage = (status: BlogPostStatus): Page<BlogPostListResponse> => ({
  content: [
    {
      id: 17,
      title: "Example article",
      slug: "example-article",
      shortDescription: "A short summary",
      status,
      publishedAt: status === "PUBLISHED" ? "2026-12-01T12:00:00Z" : null,
      createdDate: "2026-12-01T12:00:00Z",
      lastModifiedDate: "2026-12-01T12:00:00Z",
    },
  ],
  pageable: {
    pageNumber: 0,
    pageSize: 20,
    offset: 0,
    paged: true,
    unpaged: false,
  },
  last: true,
  totalElements: 1,
  totalPages: 1,
  size: 20,
  number: 0,
  first: true,
  numberOfElements: 1,
  empty: false,
})

function renderBlogList(status: BlogPostStatus, locale: "en" | "vi" = "en") {
  const dictionary = locale === "en" ? englishDictionary : vietnameseDictionary

  return render(
    <LocalizationProvider locale={locale} dictionary={dictionary}>
      <BlogListPage blogPage={blogPage(status)} />
    </LocalizationProvider>
  )
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe("blog deletion confirmation", () => {
  beforeEach(() => {
    mocks.hasPermission.mockImplementation(
      (permission: string) => permission === "blog:delete"
    )
    mocks.router.push.mockReset()
    mocks.router.refresh.mockReset()
    mocks.router.replace.mockReset()
    mocks.toastSuccess.mockReset()
    mocks.toastError.mockReset()
    vi.mocked(deleteBlog).mockReset()
  })

  afterEach(cleanup)

  it.each([
    {
      locale: "en",
      status: "DRAFT",
      description: englishDictionary.blogs.deleteDescription,
    },
    {
      locale: "en",
      status: "PUBLISHED",
      description: englishDictionary.blogs.deletePublishedDescription,
    },
    {
      locale: "vi",
      status: "DRAFT",
      description: vietnameseDictionary.blogs.deleteDescription,
    },
    {
      locale: "vi",
      status: "PUBLISHED",
      description: vietnameseDictionary.blogs.deletePublishedDescription,
    },
  ] as const)(
    "shows the $locale warning for a $status post",
    async (testCase) => {
      const user = userEvent.setup()
      const dictionary =
        testCase.locale === "en" ? englishDictionary : vietnameseDictionary

      renderBlogList(testCase.status, testCase.locale)
      await user.click(
        screen.getByRole("button", { name: dictionary.blogs.delete })
      )

      const dialog = await screen.findByRole("alertdialog")
      expect(within(dialog).getByText(testCase.description)).toBeVisible()
      expect(
        within(dialog).getByText(dictionary.blogs.deleteTitle)
      ).toBeVisible()
    }
  )

  it("cancels with the button or Escape without sending a delete request", async () => {
    const user = userEvent.setup()
    renderBlogList("PUBLISHED")
    const trigger = screen.getByRole("button", {
      name: englishDictionary.blogs.delete,
    })

    await user.click(trigger)
    await user.click(
      screen.getByRole("button", { name: englishDictionary.common.cancel })
    )
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()

    await user.click(trigger)
    await user.keyboard("{Escape}")
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    )
    expect(trigger).toHaveFocus()
    expect(deleteBlog).not.toHaveBeenCalled()
  })

  it("sends one request for the selected post while pending and refreshes on success", async () => {
    const user = userEvent.setup()
    const pending = deferred<ActionResult>()
    vi.mocked(deleteBlog).mockReturnValueOnce(pending.promise)
    renderBlogList("PUBLISHED")

    await user.click(
      screen.getByRole("button", { name: englishDictionary.blogs.delete })
    )
    const dialog = await screen.findByRole("alertdialog")
    await user.click(
      within(dialog).getByRole("button", {
        name: englishDictionary.blogs.delete,
      })
    )
    expect(deleteBlog).toHaveBeenCalledTimes(1)
    expect(deleteBlog).toHaveBeenCalledWith(17)
    const pendingButton = screen.getByRole("button", {
      name: englishDictionary.blogs.deletePending,
    })
    expect(pendingButton).toBeDisabled()
    await user.click(pendingButton)
    expect(deleteBlog).toHaveBeenCalledTimes(1)

    await act(async () => {
      pending.resolve({ success: true, data: undefined })
    })

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Post deleted.")
    )
    expect(mocks.router.refresh).toHaveBeenCalledTimes(1)
  })

  it("shows only an error and keeps the dialog open when deletion fails", async () => {
    const user = userEvent.setup()
    vi.mocked(deleteBlog).mockResolvedValueOnce({
      success: false,
      error: "Could not delete post.",
    })
    renderBlogList("DRAFT")

    await user.click(
      screen.getByRole("button", { name: englishDictionary.blogs.delete })
    )
    const dialog = await screen.findByRole("alertdialog")
    await user.click(
      within(dialog).getByRole("button", {
        name: englishDictionary.blogs.delete,
      })
    )

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Could not delete post.")
    )
    expect(toast.success).not.toHaveBeenCalled()
    expect(screen.getByRole("alertdialog")).toBeVisible()
    expect(mocks.router.refresh).not.toHaveBeenCalled()
  })

  it("does not render the delete action without blog:delete", () => {
    mocks.hasPermission.mockReturnValue(false)
    renderBlogList("PUBLISHED")

    expect(
      screen.queryByRole("button", { name: englishDictionary.blogs.delete })
    ).not.toBeInTheDocument()
  })
})
