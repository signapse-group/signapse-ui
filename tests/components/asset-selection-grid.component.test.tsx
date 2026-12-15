// @vitest-environment jsdom

import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import * as React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { getAssets } = vi.hoisted(() => ({ getAssets: vi.fn() }))

vi.mock("@/app/api/assets/action", () => ({ getAssets }))

import type { AssetListResponse } from "@/app/lib/assets/definitions"
import type { Page } from "@/app/lib/definitions"
import { en as enDictionary } from "@/app/lib/i18n/dictionaries/en"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { AssetSelectionGrid } from "@/components/asset-selection-grid"

function asset(id: number, name: string, symbol: string): AssetListResponse {
  return { id, name, symbol, type: "EQUITY" }
}

function assetPage(
  content: AssetListResponse[],
  number: number,
  totalPages: number
): Page<AssetListResponse> {
  return {
    content,
    pageable: {
      pageNumber: number,
      pageSize: 20,
      offset: number * 20,
      paged: true,
      unpaged: false,
    },
    last: number === totalPages - 1,
    totalElements: totalPages * 20,
    totalPages,
    size: 20,
    number,
    first: number === 0,
    numberOfElements: content.length,
    empty: content.length === 0,
  }
}

function SelectionHarness({
  initial = [],
  savedAssets,
  onChange = vi.fn(),
  locale = "vi",
  dictionary = viDictionary,
  canReadCatalog = true,
  canAdd = true,
  canRemove = true,
  compact = false,
}: {
  initial?: AssetListResponse[]
  savedAssets?: AssetListResponse[]
  onChange?: (assets: AssetListResponse[]) => void
  locale?: "en" | "vi"
  dictionary?: Dictionary
  canReadCatalog?: boolean
  canAdd?: boolean
  canRemove?: boolean
  compact?: boolean
}) {
  const [selectedAssets, setSelectedAssets] = React.useState(initial)
  const initialAssets = savedAssets ?? initial
  return (
    <LocalizationProvider locale={locale} dictionary={dictionary}>
      <AssetSelectionGrid
        selectedAssets={selectedAssets}
        onSelectedAssetsChange={(assets) => {
          setSelectedAssets(assets)
          onChange(assets)
        }}
        initialAssetIds={initialAssets.map((asset) => asset.id)}
        initialCount={initialAssets.length}
        limit={3}
        canReadCatalog={canReadCatalog}
        canAdd={canAdd}
        canRemove={canRemove}
        compact={compact}
      />
    </LocalizationProvider>
  )
}

