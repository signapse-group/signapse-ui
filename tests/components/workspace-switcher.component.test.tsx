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

const { routerRefresh, routerReplace, getAssets, getUsageLimits } = vi.hoisted(
  () => ({
    routerRefresh: vi.fn(),
    routerReplace: vi.fn(),
    getAssets: vi.fn(),
    getUsageLimits: vi.fn(),
  })
)

vi.mock("@/app/api/workspaces/action", () => ({
  createWorkspace: vi.fn(),
  reconcileWorkspaceCreation: vi.fn(),
  setCurrentWorkspace: vi.fn(),
  updateWorkspace: vi.fn(),
}))

vi.mock("@/app/api/assets/action", () => ({ getAssets }))
vi.mock("@/app/api/usage-limits/action", () => ({ getUsageLimits }))

vi.mock("@/components/workspace-watchlist-editor", () => ({
  WorkspaceWatchlistEditor: () => null,
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefresh, replace: routerReplace }),
}))

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

import { en as enDictionary } from "@/app/lib/i18n/dictionaries/en"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import {
  createWorkspace,
  reconcileWorkspaceCreation,
  updateWorkspace,
} from "@/app/api/workspaces/action"
import type { AssetListResponse } from "@/app/lib/assets/definitions"
import type { Page } from "@/app/lib/definitions"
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

const selectableAsset: AssetListResponse = {
  id: 55,
  name: "SPDR S&P 500 ETF Trust",
  symbol: "SPY",
  type: "ETF",
}

