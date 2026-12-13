import { Suspense } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getCurrentPermissions: vi.fn(),
  getServerDictionary: vi.fn(),
  getUsers: vi.fn(),
  getRoles: vi.fn(),
}))

vi.mock("@/app/api/roles/action", () => ({ getRoles: mocks.getRoles }))
vi.mock("@/app/api/user/action", () => ({ getUsers: mocks.getUsers }))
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
    expect(mocks.getRoles).not.toHaveBeenCalled()
  })

  it("admits a user:view caller to the Users route", async () => {
    mocks.getCurrentPermissions.mockResolvedValue(["user:view"])

    const page = await UsersPage({ searchParams: Promise.resolve({}) })

    expect(page.type).toBe(Suspense)
    expect(page.props.fallback).toBeTruthy()
  })
})
