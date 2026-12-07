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
  getAssets,
  getMe,
  getUsageLimits,
  getWorkspaceWatchlistAssets,
  routerRefresh,
  saveWorkspaceWatchlistChanges,
  toastError,
  toastSuccess,
} = vi.hoisted(() => ({
  getAssets: vi.fn(),
  getMe: vi.fn(),
  getUsageLimits: vi.fn(),
  getWorkspaceWatchlistAssets: vi.fn(),
  routerRefresh: vi.fn(),
  saveWorkspaceWatchlistChanges: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}))

vi.mock("@/app/api/assets/action", () => ({ getAssets }))
vi.mock("@/app/api/user/action", () => ({ getMe }))
vi.mock("@/app/api/usage-limits/action", () => ({ getUsageLimits }))
vi.mock("@/app/api/watchlists/action", () => ({
  getWorkspaceWatchlistAssets,
  saveWorkspaceWatchlistChanges,
}))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefresh }),
}))
vi.mock("sonner", () => ({
  toast: { error: toastError, success: toastSuccess },
}))

import type { AssetListResponse } from "@/app/lib/assets/definitions"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { Page } from "@/app/lib/definitions"
import type { WorkspaceResponse } from "@/app/lib/workspaces/definitions"
import { CURRENT_WORKSPACE_CHANGED_EVENT } from "@/app/lib/workspaces/events"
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

function page<T>(
  content: T[],
  number: number,
  totalPages: number,
  totalElements: number,
  pageSize = 200
): Page<T> {
  return {
    content,
    pageable: {
      pageNumber: number,
      pageSize,
      offset: number * pageSize,
      paged: true,
      unpaged: false,
    },
    last: number === totalPages - 1,
    totalElements,
    totalPages,
    size: pageSize,
    number,
    first: number === 0,
    numberOfElements: content.length,
    empty: content.length === 0,
  }
}

function watchlistPage(
  assets: AssetListResponse[],
  pageNumber: number,
  totalPages: number,
  totalElements = assets.length
): Page<{
  assetId: number
  assetName: string
  assetSymbol: string
  assetType: string
}> {
  return page(
    assets.map((item) => ({
      assetId: item.id,
      assetName: item.name,
      assetSymbol: item.symbol,
      assetType: item.type,
    })),
    pageNumber,
    totalPages,
    totalElements
  )
}

function assetPage(
  assets: AssetListResponse[],
  pageNumber: number,
  totalPages: number
): Page<AssetListResponse> {
  return page(assets, pageNumber, totalPages, totalPages * 20, 20)
}

interface EditorProps {
  workspace?: Pick<WorkspaceResponse, "id" | "name"> | null
  canReadAsset?: boolean
  canReadWatchlist?: boolean
  canCreateWatchlist?: boolean
  canDeleteWatchlist?: boolean
}

function editorTree(
  props: EditorProps = {},
  onOpenChange: (open: boolean) => void = vi.fn()
) {
  return (
    <LocalizationProvider locale="vi" dictionary={viDictionary}>
      <WorkspaceWatchlistEditor
        open
        onOpenChange={onOpenChange}
        workspace={props.workspace ?? workspace}
        canReadAsset={props.canReadAsset ?? true}
        canReadWatchlist={props.canReadWatchlist ?? true}
        canCreateWatchlist={props.canCreateWatchlist ?? true}
        canDeleteWatchlist={props.canDeleteWatchlist ?? true}
      />
    </LocalizationProvider>
  )
}

function renderEditor(
  props: EditorProps = {},
  onOpenChange: (open: boolean) => void = vi.fn()
) {
  const view = render(editorTree(props, onOpenChange))
  return {
    ...view,
    rerenderEditor(nextProps: EditorProps) {
      view.rerender(editorTree(nextProps, onOpenChange))
    },
  }
}

