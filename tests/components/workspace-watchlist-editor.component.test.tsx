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

const {
  addAssetsToWorkspaceWatchlist,
  getAssets,
  getWorkspaceWatchlistAssets,
  removeAssetFromWorkspaceWatchlist,
  routerRefresh,
  toastError,
  toastSuccess,
} = vi.hoisted(() => ({
  addAssetsToWorkspaceWatchlist: vi.fn(),
  getAssets: vi.fn(),
  getWorkspaceWatchlistAssets: vi.fn(),
  removeAssetFromWorkspaceWatchlist: vi.fn(),
  routerRefresh: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}))

vi.mock("@/app/api/assets/action", () => ({
  getAssets,
}))

vi.mock("@/app/api/watchlists/action", () => ({
  addAssetsToWorkspaceWatchlist,
  getWorkspaceWatchlistAssets,
  removeAssetFromWorkspaceWatchlist,
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefresh }),
}))

vi.mock("sonner", () => ({
  toast: { error: toastError, success: toastSuccess },
}))

import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { AssetListResponse } from "@/app/lib/assets/definitions"
import type { Page } from "@/app/lib/definitions"
import type { WorkspaceResponse } from "@/app/lib/workspaces/definitions"
import {
  WORKSPACE_WATCHLIST_ASSET_REMOVAL_REQUESTED_EVENT,
  type WorkspaceWatchlistAssetRemovalRequest,
} from "@/app/lib/watchlists/events"
import { WorkspaceOverviewActions } from "@/app/[lang]/(main)/workspace-overview-actions"
import { WorkspaceWatchlistEditor } from "@/components/workspace-watchlist-editor"

const workspace: WorkspaceResponse = {
  id: 7,
  name: "Research",
  currentWorkspace: true,
  createdDate: "2026-07-29T00:00:00Z",
  lastModifiedDate: "2026-07-29T00:00:00Z",
}

function asset(
  id: number,
  name: string,
  symbol: string,
  type = "CRYPTO"
): AssetListResponse {
  return { id, name, symbol, type }
}

function watchlistPage(
  assets: AssetListResponse[],
  pageNumber: number,
  totalPages: number
): Page<{
  assetId: number
  assetName: string
  assetSymbol: string
  assetType: string
}> {
  return {
    content: assets.map((item) => ({
      assetId: item.id,
      assetName: item.name,
      assetSymbol: item.symbol,
      assetType: item.type,
    })),
    pageable: {
      pageNumber,
      pageSize: 200,
      offset: pageNumber * 200,
      paged: true,
      unpaged: false,
    },
    last: pageNumber === totalPages - 1,
    totalElements: assets.length,
    totalPages,
    size: 200,
    number: pageNumber,
    first: pageNumber === 0,
    numberOfElements: assets.length,
    empty: assets.length === 0,
  }
}

function assetPage(
  assets: AssetListResponse[],
  pageNumber: number,
  totalPages: number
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
    last: pageNumber === totalPages - 1,
    totalElements: totalPages * 20,
    totalPages,
    size: 20,
    number: pageNumber,
    first: pageNumber === 0,
    numberOfElements: assets.length,
    empty: assets.length === 0,
  }
}

function renderEditor(
  onOpenChange: (open: boolean) => void = vi.fn(),
  open = true
) {
  return render(
    <LocalizationProvider locale="vi" dictionary={viDictionary}>
      <WorkspaceWatchlistEditor
        open={open}
        onOpenChange={onOpenChange}
        workspace={workspace}
        canReadAsset
        canReadWatchlist
        canCreateWatchlist
        canDeleteWatchlist
      />
    </LocalizationProvider>
  )
}

function renderOverviewActions(targetWorkspace: WorkspaceResponse) {
  return render(
    <LocalizationProvider locale="vi" dictionary={viDictionary}>
      <WorkspaceOverviewActions
        workspace={targetWorkspace}
        canReadAsset
        canReadWatchlist
        canCreateWatchlist
        canDeleteWatchlist
      />
    </LocalizationProvider>
  )
}

