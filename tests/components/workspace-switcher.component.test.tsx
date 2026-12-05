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

const { routerRefresh } = vi.hoisted(() => ({
  routerRefresh: vi.fn(),
}))

vi.mock("@/app/api/workspaces/action", () => ({
  createWorkspace: vi.fn(),
  setCurrentWorkspace: vi.fn(),
  updateWorkspace: vi.fn(),
}))

vi.mock("@/components/workspace-watchlist-editor", () => ({
  WorkspaceWatchlistEditor: () => null,
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefresh }),
}))

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

import { en as enDictionary } from "@/app/lib/i18n/dictionaries/en"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { CURRENT_WORKSPACE_CHANGED_EVENT } from "@/app/lib/workspaces/events"
import type { WorkspaceContext } from "@/app/lib/workspaces/active"
import type { WorkspaceResponse } from "@/app/lib/workspaces/definitions"
import { setCurrentWorkspace } from "@/app/api/workspaces/action"
import { toast } from "sonner"
import { WorkspaceSwitcher } from "@/components/workspace-switcher"

const currentWorkspace: WorkspaceResponse = {
  id: 7,
  name: "Workspace",
  currentWorkspace: true,
  createdDate: "2026-07-29T00:00:00Z",
  lastModifiedDate: "2026-07-29T00:00:00Z",
}

const secondaryWorkspace: WorkspaceResponse = {
  id: 8,
  name: "Research",
  currentWorkspace: false,
  createdDate: "2026-07-29T00:00:00Z",
  lastModifiedDate: "2026-07-29T00:00:00Z",
}

const confirmedSecondaryWorkspace = {
  ...secondaryWorkspace,
  currentWorkspace: true,
}

function renderWorkspaceSwitcher(
  workspaces = [currentWorkspace, secondaryWorkspace],
  options: {
    locale?: "en" | "vi"
    workspaceContext?: WorkspaceContext
    canCreateWorkspace?: boolean
    canRenameWorkspace?: boolean
    canReadWorkspace?: boolean
    canReadAsset?: boolean
    canReadWatchlist?: boolean
    canCreateWatchlist?: boolean
    canDeleteWatchlist?: boolean
  } = {}
) {
  const activeWorkspace =
    workspaces.find((workspace) => workspace.currentWorkspace) ?? null
  const workspaceContext =
    options.workspaceContext ??
    ({
      status: activeWorkspace
        ? "ready"
        : workspaces.length > 1
          ? "selection-required"
          : workspaces.length === 0
            ? "empty"
            : "error",
      workspaces,
      currentWorkspace: activeWorkspace,
    } satisfies WorkspaceContext)
  const locale = options.locale ?? "vi"
  const dictionary = locale === "en" ? enDictionary : viDictionary

  return render(
    <LocalizationProvider locale={locale} dictionary={dictionary}>
      <WorkspaceSwitcher
        workspaceContext={workspaceContext}
        canReadWorkspace={options.canReadWorkspace ?? true}
        canCreateWorkspace={options.canCreateWorkspace ?? true}
        canRenameWorkspace={options.canRenameWorkspace ?? true}
        canReadAsset={options.canReadAsset ?? true}
        canReadWatchlist={options.canReadWatchlist ?? true}
        canCreateWatchlist={options.canCreateWatchlist ?? true}
        canDeleteWatchlist={options.canDeleteWatchlist ?? true}
      />
    </LocalizationProvider>
  )
}

