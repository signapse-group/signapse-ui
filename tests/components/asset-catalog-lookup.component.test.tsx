// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  currentSearch: "",
  fetchCatalog: vi.fn(),
  replace: vi.fn(),
}))
const originalFetch = globalThis.fetch

vi.mock("next/navigation", () => ({
  usePathname: () => "/en/dashboard",
  useRouter: () => ({
    replace: (href: string, options?: { scroll?: boolean }) => {
      mocks.replace(href, options)
      mocks.currentSearch = new URL(
        href,
        "https://dashboard.example.test"
      ).search
    },
  }),
  useSearchParams: () => new URLSearchParams(mocks.currentSearch),
}))

import { en as enDictionary } from "@/app/lib/i18n/dictionaries/en"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { AssetListResponse } from "@/app/lib/assets/definitions"
import type { Page } from "@/app/lib/definitions"
import { AssetCatalogLookup } from "@/app/[lang]/(main)/dashboard/asset-catalog-lookup"

function assetPage(
  assets: AssetListResponse[],
  pageNumber = 0,
  totalPages = 1
): Page<AssetListResponse> {
  return {
    content: assets,
    pageable: {
      pageNumber,
      pageSize: 20,
      offset: pageNumber * 20,
      paged: true,
      unpaged: false,
    },
    last: pageNumber >= totalPages - 1,
    totalElements: assets.length,
    totalPages,
    size: 20,
    number: pageNumber,
    first: pageNumber === 0,
    numberOfElements: assets.length,
    empty: assets.length === 0,
  }
}

function catalogResponse(page: Page<AssetListResponse>, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: vi.fn().mockResolvedValue(page),
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, reject, resolve }
}

function renderLookup({
  canReadAsset = true,
  locale = "en",
}: {
  canReadAsset?: boolean
  locale?: "en" | "vi"
} = {}) {
  return render(
    <LocalizationProvider
      locale={locale}
      dictionary={locale === "vi" ? viDictionary : enDictionary}
    >
      <AssetCatalogLookup canReadAsset={canReadAsset} />
    </LocalizationProvider>
  )
}

async function advanceSearchDebounce() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300)
  })
}

