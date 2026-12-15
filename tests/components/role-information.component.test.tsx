// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { en } from "@/app/lib/i18n/dictionaries/en"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type {
  PermissionResponse,
  RoleResponse,
} from "@/app/lib/roles/definitions"
import { RoleDetailPage } from "@/app/[lang]/(main)/roles/role-detail"

Object.defineProperty(window, "PointerEvent", {
  configurable: true,
  value: window.MouseEvent,
})

const mocks = vi.hoisted(() => ({
  updateRoleInformation: vi.fn(),
  updateRolePermissions: vi.fn(),
  refresh: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}))

vi.mock("@/app/api/roles/action", () => ({
  updateRoleInformation: mocks.updateRoleInformation,
  updateRolePermissions: mocks.updateRolePermissions,
}))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}))
vi.mock("sonner", () => ({
  toast: { error: mocks.toastError, success: mocks.toastSuccess },
}))

const permissions: PermissionResponse[] = [
  {
    id: 1,
    key: "blog:read",
    name: "Read blogs",
    description: null,
  },
  {
    id: 2,
    key: "blog:update",
    name: "Update blogs",
    description: null,
  },
]

const role: RoleResponse = {
  id: 901,
  key: "CONTENT_REVIEWER",
  roleType: "CUSTOM",
  name: "Content Reviewer",
  description: "Can review content.",
  permissions: [permissions[0]],
}

function renderRole({
  currentRole = role,
  locale = "en",
  canEditRoleInformation = false,
  canEditPermissions = false,
}: {
  currentRole?: RoleResponse
  locale?: "en" | "vi"
  canEditRoleInformation?: boolean
  canEditPermissions?: boolean
} = {}) {
  const dictionary = locale === "en" ? en : viDictionary
  return render(
    <LocalizationProvider locale={locale} dictionary={dictionary}>
      <RoleDetailPage
        role={currentRole}
        canEditRoleInformation={canEditRoleInformation}
        canEditPermissions={canEditPermissions}
        permissionCatalog={canEditPermissions ? permissions : undefined}
      />
    </LocalizationProvider>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.updateRoleInformation.mockResolvedValue({
    success: true,
    data: role,
  })
  mocks.updateRolePermissions.mockResolvedValue({
    success: true,
    data: role,
  })
})

afterEach(() => cleanup())