describe("WorkspaceSwitcher Base UI menu contract", () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  beforeEach(() => {
    routerRefresh.mockReset()
    vi.mocked(setCurrentWorkspace).mockReset()
    vi.mocked(toast.error).mockReset()
    vi.mocked(toast.success).mockReset()
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    vi.stubGlobal("PointerEvent", MouseEvent)
  })

  it("opens grouped workspace menu content without a Base UI context error", async () => {
    const user = userEvent.setup()
    renderWorkspaceSwitcher()

    await user.click(screen.getByRole("button", { name: /Workspace/ }))

    const menu = await screen.findByRole("menu")
    expect(
      within(menu).getByText(viDictionary.workspace.switcherLabel)
    ).toBeVisible()
    expect(
      within(menu).getByRole("menuitem", { name: /Workspace/ })
    ).toBeVisible()
    expect(
      within(menu).getByRole("menuitem", {
        name: viDictionary.workspace.createAction,
      })
    ).toBeVisible()
  })

  it("allows watchlist readers to open Manage without catalog access", async () => {
    const user = userEvent.setup()
    renderWorkspaceSwitcher(undefined, {
      canReadAsset: false,
      canReadWatchlist: true,
      canCreateWatchlist: false,
      canDeleteWatchlist: false,
    })

    await user.click(screen.getByRole("button", { name: /Workspace/ }))
    const menu = await screen.findByRole("menu")
    const manageWatchlist = within(menu).getByRole("menuitem", {
      name: viDictionary.workspace.manageWatchlist,
    })

    expect(manageWatchlist).not.toHaveClass("hidden")
    expect(manageWatchlist).toBeEnabled()
  })

  it("exposes complete names for workspaces with the same long prefix", async () => {
    const user = userEvent.setup()
    const names = [
      "US Market Watch — North America Trading",
      "US Market Watch — North America Research",
    ]
    renderWorkspaceSwitcher([
      { ...currentWorkspace, name: names[0] },
      { ...secondaryWorkspace, name: names[1] },
    ])

    await user.click(screen.getByRole("button", { name: names[0] }))
    const menu = await screen.findByRole("menu")
    for (const name of names) {
      expect(within(menu).getByText(name)).toHaveClass("whitespace-normal")
    }
    expect(within(menu).getByText(viDictionary.workspace.active)).toBeVisible()
  })

  it("keeps the old scope label until the refreshed context confirms the new workspace", async () => {
    const setWorkspace = vi.mocked(setCurrentWorkspace)
    setWorkspace.mockResolvedValue({
      success: true,
      data: confirmedSecondaryWorkspace,
    })
    const user = userEvent.setup()
    const view = renderWorkspaceSwitcher(
      [currentWorkspace, secondaryWorkspace],
      {
        canCreateWorkspace: false,
        canRenameWorkspace: false,
        canReadAsset: false,
        canReadWatchlist: false,
        canCreateWatchlist: false,
        canDeleteWatchlist: false,
      }
    )

    const trigger = screen.getByRole("button", { name: "Workspace" })
    await user.click(trigger)
    const menu = await screen.findByRole("menu")
    const researchOption = within(menu).getByRole("menuitem", {
      name: /Research/,
    })
    expect(researchOption).toBeEnabled()
    expect(
      within(menu).getByRole("menuitem", {
        name: viDictionary.workspace.createAction,
      })
    ).toHaveClass("hidden")
    expect(
      within(menu).getByRole("menuitem", {
        name: viDictionary.workspace.manageWatchlist,
      })
    ).toHaveClass("hidden")

    await user.click(researchOption)

    await waitFor(() => expect(routerRefresh).toHaveBeenCalledOnce())
    expect(trigger).toBeVisible()
    expect(trigger).toHaveTextContent(/^Workspace$/)
    expect(screen.queryByRole("button", { name: "Research" })).toBeNull()

    view.rerender(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <WorkspaceSwitcher
          workspaceContext={{
            status: "ready",
            workspaces: [
              { ...currentWorkspace, currentWorkspace: false },
              confirmedSecondaryWorkspace,
            ],
            currentWorkspace: confirmedSecondaryWorkspace,
          }}
          canReadWorkspace
          canCreateWorkspace={false}
          canRenameWorkspace={false}
          canReadAsset={false}
          canReadWatchlist={false}
          canCreateWatchlist={false}
          canDeleteWatchlist={false}
        />
      </LocalizationProvider>
    )

    expect(screen.getByRole("button", { name: "Research" })).toBeVisible()
    expect(setWorkspace).toHaveBeenCalledWith(secondaryWorkspace.id)
  })

  it.each(["vi", "en"] as const)(
    "keeps the current workspace and shows localized failure copy after a failed switch (%s)",
    async (locale) => {
      const setWorkspace = vi.mocked(setCurrentWorkspace)
      const dictionary = locale === "en" ? enDictionary : viDictionary
      setWorkspace.mockResolvedValue({
        success: false,
        error: dictionary.workspace.switchError,
      })
      const user = userEvent.setup()
      renderWorkspaceSwitcher(undefined, { locale })

      const trigger = screen.getByRole("button", { name: "Workspace" })
      await user.click(trigger)
      const menu = await screen.findByRole("menu")
      await user.click(within(menu).getByRole("menuitem", { name: /Research/ }))

      const error = await within(menu).findByRole("menuitem", {
        name: dictionary.workspace.switchError,
      })
      expect(error).toHaveAttribute("aria-live", "assertive")
      expect(
        within(menu).getByRole("menuitem", { name: /Workspace/ })
      ).toHaveAttribute("aria-disabled", "true")
      expect(toast.error).not.toHaveBeenCalled()
      expect(trigger).toBeVisible()
      expect(trigger).toHaveTextContent(/^Workspace$/)
      expect(menu).toBeVisible()
      expect(routerRefresh).not.toHaveBeenCalled()
    }
  )

  it("shows list read errors separately from a confirmed empty list and can retry", async () => {
    const workspaceContext: WorkspaceContext = {
      status: "error",
      workspaces: [],
      currentWorkspace: null,
    }
    const user = userEvent.setup()
    renderWorkspaceSwitcher([], { workspaceContext })

    await user.click(
      screen.getByRole("button", {
        name: viDictionary.workspaceOverview.workspaceLoadError,
      })
    )
    const menu = await screen.findByRole("menu")
    expect(
      within(menu).getByText(viDictionary.workspaceOverview.workspaceLoadError)
    ).toBeVisible()
    expect(
      within(menu).queryByText(viDictionary.workspace.empty)
    ).not.toBeInTheDocument()

    await user.click(
      within(menu).getByRole("menuitem", { name: viDictionary.common.retry })
    )
    expect(routerRefresh).toHaveBeenCalledOnce()
  })

  it("renders the current state in the desktop header menu", async () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    const user = userEvent.setup()
    renderWorkspaceSwitcher()

    await user.click(screen.getByRole("button", { name: "Workspace" }))

    const menu = await screen.findByRole("menu")
    expect(within(menu).getByText(viDictionary.workspace.active)).toBeVisible()
  })

  it("exposes workspace selection to keyboard users when no current is set", async () => {
    const workspaces = [
      { ...currentWorkspace, currentWorkspace: false },
      { ...secondaryWorkspace, currentWorkspace: false },
    ]
    const setWorkspace = vi.mocked(setCurrentWorkspace)
    setWorkspace.mockResolvedValue({
      success: true,
      data: confirmedSecondaryWorkspace,
    })
    const user = userEvent.setup()
    renderWorkspaceSwitcher(workspaces)
    const trigger = screen.getByRole("button", {
      name: viDictionary.workspace.noneSelected,
    })

    trigger.focus()
    await user.keyboard("{Enter}")

    const menu = await screen.findByRole("menu")
    expect(within(menu).getByText("Workspace")).toBeVisible()
    expect(within(menu).getByText("Research")).toBeVisible()
    expect(within(menu).queryByText(viDictionary.workspace.active)).toBeNull()
    const researchOption = within(menu).getByRole("menuitem", {
      name: /Research/,
    })
    await user.keyboard("{ArrowDown}")
    expect(researchOption).toHaveFocus()
    await user.keyboard("{Enter}")
    await waitFor(() =>
      expect(setWorkspace).toHaveBeenCalledWith(secondaryWorkspace.id)
    )
  })

  it("retains a workspace draft when the viewport crosses the mobile breakpoint", async () => {
    let notify = () => {}
    const mediaQuery = {
      matches: true,
      addEventListener: (_event: string, listener: () => void) => {
        notify = listener
      },
      removeEventListener: vi.fn(),
    }
    vi.stubGlobal("matchMedia", () => mediaQuery)
    const user = userEvent.setup()
    renderWorkspaceSwitcher()
    await user.click(screen.getByRole("button", { name: /Workspace/ }))
    await user.click(
      await screen.findByRole("menuitem", {
        name: viDictionary.workspace.createAction,
      })
    )
    const input = await screen.findByLabelText(viDictionary.workspace.nameLabel)
    await user.type(input, "Draft workspace")

    act(() => {
      mediaQuery.matches = false
      notify()
    })

    expect(input).toHaveValue("Draft workspace")
    expect(input).toHaveFocus()
    expect(screen.getByRole("dialog")).toBeVisible()
  })

  it("notifies chart workbenches before refreshing after a workspace switch", async () => {
    const events: string[] = []
    const setWorkspace = vi.mocked(setCurrentWorkspace)
    setWorkspace.mockResolvedValue({
      success: true,
      data: confirmedSecondaryWorkspace,
    })
    routerRefresh.mockImplementation(() => events.push("refresh"))
    const handleWorkspaceChange = (event: Event) => {
      expect((event as CustomEvent<{ workspaceId: number }>).detail).toEqual({
        workspaceId: secondaryWorkspace.id,
      })
      events.push("workspace")
    }
    window.addEventListener(
      CURRENT_WORKSPACE_CHANGED_EVENT,
      handleWorkspaceChange
    )

    const user = userEvent.setup()
    renderWorkspaceSwitcher()
    await user.click(screen.getByRole("button", { name: /Workspace/ }))
    const menu = await screen.findByRole("menu")
    await user.click(within(menu).getByRole("menuitem", { name: /Research/ }))

    await waitFor(() => expect(routerRefresh).toHaveBeenCalledOnce())
    expect(setWorkspace).toHaveBeenCalledWith(secondaryWorkspace.id)
    expect(events).toEqual(["workspace", "refresh"])
    window.removeEventListener(
      CURRENT_WORKSPACE_CHANGED_EVENT,
      handleWorkspaceChange
    )
  })
})
