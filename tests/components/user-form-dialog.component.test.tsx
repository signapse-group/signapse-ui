// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  assignManagedUserRole: vi.fn(),
  error: vi.fn(),
  refresh: vi.fn(),
  success: vi.fn(),
  updateManagedUser: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}))
vi.mock("sonner", () => ({
  toast: { error: mocks.error, success: mocks.success },
}))
vi.mock("@/app/api/user/action", () => ({
  assignManagedUserRole: mocks.assignManagedUserRole,
  updateManagedUser: mocks.updateManagedUser,
}))

import { UserFormDialog } from "@/app/[lang]/(main)/users/user-form-dialog"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type {
  UserListItem,
  UserResponse,
  UserRoleOption,
} from "@/app/lib/users/definitions"

const dictionary = viDictionary.users

const user: UserResponse & UserListItem = {
  id: 12,
  email: "user@example.org",
  firstName: "An",
  lastName: "Nguyễn",
  phone: "0123456789",
  birthday: "1990-05-03",
  roleId: 1,
  preferredLanguage: null,
  mainImage: null,
  role_name: "USER",
  permissions: [],
  active: true,
}

const roles: UserRoleOption[] = [
  { id: 1, name: "User" },
  { id: 2, name: "Administrator" },
  { id: 3, name: "Empty custom role" },
]

function renderDialog({
  selectedUser = user,
  canUpdateProfile = true,
  canAssignRole = false,
  assignableRoles = roles,
  assignableRolesAvailable = true,
  locale = "vi",
}: {
  selectedUser?: UserListItem | null
  canUpdateProfile?: boolean
  canAssignRole?: boolean
  assignableRoles?: UserRoleOption[]
  assignableRolesAvailable?: boolean
  locale?: "en" | "vi"
} = {}) {
  return render(
    <LocalizationProvider
      locale={locale}
      dictionary={locale === "en" ? en : viDictionary}
    >
      <UserFormDialog
        open
        assignableRoles={assignableRoles}
        assignableRolesAvailable={assignableRolesAvailable}
        canUpdateProfile={canUpdateProfile}
        canAssignRole={canAssignRole}
        user={selectedUser}
        onOpenChange={vi.fn()}
      />
    </LocalizationProvider>
  )
}

beforeEach(() => vi.clearAllMocks())
afterEach(cleanup)