const selectableAssetPage: Page<AssetListResponse> = {
  content: [selectableAsset],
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

function getWorkspaceRow(menu: HTMLElement, name: string) {
  return within(menu)
    .getAllByRole("group", { name })
    .find((group) => group.getAttribute("aria-label") === name)!
}

function getWorkspaceSwitchOption(menu: HTMLElement, name: string) {
  return within(getWorkspaceRow(menu, name)).getAllByRole("menuitem")[0]
}

describe("WorkspaceSwitcher Base UI menu contract", () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  beforeEach(() => {
    routerRefresh.mockReset()
    routerReplace.mockReset()
    vi.mocked(createWorkspace).mockReset()
    vi.mocked(reconcileWorkspaceCreation).mockReset()
    vi.mocked(setCurrentWorkspace).mockReset()
    vi.mocked(updateWorkspace).mockReset()
    vi.mocked(toast.error).mockReset()
    vi.mocked(toast.success).mockReset()
    getAssets.mockReset().mockResolvedValue(selectableAssetPage)
    getUsageLimits.mockReset().mockResolvedValue({ watchlist: { limit: 3 } })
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
      within(getWorkspaceRow(menu, currentWorkspace.name)).getAllByRole(
        "menuitem"
      )[0]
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
    const researchOption = getWorkspaceSwitchOption(
      menu,
      secondaryWorkspace.name
    )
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
      await user.click(getWorkspaceSwitchOption(menu, secondaryWorkspace.name))

      const error = await within(menu).findByRole("menuitem", {
        name: dictionary.workspace.switchError,
      })
      expect(error).toHaveAttribute("aria-live", "assertive")
      expect(
        within(getWorkspaceRow(menu, currentWorkspace.name)).getAllByRole(
          "menuitem"
        )[0]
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
    const researchOption = getWorkspaceSwitchOption(
      menu,
      secondaryWorkspace.name
    )
    await user.keyboard("{ArrowDown}")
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
    await user.click(getWorkspaceSwitchOption(menu, secondaryWorkspace.name))

    await waitFor(() => expect(routerRefresh).toHaveBeenCalledOnce())
    expect(setWorkspace).toHaveBeenCalledWith(secondaryWorkspace.id)
    expect(events).toEqual(["workspace", "refresh"])
    window.removeEventListener(
      CURRENT_WORKSPACE_CHANGED_EVENT,
      handleWorkspaceChange
    )
  })

  it("creates a second workspace from the shared two-step form and opens its Overview", async () => {
    const createdWorkspace: WorkspaceResponse = {
      ...secondaryWorkspace,
      id: 9,
      name: "Macro Research",
      currentWorkspace: true,
    }
    vi.mocked(createWorkspace).mockResolvedValue({
      status: "created",
      workspace: createdWorkspace,
    })
    const workspaceChanged = vi.fn()
    window.addEventListener(CURRENT_WORKSPACE_CHANGED_EVENT, workspaceChanged)
    const user = userEvent.setup()
    renderWorkspaceSwitcher()

    await user.click(screen.getByRole("button", { name: /Workspace/ }))
    await user.click(
      await screen.findByRole("menuitem", {
        name: viDictionary.workspace.createAction,
      })
    )

    const dialog = await screen.findByRole("dialog")
    const form = viDictionary.workspace.onboarding
    expect(
      within(dialog).getByRole("heading", { name: form.nameStepTitle })
    ).toBeVisible()
    const nameInput = within(dialog).getByLabelText(
      viDictionary.workspace.nameLabel
    )
    await user.type(nameInput, "Macro Research")
    await user.click(
      within(dialog).getByRole("button", { name: form.continue })
    )

    const assetCheckbox = await within(dialog).findByRole("checkbox", {
      name: /SPY/,
    })
    await user.click(assetCheckbox)
    await user.click(
      within(dialog).getByRole("button", { name: form.createAction })
    )

    await waitFor(() =>
      expect(createWorkspace).toHaveBeenCalledWith({
        name: "Macro Research",
        assetIds: [selectableAsset.id],
        requestId: expect.stringMatching(/^[0-9a-f-]{36}$/i),
      })
    )
    expect(reconcileWorkspaceCreation).not.toHaveBeenCalled()
    expect(routerReplace).toHaveBeenCalledWith("/vi")
    expect(routerRefresh).toHaveBeenCalledOnce()
    expect(workspaceChanged).toHaveBeenCalledOnce()
    expect(workspaceChanged.mock.calls[0][0]).toMatchObject({
      detail: { workspaceId: createdWorkspace.id },
    })
    window.removeEventListener(
      CURRENT_WORKSPACE_CHANGED_EVENT,
      workspaceChanged
    )
  })

  it("reconciles an uncertain create with the same request before opening the new Overview", async () => {
    const createdWorkspace: WorkspaceResponse = {
      ...secondaryWorkspace,
      id: 9,
      name: "Macro Research",
      currentWorkspace: true,
    }
    vi.mocked(createWorkspace).mockResolvedValue({ status: "uncertain" })
    vi.mocked(reconcileWorkspaceCreation).mockResolvedValue({
      status: "created",
      workspace: createdWorkspace,
    })
    const user = userEvent.setup()
    renderWorkspaceSwitcher()

    await user.click(screen.getByRole("button", { name: /Workspace/ }))
    await user.click(
      await screen.findByRole("menuitem", {
        name: viDictionary.workspace.createAction,
      })
    )
    const dialog = await screen.findByRole("dialog")
    const form = viDictionary.workspace.onboarding
    await user.type(
      within(dialog).getByLabelText(viDictionary.workspace.nameLabel),
      "Macro Research"
    )
    await user.click(
      within(dialog).getByRole("button", { name: form.continue })
    )
    await user.click(
      await within(dialog).findByRole("checkbox", { name: /SPY/ })
    )
    await user.click(
      within(dialog).getByRole("button", { name: form.createAction })
    )

    await waitFor(() =>
      expect(reconcileWorkspaceCreation).toHaveBeenCalledOnce()
    )
    expect(createWorkspace).toHaveBeenCalledOnce()
    expect(reconcileWorkspaceCreation).toHaveBeenCalledWith(
      vi.mocked(createWorkspace).mock.calls[0][0]
    )
    expect(routerReplace).toHaveBeenCalledWith("/vi")
    expect(routerRefresh).toHaveBeenCalledOnce()
  })

  it("keeps the same request ID when reconciliation finds the created workspace", async () => {
    const createdWorkspace: WorkspaceResponse = {
      ...secondaryWorkspace,
      id: 9,
      name: "Macro Research",
      currentWorkspace: true,
    }
    vi.mocked(createWorkspace).mockResolvedValue({ status: "uncertain" })
    vi.mocked(reconcileWorkspaceCreation)
      .mockResolvedValueOnce({
        status: "workspace-exists",
        error: "The workspace list changed.",
      })
      .mockResolvedValueOnce({
        status: "created",
        workspace: createdWorkspace,
      })
    const user = userEvent.setup()
    renderWorkspaceSwitcher()

    await user.click(screen.getByRole("button", { name: /Workspace/ }))
    await user.click(
      await screen.findByRole("menuitem", {
        name: viDictionary.workspace.createAction,
      })
    )
    const dialog = await screen.findByRole("dialog")
    const form = viDictionary.workspace.onboarding
    await user.type(
      within(dialog).getByLabelText(viDictionary.workspace.nameLabel),
      "Macro Research"
    )
    await user.click(
      within(dialog).getByRole("button", { name: form.continue })
    )
    await user.click(
      await within(dialog).findByRole("checkbox", { name: /SPY/ })
    )
    await user.click(
      within(dialog).getByRole("button", { name: form.createAction })
    )

    await waitFor(() =>
      expect(reconcileWorkspaceCreation).toHaveBeenCalledOnce()
    )
    const request = vi.mocked(createWorkspace).mock.calls[0][0]
    expect(reconcileWorkspaceCreation).toHaveBeenNthCalledWith(1, request)
    expect(
      within(dialog).getByRole("button", { name: form.retryOutcomeCheck })
    ).toBeVisible()

    await user.click(
      within(dialog).getByRole("button", { name: form.retryOutcomeCheck })
    )

    await waitFor(() =>
      expect(reconcileWorkspaceCreation).toHaveBeenCalledTimes(2)
    )
    expect(reconcileWorkspaceCreation).toHaveBeenNthCalledWith(2, request)
    expect(createWorkspace).toHaveBeenCalledOnce()
    expect(routerReplace).toHaveBeenCalledWith("/vi")
    expect(routerRefresh).toHaveBeenCalledOnce()
  })

  it("retries an unresolved create with the same request and never posts a new ID", async () => {
    vi.mocked(createWorkspace).mockResolvedValue({ status: "uncertain" })
    vi.mocked(reconcileWorkspaceCreation).mockResolvedValue({
      status: "uncertain",
    })
    const user = userEvent.setup()
    renderWorkspaceSwitcher()

    await user.click(screen.getByRole("button", { name: /Workspace/ }))
    await user.click(
      await screen.findByRole("menuitem", {
        name: viDictionary.workspace.createAction,
      })
    )
    const dialog = await screen.findByRole("dialog")
    const form = viDictionary.workspace.onboarding
    await user.type(
      within(dialog).getByLabelText(viDictionary.workspace.nameLabel),
      "Macro Research"
    )
    await user.click(
      within(dialog).getByRole("button", { name: form.continue })
    )
    await user.click(
      await within(dialog).findByRole("checkbox", { name: /SPY/ })
    )
    await user.click(
      within(dialog).getByRole("button", { name: form.createAction })
    )

    await waitFor(() =>
      expect(reconcileWorkspaceCreation).toHaveBeenCalledOnce()
    )
    const request = vi.mocked(createWorkspace).mock.calls[0][0]
    expect(reconcileWorkspaceCreation).toHaveBeenNthCalledWith(1, request)
    expect(
      within(dialog).getByRole("button", { name: form.retryOutcomeCheck })
    ).toBeVisible()

    await user.click(
      within(dialog).getByRole("button", { name: form.retryOutcomeCheck })
    )

    await waitFor(() =>
      expect(reconcileWorkspaceCreation).toHaveBeenCalledTimes(2)
    )
    expect(reconcileWorkspaceCreation).toHaveBeenNthCalledWith(2, request)
    expect(createWorkspace).toHaveBeenCalledOnce()
    expect(dialog).toBeVisible()
  })

  it("keeps the later current workspace when a replay confirms B is no longer current", async () => {
    const createdWorkspace: WorkspaceResponse = {
      ...secondaryWorkspace,
      id: 9,
      name: "Macro Research",
      currentWorkspace: false,
    }
    vi.mocked(createWorkspace).mockResolvedValue({ status: "uncertain" })
    vi.mocked(reconcileWorkspaceCreation).mockResolvedValue({
      status: "created",
      workspace: createdWorkspace,
    })
    const workspaceChanged = vi.fn()
    window.addEventListener(CURRENT_WORKSPACE_CHANGED_EVENT, workspaceChanged)
    const user = userEvent.setup()
    renderWorkspaceSwitcher()

    await user.click(screen.getByRole("button", { name: /Workspace/ }))
    await user.click(
      await screen.findByRole("menuitem", {
        name: viDictionary.workspace.createAction,
      })
    )
    const dialog = await screen.findByRole("dialog")
    const form = viDictionary.workspace.onboarding
    await user.type(
      within(dialog).getByLabelText(viDictionary.workspace.nameLabel),
      "Macro Research"
    )
    await user.click(
      within(dialog).getByRole("button", { name: form.continue })
    )
    await user.click(
      await within(dialog).findByRole("checkbox", { name: /SPY/ })
    )
    await user.click(
      within(dialog).getByRole("button", { name: form.createAction })
    )

    await waitFor(() =>
      expect(reconcileWorkspaceCreation).toHaveBeenCalledOnce()
    )
    const request = vi.mocked(createWorkspace).mock.calls[0][0]
    expect(reconcileWorkspaceCreation).toHaveBeenCalledWith(request)
    expect(createWorkspace).toHaveBeenCalledOnce()
    expect(workspaceChanged).not.toHaveBeenCalled()
    expect(routerReplace).toHaveBeenCalledWith("/vi")
    expect(routerRefresh).toHaveBeenCalledOnce()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()

    window.removeEventListener(
      CURRENT_WORKSPACE_CHANGED_EVENT,
      workspaceChanged
    )
  })

  it("keeps workspace A and the selected assets after a create error", async () => {
    vi.mocked(createWorkspace).mockResolvedValue({
      status: "failed",
      error: viDictionary.workspace.createValidationError,
    })
    const user = userEvent.setup()
    renderWorkspaceSwitcher()

    await user.click(screen.getByRole("button", { name: /Workspace/ }))
    await user.click(
      await screen.findByRole("menuitem", {
        name: viDictionary.workspace.createAction,
      })
    )
    const dialog = await screen.findByRole("dialog")
    const form = viDictionary.workspace.onboarding
    const nameInput = within(dialog).getByLabelText(
      viDictionary.workspace.nameLabel
    )
    await user.type(nameInput, "Macro Research")
    await user.click(
      within(dialog).getByRole("button", { name: form.continue })
    )
    await user.click(
      await within(dialog).findByRole("checkbox", { name: /SPY/ })
    )
    await user.click(
      within(dialog).getByRole("button", { name: form.createAction })
    )

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      viDictionary.workspace.createValidationError
    )
    expect(within(dialog).getByRole("checkbox", { name: /SPY/ })).toBeChecked()
    expect(dialog).toBeVisible()
    expect(routerReplace).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole("button", { name: form.back }))
    expect(
      within(dialog).getByLabelText(viDictionary.workspace.nameLabel)
    ).toHaveValue("Macro Research")
  })

  it.each([
    ["current", currentWorkspace],
    ["non-current", secondaryWorkspace],
  ] as const)(
    "renames the workspace selected from its %s row",
    async (_, target) => {
      vi.mocked(updateWorkspace).mockResolvedValue({
        success: true,
        data: { ...target, name: "New research" },
      })
      const user = userEvent.setup()
      renderWorkspaceSwitcher()

      await user.click(screen.getByRole("button", { name: /Workspace/ }))
      const menu = await screen.findByRole("menu")
      await user.click(
        within(getWorkspaceRow(menu, target.name)).getByRole("menuitem", {
          name: viDictionary.workspace.renameNamed.replace(
            "{name}",
            target.name
          ),
        })
      )

      const dialog = await screen.findByRole("dialog")
      const nameInput = within(dialog).getByLabelText(
        viDictionary.workspace.nameLabel
      )
      expect(nameInput).toHaveValue(target.name)
      await user.clear(nameInput)
      await user.type(nameInput, "New research")
      await user.click(
        within(dialog).getByRole("button", {
          name: viDictionary.workspace.saveChanges,
        })
      )

      await waitFor(() =>
        expect(updateWorkspace).toHaveBeenCalledWith(target.id, {
          name: "New research",
        })
      )
      expect(routerRefresh).toHaveBeenCalledOnce()
    }
  )

  it.each(["escape", "cancel"] as const)(
    "opens a non-current rename by keyboard and restores focus after %s",
    async (closeMethod) => {
      const user = userEvent.setup()
      renderWorkspaceSwitcher()
      const trigger = screen.getByRole("button", { name: /Workspace/ })

      trigger.focus()
      await user.keyboard("{Enter}")

      const menu = await screen.findByRole("menu")
      const renameItem = within(
        getWorkspaceRow(menu, secondaryWorkspace.name)
      ).getByRole("menuitem", {
        name: viDictionary.workspace.renameNamed.replace(
          "{name}",
          secondaryWorkspace.name
        ),
      })
      for (
        let step = 0;
        step < 10 && document.activeElement !== renameItem;
        step++
      ) {
        await user.keyboard("{ArrowDown}")
      }
      expect(renameItem).toHaveFocus()
      await user.keyboard("{Enter}")

      const dialog = await screen.findByRole("dialog")
      const nameInput = within(dialog).getByLabelText(
        viDictionary.workspace.nameLabel
      )
      await waitFor(() => expect(nameInput).toHaveFocus())

      if (closeMethod === "escape") {
        await user.keyboard("{Escape}")
      } else {
        await user.keyboard("{Tab}")
        const cancel = within(dialog).getByRole("button", {
          name: viDictionary.common.cancel,
        })
        expect(cancel).toHaveFocus()
        await user.keyboard("{Enter}")
      }

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
      expect(trigger).toHaveFocus()
    }
  )

  it.each([
    ["blank name", "", viDictionary.workspace.nameRequired],
    ["failed save", "New research", viDictionary.workspace.updateError],
    ["rejected action", "New research", viDictionary.workspace.updateError],
  ] as const)(
    "keeps the rename dialog and input after a %s",
    async (failure, value, message) => {
      if (failure === "failed save") {
        vi.mocked(updateWorkspace).mockResolvedValue({
          success: false,
          error: message,
        })
      }
      if (failure === "rejected action") {
        vi.mocked(updateWorkspace).mockRejectedValueOnce(
          new TypeError("fetch failed")
        )
      }
      const user = userEvent.setup()
      renderWorkspaceSwitcher()

      await user.click(screen.getByRole("button", { name: /Workspace/ }))
      const menu = await screen.findByRole("menu")
      await user.click(
        within(getWorkspaceRow(menu, secondaryWorkspace.name)).getByRole(
          "menuitem",
          {
            name: viDictionary.workspace.renameNamed.replace(
              "{name}",
              secondaryWorkspace.name
            ),
          }
        )
      )

      const dialog = await screen.findByRole("dialog")
      const nameInput = within(dialog).getByLabelText(
        viDictionary.workspace.nameLabel
      )
      await user.clear(nameInput)
      if (value) await user.type(nameInput, value)
      await user.click(
        within(dialog).getByRole("button", {
          name: viDictionary.workspace.saveChanges,
        })
      )

      await waitFor(() => expect(toast.error).toHaveBeenCalledWith(message))
      expect(screen.getByRole("dialog")).toBeVisible()
      expect(nameInput).toHaveValue(value)
      if (failure === "blank name") {
        expect(updateWorkspace).not.toHaveBeenCalled()
      } else {
        expect(updateWorkspace).toHaveBeenCalledWith(secondaryWorkspace.id, {
          name: value,
        })
      }
    }
  )

  it.each(["cancel", "close", "escape", "outside"] as const)(
    "closes an empty name-step draft immediately with %s",
    async (method) => {
      const user = userEvent.setup()
      renderWorkspaceSwitcher()
      await user.click(screen.getByRole("button", { name: /Workspace/ }))
      await user.click(
        await screen.findByRole("menuitem", {
          name: viDictionary.workspace.createAction,
        })
      )
      const dialog = await screen.findByRole("dialog")
      const form = viDictionary.workspace.onboarding
      await waitFor(() =>
        expect(
          within(dialog).getByRole("heading", { name: form.nameStepTitle })
        ).toHaveFocus()
      )

      if (method === "cancel") {
        await user.click(
          within(dialog).getByRole("button", {
            name: viDictionary.common.cancel,
          })
        )
      } else if (method === "close") {
        await user.click(
          within(dialog).getByRole("button", {
            name: viDictionary.common.close,
          })
        )
      } else if (method === "escape") {
        await user.keyboard("{Escape}")
      } else {
        const overlay = document.querySelector('[data-slot="dialog-overlay"]')
        expect(overlay).not.toBeNull()
        await user.click(overlay as Element)
      }

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
      expect(screen.queryByRole("alertdialog")).toBeNull()
      if (method !== "outside") {
        await waitFor(() =>
          expect(
            screen.getByRole("button", { name: currentWorkspace.name })
          ).toHaveFocus()
        )
      }
    }
  )

  it("keeps a name-only draft when editing continues and discards it back to the current workspace", async () => {
    const user = userEvent.setup()
    renderWorkspaceSwitcher()
    await user.click(screen.getByRole("button", { name: /Workspace/ }))
    await user.click(
      await screen.findByRole("menuitem", {
        name: viDictionary.workspace.createAction,
      })
    )

    const dialog = await screen.findByRole("dialog")
    const form = viDictionary.workspace.onboarding
    const nameInput = within(dialog).getByLabelText(
      viDictionary.workspace.nameLabel
    )
    await user.type(nameInput, "Macro Research")
    await user.click(
      within(dialog).getByRole("button", {
        name: viDictionary.common.cancel,
      })
    )

    const confirmation = await screen.findByRole("alertdialog")
    expect(
      within(confirmation).getByRole("heading", {
        name: form.discardTitle,
      })
    ).toBeVisible()
    await user.click(
      within(confirmation).getByRole("button", {
        name: form.keepEditing,
      })
    )

    expect(screen.queryByRole("alertdialog")).toBeNull()
    const nameStepDialog = screen.getByRole("dialog")
    expect(nameStepDialog).toBeVisible()
    expect(
      within(nameStepDialog).getByRole("heading", {
        name: form.nameStepTitle,
      })
    ).toBeVisible()
    expect(
      within(nameStepDialog).getByRole("button", {
        name: viDictionary.common.cancel,
      })
    ).toHaveFocus()
    expect(
      within(nameStepDialog).getByLabelText(viDictionary.workspace.nameLabel)
    ).toHaveValue("Macro Research")

    await user.click(
      within(nameStepDialog).getByRole("button", {
        name: viDictionary.common.cancel,
      })
    )
    const discardConfirmation = await screen.findByRole("alertdialog")
    await user.click(
      within(discardConfirmation).getByRole("button", {
        name: form.discardChanges,
      })
    )

    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.queryByRole("alertdialog")).toBeNull()
    expect(
      screen.getByRole("button", { name: currentWorkspace.name })
    ).toBeVisible()
  })

  it("keeps the two-step draft when editing continues and Back does not confirm", async () => {
    const user = userEvent.setup()
    renderWorkspaceSwitcher()
    await user.click(screen.getByRole("button", { name: /Workspace/ }))
    await user.click(
      await screen.findByRole("menuitem", {
        name: viDictionary.workspace.createAction,
      })
    )

    const dialog = await screen.findByRole("dialog")
    const form = viDictionary.workspace.onboarding
    await waitFor(() =>
      expect(
        within(dialog).getByRole("heading", { name: form.nameStepTitle })
      ).toHaveFocus()
    )
    const nameInput = within(dialog).getByLabelText(
      viDictionary.workspace.nameLabel
    )
    await user.type(nameInput, "Macro Research")
    await user.click(
      within(dialog).getByRole("button", { name: form.continue })
    )
    await waitFor(() =>
      expect(
        within(dialog).getByRole("heading", { name: form.assetsStepTitle })
      ).toHaveFocus()
    )
    const assetCheckbox = await within(dialog).findByRole("checkbox", {
      name: /SPY/,
    })
    await user.click(assetCheckbox)
    await user.click(within(dialog).getByRole("button", { name: form.back }))

    expect(screen.queryByRole("alertdialog")).toBeNull()
    expect(nameInput).toHaveValue("Macro Research")
    await waitFor(() =>
      expect(
        within(dialog).getByRole("heading", { name: form.nameStepTitle })
      ).toHaveFocus()
    )
    await user.click(
      within(dialog).getByRole("button", { name: form.continue })
    )
    await waitFor(() =>
      expect(
        within(dialog).getByRole("heading", { name: form.assetsStepTitle })
      ).toHaveFocus()
    )
    expect(
      await within(dialog).findByRole("checkbox", {
        name: /SPY/,
        checked: true,
      })
    ).toBeVisible()
  })

  it.each(["cancel", "close", "escape", "outside"] as const)(
    "asks before closing a dirty asset-step draft with %s and preserves it when editing continues",
    async (method) => {
      const user = userEvent.setup()
      renderWorkspaceSwitcher()
      await user.click(screen.getByRole("button", { name: /Workspace/ }))
      await user.click(
        await screen.findByRole("menuitem", {
          name: viDictionary.workspace.createAction,
        })
      )

      const dialog = await screen.findByRole("dialog")
      const form = viDictionary.workspace.onboarding
      await user.type(
        within(dialog).getByLabelText(viDictionary.workspace.nameLabel),
        "Macro Research"
      )
      await user.click(
        within(dialog).getByRole("button", { name: form.continue })
      )
      const assetCheckbox = await within(dialog).findByRole("checkbox", {
        name: /SPY/,
      })
      await user.click(assetCheckbox)

      if (method === "cancel") {
        await user.click(
          within(dialog).getByRole("button", {
            name: viDictionary.common.cancel,
          })
        )
      } else if (method === "close") {
        await user.click(
          within(dialog).getByRole("button", {
            name: viDictionary.common.close,
          })
        )
      } else if (method === "escape") {
        await user.keyboard("{Escape}")
      } else {
        const overlay = document.querySelector('[data-slot="dialog-overlay"]')
        expect(overlay).not.toBeNull()
        await user.click(overlay as Element)
      }

      const confirmation = await screen.findByRole("alertdialog")
      expect(
        within(confirmation).getByRole("heading", {
          name: form.discardTitle,
        })
      ).toBeVisible()
      await user.click(
        within(confirmation).getByRole("button", {
          name: form.keepEditing,
        })
      )

      expect(screen.queryByRole("alertdialog")).toBeNull()
      expect(screen.getByRole("dialog")).toBeVisible()
      expect(screen.getByRole("checkbox", { name: /SPY/ })).toBeChecked()
    }
  )

  it("discards the dirty draft and returns to the current workspace", async () => {
    const user = userEvent.setup()
    renderWorkspaceSwitcher()
    await user.click(screen.getByRole("button", { name: /Workspace/ }))
    await user.click(
      await screen.findByRole("menuitem", {
        name: viDictionary.workspace.createAction,
      })
    )

    const dialog = await screen.findByRole("dialog")
    const form = viDictionary.workspace.onboarding
    await user.type(
      within(dialog).getByLabelText(viDictionary.workspace.nameLabel),
      "Macro Research"
    )
    await user.click(
      within(dialog).getByRole("button", { name: form.continue })
    )
    await user.click(
      await within(dialog).findByRole("checkbox", { name: /SPY/ })
    )
    await user.click(
      within(dialog).getByRole("button", { name: viDictionary.common.cancel })
    )
    const confirmation = await screen.findByRole("alertdialog")
    await user.click(
      within(confirmation).getByRole("button", {
        name: form.discardChanges,
      })
    )

    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.queryByRole("alertdialog")).toBeNull()
    expect(
      screen.getByRole("button", { name: currentWorkspace.name })
    ).toBeVisible()
    await user.click(
      screen.getByRole("button", { name: currentWorkspace.name })
    )
    await user.click(
      await screen.findByRole("menuitem", {
        name: viDictionary.workspace.createAction,
      })
    )
    expect(
      await screen.findByLabelText(viDictionary.workspace.nameLabel)
    ).toHaveValue("")
  })
})