describe("role information", () => {
  it("shows editable fields and visible keyboard focus for an authorized custom role", async () => {
    const user = userEvent.setup()
    const view = renderRole({ canEditRoleInformation: true })
    expect(view.container.firstChild).toHaveClass("max-w-2xl", "flex-col")

    const name = screen.getByRole("textbox", { name: /Display name/ })
    const description = screen.getByRole("textbox", {
      name: en.roles.descriptionOptionalLabel,
    })
    const save = screen.getByRole("button", {
      name: en.roles.saveInformation,
    })

    expect(name).toHaveValue(role.name)
    expect(description).toHaveValue(role.description)
    expect(screen.getByText(role.key)).toBeVisible()
    expect(name).toHaveAttribute("maxLength", "255")

    await user.tab()
    expect(screen.getByRole("link", { name: en.common.back })).toHaveFocus()
    await user.tab()
    expect(name).toHaveFocus()
    expect(name.className).toContain("focus-visible:ring")
    await user.tab()
    expect(description).toHaveFocus()
    await user.tab()
    expect(save).toHaveFocus()
  })

  it.each([
    {
      label: "system",
      currentRole: { ...role, roleType: "SYSTEM" } as RoleResponse,
    },
    {
      label: "missing roleType",
      currentRole: { ...role, roleType: undefined } as unknown as RoleResponse,
    },
    {
      label: "unknown roleType",
      currentRole: { ...role, roleType: "UNKNOWN" } as unknown as RoleResponse,
    },
  ])("keeps $label role information read-only", ({ currentRole }) => {
    renderRole({ currentRole, canEditRoleInformation: true })

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: en.roles.saveInformation })
    ).not.toBeInTheDocument()
    expect(screen.getByText(role.description as string)).toBeVisible()
    expect(screen.getByText(role.key)).toBeVisible()
  })

  it("shows the no-description state when an empty description is read again", () => {
    renderRole({ currentRole: { ...role, description: null } })

    expect(screen.getByText(en.roles.noDescription)).toBeVisible()
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
  })

  it("saves name and an empty description without touching the Permissions draft", async () => {
    const user = userEvent.setup()
    const savedRole = { ...role, name: "Research Reviewer", description: null }
    mocks.updateRoleInformation.mockResolvedValue({
      success: true,
      data: savedRole,
    })
    renderRole({ canEditRoleInformation: true, canEditPermissions: true })

    const name = screen.getByRole("textbox", { name: /Display name/ })
    const description = screen.getByRole("textbox", {
      name: en.roles.descriptionOptionalLabel,
    })
    const permissionSwitch = screen.getByRole("switch", {
      name: "Toggle permission Update blogs",
    })

    await user.clear(name)
    await user.type(name, "Research Reviewer")
    await user.clear(description)
    await user.click(permissionSwitch)
    await user.click(
      screen.getByRole("button", { name: en.roles.saveInformation })
    )

    await waitFor(() =>
      expect(mocks.updateRoleInformation).toHaveBeenCalledWith(role.key, {
        name: "Research Reviewer",
        description: null,
      })
    )
    expect(mocks.updateRolePermissions).not.toHaveBeenCalled()
    expect(permissionSwitch).toHaveAttribute("aria-checked", "true")
    expect(
      screen.getByRole("heading", { level: 1, name: savedRole.name })
    ).toBeVisible()
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      en.roles.updateInformationSuccess
    )

    await user.click(
      screen.getByRole("button", { name: en.roles.savePermissions })
    )
    await waitFor(() =>
      expect(mocks.updateRolePermissions).toHaveBeenCalledWith(role.key, {
        permissionKeys: ["blog:read", "blog:update"],
      })
    )
    expect(mocks.updateRoleInformation).toHaveBeenCalledTimes(1)
  })

  it("cancels unsaved field changes", async () => {
    const user = userEvent.setup()
    renderRole({ canEditRoleInformation: true })

    const name = screen.getByRole("textbox", { name: /Display name/ })
    const description = screen.getByRole("textbox", {
      name: en.roles.descriptionOptionalLabel,
    })
    await user.clear(name)
    await user.type(name, "Unsaved name")
    await user.clear(description)
    await user.type(description, "Unsaved description")
    await user.click(screen.getByRole("button", { name: en.common.cancel }))

    expect(name).toHaveValue(role.name)
    expect(description).toHaveValue(role.description)
    expect(mocks.updateRoleInformation).not.toHaveBeenCalled()
    expect(
      screen.getByRole("heading", { level: 1, name: role.name })
    ).toBeVisible()
  })

  it("shows the success confirmation in Vietnamese", async () => {
    const user = userEvent.setup()
    const savedRole = { ...role, name: "Người duyệt nội dung" }
    mocks.updateRoleInformation.mockResolvedValue({
      success: true,
      data: savedRole,
    })
    renderRole({ locale: "vi", canEditRoleInformation: true })

    const name = screen.getByRole("textbox", { name: /Tên hiển thị/ })
    await user.clear(name)
    await user.type(name, savedRole.name)
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.roles.saveInformation,
      })
    )

    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        viDictionary.roles.updateInformationSuccess
      )
    )
    expect(
      screen.getByRole("heading", { level: 1, name: savedRole.name })
    ).toBeVisible()
    expect(mocks.refresh).toHaveBeenCalledOnce()
  })

  it("shows a localized blank-name error and keeps the saved title", async () => {
    const user = userEvent.setup()
    renderRole({ locale: "vi", canEditRoleInformation: true })

    const name = screen.getByRole("textbox", {
      name: /Tên hiển thị/,
    })
    await user.clear(name)
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.roles.saveInformation,
      })
    )

    expect(screen.getByRole("alert")).toHaveTextContent(
      viDictionary.roles.displayNameRequired
    )
    expect(name).toHaveFocus()
    expect(name).toHaveAttribute("aria-invalid", "true")
    expect(mocks.updateRoleInformation).not.toHaveBeenCalled()
    expect(
      screen.getByRole("heading", { level: 1, name: role.name })
    ).toBeVisible()
  })

  it("keeps the form and title unchanged when the producer rejects a duplicate name", async () => {
    const user = userEvent.setup()
    mocks.updateRoleInformation.mockResolvedValue({
      success: false,
      error: "A role with this display name already exists.",
      field: "name",
    })
    renderRole({ canEditRoleInformation: true })

    const name = screen.getByRole("textbox", { name: /Display name/ })
    await user.clear(name)
    await user.type(name, "Existing role")
    await user.click(
      screen.getByRole("button", { name: en.roles.saveInformation })
    )

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "A role with this display name already exists."
    )
    expect(name).toHaveValue("Existing role")
    expect(
      screen.getByRole("heading", { level: 1, name: role.name })
    ).toBeVisible()
    expect(mocks.toastSuccess).not.toHaveBeenCalled()
    expect(mocks.refresh).not.toHaveBeenCalled()
  })

  it("shows a localized request error without claiming the role was saved", async () => {
    const user = userEvent.setup()
    mocks.updateRoleInformation.mockRejectedValue(new Error("Network failure"))
    renderRole({ canEditRoleInformation: true })

    await user.click(
      screen.getByRole("button", { name: en.roles.saveInformation })
    )

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        en.roles.updateInformationError
      )
    )
    expect(mocks.toastSuccess).not.toHaveBeenCalled()
    expect(mocks.refresh).not.toHaveBeenCalled()
    expect(
      screen.getByRole("heading", { level: 1, name: role.name })
    ).toBeVisible()
  })
})
