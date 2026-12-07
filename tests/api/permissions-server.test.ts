import { beforeEach, describe, expect, it, vi } from "vitest"

import type { BackendMeResponse } from "@/app/lib/users/definitions"

const {
  getMe,
  getDevAuthPermissions,
  isDevAuthModeEnabled,
  isP0FixtureModeEnabled,
} = vi.hoisted(() => ({
  getMe: vi.fn(),
  getDevAuthPermissions: vi.fn(),
  isDevAuthModeEnabled: vi.fn(),
  isP0FixtureModeEnabled: vi.fn(),
}))

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>()
  return { ...actual, cache: (callback: () => unknown) => callback }
})
vi.mock("@/app/api/user/action", () => ({ getMe }))
vi.mock("@/app/lib/dev-auth-mode", () => ({
  getDevAuthPermissions,
  isDevAuthModeEnabled,
  isP0FixtureModeEnabled,
}))

import {
  getCurrentDashboardEntry,
  getCurrentPermissions,
  getCurrentWorkspaceSummary,
} from "@/app/lib/permissions-server"

function profile(
  overrides: Partial<BackendMeResponse> = {}
): BackendMeResponse {
  return {
    id: 7,
    email: "user@example.com",
    firstName: "Ada",
    lastName: "Lovelace",
    role_name: "USER",
    currentWorkspace: null,
    preferredLanguage: null,
    mainImage: null,
    permissions: ["contact-request:read"],
    ...overrides,
  }
}

