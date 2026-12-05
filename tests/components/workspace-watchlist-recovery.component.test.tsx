// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const {
  getAssets,
  getUsageLimits,
  routerRefresh,
  saveWorkspaceWatchlistChanges,
  toastError,
  toastSuccess,
} = vi.hoisted(() => ({
  getAssets: vi.fn(),
  getUsageLimits: vi.fn(),
  routerRefresh: vi.fn(),
  saveWorkspaceWatchlistChanges: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}))

vi.mock("@/app/api/assets/action", () => ({ getAssets }))
vi.mock("@/app/api/usage-limits/action", () => ({ getUsageLimits }))
vi.mock("@/app/api/watchlists/action", () => ({
  saveWorkspaceWatchlistChanges,
}))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefresh }),
}))
vi.mock("sonner", () => ({
  toast: { error: toastError, success: toastSuccess },
}))

import type { AssetListResponse } from "@/app/lib/assets/definitions"
import type { Page } from "@/app/lib/definitions"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { WorkspaceResponse } from "@/app/lib/workspaces/definitions"
import { WorkspaceWatchlistRecovery } from "@/components/workspace-watchlist-recovery"

const workspace: WorkspaceResponse = {
  id: 17,
  name: "Old research",
  currentWorkspace: true,
  createdDate: "2026-07-29T00:00:00Z",
  lastModifiedDate: "2026-07-29T00:00:00Z",
}

function assetPage(assets: AssetListResponse[]): Page<AssetListResponse> {
  return {
    content: assets,
    pageable: {
      pageNumber: 0,
      pageSize: 20,
      offset: 0,
      paged: true,
      unpaged: false,
    },
    last: true,
    totalElements: assets.length,
    totalPages: 1,
    size: 20,
    number: 0,
    first: true,
    numberOfElements: assets.length,
    empty: assets.length === 0,
  }
}

function renderRecovery(canCreateWatchlist = true, canReadAsset = true) {
  return render(
    <LocalizationProvider locale="vi" dictionary={viDictionary}>
      <WorkspaceWatchlistRecovery
        workspace={workspace}
        canReadAsset={canReadAsset}
        canCreateWatchlist={canCreateWatchlist}
      />
    </LocalizationProvider>
  )
}

describe("WorkspaceWatchlistRecovery", () => {
  beforeEach(() => {
    if (!window.PointerEvent) {
      Object.defineProperty(window, "PointerEvent", { value: MouseEvent })
    }
    getAssets.mockResolvedValue(assetPage([]))
    getUsageLimits.mockResolvedValue({ watchlist: { limit: 3 } })
    saveWorkspaceWatchlistChanges.mockResolvedValue({
      success: true,
      data: undefined,
    })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it("restores an empty workspace by saving selected assets to its captured ID", async () => {
    const selected = { id: 31, name: "Apple", symbol: "AAPL", type: "EQUITY" }
    getAssets.mockResolvedValue(assetPage([selected]))
    const user = userEvent.setup()
    renderRecovery()

    expect(
      await screen.findByRole("heading", {
        name: viDictionary.watchlist.recoveryTitle.replace(
          "{name}",
          workspace.name
        ),
      })
    ).toBeVisible()
    await user.click(
      await screen.findByRole("checkbox", {
        name: viDictionary.assets.selectAsset.replace(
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
        addAssetIds: [selected.id],
        removeAssetIds: [],
      })
    )
    expect(routerRefresh).toHaveBeenCalledOnce()
    expect(toastSuccess).toHaveBeenCalledOnce()
  })

  it("keeps selected assets and reports an error when recovery save fails", async () => {
    const selected = { id: 31, name: "Apple", symbol: "AAPL", type: "EQUITY" }
    getAssets.mockResolvedValue(assetPage([selected]))
    saveWorkspaceWatchlistChanges.mockResolvedValue({
      success: false,
      error: "Access denied",
    })
    const user = userEvent.setup()
    renderRecovery()

    await user.click(
      await screen.findByRole("checkbox", {
        name: viDictionary.assets.selectAsset.replace(
          "{symbol}",
          selected.symbol
        ),
      })
    )
    await user.click(
      screen.getByRole("button", { name: viDictionary.watchlist.saveList })
    )

    expect(await screen.findByText("Access denied")).toBeVisible()
    expect(screen.getAllByText(selected.symbol).length).toBeGreaterThan(0)
    expect(routerRefresh).not.toHaveBeenCalled()
    expect(toastSuccess).not.toHaveBeenCalled()
    expect(toastError).toHaveBeenCalledWith("Access denied")
  })

  it("lets users undo a recovery draft addition without delete permission", async () => {
    const selected = { id: 31, name: "Apple", symbol: "AAPL", type: "EQUITY" }
    getAssets.mockResolvedValue(assetPage([selected]))
    const user = userEvent.setup()
    renderRecovery()

    await user.click(
      await screen.findByRole("checkbox", {
        name: viDictionary.assets.selectAsset.replace(
          "{symbol}",
          selected.symbol
        ),
      })
    )
    await user.click(
      await screen.findByRole("button", {
        name: viDictionary.assets.removeSelected.replace(
          "{symbol}",
          selected.symbol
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
    expect(saveWorkspaceWatchlistChanges).not.toHaveBeenCalled()
  })

  it("shows catalog access denial in recovery without attempting a lookup", async () => {
    renderRecovery(true, false)

    expect(
      await screen.findByText(viDictionary.assets.catalogReadDeniedTitle)
    ).toBeVisible()
    expect(getAssets).not.toHaveBeenCalled()
  })

  it("does not show an add flow without create permission", () => {
    renderRecovery(false)
    expect(
      screen.getByText(viDictionary.watchlist.createPermissionRequired)
    ).toBeVisible()
    expect(
      screen.queryByLabelText(viDictionary.assets.searchLabel)
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: viDictionary.watchlist.saveList })
    ).not.toBeInTheDocument()
  })
})