describe("WorkspaceWatchlistEditor dialog contract", () => {
  beforeEach(() => {
    getAssets.mockResolvedValue(assetPage([], 0, 1))
    getWorkspaceWatchlistAssets.mockResolvedValue(watchlistPage([], 0, 1))
    addAssetsToWorkspaceWatchlist.mockResolvedValue({
      success: true,
      data: { items: [], createdAssetIds: [], existingAssetIds: [] },
    })
    removeAssetFromWorkspaceWatchlist.mockResolvedValue({
      success: true,
      data: undefined,
    })
    routerRefresh.mockReset()
    toastError.mockReset()
    toastSuccess.mockReset()
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it("loads every watchlist page before showing the editable selection", async () => {
    const firstAsset = asset(1, "Bitcoin", "BTC/USDT")
    const secondAsset = asset(2, "Ethereum", "ETH/USDT")
    getWorkspaceWatchlistAssets
      .mockResolvedValueOnce(watchlistPage([firstAsset], 0, 2))
      .mockResolvedValueOnce(watchlistPage([secondAsset], 1, 2))

    renderEditor()

    expect(
      await screen.findByText(viDictionary.assets.searchLabel)
    ).toBeVisible()
    expect(await screen.findByText(firstAsset.symbol)).toBeVisible()
    expect(await screen.findByText(secondAsset.symbol)).toBeVisible()
    expect(getWorkspaceWatchlistAssets).toHaveBeenNthCalledWith(2, {
      filter: "",
      page: 1,
      size: 200,
      sort: [{ field: "createdDate", direction: "desc" }],
    })
  })

  it("opens the selected empty workspace in the add-assets step without widening its scope", async () => {
    const emptyWorkspace = {
      ...workspace,
      id: 8,
      name: "Older empty workspace",
    }
    const user = userEvent.setup()
    renderOverviewActions(emptyWorkspace)

    await user.click(
      screen.getByRole("button", {
        name: viDictionary.workspaceOverview.manageTrackedAssets,
      })
    )

    const dialog = await screen.findByRole("dialog")
    expect(
      within(dialog).getByLabelText(viDictionary.assets.searchLabel)
    ).toBeVisible()
    expect(
      within(dialog).getByText(
        viDictionary.watchlist.description.replace(
          "{name}",
          emptyWorkspace.name
        )
      )
    ).toBeVisible()
    expect(
      within(dialog).getByText(
        viDictionary.watchlist.selectedCount.replace("{count}", "0")
      )
    ).toBeVisible()
    await waitFor(() =>
      expect(getWorkspaceWatchlistAssets).toHaveBeenCalledWith({
        filter: "",
        page: 0,
        size: 200,
        sort: [{ field: "createdDate", direction: "desc" }],
      })
    )
    expect(addAssetsToWorkspaceWatchlist).not.toHaveBeenCalled()
  })

  it("debounces server search, loads more results, and keeps selected chips", async () => {
    const selected = asset(1, "Bitcoin", "BTC/USDT")
    const searchResult = asset(2, "Ethereum", "ETH/USDT")
    const nextResult = asset(3, "Litecoin", "LTCUSD")
    getWorkspaceWatchlistAssets.mockResolvedValue(
      watchlistPage([selected], 0, 1)
    )
    getAssets
      .mockResolvedValueOnce(assetPage([], 0, 1))
      .mockResolvedValueOnce(assetPage([searchResult], 0, 2))
      .mockResolvedValueOnce(assetPage([nextResult], 1, 2))

    const user = userEvent.setup()
    renderEditor()

    const input = await screen.findByRole("combobox")
    await user.click(input)
    await waitFor(() => expect(getAssets).toHaveBeenCalledTimes(1))

    await user.type(input, "eth")
    await waitFor(() => {
      expect(getAssets).toHaveBeenCalledWith({
        filter: expect.stringContaining("eth"),
        page: 0,
        size: 20,
        sort: [{ field: "name", direction: "asc" }],
      })
    })

    await user.click(
      await screen.findByRole("option", { name: /Ethereum.*ETH\/USDT/i })
    )
    expect(screen.getByText(selected.symbol)).toBeVisible()
    expect(
      screen.getByRole("button", {
        name: viDictionary.assets.removeSelected.replace(
          "{symbol}",
          searchResult.symbol
        ),
      })
    ).toBeVisible()

    await user.click(
      screen.getByRole("button", { name: viDictionary.assets.loadMore })
    )
    await waitFor(() => expect(getAssets).toHaveBeenCalledTimes(3))
    expect(screen.getByText(nextResult.symbol)).toBeVisible()
  })

  it("opens a discard confirmation for a dirty Cancel dismissal", async () => {
    const selected = asset(1, "Bitcoin", "BTC/USDT")
    const added = asset(2, "Ethereum", "ETH/USDT")
    getWorkspaceWatchlistAssets.mockResolvedValue(
      watchlistPage([selected], 0, 1)
    )
    getAssets.mockResolvedValue(assetPage([added], 0, 1))

    const onOpenChange = vi.fn()
    const user = userEvent.setup()
    renderEditor(onOpenChange)

    const input = await screen.findByRole("combobox")
    await user.click(input)
    await user.click(
      await screen.findByRole("option", { name: /Ethereum.*ETH\/USDT/i })
    )
    await user.keyboard("{Escape}")
    await user.click(
      screen.getByRole("button", { name: viDictionary.common.cancel })
    )

    const discardDialog = await screen.findByRole("alertdialog")
    expect(
      within(discardDialog).getByText(viDictionary.watchlist.discardTitle)
    ).toBeVisible()
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })

  it("blocks a save that would exceed the watchlist limit", async () => {
    const first = asset(1, "Bitcoin", "BTC/USDT")
    const second = asset(2, "Ethereum", "ETH/USDT")
    const third = asset(3, "Litecoin", "LTCUSD")
    const fourth = asset(4, "Solana", "SOLUSD")
    getWorkspaceWatchlistAssets.mockResolvedValue(
      watchlistPage([first, second, third], 0, 1)
    )
    getAssets.mockResolvedValue(assetPage([fourth], 0, 1))

    const onOpenChange = vi.fn()
    const user = userEvent.setup()
    renderEditor(onOpenChange)

    await screen.findByText(third.symbol)
    const input = screen.getByRole("combobox")
    await user.click(input)
    await user.click(
      await screen.findByRole("option", { name: /Solana.*SOLUSD/i })
    )
    await user.keyboard("{Escape}")
    await user.click(
      screen.getByRole("button", { name: viDictionary.watchlist.saveList })
    )

    const limitMessage = viDictionary.watchlist.limitExceeded.replace(
      "{limit}",
      "3"
    )
    expect(await screen.findByText(limitMessage)).toBeVisible()
    expect(removeAssetFromWorkspaceWatchlist).not.toHaveBeenCalled()
    expect(addAssetsToWorkspaceWatchlist).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
    expect(toastError).toHaveBeenCalledWith(limitMessage)
    expect(toastSuccess).not.toHaveBeenCalled()
  })

  it("replaces an asset at the limit by removing before adding", async () => {
    const first = asset(1, "Bitcoin", "BTC/USDT")
    const second = asset(2, "Ethereum", "ETH/USDT")
    const replaced = asset(3, "Litecoin", "LTCUSD")
    const replacement = asset(4, "Solana", "SOLUSD")
    getWorkspaceWatchlistAssets.mockResolvedValue(
      watchlistPage([first, second, replaced], 0, 1)
    )
    getAssets.mockResolvedValue(assetPage([replacement], 0, 1))

    let finishRemoval: (() => void) | undefined
    const removalFinished = new Promise<{
      success: true
      data: undefined
    }>((resolve) => {
      finishRemoval = () => resolve({ success: true, data: undefined })
    })
    removeAssetFromWorkspaceWatchlist.mockImplementationOnce(
      () => removalFinished
    )

    const onOpenChange = vi.fn()
    const user = userEvent.setup()
    renderEditor(onOpenChange)

    await screen.findByText(replaced.symbol)
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.assets.removeSelected.replace(
          "{symbol}",
          replaced.symbol
        ),
      })
    )
    const input = screen.getByRole("combobox")
    await user.click(input)
    await user.click(
      await screen.findByRole("option", { name: /Solana.*SOLUSD/i })
    )
    await user.keyboard("{Escape}")
    await user.click(
      screen.getByRole("button", { name: viDictionary.watchlist.saveList })
    )

    await waitFor(() =>
      expect(removeAssetFromWorkspaceWatchlist).toHaveBeenCalledWith(
        replaced.id
      )
    )
    expect(addAssetsToWorkspaceWatchlist).not.toHaveBeenCalled()

    finishRemoval?.()
    await waitFor(() =>
      expect(addAssetsToWorkspaceWatchlist).toHaveBeenCalledWith({
        assetIds: [replacement.id],
      })
    )
    expect(removeAssetFromWorkspaceWatchlist).toHaveBeenCalledWith(replaced.id)
    expect(
      removeAssetFromWorkspaceWatchlist.mock.invocationCallOrder[0]
    ).toBeLessThan(addAssetsToWorkspaceWatchlist.mock.invocationCallOrder[0])
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(toastSuccess).toHaveBeenCalledWith(
      viDictionary.watchlist.updated.replace("{name}", workspace.name)
    )
  })

  it("waits for chart leave approval before removing an asset and runs the mutation once", async () => {
    const selected = asset(1, "Bitcoin", "BTC/USDT")
    getWorkspaceWatchlistAssets.mockResolvedValue(
      watchlistPage([selected], 0, 1)
    )

    const requestRef: {
      current: CustomEvent<WorkspaceWatchlistAssetRemovalRequest> | null
    } = { current: null }
    window.addEventListener(
      WORKSPACE_WATCHLIST_ASSET_REMOVAL_REQUESTED_EVENT,
      (event) => {
        event.preventDefault()
        requestRef.current =
          event as CustomEvent<WorkspaceWatchlistAssetRemovalRequest>
      },
      { once: true }
    )

    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    renderEditor(onOpenChange)
    await screen.findByText(selected.symbol)

    await user.click(
      screen.getByRole("button", {
        name: viDictionary.assets.removeSelected.replace(
          "{symbol}",
          selected.symbol
        ),
      })
    )
    await user.click(
      screen.getByRole("button", { name: viDictionary.watchlist.saveList })
    )

    expect(removeAssetFromWorkspaceWatchlist).not.toHaveBeenCalled()
    const request = requestRef.current
    if (!request) throw new Error("Chart leave request was not dispatched")
    expect(request.detail).toMatchObject({
      workspaceId: workspace.id,
      assetIds: [selected.id],
    })

    act(() => {
      request.detail.proceed()
      request.detail.proceed()
    })
    await waitFor(() =>
      expect(removeAssetFromWorkspaceWatchlist).toHaveBeenCalledOnce()
    )
    expect(routerRefresh).toHaveBeenCalledOnce()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("reloads the actual watchlist after a backend quota rejection", async () => {
    const first = asset(1, "Bitcoin", "BTC/USDT")
    const second = asset(2, "Ethereum", "ETH/USDT")
    const removed = asset(3, "Litecoin", "LTCUSD")
    const selected = asset(4, "Solana", "SOLUSD")
    const concurrent = asset(5, "Cardano", "ADAUSD")
    getWorkspaceWatchlistAssets
      .mockResolvedValueOnce(watchlistPage([first, second, removed], 0, 1))
      .mockResolvedValueOnce(watchlistPage([first, second, concurrent], 0, 1))
    getAssets.mockResolvedValue(assetPage([selected], 0, 1))
    addAssetsToWorkspaceWatchlist.mockResolvedValue({
      success: false,
      error: "Watchlist quota exceeded",
    })

    const onOpenChange = vi.fn()
    const user = userEvent.setup()
    renderEditor(onOpenChange)

    await screen.findByText(removed.symbol)
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.assets.removeSelected.replace(
          "{symbol}",
          removed.symbol
        ),
      })
    )
    const input = screen.getByRole("combobox")
    await user.click(input)
    await user.click(
      await screen.findByRole("option", { name: /Solana.*SOLUSD/i })
    )
    await user.keyboard("{Escape}")
    await user.click(
      screen.getByRole("button", { name: viDictionary.watchlist.saveList })
    )

    expect(await screen.findByText("Watchlist quota exceeded")).toBeVisible()
    expect(await screen.findByText(concurrent.symbol)).toBeVisible()
    expect(
      screen.queryByRole("button", {
        name: viDictionary.assets.removeSelected.replace(
          "{symbol}",
          removed.symbol
        ),
      })
    ).not.toBeInTheDocument()
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
    expect(toastSuccess).not.toHaveBeenCalled()
    expect(toastError).toHaveBeenCalledWith("Watchlist quota exceeded")
    expect(
      screen.queryByRole("button", { name: viDictionary.common.retry })
    ).not.toBeInTheDocument()
  })
})
