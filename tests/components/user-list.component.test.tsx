// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { UserListPage } from "@/app/[lang]/(main)/users/user-list"
import { vi as dictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { UserSearchResponse } from "@/app/lib/users/definitions"

const replace = vi.hoisted(() => vi.fn())
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/vi/users",
  useSearchParams: () =>
    new URLSearchParams("page=3&size=20&q=old&email=user%40example.org"),
}))
vi.mock("@/app/[lang]/(main)/users/user-form-dialog", () => ({
  UserFormDialog: () => null,
}))
vi.mock("@/components/app-pagination-controls", () => ({
  AppPaginationControls: () => null,
}))

afterEach(cleanup)

it("renders users without roles and retains exact email on a new search", () => {
  const userPage: UserSearchResponse = {
    content: [
      {
        id: 1,
        email: "user@example.org",
        firstName: null,
        lastName: null,
        phone: null,
        birthday: null,
        currentWorkspace: null,
        preferredLanguage: null,
        mainImage: null,
        role_name: null,
        permissions: [],
      },
    ],
    number: 0,
    size: 20,
    totalPages: 1,
    totalElements: 1,
    numberOfElements: 1,
    first: true,
    last: true,
    empty: false,
    pageable: {
      pageNumber: 0,
      pageSize: 20,
      offset: 0,
      paged: true,
      unpaged: false,
    },
  }
  render(
    <LocalizationProvider locale="vi" dictionary={dictionary}>
      <UserListPage
        userPage={userPage}
        roles={[]}
        rolesAvailable={false}
        canUpdateProfile={false}
        canAssignRole={false}
      />
    </LocalizationProvider>
  )

  expect(screen.getByText(dictionary.users.noRole)).toBeVisible()
  const input = screen.getByRole("searchbox")
  expect(input).toHaveValue("old")
  fireEvent.change(input, { target: { value: " O'Brien " } })
  fireEvent.keyDown(input, { key: "Enter" })
  expect(replace).toHaveBeenCalledWith(
    "/vi/users?page=1&size=20&q=O%27Brien&email=user%40example.org"
  )
})
