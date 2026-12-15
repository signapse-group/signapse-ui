// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  createRole: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}))
vi.mock("sonner", () => ({
  toast: { error: mocks.toastError, success: mocks.toastSuccess },
}))
vi.mock("@/app/api/roles/action", () => ({ createRole: mocks.createRole }))
vi.mock("@/components/localized-link", () => ({
  useLocalizedPath: (path: string) => `/vi${path}`,
}))

import { en } from "@/app/lib/i18n/dictionaries/en"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { RoleResponse } from "@/app/lib/roles/definitions"
import { RoleCreateForm } from "@/app/[lang]/(main)/roles/role-create-form"

function renderForm(locale: "en" | "vi" = "vi") {
  const dictionary = locale === "en" ? en : viDictionary
  return render(
    <LocalizationProvider locale={locale} dictionary={dictionary}>
      <RoleCreateForm />
    </LocalizationProvider>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.createRole.mockResolvedValue({
    success: false,
    error: "A role with this display name already exists.",
    field: "name",
  })
})

afterEach(cleanup)

describe("role creation form", () => {
  it("renders localized fields and explains that a new role has no permissions", () => {
    renderForm()

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: viDictionary.roles.createTitle,
      })
    ).toBeVisible()
    expect(
      screen.getByText(viDictionary.roles.createPermissionsNote)
    ).toBeVisible()
    expect(screen.getByLabelText(/Tên hiển thị/)).toHaveAttribute(
      "placeholder",
      viDictionary.roles.displayNamePlaceholder
    )
    expect(screen.getByLabelText(/Tên hiển thị/)).toHaveAttribute(
      "aria-required",
      "true"
    )
    expect(screen.getByLabelText(/Mô tả/)).toHaveAttribute(
      "placeholder",
      viDictionary.roles.descriptionPlaceholder
    )
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0)

    cleanup()
    renderForm("en")
    expect(
      screen.getByRole("heading", { level: 1, name: en.roles.createTitle })
    ).toBeVisible()
    expect(screen.getByText(en.roles.createPermissionsNote)).toBeVisible()
  })

  it("shows the required field error and moves focus to Display name", async () => {
    const user = userEvent.setup()
    renderForm()

    await user.click(
      await screen.findByRole("button", {
        name: viDictionary.roles.createTitle,
      })
    )

    const name = screen.getByLabelText(/Tên hiển thị/)
    await waitFor(() => {
      expect(
        screen.getByText(viDictionary.roles.displayNameRequired)
      ).toBeVisible()
      expect(name).toHaveFocus()
    })
    expect(name).toHaveAttribute("aria-invalid", "true")
    expect(mocks.createRole).not.toHaveBeenCalled()
  })

  it("trims the name, omits a blank description, and confirms success before returning to Roles", async () => {
    const user = userEvent.setup()
    const createdRole: RoleResponse = {
      id: 903,
      key: "ROLE_RESEARCH_ANALYST",
      roleType: "CUSTOM",
      name: "Research Analyst",
      description: null,
      permissions: [],
    }
    mocks.createRole.mockResolvedValue({ success: true, data: createdRole })
    renderForm()

    await user.tab()
    const name = screen.getByLabelText(/Tên hiển thị/)
    await waitFor(() => expect(name).toHaveFocus())
    await user.type(name, "  Research Analyst  ")
    await user.tab()
    expect(screen.getByLabelText(/Mô tả/)).toHaveFocus()
    await user.tab()
    const submit = screen.getByRole("button", {
      name: viDictionary.roles.createTitle,
    })
    expect(submit).toHaveFocus()
    await user.keyboard("{Enter}")

    await waitFor(() =>
      expect(mocks.createRole).toHaveBeenCalledWith({
        name: "Research Analyst",
      })
    )
    expect(name).toHaveValue("  Research Analyst  ")
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      viDictionary.roles.createSuccess
    )
    expect(mocks.toastError).not.toHaveBeenCalled()
    expect(mocks.push).toHaveBeenCalledWith("/vi/roles")
    expect(mocks.refresh).toHaveBeenCalledOnce()
  })

  it("shows the English success response", async () => {
    const user = userEvent.setup()
    mocks.createRole.mockResolvedValue({
      success: true,
      data: {
        id: 903,
        key: "ROLE_RESEARCH_ANALYST",
        roleType: "CUSTOM",
        name: "Research Analyst",
        description: null,
        permissions: [],
      },
    })
    renderForm("en")

    await user.type(screen.getByLabelText(/Display name/), "Research Analyst")
    await user.click(screen.getByRole("button", { name: en.roles.createTitle }))

    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith(en.roles.createSuccess)
    )
  })

  it("keeps the draft and reports a duplicate-name error without navigation", async () => {
    const user = userEvent.setup()
    renderForm()

    const name = screen.getByLabelText(/Tên hiển thị/)
    const description = screen.getByLabelText(/Mô tả/)
    await user.type(name, "Research Analyst")
    await user.type(description, "Research team")
    await user.click(
      await screen.findByRole("button", {
        name: viDictionary.roles.createTitle,
      })
    )

    await waitFor(() =>
      expect(
        screen.getByText("A role with this display name already exists.")
      ).toBeVisible()
    )
    await waitFor(() => expect(name).toHaveFocus())
    expect(name).toHaveAttribute("aria-invalid", "true")
    expect(name).toHaveAttribute(
      "aria-describedby",
      "role-display-name-error"
    )
    expect(name).toHaveValue("Research Analyst")
    expect(description).toHaveValue("Research team")
    expect(mocks.toastError).not.toHaveBeenCalled()
    expect(mocks.toastSuccess).not.toHaveBeenCalled()
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it("disables the form and shows a spinner while saving", async () => {
    const user = userEvent.setup()
    let resolveCreate!: (result: { success: true; data: RoleResponse }) => void
    mocks.createRole.mockImplementation(
      () =>
        new Promise<{ success: true; data: RoleResponse }>((resolve) => {
          resolveCreate = resolve
        })
    )
    renderForm()

    await user.type(screen.getByLabelText(/Tên hiển thị/), "Research Analyst")
    await user.click(
      await screen.findByRole("button", {
        name: viDictionary.roles.createTitle,
      })
    )

    const submit = await screen.findByRole("button", {
      name: /Đang tạo/,
    })
    expect(submit).toBeDisabled()
    expect(
      screen.getByRole("button", { name: viDictionary.common.cancel })
    ).toBeDisabled()
    expect(screen.getByLabelText(/Tên hiển thị/)).toBeDisabled()

    resolveCreate({
      success: true,
      data: {
        id: 903,
        key: "ROLE_RESEARCH_ANALYST",
        roleType: "CUSTOM",
        name: "Research Analyst",
        description: null,
        permissions: [],
      },
    })
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledOnce())
  })
})