function renderOverviewActions(
  targetWorkspace: WorkspaceResponse,
  canReadAsset = true
) {
  return render(
    <LocalizationProvider locale="vi" dictionary={viDictionary}>
      <WorkspaceOverviewActions
        workspace={targetWorkspace}
        canReadAsset={canReadAsset}
        canReadWatchlist
        canCreateWatchlist={false}
        canDeleteWatchlist={false}
      />
    </LocalizationProvider>
  )
}

function selectedQuotaText(count: number, limit = 3) {
  return viDictionary.watchlist.selectedQuota
    .replace("{count}", String(count))
    .replace("{limit}", String(limit))
}

describe("WorkspaceWatchlistEditor", () => {
  beforeEach(() => {
    if (!window.PointerEvent) {
      Object.defineProperty(window, "PointerEvent", { value: MouseEvent })
    }
    getAssets.mockResolvedValue(assetPage([], 0, 1))
    getMe.mockResolvedValue({
      currentWorkspace: { id: workspace.id, name: workspace.name },
    })
    getUsageLimits.mockResolvedValue({ watchlist: { limit: 3 } })
    getWorkspaceWatchlistAssets.mockResolvedValue(watchlistPage([], 0, 1))
    saveWorkspaceWatchlistChanges.mockResolvedValue({
      success: true,
      data: undefined,
    })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it("loads every saved-list page before showing the shared selection grid", async () => {
    const first = asset(1, "Bitcoin", "BTC")
    const second = asset(2, "Ethereum", "ETH")
    getWorkspaceWatchlistAssets
      .mockResolvedValueOnce(watchlistPage([first], 0, 2, 2))
      .mockResolvedValueOnce(watchlistPage([second], 1, 2, 2))

    renderEditor()

    expect(
      await screen.findByLabelText(viDictionary.assets.searchLabel)
    ).toBeVisible()
    expect(await screen.findByRole("button", { name: /BTC/ })).toBeVisible()
    expect(await screen.findByRole("button", { name: /ETH/ })).toBeVisible()
    expect(getWorkspaceWatchlistAssets).toHaveBeenNthCalledWith(2, {
      filter: "",
      page: 1,
      size: 200,
      sort: [{ field: "createdDate", direction: "desc" }],
    })
  })

  it("opens a selected empty workspace in the editor without changing its target", async () => {
    const emptyWorkspace = { ...workspace, id: 8, name: "Older workspace" }
    getMe.mockResolvedValueOnce({
      currentWorkspace: {
        id: emptyWorkspace.id,
        name: emptyWorkspace.name,
      },
    })
    const user = userEvent.setup()
    renderOverviewActions(emptyWorkspace)

    await user.click(
      screen.getByRole("button", {
        name: viDictionary.workspaceOverview.manageTrackedAssets,
      })
    )

    const dialog = await screen.findByRole("dialog")
    expect(
      within(dialog).getByText(
        viDictionary.watchlist.description.replace(
          "{name}",
          emptyWorkspace.name
        )
      )
    ).toBeVisible()
    expect(await within(dialog).findByText(selectedQuotaText(0))).toBeVisible()
    await waitFor(() =>
      expect(getWorkspaceWatchlistAssets).toHaveBeenCalledWith({
        filter: "",
        page: 0,
        size: 200,
        sort: [{ field: "createdDate", direction: "desc" }],
      })
    )
    expect(saveWorkspaceWatchlistChanges).not.toHaveBeenCalled()
  })

  it("shows read-only saved assets and keeps the overview entry available", async () => {
    const selected = asset(1, "Bitcoin", "BTC")
    getWorkspaceWatchlistAssets.mockResolvedValue(
      watchlistPage([selected], 0, 1)
    )
    const user = userEvent.setup()
    renderOverviewActions(workspace, false)

    await user.click(
      screen.getByRole("button", {
        name: viDictionary.workspaceOverview.manageTrackedAssets,
      })
    )

    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByText(selected.symbol)).toBeVisible()
    expect(
      within(dialog).getByText(viDictionary.watchlist.viewOnly)
    ).toBeVisible()
    expect(
      within(dialog).getByText(viDictionary.assets.catalogReadDeniedTitle)
    ).toBeVisible()
    expect(getWorkspaceWatchlistAssets).toHaveBeenCalled()
    expect(getAssets).not.toHaveBeenCalled()
    expect(
      within(dialog).queryByRole("button", {
        name: viDictionary.watchlist.saveList,
      })
    ).not.toBeInTheDocument()
    expect(
      within(dialog).queryByRole("button", {
        name: viDictionary.assets.removeSelected.replace(
          "{symbol}",
          selected.symbol
        ),
      })
    ).not.toBeInTheDocument()
  })

  it("replaces an asset at quota with one PUT containing both deltas", async () => {
    const first = asset(1, "Bitcoin", "BTC")
    const second = asset(2, "Ethereum", "ETH")
    const replaced = asset(3, "Litecoin", "LTC")
    const replacement = asset(4, "Solana", "SOL")
    getWorkspaceWatchlistAssets.mockResolvedValue(
      watchlistPage([first, second, replaced], 0, 1)
    )
    getAssets.mockImplementation(async ({ filter }: { filter: string }) =>
      assetPage(filter.includes("SOL") ? [replacement] : [], 0, 1)
    )

    const onOpenChange = vi.fn()
    const user = userEvent.setup()
    renderEditor({}, onOpenChange)
    await screen.findByRole("button", {
      name: viDictionary.assets.removeSelected.replace(
        "{symbol}",
        replaced.symbol
      ),
    })
    await screen.findByText(selectedQuotaText(3))

    await user.click(
      screen.getByRole("button", {
        name: viDictionary.assets.removeSelected.replace(
          "{symbol}",
          replaced.symbol
        ),
      })
    )
    await user.type(
      await screen.findByLabelText(viDictionary.assets.searchLabel),
      "SOL"
    )
    await user.click(
      await screen.findByRole("checkbox", {
        name: viDictionary.assets.selectAsset.replace(
          "{symbol}",
          replacement.symbol
        ),
      })
    )
    await user.click(
      screen.getByRole("button", { name: viDictionary.watchlist.saveList })
    )

    await waitFor(() =>
      expect(saveWorkspaceWatchlistChanges).toHaveBeenCalledWith({
        workspaceId: workspace.id,
        addAssetIds: [replacement.id],
        removeAssetIds: [replaced.id],
      })
    )
    expect(saveWorkspaceWatchlistChanges).toHaveBeenCalledOnce()
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(toastSuccess).toHaveBeenCalledWith(
      viDictionary.watchlist.updated.replace("{name}", workspace.name)
    )
  })

  it("allows a grandfathered list to reduce from five assets to four at quota three", async () => {
    const assets = Array.from({ length: 5 }, (_, index) =>
      asset(index + 1, `Asset ${index + 1}`, `A${index + 1}`)
    )
    getWorkspaceWatchlistAssets.mockResolvedValue(watchlistPage(assets, 0, 1))
    const user = userEvent.setup()
    renderEditor()

    await screen.findByRole("button", {
      name: viDictionary.assets.removeSelected.replace("{symbol}", "A5"),
    })
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.assets.removeSelected.replace("{symbol}", "A5"),
      })
    )
    await user.click(
      screen.getByRole("button", { name: viDictionary.watchlist.saveList })
    )

    await waitFor(() =>
      expect(saveWorkspaceWatchlistChanges).toHaveBeenCalledWith({
        workspaceId: workspace.id,
        addAssetIds: [],
        removeAssetIds: [5],
      })
    )
  })

  it("keeps additions available when delete permission is missing", async () => {
    const added = asset(2, "Ethereum", "ETH")
    getAssets.mockImplementation(async ({ filter }: { filter: string }) =>
      assetPage(filter.includes("ETH") ? [added] : [], 0, 1)
    )
    const user = userEvent.setup()
    renderEditor({ canDeleteWatchlist: false })
    await screen.findByText(selectedQuotaText(0))

    await user.type(
      await screen.findByLabelText(viDictionary.assets.searchLabel),
      "ETH"
    )
    await user.click(
      await screen.findByRole("checkbox", {
        name: viDictionary.assets.selectAsset.replace("{symbol}", added.symbol),
      })
    )
    await user.click(
      screen.getByRole("button", { name: viDictionary.watchlist.saveList })
    )

    await waitFor(() =>
      expect(saveWorkspaceWatchlistChanges).toHaveBeenCalledWith({
        workspaceId: workspace.id,
        addAssetIds: [added.id],
        removeAssetIds: [],
      })
    )
  })

  it("keeps removals available when create permission is missing", async () => {
    const selected = asset(1, "Bitcoin", "BTC")
    const retained = asset(2, "Ethereum", "ETH")
    getWorkspaceWatchlistAssets.mockResolvedValue(
      watchlistPage([selected, retained], 0, 1)
    )
    const user = userEvent.setup()
    renderEditor({ canCreateWatchlist: false })

    await user.click(
      await screen.findByRole("button", {
        name: viDictionary.assets.removeSelected.replace(
          "{symbol}",
          selected.symbol
        ),
      })
    )
    await user.click(
      screen.getByRole("button", { name: viDictionary.watchlist.saveList })
    )

    await waitFor(() =>
      expect(saveWorkspaceWatchlistChanges).toHaveBeenCalledWith({
        workspaceId: workspace.id,
        addAssetIds: [],
        removeAssetIds: [selected.id],
      })
    )
  })

  it("lets create-only users undo a draft addition without delete permission", async () => {
    const added = asset(3, "Solana", "SOL")
    getAssets.mockResolvedValue(assetPage([added], 0, 1))
    const user = userEvent.setup()
    renderEditor({ canDeleteWatchlist: false })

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

    expect(screen.getByText(selectedQuotaText(0))).toBeVisible()
    expect(saveWorkspaceWatchlistChanges).not.toHaveBeenCalled()
  })

  it("lets delete-only users restore a saved asset without add permission", async () => {
    const saved = asset(1, "Bitcoin", "BTC")
    const retained = asset(2, "Ethereum", "ETH")
    getWorkspaceWatchlistAssets.mockResolvedValue(
      watchlistPage([saved, retained], 0, 1)
    )
    getAssets.mockImplementation(async ({ filter }: { filter: string }) =>
      assetPage(filter.includes(saved.symbol) ? [saved] : [], 0, 1)
    )
    const user = userEvent.setup()
    renderEditor({ canCreateWatchlist: false })

    await user.click(
      await screen.findByRole("button", {
        name: viDictionary.assets.removeSelected.replace(
          "{symbol}",
          saved.symbol
        ),
      })
    )
    await user.type(
      await screen.findByLabelText(viDictionary.assets.searchLabel),
      saved.symbol
    )
    await user.click(
      await screen.findByRole("checkbox", {
        name: viDictionary.assets.selectAsset.replace("{symbol}", saved.symbol),
      })
    )

    expect(screen.getByText(selectedQuotaText(2))).toBeVisible()
    expect(saveWorkspaceWatchlistChanges).not.toHaveBeenCalled()
  })

  it("prevents saving an empty final watchlist", async () => {
    const selected = asset(1, "Bitcoin", "BTC")
    getWorkspaceWatchlistAssets.mockResolvedValue(
      watchlistPage([selected], 0, 1)
    )
    const user = userEvent.setup()
    renderEditor()

    await user.click(
      await screen.findByRole("button", {
        name: viDictionary.assets.removeSelected.replace(
          "{symbol}",
          selected.symbol
        ),
      })
    )

    expect(
      screen.getByText(viDictionary.watchlist.emptySelectionNotice)
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: viDictionary.watchlist.saveList })
    ).toBeDisabled()
    expect(saveWorkspaceWatchlistChanges).not.toHaveBeenCalled()
  })

  it("preserves the draft and shows an error when the atomic save fails", async () => {
    const original = asset(1, "Bitcoin", "BTC")
    const added = asset(2, "Ethereum", "ETH")
    getWorkspaceWatchlistAssets.mockResolvedValue(
      watchlistPage([original], 0, 1)
    )
    getAssets.mockImplementation(async ({ filter }: { filter: string }) =>
      assetPage(filter.includes("ETH") ? [added] : [], 0, 1)
    )
    saveWorkspaceWatchlistChanges.mockResolvedValue({
      success: false,
      error: "Watchlist quota exceeded",
    })

    const onOpenChange = vi.fn()
    const user = userEvent.setup()
    renderEditor({}, onOpenChange)
    await screen.findByText(selectedQuotaText(1))
    await user.type(
      await screen.findByLabelText(viDictionary.assets.searchLabel),
      "ETH"
    )
    await user.click(
      await screen.findByRole("checkbox", {
        name: viDictionary.assets.selectAsset.replace("{symbol}", added.symbol),
      })
    )
    await user.click(
      screen.getByRole("button", { name: viDictionary.watchlist.saveList })
    )

    expect(await screen.findByText("Watchlist quota exceeded")).toBeVisible()
    expect(
      screen.getByRole("button", {
        name: viDictionary.assets.removeSelected.replace(
          "{symbol}",
          added.symbol
        ),
      })
    ).toBeVisible()
    expect(getWorkspaceWatchlistAssets).toHaveBeenCalledOnce()
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
    expect(toastSuccess).not.toHaveBeenCalled()
    expect(toastError).toHaveBeenCalledWith("Watchlist quota exceeded")
  })

  it("saves to the workspace captured at open after current workspace changes", async () => {
    const added = asset(2, "Ethereum", "ETH")
    getAssets.mockImplementation(async ({ filter }: { filter: string }) =>
      assetPage(filter.includes("ETH") ? [added] : [], 0, 1)
    )
    const user = userEvent.setup()
    const view = renderEditor()
    await screen.findByLabelText(viDictionary.assets.searchLabel)
    await screen.findByText(selectedQuotaText(0))

    view.rerenderEditor({ workspace: { id: 9, name: "New current workspace" } })
    act(() => {
      window.dispatchEvent(
        new CustomEvent(CURRENT_WORKSPACE_CHANGED_EVENT, {
          detail: { workspaceId: 9 },
        })
      )
    })
    await user.type(
      screen.getByLabelText(viDictionary.assets.searchLabel),
      "ETH"
    )
    await user.click(
      await screen.findByRole("checkbox", {
        name: viDictionary.assets.selectAsset.replace("{symbol}", added.symbol),
      })
    )
    await user.click(
      screen.getByRole("button", { name: viDictionary.watchlist.saveList })
    )

    await waitFor(() =>
      expect(saveWorkspaceWatchlistChanges).toHaveBeenCalledWith({
        workspaceId: workspace.id,
        addAssetIds: [added.id],
        removeAssetIds: [],
      })
    )
  })

  it("rejects a load that was still in flight when current workspace changed", async () => {
    const selected = asset(1, "Bitcoin", "BTC")
    let finishLoad: ((value: ReturnType<typeof watchlistPage>) => void) | null =
      null
    const loading = new Promise<ReturnType<typeof watchlistPage>>((resolve) => {
      finishLoad = resolve
    })
    getWorkspaceWatchlistAssets.mockReturnValueOnce(loading)
    const view = renderEditor()

    await waitFor(() =>
      expect(getWorkspaceWatchlistAssets).toHaveBeenCalledOnce()
    )
    expect(
      await screen.findByText(viDictionary.watchlist.loading)
    ).toBeVisible()
    act(() => {
      window.dispatchEvent(
        new CustomEvent(CURRENT_WORKSPACE_CHANGED_EVENT, {
          detail: { workspaceId: 9 },
        })
      )
    })
    view.rerenderEditor({ workspace: { id: 9, name: "New current workspace" } })
    await act(async () => finishLoad?.(watchlistPage([selected], 0, 1)))

    expect(
      await screen.findByText(
        viDictionary.watchlist.workspaceChangedWhileLoading
      )
    ).toBeVisible()
    expect(screen.queryByText(selected.symbol)).not.toBeInTheDocument()
  })

  it("rejects a current-workspace response before the change event arrives", async () => {
    const otherWorkspaceAsset = asset(9, "Solana", "SOL")
    getWorkspaceWatchlistAssets.mockResolvedValueOnce(
      watchlistPage([otherWorkspaceAsset], 0, 1)
    )
    getMe.mockResolvedValueOnce({
      currentWorkspace: { id: 9, name: "New current workspace" },
    })

    renderEditor()

    expect(
      await screen.findByText(
        viDictionary.watchlist.workspaceChangedWhileLoading
      )
    ).toBeVisible()
    expect(
      screen.queryByText(otherWorkspaceAsset.symbol)
    ).not.toBeInTheDocument()
    expect(saveWorkspaceWatchlistChanges).not.toHaveBeenCalled()
  })

  it("waits for chart leave approval before saving and submits once", async () => {
    const selected = asset(1, "Bitcoin", "BTC")
    const retained = asset(2, "Ethereum", "ETH")
    getWorkspaceWatchlistAssets.mockResolvedValue(
      watchlistPage([selected, retained], 0, 1)
    )
    const requestRef: {
      current: CustomEvent<WorkspaceWatchlistAssetRemovalRequest> | null
    } = { current: null }
    const listener = (event: Event) => {
      event.preventDefault()
      requestRef.current =
        event as CustomEvent<WorkspaceWatchlistAssetRemovalRequest>
    }
    window.addEventListener(
      WORKSPACE_WATCHLIST_ASSET_REMOVAL_REQUESTED_EVENT,
      listener,
      { once: true }
    )

    const user = userEvent.setup()
    renderEditor()
    await user.click(
      await screen.findByRole("button", {
        name: viDictionary.assets.removeSelected.replace(
          "{symbol}",
          selected.symbol
        ),
      })
    )
    await user.click(
      screen.getByRole("button", { name: viDictionary.watchlist.saveList })
    )

    expect(saveWorkspaceWatchlistChanges).not.toHaveBeenCalled()
    const request = requestRef.current
    if (!request) throw new Error("Chart leave request was not dispatched")
    expect(request.detail).toMatchObject({
      workspaceId: workspace.id,
      assetIds: [selected.id],
    })
    act(() => {
      request?.detail.proceed()
      request?.detail.proceed()
    })
    await waitFor(() =>
      expect(saveWorkspaceWatchlistChanges).toHaveBeenCalledOnce()
    )
  })

  it("keeps dirty edits behind a Cancel confirmation", async () => {
    const added = asset(2, "Ethereum", "ETH")
    getAssets.mockImplementation(async ({ filter }: { filter: string }) =>
      assetPage(filter.includes("ETH") ? [added] : [], 0, 1)
    )
    const onOpenChange = vi.fn()
    const user = userEvent.setup()
    renderEditor({}, onOpenChange)
    await screen.findByText(selectedQuotaText(0))

    await user.type(
      screen.getByLabelText(viDictionary.assets.searchLabel),
      "ETH"
    )
    await user.click(
      await screen.findByRole("checkbox", {
        name: viDictionary.assets.selectAsset.replace("{symbol}", added.symbol),
      })
    )
    await user.click(
      screen.getByRole("button", { name: viDictionary.common.cancel })
    )

    const discardDialog = await screen.findByRole("alertdialog")
    expect(
      within(discardDialog).getByText(viDictionary.watchlist.discardTitle)
    ).toBeVisible()
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })
})