describe("UserFormDialog", () => {
  it("saves one changed field when the other profile fields are missing and role access is absent", async () => {
    const incompleteUser = {
      ...user,
      firstName: null,
      lastName: null,
      phone: null,
      birthday: null,
    }
    mocks.updateManagedUser.mockResolvedValueOnce({
      success: true,
      data: { ...incompleteUser, firstName: "Linh" },
    })

    renderDialog({ selectedUser: incompleteUser, canAssignRole: false })
    expect(
      screen.getAllByRole("button", { name: dictionary.close })
    ).toHaveLength(2)
    fireEvent.change(screen.getByLabelText(dictionary.firstNameLabel), {
      target: { value: "Linh" },
    })
    fireEvent.click(
      screen.getByRole("button", { name: dictionary.saveProfile })
    )

    await waitFor(() =>
      expect(mocks.updateManagedUser).toHaveBeenCalledWith(12, {
        firstName: "Linh",
      })
    )
    expect(mocks.assignManagedUserRole).not.toHaveBeenCalled()
    expect(
      screen.queryByRole("button", { name: dictionary.saveRole })
    ).toBeNull()
    expect(screen.getByLabelText(dictionary.lastNameLabel)).toHaveValue("")
  })

  it("keeps role assignment available without profile or role-management access", async () => {
    const interaction = userEvent.setup()
    renderDialog({ canUpdateProfile: false, canAssignRole: true })

    expect(
      screen.queryByRole("button", { name: dictionary.saveProfile })
    ).toBeNull()
    expect(screen.getByLabelText(dictionary.firstNameLabel)).toBeDisabled()

    const role = screen.getByRole("combobox", { name: dictionary.roleLabel })
    await interaction.click(role)
    await interaction.click(
      screen.getByRole("option", { name: "Administrator" })
    )
    expect(
      screen.getByRole("button", { name: dictionary.saveRole })
    ).toBeEnabled()
  })

  it("keeps profile saving available when the role catalog fails", async () => {
    mocks.updateManagedUser.mockResolvedValueOnce({
      success: true,
      data: { ...user, lastName: "Trần" },
    })

    renderDialog({ canAssignRole: true, assignableRolesAvailable: false })
    fireEvent.change(screen.getByLabelText(dictionary.lastNameLabel), {
      target: { value: "Trần" },
    })

    expect(screen.getByText(dictionary.roleCatalogUnavailable)).toBeVisible()
    expect(
      screen.getByRole("button", { name: dictionary.saveRole })
    ).toBeDisabled()
    fireEvent.click(
      screen.getByRole("button", { name: dictionary.saveProfile })
    )

    await waitFor(() =>
      expect(mocks.updateManagedUser).toHaveBeenCalledWith(12, {
        lastName: "Trần",
      })
    )
  })

  it.each([
    {
      label: dictionary.firstNameLabel,
      error: dictionary.firstNameRequired,
      errorId: "user-first-name-error",
    },
    {
      label: dictionary.lastNameLabel,
      error: dictionary.lastNameRequired,
      errorId: "user-last-name-error",
    },
    {
      label: dictionary.phoneLabel,
      error: dictionary.phoneInvalid,
      errorId: "user-phone-error",
    },
    {
      label: dictionary.birthdayLabel,
      error: dictionary.birthdayInvalid,
      errorId: "user-birthday-error",
    },
  ])(
    "rejects clearing a populated $label field and associates the error",
    async ({ label, error, errorId }) => {
      renderDialog()
      const input = screen.getByLabelText(label)
      fireEvent.change(input, { target: { value: "" } })
      fireEvent.click(
        screen.getByRole("button", { name: dictionary.saveProfile })
      )

      await waitFor(() => expect(input).toHaveAttribute("aria-invalid", "true"))
      const errorMessage = screen.getByText(error)
      expect(errorMessage).toHaveAttribute("id", errorId)
      expect(errorMessage).toHaveAttribute("role", "alert")
      expect(input).toHaveAttribute("aria-describedby", errorId)
      expect(mocks.updateManagedUser).not.toHaveBeenCalled()
      expect(mocks.success).not.toHaveBeenCalled()
    }
  )

  it.each([
    {
      label: dictionary.phoneLabel,
      value: "12345",
      error: dictionary.phoneInvalid,
    },
    {
      label: dictionary.birthdayLabel,
      value: "2999-01-01",
      error: dictionary.birthdayInvalid,
    },
  ])("validates a changed $label field", async ({ label, value, error }) => {
    renderDialog()
    const input = screen.getByLabelText(label)
    fireEvent.change(input, { target: { value } })
    fireEvent.click(
      screen.getByRole("button", { name: dictionary.saveProfile })
    )

    await waitFor(() => expect(input).toHaveAttribute("aria-invalid", "true"))
    expect(screen.getByText(error)).toBeVisible()
    expect(mocks.updateManagedUser).not.toHaveBeenCalled()
  })

  it("focuses the first invalid profile field after submit", async () => {
    renderDialog()
    const lastName = screen.getByLabelText(dictionary.lastNameLabel)
    const firstName = screen.getByLabelText(dictionary.firstNameLabel)
    fireEvent.change(lastName, { target: { value: "" } })
    fireEvent.change(firstName, { target: { value: "" } })
    fireEvent.click(
      screen.getByRole("button", { name: dictionary.saveProfile })
    )

    await waitFor(() => expect(document.activeElement).toBe(lastName))
    expect(lastName).toHaveAttribute("aria-invalid", "true")
    expect(firstName).toHaveAttribute("aria-invalid", "true")
    expect(mocks.updateManagedUser).not.toHaveBeenCalled()
  })

  it("focuses the role control when role validation fails", async () => {
    const interaction = userEvent.setup()
    renderDialog({
      selectedUser: { ...user, role_name: "UNKNOWN" },
      canAssignRole: true,
      assignableRoles: [{ ...roles[0], id: 1.5 }],
    })
    const role = screen.getByRole("combobox", { name: dictionary.roleLabel })
    await interaction.click(role)
    await interaction.click(await screen.findByRole("option", { name: "User" }))
    fireEvent.click(screen.getByRole("button", { name: dictionary.saveRole }))

    await waitFor(() => expect(document.activeElement).toBe(role))
    expect(screen.getByText(dictionary.roleRequired)).toBeVisible()
    expect(mocks.assignManagedUserRole).not.toHaveBeenCalled()
  })

  it("keeps the edited value and dialog open when the profile API returns an error", async () => {
    mocks.updateManagedUser.mockResolvedValueOnce({
      success: false,
      error: "Không thể cập nhật hồ sơ.",
    })

    renderDialog()
    const firstName = screen.getByLabelText(dictionary.firstNameLabel)
    fireEvent.change(firstName, { target: { value: "Linh" } })
    fireEvent.click(
      screen.getByRole("button", { name: dictionary.saveProfile })
    )

    await waitFor(() =>
      expect(mocks.error).toHaveBeenCalledWith("Không thể cập nhật hồ sơ.")
    )
    expect(screen.getByRole("dialog")).toBeVisible()
    expect(firstName).toHaveValue("Linh")
    expect(mocks.success).not.toHaveBeenCalled()
  })

  it("reads normalized profile values back and leaves role assignment separate", async () => {
    mocks.updateManagedUser.mockResolvedValueOnce({
      success: true,
      data: {
        ...user,
        firstName: "Linh",
        birthday: "1990-05-04T00:00:00+07:00",
      },
    })
    mocks.assignManagedUserRole.mockResolvedValueOnce({
      success: true,
      data: { ...user, role_name: "Administrator" },
    })

    renderDialog({ canAssignRole: true })
    const firstName = screen.getByLabelText(dictionary.firstNameLabel)
    const birthday = screen.getByLabelText(dictionary.birthdayLabel)
    fireEvent.change(firstName, { target: { value: "  Linh  " } })
    fireEvent.change(birthday, { target: { value: "1990-05-04" } })
    fireEvent.click(
      screen.getByRole("button", { name: dictionary.saveProfile })
    )

    await waitFor(() =>
      expect(mocks.updateManagedUser).toHaveBeenCalledWith(12, {
        firstName: "Linh",
        birthday: "1990-05-04",
      })
    )
    expect(firstName).toHaveValue("Linh")
    expect(birthday).toHaveValue("1990-05-04")
    expect(mocks.assignManagedUserRole).not.toHaveBeenCalled()

    const interaction = userEvent.setup()
    await interaction.click(
      screen.getByRole("combobox", { name: dictionary.roleLabel })
    )
    await interaction.click(
      screen.getByRole("option", { name: "Administrator" })
    )
    fireEvent.click(screen.getByRole("button", { name: dictionary.saveRole }))

    await waitFor(() =>
      expect(mocks.assignManagedUserRole).toHaveBeenCalledWith(12, {
        roleId: 2,
      })
    )
    expect(mocks.success).toHaveBeenCalledWith(dictionary.roleUpdateSuccess)
    expect(
      screen.getByRole("combobox", { name: dictionary.roleLabel })
    ).toHaveTextContent("Administrator")
    expect(mocks.updateManagedUser).toHaveBeenCalledTimes(1)
    expect(mocks.refresh).toHaveBeenCalledTimes(2)
  })

  it("assigns an empty-permission role and reflects the saved role for an inactive account", async () => {
    const interaction = userEvent.setup()
    const inactiveUser = { ...user, active: false }
    mocks.assignManagedUserRole.mockResolvedValueOnce({
      success: true,
      data: {
        ...inactiveUser,
        role_name: "Empty custom role",
        permissions: [],
      },
    })

    renderDialog({ selectedUser: inactiveUser, canAssignRole: true })
    const role = screen.getByRole("combobox", { name: dictionary.roleLabel })
    await interaction.click(role)
    await interaction.click(
      await screen.findByRole("option", { name: "Empty custom role" })
    )
    await interaction.click(
      screen.getByRole("button", { name: dictionary.saveRole })
    )

    await waitFor(() =>
      expect(mocks.assignManagedUserRole).toHaveBeenCalledWith(12, {
        roleId: 3,
      })
    )
    expect(role).toHaveTextContent("Empty custom role")
    expect(screen.getByLabelText(dictionary.firstNameLabel)).toHaveValue("An")
    expect(screen.getByLabelText(dictionary.lastNameLabel)).toHaveValue(
      "Nguyễn"
    )
    expect(mocks.updateManagedUser).not.toHaveBeenCalled()
  })

  it("restores the latest role saved in the dialog when the next assignment fails", async () => {
    const interaction = userEvent.setup()
    const error = "Role no longer exists."
    mocks.assignManagedUserRole
      .mockResolvedValueOnce({
        success: true,
        data: { ...user, role_name: "Administrator" },
      })
      .mockResolvedValueOnce({ success: false, error })

    renderDialog({ canAssignRole: true, locale: "en" })
    const firstName = screen.getByLabelText(en.users.firstNameLabel)
    fireEvent.change(firstName, { target: { value: "Linh" } })
    const role = screen.getByRole("combobox", { name: en.users.roleLabel })
    const saveRole = screen.getByRole("button", {
      name: en.users.saveRole,
    })

    await interaction.click(role)
    await interaction.click(
      screen.getByRole("option", { name: "Administrator" })
    )
    await interaction.click(saveRole)

    await waitFor(() => expect(role).toHaveTextContent("Administrator"))
    expect(firstName).toHaveValue("Linh")

    await interaction.click(role)
    await interaction.click(
      await screen.findByRole("option", { name: "Empty custom role" })
    )
    await interaction.click(saveRole)

    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(error))
    expect(role).toHaveTextContent("Administrator")
    expect(firstName).toHaveValue("Linh")
    expect(screen.getByRole("dialog")).toBeVisible()
    expect(mocks.assignManagedUserRole).toHaveBeenNthCalledWith(1, 12, {
      roleId: 2,
    })
    expect(mocks.assignManagedUserRole).toHaveBeenNthCalledWith(2, 12, {
      roleId: 3,
    })
    expect(mocks.updateManagedUser).not.toHaveBeenCalled()
  })

  it.each([
    "Role no longer exists.",
    "At least one active administrator account must remain.",
  ])(
    "restores the saved role and reports a rejected assignment: %s",
    async (error) => {
      const interaction = userEvent.setup()
      mocks.assignManagedUserRole.mockResolvedValueOnce({
        success: false,
        error,
      })

      renderDialog({ canAssignRole: true, locale: "en" })
      const firstName = screen.getByLabelText(en.users.firstNameLabel)
      fireEvent.change(firstName, { target: { value: "Linh" } })
      const role = screen.getByRole("combobox", {
        name: en.users.roleLabel,
      })
      await interaction.click(role)
      await interaction.click(
        screen.getByRole("option", { name: "Empty custom role" })
      )
      await interaction.click(
        screen.getByRole("button", { name: en.users.saveRole })
      )

      await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(error))
      expect(role).toHaveTextContent("User")
      expect(firstName).toHaveValue("Linh")
      expect(screen.getByRole("dialog")).toBeVisible()
      expect(mocks.success).not.toHaveBeenCalled()
      expect(mocks.updateManagedUser).not.toHaveBeenCalled()
    }
  )

  it("keeps a current role visible when it is no longer assignable", () => {
    renderDialog({
      selectedUser: { ...user, roleId: 99, role_name: "Retired role" },
      canAssignRole: true,
      assignableRoles: [{ id: 2, name: "Administrator" }],
    })

    expect(
      screen.getByRole("combobox", { name: dictionary.roleLabel })
    ).toHaveTextContent("Retired role")
  })

  it("supports keyboard role selection with the active locale labels", async () => {
    const interaction = userEvent.setup()
    renderDialog({ canAssignRole: true, locale: "en" })
    const role = screen.getByRole("combobox", { name: en.users.roleLabel })
    const originalPointerEvent = window.PointerEvent
    Object.defineProperty(window, "PointerEvent", {
      configurable: true,
      value: MouseEvent,
    })

    try {
      await interaction.click(role)
      await interaction.keyboard("{ArrowDown}{Enter}")
    } finally {
      if (originalPointerEvent) {
        Object.defineProperty(window, "PointerEvent", {
          configurable: true,
          value: originalPointerEvent,
        })
      } else {
        Reflect.deleteProperty(window, "PointerEvent")
      }
    }

    expect(role).toHaveTextContent("Administrator")
    expect(
      screen.getByRole("button", { name: en.users.saveRole })
    ).toBeEnabled()
  })

  it("announces a pending role save and blocks duplicate assignments", async () => {
    let finishAssignment: (result: {
      success: true
      data: UserResponse
    }) => void = () => {}
    mocks.assignManagedUserRole.mockReturnValueOnce(
      new Promise((resolve) => {
        finishAssignment = resolve
      })
    )

    const interaction = userEvent.setup()
    renderDialog({ canAssignRole: true })
    const role = screen.getByRole("combobox", { name: dictionary.roleLabel })
    await interaction.click(role)
    await interaction.click(
      screen.getByRole("option", { name: "Administrator" })
    )
    await interaction.click(
      screen.getByRole("button", { name: dictionary.saveRole })
    )

    const pending = await screen.findByText(dictionary.roleUpdatePending)
    expect(pending).toHaveAttribute("aria-live", "polite")
    expect(pending.closest("form")).toHaveAttribute("aria-busy", "true")
    expect(
      screen.getByRole("button", {
        name: new RegExp(dictionary.roleUpdatePending),
      })
    ).toBeDisabled()

    finishAssignment({
      success: true,
      data: { ...user, role_name: "Administrator" },
    })
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce())
  })

  it("announces the pending state and disables duplicate profile saves", async () => {
    let finishUpdate: (result: {
      success: true
      data: UserResponse
    }) => void = () => {}
    mocks.updateManagedUser.mockReturnValueOnce(
      new Promise((resolve) => {
        finishUpdate = resolve
      })
    )

    renderDialog()
    fireEvent.change(screen.getByLabelText(dictionary.firstNameLabel), {
      target: { value: "Linh" },
    })
    fireEvent.click(
      screen.getByRole("button", { name: dictionary.saveProfile })
    )

    const pending = await screen.findByText(dictionary.profileUpdatePending)
    expect(pending).toHaveAttribute("aria-live", "polite")
    expect(pending.closest("form")).toHaveAttribute("aria-busy", "true")
    expect(
      screen.getByRole("button", {
        name: new RegExp(dictionary.profileUpdatePending),
      })
    ).toBeDisabled()

    finishUpdate({ success: true, data: { ...user, firstName: "Linh" } })
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce())
  })
})
