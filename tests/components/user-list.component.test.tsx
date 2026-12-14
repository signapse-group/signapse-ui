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

import { UserListPage } from "@/app/[lang]/(main)/users/user-list"
import { vi as dictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { UserSearchResponse } from "@/app/lib/users/definitions"

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  push: vi.fn(),
  query: "page=3&size=20&q=old&email=user%40example.org",
  updateManagedUserStatus: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh, push: mocks.push }),
  usePathname: () => "/vi/users",
  useSearchParams: () => new URLSearchParams(mocks.query),
}))
vi.mock("@/app/[lang]/(main)/users/user-form-dialog", () => ({
  UserFormDialog: () => null,
}))
vi.mock("@/app/api/user/action", () => ({
  updateManagedUserStatus: mocks.updateManagedUserStatus,
}))
vi.mock("@/components/app-pagination-controls", () => ({
  AppPaginationControls: () => null,
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
beforeEach(() => {
  vi.clearAllMocks()
  mocks.query = "page=3&size=20&q=old&email=user%40example.org"
  vi.stubGlobal("PointerEvent", MouseEvent)
})

const user = {
  id: 12,
  email: "user@example.org",
  firstName: "An",
  lastName: "Nguyễn",
  phone: "0123456789",
  birthday: "1990-05-03",
  roleId: 7,
  role_name: "USER",
  active: true,
}

const userPage: UserSearchResponse = {
  content: [user],
  number: 0,
  size: 10,
  totalPages: 1,
  totalElements: 1,
  numberOfElements: 1,
  first: true,
  last: true,
  empty: false,
  pageable: {
    pageNumber: 0,
    pageSize: 10,
    offset: 0,
    paged: true,
    unpaged: false,
  },
}

function renderUserList({
  canUpdateProfile = false,
  canUpdateStatus = true,
  canAssignRole = false,
  active = true,
}: {
  canUpdateProfile?: boolean
  canUpdateStatus?: boolean
  canAssignRole?: boolean
  active?: boolean
} = {}) {
  return render(
    <LocalizationProvider locale="vi" dictionary={dictionary}>
      <UserListPage
        userPage={{ ...userPage, content: [{ ...user, active }] }}
        roles={[{ id: 7, name: "Analyst" }]}
        rolesAvailable={true}
        canUpdateProfile={canUpdateProfile}
        canUpdateStatus={canUpdateStatus}
        canAssignRole={canAssignRole}
      />
    </LocalizationProvider>
  )
}

async function openActions() {
  const interaction = userEvent.setup()
  const actionButtons = screen.getAllByRole("button", {
    name: `${dictionary.users.actionsColumn}: Nguyễn An`,
  })
  await interaction.click(actionButtons[0])
  await screen.findByRole("menu")
  return interaction
}

it("renders users without roles and retains exact email on a new search", () => {
  const page: UserSearchResponse = {
    ...userPage,
    content: [
      {
        ...user,
        id: 1,
        firstName: null,
        lastName: null,
        roleId: null,
        role_name: null,
        email: "user@example.org",
      },
    ],
    size: 20,
    pageable: { ...userPage.pageable, pageSize: 20 },
  }
  render(
    <LocalizationProvider locale="vi" dictionary={dictionary}>
      <UserListPage
        userPage={page}
        roles={[]}
        rolesAvailable={false}
        canUpdateProfile={false}
        canUpdateStatus={false}
        canAssignRole={false}
      />
    </LocalizationProvider>
  )

  expect(screen.getAllByText(dictionary.users.noRole)).toHaveLength(2)
  const input = screen.getByRole("searchbox")
  expect(input).toHaveValue("old")
  fireEvent.change(input, { target: { value: " O'Brien " } })
  fireEvent.keyDown(input, { key: "Enter" })
  expect(mocks.push).toHaveBeenCalledWith(
    "/vi/users?page=1&size=20&q=O%27Brien&email=user%40example.org"
  )
})

it("lets a read-only user filter by role and inactive status without exposing workspace data", async () => {
  const interaction = userEvent.setup()
  mocks.query += "&active=false"
  const view = renderUserList({ canUpdateStatus: false })
  expect(
    screen.getByRole("combobox", { name: dictionary.users.statusColumn })
  ).toHaveTextContent(dictionary.users.inactive)
  expect(screen.queryByText("Workspace")).not.toBeInTheDocument()
  await interaction.click(
    screen.getByRole("combobox", { name: dictionary.users.roleColumn })
  )
  await interaction.click(
    await screen.findByRole("option", { name: "Analyst" })
  )
  expect(mocks.push).toHaveBeenLastCalledWith(
    "/vi/users?page=1&size=20&q=old&email=user%40example.org&active=false&roleId=7"
  )
  view.unmount()
  mocks.query = "page=3&size=20&q=old&email=user%40example.org&roleId=7"
  renderUserList({ canUpdateStatus: false })
  await interaction.click(
    screen.getByRole("combobox", { name: dictionary.users.statusColumn })
  )
  await interaction.click(
    await screen.findByRole("option", { name: dictionary.users.inactive })
  )
  expect(mocks.push).toHaveBeenLastCalledWith(
    "/vi/users?page=1&size=20&q=old&email=user%40example.org&roleId=7&active=false"
  )
})

describe("user status controls", () => {
  it("uses the independent status permission and reflects the returned state", async () => {
    mocks.updateManagedUserStatus.mockResolvedValueOnce({
      success: true,
      data: { ...user, active: false },
    })
    renderUserList()

    const interaction = await openActions()
    await interaction.click(
      screen.getByRole("menuitem", { name: dictionary.users.deactivateUser })
    )

    await waitFor(() =>
      expect(mocks.updateManagedUserStatus).toHaveBeenCalledWith(12, false)
    )
    expect(screen.getAllByText(dictionary.users.inactive)).toHaveLength(2)
    expect(screen.getAllByText("Nguyễn An")).toHaveLength(2)
    expect(screen.getAllByText("user@example.org")).toHaveLength(2)
    expect(screen.getAllByText("USER")).toHaveLength(2)
    expect(mocks.refresh).toHaveBeenCalledOnce()
  })

  it("allows status-only users to activate an inactive account", async () => {
    mocks.updateManagedUserStatus.mockResolvedValueOnce({
      success: true,
      data: { ...user, active: true },
    })
    renderUserList({ active: false })

    const interaction = await openActions()
    await interaction.click(
      screen.getByRole("menuitem", { name: dictionary.users.activateUser })
    )

    await waitFor(() =>
      expect(mocks.updateManagedUserStatus).toHaveBeenCalledWith(12, true)
    )
    expect(screen.getAllByText(dictionary.users.active)).toHaveLength(2)
    expect(mocks.refresh).toHaveBeenCalledOnce()
  })

  it("announces pending work and blocks another status action until readback", async () => {
    let finishAction: ((result: unknown) => void) | undefined
    mocks.updateManagedUserStatus.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishAction = resolve
        })
    )
    renderUserList()

    const interaction = await openActions()
    await interaction.click(
      screen.getByRole("menuitem", { name: dictionary.users.deactivateUser })
    )

    expect(screen.getByRole("status")).toHaveTextContent(
      dictionary.users.statusUpdatePending
    )
    for (const actionButton of screen.getAllByRole("button", {
      name: `${dictionary.users.actionsColumn}: Nguyễn An`,
    })) {
      expect(actionButton).toBeDisabled()
    }
    expect(screen.queryByText(dictionary.users.statusUpdateInactive)).toBeNull()
    expect(mocks.updateManagedUserStatus).toHaveBeenCalledOnce()

    finishAction?.({ success: true, data: { ...user, active: false } })
    expect(await screen.findAllByText(dictionary.users.inactive)).toHaveLength(
      2
    )
  })

  it("keeps confirmed status and account data after a last-admin failure", async () => {
    mocks.updateManagedUserStatus.mockResolvedValueOnce({
      success: false,
      error: dictionary.users.lastActiveAdminRequired,
    })
    renderUserList()

    const interaction = await openActions()
    await interaction.click(
      screen.getByRole("menuitem", { name: dictionary.users.deactivateUser })
    )

    expect(await screen.findByRole("alert")).toHaveTextContent(
      dictionary.users.lastActiveAdminRequired
    )
    expect(screen.getAllByText(dictionary.users.active)).toHaveLength(2)
    expect(screen.getAllByText("Nguyễn An")).toHaveLength(2)
    expect(screen.getAllByText("user@example.org")).toHaveLength(2)
    expect(screen.getAllByText("USER")).toHaveLength(2)
    expect(mocks.refresh).not.toHaveBeenCalled()
  })

  it("does not show a status operation to a profile editor without status permission", async () => {
    renderUserList({ canUpdateProfile: true, canUpdateStatus: false })

    const interaction = await openActions()
    expect(
      screen.getByRole("menuitem", { name: dictionary.users.edit })
    ).toBeVisible()
    expect(
      screen.queryByRole("menuitem", { name: dictionary.users.deactivateUser })
    ).toBeNull()
    expect(
      screen.queryByRole("menuitem", { name: dictionary.users.activateUser })
    ).toBeNull()
    await interaction.keyboard("{Escape}")
  })

  it("shows no operations to a user with view permission only", () => {
    renderUserList({ canUpdateStatus: false })

    expect(
      screen.queryByRole("button", {
        name: `${dictionary.users.actionsColumn}: Nguyễn An`,
      })
    ).toBeNull()
    expect(screen.getAllByText(dictionary.users.active)).toHaveLength(2)
  })
})
