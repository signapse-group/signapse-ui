// @vitest-environment jsdom

import userEvent from "@testing-library/user-event"
import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ReactNode } from "react"

import type { AssetListResponse } from "@/app/lib/assets/definitions"

const {
  createInitialWorkspace,
  reconcileInitialWorkspaceCreation,
  routerRefresh,
  routerReplace,
  setTheme,
} = vi.hoisted(() => ({
  createInitialWorkspace: vi.fn(),
  reconcileInitialWorkspaceCreation: vi.fn(),
  routerRefresh: vi.fn(),
  routerReplace: vi.fn(),
  setTheme: vi.fn(),
}))

vi.mock("@clerk/nextjs", () => ({
  SignOutButton: ({ children }: { children: ReactNode }) => children,
}))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefresh, replace: routerReplace }),
  usePathname: () => "/vi",
  useSearchParams: () => new URLSearchParams("review=onboarding"),
}))
vi.mock("@/components/preference-theme", () => ({
  useTheme: () => ({ setTheme }),
}))
vi.mock("@/app/api/workspaces/action", () => ({
  createInitialWorkspace,
  reconcileInitialWorkspaceCreation,
}))
vi.mock("@/components/asset-selection-grid", () => ({
  AssetSelectionGrid: ({
    selectedAssets,
    onSelectedAssetsChange,
    disabled,
  }: {
    selectedAssets: AssetListResponse[]
    onSelectedAssetsChange: (assets: AssetListResponse[]) => void
    disabled?: boolean
  }) => (
    <div>
      <button
        type="button"
        disabled={disabled}
        onClick={() =>
          onSelectedAssetsChange([
            { id: 5, name: "Bitcoin", symbol: "BTC", type: "CRYPTO" },
          ])
        }
      >
        Select BTC
      </button>
      <output aria-label="selected assets">
        {selectedAssets.map((asset) => asset.symbol).join(",")}
      </output>
    </div>
  ),
}))
vi.mock("@/components/use-watchlist-limit", () => ({
  useWatchlistLimit: () => ({ limit: 4, error: null, retry: vi.fn() }),
}))
vi.mock("@/components/logo", () => ({
  Logo: () => <span aria-label="Signapse">Signapse</span>,
}))

import { WorkspaceOnboardingScreen } from "@/components/workspace-onboarding-screen"
import { WorkspaceCreationForm } from "@/components/workspace-creation-form"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { en as enDictionary } from "@/app/lib/i18n/dictionaries/en"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"

const workspace = {
  id: 8,
  name: "Research",
  currentWorkspace: true,
  createdDate: "2026-01-01T00:00:00Z",
  lastModifiedDate: "2026-01-01T00:00:00Z",
}

function renderOnboarding(locale: "en" | "vi") {
  const dictionary = locale === "en" ? enDictionary : viDictionary
  return render(
    <LocalizationProvider locale={locale} dictionary={dictionary}>
      <WorkspaceOnboardingScreen
        signInHref={"/" + locale + "/sign-in"}
        canReadAssets
      />
    </LocalizationProvider>
  )
}

