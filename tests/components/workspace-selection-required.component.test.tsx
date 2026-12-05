// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { routerRefresh, setCurrentWorkspace } = vi.hoisted(() => ({
  routerRefresh: vi.fn(),
  setCurrentWorkspace: vi.fn(),
}))

vi.mock("@/app/api/workspaces/action", () => ({ setCurrentWorkspace }))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefresh }),
}))

import { en as enDictionary } from "@/app/lib/i18n/dictionaries/en"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { CURRENT_WORKSPACE_CHANGED_EVENT } from "@/app/lib/workspaces/events"
import type { WorkspaceResponse } from "@/app/lib/workspaces/definitions"
import { WorkspaceSelectionRequired } from "@/app/[lang]/(main)/dashboard/workspace-selection-required"

const workspaces: WorkspaceResponse[] = [
  {
    id: 7,
    name: "Workspace Alpha",
    currentWorkspace: false,
    createdDate: "2026-07-29T00:00:00Z",
    lastModifiedDate: "2026-07-29T00:00:00Z",
  },
  {
    id: 8,
    name: "Workspace Beta",
    currentWorkspace: false,
    createdDate: "2026-07-29T00:00:00Z",
    lastModifiedDate: "2026-07-29T00:00:00Z",
  },
]

function renderSelection(locale: "en" | "vi" = "vi", items = workspaces) {
  const dictionary = locale === "en" ? enDictionary : viDictionary
  return render(
    <LocalizationProvider locale={locale} dictionary={dictionary}>
      <WorkspaceSelectionRequired workspaces={items} />
    </LocalizationProvider>
  )
}

describe("WorkspaceSelectionRequired", () => {
  beforeEach(() => {
    routerRefresh.mockReset()
    setCurrentWorkspace.mockReset()
  })

  afterEach(cleanup)

  it.each(["vi", "en"] as const)(
    "shows the localized instruction and every available choice (%s)",
    (locale) => {
      const dictionary = locale === "en" ? enDictionary : viDictionary
      renderSelection(locale)

      expect(
        screen.getByRole("heading", {
          name: dictionary.workspaceOverview.selectionRequiredTitle,
        })
      ).toBeVisible()
      expect(
        screen.getByText(
          dictionary.workspaceOverview.selectionRequiredDescription
        )
      ).toBeVisible()
      expect(
        screen.getByRole("button", { name: workspaces[0].name })
      ).toBeVisible()
      expect(
        screen.getByRole("button", { name: workspaces[1].name })
      ).toBeVisible()
    }
  )

  it("lets keyboard users choose a workspace and refreshes only after confirmation", async () => {
    const selectedWorkspace = {
      ...workspaces[1],
      currentWorkspace: true,
    }
    setCurrentWorkspace.mockResolvedValue({
      success: true,
      data: selectedWorkspace,
    })
    const changed = vi.fn()
    window.addEventListener(CURRENT_WORKSPACE_CHANGED_EVENT, changed)
    const user = userEvent.setup()
    renderSelection("en")

    await user.tab()
    expect(
      screen.getByRole("button", { name: workspaces[0].name })
    ).toHaveFocus()
    await user.tab()
    const betaButton = screen.getByRole("button", {
      name: workspaces[1].name,
    })
    expect(betaButton).toHaveFocus()
    await user.keyboard("{Enter}")

    await waitFor(() => expect(routerRefresh).toHaveBeenCalledOnce())
    expect(setCurrentWorkspace).toHaveBeenCalledWith(workspaces[1].id)
    expect(changed).toHaveBeenCalledOnce()
    expect(changed.mock.calls[0]?.[0]).toMatchObject({
      detail: { workspaceId: selectedWorkspace.id },
    })
    window.removeEventListener(CURRENT_WORKSPACE_CHANGED_EVENT, changed)
  })

  it("keeps the choices and exposes a localized error when selection fails", async () => {
    setCurrentWorkspace.mockResolvedValue({
      success: false,
      error: enDictionary.workspace.switchError,
    })
    const user = userEvent.setup()
    renderSelection("en")

    await user.click(screen.getByRole("button", { name: workspaces[1].name }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      enDictionary.workspace.switchError
    )
    expect(
      screen.getByRole("button", { name: workspaces[0].name })
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: workspaces[1].name })
    ).toBeVisible()
    expect(routerRefresh).not.toHaveBeenCalled()
  })

  it("wraps a long name on narrow viewports", () => {
    const longName = "North America Research — International Markets and Energy"
    renderSelection("en", [{ ...workspaces[0], name: longName }])

    expect(screen.getByText(longName)).toHaveClass(
      "break-words",
      "whitespace-normal"
    )
    expect(screen.getByRole("button", { name: longName })).toHaveClass(
      "min-h-11"
    )
  })
})
