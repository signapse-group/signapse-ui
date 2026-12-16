// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { UserListPage } from "@/app/[lang]/(main)/users/user-list"
import { ListSkeleton } from "@/app/[lang]/(main)/users/page-skeleton"
import UsersError from "@/app/[lang]/(main)/users/error"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { vi as dictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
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
  AppPaginationSkeleton: () => null,
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
beforeEach(() => {
  vi.clearAllMocks()
  mocks.query = "page=3&size=20&q=old&email=user%40example.org"
  window.history.replaceState({}, "", `/vi/users?${mocks.query}`)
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

function userList({
  canUpdateProfile = false,
  canUpdateStatus = true,
  canAssignRole = false,
  active = true,
  empty = false,
  locale = "vi",
  localizedDictionary = dictionary,
}: {
  canUpdateProfile?: boolean
  canUpdateStatus?: boolean
  canAssignRole?: boolean
  active?: boolean
  empty?: boolean
  locale?: "en" | "vi"
  localizedDictionary?: Dictionary
} = {}) {
  return (
    <LocalizationProvider locale={locale} dictionary={localizedDictionary}>
      <UserListPage
        userPage={{
          ...userPage,
          content: empty ? [] : [{ ...user, active }],
          empty,
          numberOfElements: empty ? 0 : 1,
          totalElements: empty ? 0 : 1,
          totalPages: empty ? 0 : 1,
        }}
        roles={[{ id: 7, name: "Analyst" }]}
        rolesAvailable={true}
        assignableRoles={[{ id: 7, name: "Analyst" }]}
        assignableRolesAvailable={true}
        canUpdateProfile={canUpdateProfile}
        canUpdateStatus={canUpdateStatus}
        canAssignRole={canAssignRole}
      />
    </LocalizationProvider>
  )
}

function renderUserList(options?: Parameters<typeof userList>[0]) {
  return render(userList(options))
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

it("renders users without roles", () => {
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
        assignableRoles={[]}
        assignableRolesAvailable={false}
        canUpdateProfile={false}
        canUpdateStatus={false}
        canAssignRole={false}
      />
    </LocalizationProvider>
  )

  expect(screen.getAllByText(dictionary.users.noRole)).toHaveLength(2)
})

it.each([
  { locale: "en" as const, dictionary: en },
  { locale: "vi" as const, dictionary },
])(
  "announces the localized loading state separately from loaded, empty, and error states in $locale",
  ({ locale, dictionary: localizedDictionary }) => {
    const view = render(
      <LocalizationProvider locale={locale} dictionary={localizedDictionary}>
        <ListSkeleton dictionary={localizedDictionary} />
      </LocalizationProvider>
    )

    const loadingStatus = screen.getByRole("status")
    expect(loadingStatus).toHaveTextContent(
      localizedDictionary.users.loadingLabel
    )
    expect(loadingStatus).toHaveAttribute("aria-busy", "true")
    expect(loadingStatus).toHaveAttribute("aria-live", "polite")
    const mobileSkeleton = view.container.querySelector('[class~="md:hidden"]')
    expect(
      mobileSkeleton?.querySelector('[class~="grid-cols-2"]')
    ).not.toBeNull()
    expect(mobileSkeleton?.querySelectorAll("li")).toHaveLength(3)
    const desktopSkeleton = view.container.querySelector(
      '[class~="hidden"][class~="md:block"]'
    )
    expect(
      desktopSkeleton?.querySelector('[data-slot="app-list-table"]')
    ).not.toBeNull()
    expect(
      view.container.querySelectorAll('[data-slot="skeleton"]')
    ).not.toHaveLength(0)
    expect(
      Array.from(
        view.container.querySelectorAll('[data-slot="skeleton"]')
      ).every((skeleton) => skeleton.closest('[aria-hidden="true"]'))
    ).toBe(true)

    view.rerender(userList({ locale, localizedDictionary }))
    expect(screen.getAllByText("Nguyễn An")).toHaveLength(2)
    expect(
      screen.queryByText(localizedDictionary.users.loadingLabel)
    ).toBeNull()

    view.rerender(userList({ locale, localizedDictionary, empty: true }))
    expect(screen.getByText(localizedDictionary.users.emptyTitle)).toBeVisible()
    expect(
      screen.queryByText(localizedDictionary.users.loadingLabel)
    ).toBeNull()

    view.rerender(
      <LocalizationProvider locale={locale} dictionary={localizedDictionary}>
        <UsersError error={new Error("GET /users failed")} reset={vi.fn()} />
      </LocalizationProvider>
    )
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: localizedDictionary.users.loadErrorTitle,
      })
    ).toBeVisible()
    expect(
      screen.queryByText(localizedDictionary.users.loadingLabel)
    ).toBeNull()
  }
)