describe("AssetCatalogLookup", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mocks.currentSearch = ""
    mocks.fetchCatalog.mockReset()
    mocks.replace.mockReset()
    mocks.fetchCatalog.mockResolvedValue(catalogResponse(assetPage([])))
    vi.stubGlobal("fetch", mocks.fetchCatalog)
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    globalThis.fetch = originalFetch
    vi.clearAllMocks()
  })

  it.each([
    ["en", enDictionary],
    ["vi", viDictionary],
  ] as const)(
    "labels the search and denied state in %s",
    (locale, dictionary) => {
      renderLookup({ locale })
      expect(
        screen.getByRole("searchbox", {
          name: dictionary.assets.catalogLookup.searchLabel,
        })
      ).toBeInTheDocument()
      cleanup()

      renderLookup({ canReadAsset: false, locale })

      expect(
        screen.getByRole("heading", {
          name: dictionary.assets.catalogLookup.title,
        })
      ).toBeVisible()
      expect(screen.getByRole("alert").textContent).toContain(
        dictionary.assets.catalogLookup.deniedTitle
      )
      expect(mocks.fetchCatalog).not.toHaveBeenCalled()
    }
  )

  it("searches names and symbols and renders canonical catalog identity without selection", async () => {
    vi.useRealTimers()
    const gold = {
      id: 42,
      name: "Gold Futures",
      symbol: "GC=F",
      type: "COMMODITY",
    }
    mocks.fetchCatalog.mockResolvedValue(catalogResponse(assetPage([gold])))
    renderLookup({ locale: "vi" })

    const search = screen.getByRole("searchbox", {
      name: viDictionary.assets.catalogLookup.searchLabel,
    })
    const user = userEvent.setup()
    await user.tab()
    expect(search).toHaveFocus()
    await user.type(search, "Gold")

    expect(screen.getByRole("status").textContent).toContain(
      viDictionary.assets.catalogLookup.loading
    )

    await screen.findByText(gold.name)

    expect(mocks.fetchCatalog).toHaveBeenCalledWith("/api/assets?query=Gold", {
      cache: "no-store",
    })
    expect(mocks.replace).toHaveBeenCalledWith(
      "/en/dashboard?assetCatalogQuery=Gold",
      { scroll: false }
    )
    expect(screen.getByText(gold.name)).toBeVisible()
    expect(screen.getByText(gold.symbol)).toBeVisible()
    expect(screen.getByText(String(gold.id))).toBeVisible()
    expect(screen.getByText(gold.type)).toBeVisible()
    expect(screen.getByRole("status").textContent).toContain("1")
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })

  it("distinguishes an empty result from loading", async () => {
    mocks.fetchCatalog.mockResolvedValue(catalogResponse(assetPage([])))
    renderLookup()

    fireEvent.change(
      screen.getByRole("searchbox", {
        name: enDictionary.assets.catalogLookup.searchLabel,
      }),
      { target: { value: "no match" } }
    )
    await advanceSearchDebounce()

    expect(screen.getByRole("status").textContent).toContain(
      enDictionary.assets.catalogLookup.noMatch
    )
    expect(
      screen.queryByText(enDictionary.assets.catalogLookup.loading)
    ).not.toBeInTheDocument()
  })

  it("distinguishes a permission denial from an API error", async () => {
    mocks.fetchCatalog.mockResolvedValueOnce(
      catalogResponse(assetPage([]), 403)
    )
    renderLookup()

    const search = screen.getByRole("searchbox", {
      name: enDictionary.assets.catalogLookup.searchLabel,
    })
    fireEvent.change(search, { target: { value: "gold" } })
    await advanceSearchDebounce()

    expect(screen.getByRole("alert").textContent).toContain(
      enDictionary.assets.catalogLookup.deniedTitle
    )

    cleanup()
    mocks.fetchCatalog.mockResolvedValueOnce(
      catalogResponse(assetPage([]), 503)
    )
    renderLookup()
    fireEvent.change(
      screen.getByRole("searchbox", {
        name: enDictionary.assets.catalogLookup.searchLabel,
      }),
      { target: { value: "gold" } }
    )
    await advanceSearchDebounce()

    expect(screen.getByRole("alert").textContent).toContain(
      enDictionary.assets.catalogLookup.errorTitle
    )
    expect(
      screen.queryByText(enDictionary.assets.catalogLookup.deniedTitle)
    ).not.toBeInTheDocument()
  })

  it.each([
    ["en", "Sign in to search the catalog", "/en/sign-in"],
    ["vi", "Hãy đăng nhập để tra cứu danh mục tài sản", "/vi/sign-in"],
  ] as const)(
    "offers localized sign-in recovery after HTTP 401 in %s",
    async (locale, title, signInHref) => {
      mocks.fetchCatalog.mockResolvedValueOnce(
        catalogResponse(assetPage([]), 401)
      )
      renderLookup({ locale })

      fireEvent.change(
        screen.getByRole("searchbox", {
          name:
            locale === "vi"
              ? viDictionary.assets.catalogLookup.searchLabel
              : enDictionary.assets.catalogLookup.searchLabel,
        }),
        { target: { value: "gold" } }
      )
      await advanceSearchDebounce()

      const alert = screen.getByRole("alert")
      expect(alert).toHaveTextContent(title)
      expect(alert).not.toHaveTextContent(
        enDictionary.assets.catalogLookup.deniedTitle
      )
      expect(
        screen.getByRole("link", {
          name: locale === "vi" ? "Đăng nhập" : "Sign in",
        })
      ).toHaveAttribute("href", signInHref)
    }
  )

  it("does not let an earlier search replace a newer query result", async () => {
    const oldRequest = deferred<ReturnType<typeof catalogResponse>>()
    const newRequest = deferred<ReturnType<typeof catalogResponse>>()
    mocks.fetchCatalog
      .mockReturnValueOnce(oldRequest.promise)
      .mockReturnValueOnce(newRequest.promise)
    renderLookup()

    const search = screen.getByRole("searchbox", {
      name: enDictionary.assets.catalogLookup.searchLabel,
    })
    fireEvent.change(search, { target: { value: "old" } })
    await advanceSearchDebounce()

    expect(mocks.fetchCatalog).toHaveBeenCalledTimes(1)
    fireEvent.change(
      screen.getByRole("searchbox", {
        name: enDictionary.assets.catalogLookup.searchLabel,
      }),
      { target: { value: "new" } }
    )
    await act(async () => {
      oldRequest.resolve(
        catalogResponse(
          assetPage([
            { id: 1, name: "Old result", symbol: "OLD", type: "INDEX" },
          ])
        )
      )
      await oldRequest.promise
    })

    expect(screen.queryByText("Old result")).not.toBeInTheDocument()

    await advanceSearchDebounce()
    await act(async () => {
      newRequest.resolve(
        catalogResponse(
          assetPage([
            { id: 2, name: "New result", symbol: "NEW", type: "INDEX" },
          ])
        )
      )
      await newRequest.promise
    })

    expect(screen.getByText("New result")).toBeVisible()
    expect(screen.queryByText("Old result")).not.toBeInTheDocument()
  })
})