describe("AssetSelectionGrid", () => {
  beforeEach(() => {
    if (!window.PointerEvent) {
      Object.defineProperty(window, "PointerEvent", { value: MouseEvent })
    }
    getAssets.mockResolvedValue(assetPage([], 0, 1))
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    vi.unstubAllGlobals()
  })

  it("shows a loading state while the initial catalog request is pending", () => {
    getAssets.mockReturnValue(new Promise(() => undefined))
    render(<SelectionHarness />)

    const loadingMessage = screen.getByText(viDictionary.assets.searchLoading)
    expect(loadingMessage).toBeVisible()
    expect(loadingMessage.closest('[role="status"]')).toHaveAttribute(
      "aria-live",
      "polite"
    )
    expect(
      screen.queryByText(viDictionary.assets.emptySearchTitle)
    ).not.toBeInTheDocument()
  })

  it("loads more on scroll with one indicator and no load-more button in compact mode", async () => {
    const observe = vi.fn()
    let onIntersect:
      ((entries: { isIntersecting: boolean }[]) => void) | undefined
    vi.stubGlobal(
      "IntersectionObserver",
      function (callback: (entries: { isIntersecting: boolean }[]) => void) {
        onIntersect = callback
        return { observe, disconnect: vi.fn() }
      }
    )
    getAssets
      .mockResolvedValueOnce(assetPage([asset(1, "Asset One", "ONE")], 0, 2))
      .mockReturnValueOnce(new Promise(() => undefined))

    const { container } = render(<SelectionHarness compact />)
    expect(container.querySelectorAll(".animate-spin")).toHaveLength(1)
    await waitFor(() => expect(observe).toHaveBeenCalled())
    expect(
      screen.queryByRole("button", { name: viDictionary.assets.loadMore })
    ).toBeNull()

    act(() => onIntersect?.([{ isIntersecting: true }]))
    expect(getAssets).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1 })
    )
    expect(screen.getByText(viDictionary.assets.loadingMore)).toBeVisible()
    expect(container.querySelectorAll(".animate-spin")).toHaveLength(1)
    expect(
      screen.queryByRole("button", { name: viDictionary.assets.loadMore })
    ).toBeNull()
  })

  it("searches again from page zero, keeps selected assets, and clears no-result queries", async () => {
    const selected = asset(1, "Bitcoin", "BTC")
    const user = userEvent.setup()
    render(<SelectionHarness initial={[selected]} />)

    const input = screen.getByLabelText(viDictionary.assets.searchLabel)
    expect(input).toHaveAttribute("type", "search")
    const viewport = screen.getByRole("region", {
      name: viDictionary.assets.resultsLabel,
    })
    expect(viewport).toHaveAttribute("data-slot", "scroll-area-viewport")
    viewport.scrollTop = 100
    await user.type(input, "missing")
    expect(viewport.scrollTop).toBe(0)
    expect(
      await screen.findByText(viDictionary.assets.emptySearchTitle)
    ).toBeVisible()
    expect(screen.getByText(selected.symbol)).toBeVisible()
    expect(
      screen.getByRole("button", { name: viDictionary.assets.clearSearch })
    ).toBeVisible()

    await user.click(
      screen.getByRole("button", { name: viDictionary.assets.clearSearch })
    )
    expect(input).toHaveValue("")
    await waitFor(() =>
      expect(getAssets).toHaveBeenLastCalledWith({
        page: 0,
        size: 20,
        sort: [{ field: "name", direction: "asc" }],
      })
    )
  })

  it("uses outlined compact cards and shows the inline hint only at zero selections", async () => {
    const first = asset(1, "Asset One", "ONE")
    const notice = viDictionary.watchlist.emptySelectionNotice
    getAssets.mockResolvedValue(assetPage([first], 0, 1))
    const user = userEvent.setup()
    render(<SelectionHarness compact />)

    expect(screen.getByText(notice).parentElement).toBe(
      screen.getByText("Đã chọn 0/3 tài sản.").parentElement
    )
    const checkbox = await screen.findByRole("checkbox", {
      name: viDictionary.assets.selectAsset.replace("{symbol}", first.symbol),
    })
    expect(checkbox.closest('[role="listitem"]')).toHaveAttribute(
      "data-variant",
      "outline"
    )

    await user.click(checkbox)
    expect(screen.queryByText(notice)).not.toBeInTheDocument()
    expect(screen.getByText("Đã chọn 1/3 tài sản.")).toBeVisible()

    await user.click(checkbox)
    expect(screen.getByText(notice)).toBeVisible()
  })

  it("shows only the compact count at quota and still blocks additional assets", async () => {
    const first = asset(1, "Asset One", "ONE")
    const selected = [
      first,
      asset(2, "Asset Two", "TWO"),
      asset(3, "Asset Three", "THREE"),
    ]
    const fourth = asset(4, "Asset Four", "FOUR")
    getAssets.mockResolvedValue(assetPage([...selected, fourth], 0, 1))
    const user = userEvent.setup()
    render(<SelectionHarness compact initial={selected} savedAssets={[]} />)

    const extra = await screen.findByRole("checkbox", {
      name: viDictionary.assets.selectAsset.replace("{symbol}", fourth.symbol),
    })
    expect(extra).toHaveAttribute("aria-disabled", "true")
    expect(screen.getByText("Đã chọn 3/3 tài sản.")).toBeVisible()
    expect(
      screen.queryByText(/Watchlist đã đạt hạn mức/)
    ).not.toBeInTheDocument()

    await user.click(
      screen.getByRole("button", {
        name: viDictionary.assets.removeSelected.replace(
          "{symbol}",
          first.symbol
        ),
      })
    )
    expect(extra).not.toHaveAttribute("aria-disabled", "true")
  })

  it("keeps prior results visible when loading another page fails and retries that page", async () => {
    const first = asset(1, "Bitcoin", "BTC")
    const second = asset(2, "Ethereum", "ETH")
    getAssets.mockImplementation(
      async ({ q, page: pageNumber }: { q?: string; page: number }) => {
        if (!q) return assetPage([], 0, 1)
        if (pageNumber === 0) return assetPage([first], 0, 2)
        if (
          getAssets.mock.calls.filter((call) => call[0].page === 1).length === 1
        ) {
          throw new Error("Temporary catalog error")
        }
        return assetPage([second], 1, 2)
      }
    )

    const user = userEvent.setup()
    render(<SelectionHarness />)
    await user.type(
      screen.getByLabelText(viDictionary.assets.searchLabel),
      "coin"
    )
    expect(
      await screen.findByRole("checkbox", {
        name: viDictionary.assets.selectAsset.replace("{symbol}", first.symbol),
      })
    ).toBeVisible()
    await user.click(
      screen.getByRole("button", { name: viDictionary.assets.loadMore })
    )

    expect(
      await screen.findByText(viDictionary.assets.loadMoreError)
    ).toBeVisible()
    expect(screen.getByText(first.name)).toBeVisible()
    await user.click(
      screen.getByRole("button", { name: viDictionary.assets.retrySearch })
    )
    expect(await screen.findByText(second.name)).toBeVisible()
    expect(screen.getByText(first.name)).toBeVisible()
  })

  it("renders two mobile columns and three desktop columns with keyboard-selectable checkboxes", async () => {
    const result = asset(1, "Tesla", "TSLA")
    getAssets.mockResolvedValue(assetPage([result], 0, 1))
    const onChange = vi.fn()
    const user = userEvent.setup()
    const { container } = render(<SelectionHarness onChange={onChange} />)

    const checkbox = await screen.findByRole("checkbox", {
      name: viDictionary.assets.selectAsset.replace("{symbol}", result.symbol),
    })
    expect(container.querySelector("[data-slot='item-group']")).toHaveClass(
      "grid-cols-2",
      "md:grid-cols-3"
    )
    checkbox.focus()
    expect(checkbox).toHaveFocus()
    await user.keyboard(" ")
    expect(onChange).toHaveBeenCalledWith([result])
  })

  it("renders localized search and quota copy in English", async () => {
    render(<SelectionHarness locale="en" dictionary={enDictionary} />)

    expect(screen.getByLabelText(enDictionary.assets.searchLabel)).toBeVisible()
    expect(
      screen.getByText(
        enDictionary.watchlist.selectedQuota
          .replace("{count}", "0")
          .replace("{limit}", "3")
      )
    ).toBeVisible()
  })

  it("lets users undo a draft addition without delete permission", async () => {
    const added = asset(4, "Tesla", "TSLA")
    getAssets.mockResolvedValue(assetPage([added], 0, 1))
    const user = userEvent.setup()
    render(<SelectionHarness canRemove={false} />)

    await user.click(
      await screen.findByRole("checkbox", {
        name: viDictionary.assets.selectAsset.replace("{symbol}", added.symbol),
      })
    )
    await user.click(
      await screen.findByRole("button", {
        name: viDictionary.assets.removeSelected.replace(
          "{symbol}",
          added.symbol
        ),
      })
    )

    expect(
      screen.getByText(
        viDictionary.watchlist.selectedQuota
          .replace("{count}", "0")
          .replace("{limit}", "3")
      )
    ).toBeVisible()
  })

  it("lets users restore a saved asset without add permission", async () => {
    const saved = asset(1, "Bitcoin", "BTC")
    getAssets.mockResolvedValue(assetPage([saved], 0, 1))
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(
      <SelectionHarness
        savedAssets={[saved]}
        initial={[]}
        canAdd={false}
        canRemove
        onChange={onChange}
      />
    )

    await user.click(
      await screen.findByRole("checkbox", {
        name: viDictionary.assets.selectAsset.replace("{symbol}", saved.symbol),
      })
    )

    expect(onChange).toHaveBeenCalledWith([saved])
  })

  it("shows catalog permission denial separately and keeps selected assets visible", async () => {
    const selected = asset(1, "Bitcoin", "BTC")
    render(<SelectionHarness initial={[selected]} canReadCatalog={false} />)

    expect(
      await screen.findByText(viDictionary.assets.catalogReadDeniedTitle)
    ).toBeVisible()
    expect(screen.getByText(selected.symbol)).toBeVisible()
    expect(
      screen.getByLabelText(viDictionary.assets.searchLabel)
    ).toBeDisabled()
    expect(getAssets).not.toHaveBeenCalled()
  })
})