describe("server permission loading", () => {
  beforeEach(() => {
    vi.mocked(getMe).mockReset()
    vi.mocked(getDevAuthPermissions).mockReset()
    vi.mocked(isDevAuthModeEnabled).mockReset()
    vi.mocked(isP0FixtureModeEnabled).mockReset()
  })

  it("fails closed when the fixture permission source is unavailable", async () => {
    vi.mocked(isDevAuthModeEnabled).mockReturnValue(true)
    vi.mocked(isP0FixtureModeEnabled).mockReturnValue(true)
    vi.mocked(getDevAuthPermissions).mockReturnValue(["*"])
    vi.mocked(getMe).mockRejectedValue(new Error("fixture /me unavailable"))

    await expect(getCurrentPermissions()).resolves.toEqual([])
  })

  it("uses permissions returned by the fixture account", async () => {
    vi.mocked(isDevAuthModeEnabled).mockReturnValue(true)
    vi.mocked(isP0FixtureModeEnabled).mockReturnValue(true)
    vi.mocked(getMe).mockResolvedValue(profile())

    await expect(getCurrentPermissions()).resolves.toEqual([
      "contact-request:read",
    ])
  })

  it("keeps the configured permissions in non-fixture dev-auth mode", async () => {
    vi.mocked(isDevAuthModeEnabled).mockReturnValue(true)
    vi.mocked(isP0FixtureModeEnabled).mockReturnValue(false)
    vi.mocked(getDevAuthPermissions).mockReturnValue(["*"])

    await expect(getCurrentPermissions()).resolves.toEqual(["*"])
    expect(getMe).not.toHaveBeenCalled()
  })

  it("reads only the current workspace summary from /me without requiring workspace read", async () => {
    vi.mocked(isDevAuthModeEnabled).mockReturnValue(false)
    vi.mocked(getMe).mockResolvedValue({
      ...profile(),
      currentWorkspace: { id: 7, name: "Workspace" },
      permissions: ["telegram-economic-calendar-routing:read"],
    })

    await expect(getCurrentWorkspaceSummary()).resolves.toEqual({
      id: 7,
      name: "Workspace",
    })
    expect(getMe).toHaveBeenCalledTimes(1)
  })

  it("accepts a valid /me profile with no permissions", async () => {
    vi.mocked(isDevAuthModeEnabled).mockReturnValue(false)
    const emptyPermissionsProfile = profile({ permissions: [] })
    vi.mocked(getMe).mockResolvedValue(emptyPermissionsProfile)

    await expect(getCurrentDashboardEntry()).resolves.toEqual({
      kind: "ready",
      profile: emptyPermissionsProfile,
    })
  })

  it("accepts empty permissions when optional identity fields are omitted", async () => {
    vi.mocked(isDevAuthModeEnabled).mockReturnValue(false)
    vi.mocked(getMe).mockResolvedValue(
      { preferredLanguage: null, permissions: [] } as never
    )

    await expect(getCurrentDashboardEntry()).resolves.toMatchObject({
      kind: "ready",
      profile: { permissions: [] },
    })
  })

  it("accepts empty permissions with an incomplete workspace summary", async () => {
    vi.mocked(isDevAuthModeEnabled).mockReturnValue(false)
    vi.mocked(getMe).mockResolvedValue(
      {
        preferredLanguage: null,
        permissions: [],
        currentWorkspace: {},
      } as never
    )

    await expect(getCurrentDashboardEntry()).resolves.toMatchObject({
      kind: "ready",
      profile: { permissions: [], currentWorkspace: null },
    })
  })

  it("waits only for the provisioning pending response", async () => {
    vi.mocked(isDevAuthModeEnabled).mockReturnValue(false)
    vi.mocked(getMe).mockRejectedValue(
      Object.assign(new Error("private pending details"), {
        status: 503,
        code: "USER_PROVISIONING_PENDING",
      })
    )

    await expect(getCurrentDashboardEntry()).resolves.toEqual({
      kind: "pending",
    })

    vi.mocked(getMe).mockRejectedValue(
      Object.assign(new Error("not the provisioning state"), {
        status: 503,
        code: "UPSTREAM_UNAVAILABLE",
      })
    )
    await expect(getCurrentDashboardEntry()).resolves.toEqual({
      kind: "access-error",
    })
  })

  it.each([
    [409, "USER_PROVISIONING_REJECTED"],
    [500, "USER_PROVISIONING_INCONSISTENT"],
    [403, undefined],
    [500, undefined],
    [401, undefined],
  ])("fails closed for status %s /me errors", async (status, code) => {
    vi.mocked(isDevAuthModeEnabled).mockReturnValue(false)
    vi.mocked(getMe).mockRejectedValue(
      Object.assign(new Error("private account conflict details"), {
        status,
        code,
      })
    )

    await expect(getCurrentDashboardEntry()).resolves.toEqual({
      kind: "access-error",
    })
  })

  it("shows the inactive state only for the documented 403 code", async () => {
    vi.mocked(isDevAuthModeEnabled).mockReturnValue(false)
    vi.mocked(getMe).mockRejectedValue(
      Object.assign(new Error("private inactive details"), {
        status: 403,
        code: "USER_INACTIVE",
      })
    )

    await expect(getCurrentDashboardEntry()).resolves.toEqual({
      kind: "inactive",
    })
  })

  it.each([
    new TypeError("network details"),
    Object.assign(new Error("timeout details"), { name: "AbortError" }),
  ])("keeps the session on network and timeout failures", async (error) => {
    vi.mocked(isDevAuthModeEnabled).mockReturnValue(false)
    vi.mocked(getMe).mockRejectedValue(error)

    await expect(getCurrentDashboardEntry()).resolves.toEqual({
      kind: "connection-error",
    })
  })

  it.each([
    { id: 7, email: "user@example.com", preferredLanguage: null },
    { ...profile(), email: " " },
    { ...profile(), permissions: ["permission", 7] },
    { ...profile(), preferredLanguage: "vi" },
    { ...profile(), preferredLanguage: { id: "not-an-id" } },
  ])("blocks an invalid successful /me response", async (response) => {
    vi.mocked(isDevAuthModeEnabled).mockReturnValue(false)
    vi.mocked(getMe).mockResolvedValue(response as never)

    await expect(getCurrentDashboardEntry()).resolves.toEqual({
      kind: "access-error",
    })
  })
})