describe("WorkspaceOnboardingScreen", () => {
  beforeEach(() => {
    createInitialWorkspace.mockReset()
    reconcileInitialWorkspaceCreation.mockReset()
    routerRefresh.mockReset()
    routerReplace.mockReset()
    setTheme.mockReset()
    vi.stubGlobal("crypto", {
      randomUUID: () => "66c4e5a5-88cc-44d7-a17b-59b5b3d6bb8b",
    })
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it("can switch between light and dark before creating a workspace", async () => {
    const user = userEvent.setup()
    renderOnboarding("vi")
    const toggle = screen.getByRole("button", {
      name: viDictionary.theme.toggle,
    })

    await user.click(toggle)
    await user.click(
      await screen.findByRole("menuitem", { name: viDictionary.theme.light })
    )
    await user.click(toggle)
    await user.click(
      await screen.findByRole("menuitem", { name: viDictionary.theme.dark })
    )

    expect(setTheme.mock.calls).toEqual([["light"], ["dark"]])
  })

  it("offers the dashboard language selector on onboarding", async () => {
    const user = userEvent.setup()
    renderOnboarding("vi")

    await user.click(
      screen.getByRole("button", { name: viDictionary.locale.selectorLabel })
    )
    await user.click(
      await screen.findByRole("menuitemradio", {
        name: viDictionary.locale.english,
      })
    )

    expect(routerReplace).toHaveBeenCalledWith("/en?review=onboarding")
  })

  it("validates the name and preserves the draft when navigating with the step buttons", async () => {
    const user = userEvent.setup()
    renderOnboarding("vi")
    const t = viDictionary.workspace.onboarding
    const name = screen.getByRole("textbox", {
      name: viDictionary.workspace.nameLabel,
    })
    const assetsStep = screen.getByRole("button", { name: t.assetsStepLabel })

    await user.click(assetsStep)
    expect(name).toHaveFocus()
    expect(screen.getByText(viDictionary.workspace.nameRequired)).toBeVisible()
    await user.type(name, "Research")
    await user.click(screen.getByText(t.assetsStepLabel))
    expect(name).toBeVisible()
    assetsStep.focus()
    await user.keyboard("{Enter}")
    expect(assetsStep).toHaveAttribute("aria-current", "step")

    const selectAsset = screen.getByRole("button", { name: "Select BTC" })
    await user.click(selectAsset)
    await user.click(screen.getByText(t.nameStepLabel))
    expect(assetsStep).toHaveAttribute("aria-current", "step")
    await user.click(screen.getByRole("button", { name: t.nameStepLabel }))
    expect(
      screen.getByRole("textbox", { name: viDictionary.workspace.nameLabel })
    ).toHaveValue("Research")
    expect(
      screen.queryByRole("button", { name: "Select BTC" })
    ).not.toBeInTheDocument()
    await user.click(assetsStep)
    expect(screen.getByRole("button", { name: "Select BTC" })).toBe(selectAsset)
    expect(screen.getByLabelText("selected assets")).toHaveTextContent("BTC")
  })

  it.each([
    ["en", enDictionary],
    ["vi", viDictionary],
  ] as const)(
    "localizes the first step and catches whitespace names in %s",
    async (locale, dictionary) => {
      renderOnboarding(locale)
      const user = userEvent.setup()
      const input = screen.getByLabelText(dictionary.workspace.nameLabel)
      await user.type(input, "   ")
      await user.keyboard("{Enter}")

      expect(
        screen.getByText(dictionary.workspace.nameRequired)
      ).toBeInTheDocument()
      expect(input).toHaveFocus()
      expect(
        screen.getByRole("button", { name: dictionary.auth.signOut })
      ).toBeInTheDocument()
      expect(screen.getByText(dictionary.common.adminDashboard)).toBeVisible()
      expect(
        screen.getByText(dictionary.workspace.onboarding.nameStepLabel)
      ).toBeInTheDocument()
      expect(
        screen.getByText(dictionary.workspace.onboarding.assetsStepLabel)
      ).toBeInTheDocument()
      expect(
        screen.getByRole("button", {
          name: dictionary.workspace.onboarding.nameStepLabel,
        })
      ).toHaveAttribute("aria-current", "step")
    }
  )

  it("keeps the complete draft across Back and reconciles an uncertain create with the same request", async () => {
    createInitialWorkspace.mockResolvedValueOnce({ status: "uncertain" })
    reconcileInitialWorkspaceCreation
      .mockResolvedValueOnce({ status: "uncertain" })
      .mockResolvedValueOnce({ status: "created", workspace })
    renderOnboarding("en")

    const user = userEvent.setup()
    const nameInput = screen.getByLabelText(enDictionary.workspace.nameLabel)
    await user.type(nameInput, "  Research  ")
    await user.keyboard("{Enter}")
    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: enDictionary.workspace.onboarding.assetsStepTitle,
        })
      ).toHaveFocus()
    })
    expect(
      screen.getByRole("button", {
        name: enDictionary.workspace.onboarding.assetsStepLabel,
      })
    ).toHaveAttribute("aria-current", "step")
    expect(screen.queryByText("1")).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Select BTC" }))
    expect(screen.getByLabelText("selected assets")).toHaveTextContent("BTC")

    await user.click(
      screen.getByRole("button", {
        name: enDictionary.workspace.onboarding.back,
      })
    )
    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: enDictionary.workspace.onboarding.nameStepTitle,
        })
      ).toHaveFocus()
    })
    expect(screen.getByLabelText(enDictionary.workspace.nameLabel)).toHaveValue(
      "  Research  "
    )
    await user.click(
      screen.getByRole("button", {
        name: enDictionary.workspace.onboarding.continue,
      })
    )
    expect(screen.getByLabelText("selected assets")).toHaveTextContent("BTC")

    await user.click(
      screen.getByRole("button", {
        name: enDictionary.workspace.onboarding.createAction,
      })
    )
    expect(
      await screen.findByRole("button", {
        name: enDictionary.workspace.onboarding.retryOutcomeCheck,
      })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: enDictionary.locale.selectorLabel })
    ).toBeDisabled()
    expect(
      screen.getByRole("button", {
        name: enDictionary.workspace.onboarding.nameStepLabel,
      })
    ).toBeDisabled()
    expect(createInitialWorkspace).toHaveBeenCalledWith({
      name: "Research",
      assetIds: [5],
      requestId: "66c4e5a5-88cc-44d7-a17b-59b5b3d6bb8b",
    })
    expect(reconcileInitialWorkspaceCreation).toHaveBeenNthCalledWith(
      1,
      createInitialWorkspace.mock.calls[0][0]
    )

    await user.click(
      screen.getByRole("button", {
        name: enDictionary.workspace.onboarding.retryOutcomeCheck,
      })
    )
    await waitFor(() => {
      expect(routerReplace).toHaveBeenCalledWith("/en")
    })
    expect(reconcileInitialWorkspaceCreation).toHaveBeenNthCalledWith(
      2,
      createInitialWorkspace.mock.calls[0][0]
    )
  })

  it("keeps selected assets after a definitive create failure", async () => {
    createInitialWorkspace.mockResolvedValueOnce({
      status: "failed",
      error: "The selected assets exceed the limit.",
    })
    renderOnboarding("vi")

    const user = userEvent.setup()
    await user.type(
      screen.getByLabelText(viDictionary.workspace.nameLabel),
      "Nghiên cứu"
    )
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.workspace.onboarding.continue,
      })
    )
    await user.click(screen.getByRole("button", { name: "Select BTC" }))
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.workspace.onboarding.createAction,
      })
    )

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The selected assets exceed the limit."
    )
    expect(screen.getByLabelText("selected assets")).toHaveTextContent("BTC")
    expect(
      screen.getByRole("button", { name: viDictionary.common.retry })
    ).toBeEnabled()
  })

  it("shows localized progress while checking an uncertain create", async () => {
    let finishReconciliation:
      ((result: { status: "uncertain" }) => void) | undefined
    const reconciliation = new Promise<{ status: "uncertain" }>((resolve) => {
      finishReconciliation = resolve
    })
    createInitialWorkspace.mockResolvedValueOnce({ status: "uncertain" })
    reconcileInitialWorkspaceCreation.mockReturnValueOnce(reconciliation)
    renderOnboarding("en")

    const user = userEvent.setup()
    await user.type(
      screen.getByLabelText(enDictionary.workspace.nameLabel),
      "Research"
    )
    await user.click(
      screen.getByRole("button", {
        name: enDictionary.workspace.onboarding.continue,
      })
    )
    await user.click(screen.getByRole("button", { name: "Select BTC" }))
    await user.click(
      screen.getByRole("button", {
        name: enDictionary.workspace.onboarding.createAction,
      })
    )

    expect(
      await screen.findByText(enDictionary.workspace.onboarding.checkingOutcome)
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", {
        name: enDictionary.workspace.onboarding.checking,
      })
    ).toBeDisabled()

    await act(async () => {
      finishReconciliation?.({ status: "uncertain" })
      await reconciliation
    })

    expect(
      await screen.findByRole("button", {
        name: enDictionary.workspace.onboarding.retryOutcomeCheck,
      })
    ).toBeInTheDocument()
  })

  it("uses injected actions so another workspace entry point can reuse the form", async () => {
    const createWorkspace = vi.fn().mockResolvedValue({
      status: "created",
      workspace,
    })
    const reconcileWorkspaceCreation = vi.fn()
    const onCreated = vi.fn()

    render(
      <LocalizationProvider locale="en" dictionary={enDictionary}>
        <WorkspaceCreationForm
          canReadAssets
          createWorkspace={createWorkspace}
          reconcileWorkspaceCreation={reconcileWorkspaceCreation}
          onCreated={onCreated}
        />
      </LocalizationProvider>
    )

    const user = userEvent.setup()
    await user.type(
      screen.getByLabelText(enDictionary.workspace.nameLabel),
      "Research"
    )
    await user.click(
      screen.getByRole("button", {
        name: enDictionary.workspace.onboarding.continue,
      })
    )
    await user.click(screen.getByRole("button", { name: "Select BTC" }))
    await user.click(
      screen.getByRole("button", {
        name: enDictionary.workspace.onboarding.createAction,
      })
    )

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(workspace))
    expect(createWorkspace).toHaveBeenCalledWith({
      name: "Research",
      assetIds: [5],
      requestId: "66c4e5a5-88cc-44d7-a17b-59b5b3d6bb8b",
    })
    expect(reconcileWorkspaceCreation).not.toHaveBeenCalled()
  })
})
