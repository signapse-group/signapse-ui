import { Suspense } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getCurrentPermissions: vi.fn(),
  getServerDictionary: vi.fn(),
  getAssignableUserRoles: vi.fn(),
  getUsers: vi.fn(),
  getUserRoleOptions: vi.fn(),
}))

vi.mock("@/app/api/user/action", () => ({
  getAssignableUserRoles: mocks.getAssignableUserRoles,
  getUsers: mocks.getUsers,
  getUserRoleOptions: mocks.getUserRoleOptions,
}))
vi.mock("@/app/lib/permissions-server", () => ({
  getCurrentPermissions: mocks.getCurrentPermissions,
}))
vi.mock("@/app/lib/i18n/server", () => ({
  getServerDictionary: mocks.getServerDictionary,
}))

import UsersPage from "@/app/[lang]/(main)/users/page"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { USER_VIEW_PERMISSION } from "@/app/lib/users/permissions"
import { AccessDenied } from "@/components/access-denied"

beforeEach(() => {
  vi.clearAllMocks()
  mocks.getServerDictionary.mockResolvedValue(en)
})

describe("Users page permission gate", () => {
  it("requires user:view when entering Users", async () => {
    mocks.getCurrentPermissions.mockResolvedValue(["user:search"])

    const page = await UsersPage({ searchParams: Promise.resolve({}) })

    expect(page.type).toBe(AccessDenied)
    expect(page.props.permission).toBe(USER_VIEW_PERMISSION)
    expect(mocks.getUsers).not.toHaveBeenCalled()
    expect(mocks.getUserRoleOptions).not.toHaveBeenCalled()
    expect(mocks.getAssignableUserRoles).not.toHaveBeenCalled()
  })

  it("admits a user:view caller to the Users route", async () => {
    mocks.getCurrentPermissions.mockResolvedValue(["user:view"])

    const page = await UsersPage({ searchParams: Promise.resolve({}) })

    expect(page.type).toBe(Suspense)
    expect(page.props.fallback).toBeTruthy()
  })

  it("restores all URL criteria for a viewer without write permissions", async () => {
    mocks.getCurrentPermissions.mockResolvedValue(["user:view"])
    mocks.getUserRoleOptions.mockResolvedValue([{ id: 7, name: "Analyst" }])
    const page = await UsersPage({
      searchParams: Promise.resolve({
        q: "an",
        email: "an@example.org",
        roleId: "7",
        active: "false",
        page: "3",
        size: "20",
      }),
    })
    const content = page.props.children
    const view = await content.type(content.props)
    expect(mocks.getUsers).toHaveBeenCalledWith({
      q: "an",
      email: "an@example.org",
      roleId: 7,
      active: false,
      page: 2,
      size: 20,
      sort: [],
    })
    expect(view.props).toMatchObject({
      roles: [{ id: 7, name: "Analyst" }],
      assignableRoles: [],
      assignableRolesAvailable: false,
      canUpdateProfile: false,
      canUpdateStatus: false,
      canAssignRole: false,
    })
    expect(mocks.getAssignableUserRoles).not.toHaveBeenCalled()
  })

  it("loads assignment roles with only user:view and user:role:assign", async () => {
    mocks.getCurrentPermissions.mockResolvedValue([
      "user:view",
      "user:role:assign",
    ])
    mocks.getUserRoleOptions.mockResolvedValue([{ id: 7, name: "Analyst" }])
    mocks.getAssignableUserRoles.mockResolvedValue([
      { id: 902, name: "Empty reader" },
    ])
    mocks.getUsers.mockResolvedValue({ content: [] })

    const page = await UsersPage({ searchParams: Promise.resolve({}) })
    const content = page.props.children
    const view = await content.type(content.props)

    expect(mocks.getAssignableUserRoles).toHaveBeenCalledOnce()
    expect(view.props).toMatchObject({
      roles: [{ id: 7, name: "Analyst" }],
      assignableRoles: [{ id: 902, name: "Empty reader" }],
      assignableRolesAvailable: true,
      canUpdateProfile: false,
      canAssignRole: true,
    })
  })

  it("lets a failed GET /users reach the localized route error boundary", async () => {
    mocks.getCurrentPermissions.mockResolvedValue(["user:view"])
    mocks.getUsers.mockRejectedValueOnce(new Error("GET /users failed"))
    mocks.getUserRoleOptions.mockResolvedValue([])

    const page = await UsersPage({ searchParams: Promise.resolve({}) })
    const content = page.props.children

    await expect(content.type(content.props)).rejects.toThrow(
      "GET /users failed"
    )
  })
})