it("debounces search, preserves filters, and restores the input with browser history", async () => {
  vi.useFakeTimers()
  const view = renderUserList()
  const input = screen.getByRole("searchbox")
  input.focus()
  fireEvent.change(input, { target: { value: " O'Brien " } })

  await act(async () => vi.advanceTimersByTime(299))
  expect(mocks.push).not.toHaveBeenCalled()
  await act(async () => vi.advanceTimersByTime(1))
  expect(mocks.push).toHaveBeenCalledWith(
    "/vi/users?page=1&size=20&q=O%27Brien&email=user%40example.org"
  )

  mocks.query = "page=1&size=20&q=O%27Brien&email=user%40example.org"
  window.history.pushState({}, "", `/vi/users?${mocks.query}`)
  await act(async () => view.rerender(userList()))
  fireEvent(window, new PopStateEvent("popstate"))
  expect(screen.getByRole("searchbox")).toBe(input)
  expect(input).toHaveValue("O'Brien")
  expect(input).toHaveFocus()

  mocks.query = "page=3&size=20&q=old&email=user%40example.org"
  window.history.pushState({}, "", `/vi/users?${mocks.query}`)
  await act(async () => view.rerender(userList()))
  fireEvent(window, new PopStateEvent("popstate"))
  expect(input).toHaveValue("old")

  mocks.query = "page=1&size=20&q=O%27Brien&email=user%40example.org"
  window.history.pushState({}, "", `/vi/users?${mocks.query}`)
  await act(async () => view.rerender(userList()))
  fireEvent(window, new PopStateEvent("popstate"))
  await act(async () => vi.advanceTimersByTime(300))
  expect(input).toHaveValue("O'Brien")
  expect(input).toHaveFocus()
  expect(mocks.push).toHaveBeenCalledOnce()
})

it("renders the localized empty result state without a load error", () => {
  renderUserList({ empty: true })

  expect(screen.getByText(dictionary.users.emptyTitle)).toBeVisible()
  expect(screen.getByText(dictionary.users.emptyDescription)).toBeVisible()
  expect(screen.queryByText(dictionary.users.loadErrorTitle)).toBeNull()
  expect(
    screen.queryByRole("button", { name: dictionary.common.retry })
  ).toBeNull()
})

it("renders a localized retry state for a failed user lookup", async () => {
  const reset = vi.fn()
  const interaction = userEvent.setup()
  render(
    <LocalizationProvider locale="vi" dictionary={dictionary}>
      <UsersError error={new Error("GET /users failed")} reset={reset} />
    </LocalizationProvider>
  )

  expect(screen.getByText(dictionary.users.loadErrorTitle)).toBeVisible()
  expect(screen.getByText(dictionary.users.loadErrorDescription)).toBeVisible()
  expect(screen.queryByText(dictionary.users.emptyTitle)).toBeNull()
  await interaction.click(
    screen.getByRole("button", { name: dictionary.common.retry })
  )
  expect(reset).toHaveBeenCalledOnce()
})

it("lets a read-only user filter by role and inactive status without exposing workspace data", async () => {
  const interaction = userEvent.setup()
  mocks.query += "&active=false"
  const view = renderUserList({ canUpdateStatus: false })
  expect(
    screen.getByRole("combobox", { name: dictionary.users.statusColumn })
  ).toHaveTextContent(dictionary.users.inactive)
  expect(screen.getAllByText("Nguyễn An")).toHaveLength(2)
  expect(screen.getAllByText("0123456789")).toHaveLength(2)
  expect(screen.getAllByText("USER")).toHaveLength(2)
  expect(
    screen.queryByRole("button", {
      name: `${dictionary.users.actionsColumn}: Nguyễn An`,
    })
  ).toBeNull()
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
