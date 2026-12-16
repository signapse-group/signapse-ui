import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/app/api/auth/action", () => ({
  fetchAuthenticated: vi.fn(),
}))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/app/lib/i18n/server", () => ({
  getRequestLocale: async () => "en",
}))
vi.mock("@/app/lib/i18n/dictionaries", () => ({
  getDictionary: async () => ({
    users: {
      noProfileChanges: "Change a profile field before saving.",
      profileUpdateError: "Could not update profile.",
      roleUpdateError: "Could not update role.",
      statusUpdateError: "Could not update account access.",
      lastActiveAdminRequired:
        "At least one active administrator account must remain.",
    },
  }),
}))

import { fetchAuthenticated } from "@/app/api/auth/action"
import {
  assignManagedUserRole,
  getAssignableUserRoles,
  getUserRoleOptions,
  updateManagedUser,
  updateManagedUserStatus,
} from "@/app/api/user/action"
import type { UpdateManagedUserRequest } from "@/app/lib/users/definitions"

beforeEach(() => vi.clearAllMocks())

describe("managed user actions", () => {
  it("uses the viewer endpoint and forwards only role IDs and names", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValueOnce([
      { id: 3, name: "Reader", permissions: ["extra"] },
    ])
    expect(await getUserRoleOptions()).toEqual([{ id: 3, name: "Reader" }])
    expect(fetchAuthenticated).toHaveBeenCalledWith("/users/role-options")
  })

  it("loads assignment choices from the permission-scoped endpoint", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValueOnce([
      { id: 902, name: "Empty reader" },
    ])

    await expect(getAssignableUserRoles()).resolves.toEqual([
      { id: 902, name: "Empty reader" },
    ])
    expect(fetchAuthenticated).toHaveBeenCalledWith("/roles/assignable")
  })

  it("sends only profile keys to the profile endpoint", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValueOnce({ id: 12 } as never)

    const request = {
      firstName: "  Linh  ",
      birthday: "1990-05-03",
      email: "ignored@example.org",
      roleId: 44,
      preferredLanguage: "en",
    } as unknown as UpdateManagedUserRequest

    const result = await updateManagedUser(12, request)

    expect(result.success).toBe(true)
    expect(fetchAuthenticated).toHaveBeenCalledWith("/users/12", {
      method: "PATCH",
      body: JSON.stringify({ firstName: "  Linh  ", birthday: "1990-05-03" }),
    })
  })

  it("does not send an empty profile update", async () => {
    const result = await updateManagedUser(12, {})

    expect(result).toEqual({
      success: false,
      error: "Change a profile field before saving.",
    })
    expect(fetchAuthenticated).not.toHaveBeenCalled()
  })

  it("keeps role assignment on its separate endpoint", async () => {
    const savedUser = {
      role_name: "Administrator",
      permissions: [],
      active: false,
    }
    vi.mocked(fetchAuthenticated).mockResolvedValueOnce(savedUser as never)

    const result = await assignManagedUserRole(12, { roleId: 44 })

    expect(result).toEqual({ success: true, data: savedUser })
    expect(fetchAuthenticated).toHaveBeenCalledWith("/users/12/role", {
      method: "PATCH",
      body: JSON.stringify({ roleId: 44 }),
    })
  })

  it("does not report a role update when the response cannot confirm it", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValueOnce({
      id: 12,
      role_name: null,
      permissions: [],
      active: false,
    } as never)

    await expect(assignManagedUserRole(12, { roleId: 44 })).resolves.toEqual({
      success: false,
      error: "Could not update role.",
    })
  })

  it("returns API failures instead of reporting success", async () => {
    vi.mocked(fetchAuthenticated).mockRejectedValueOnce(
      Object.assign(new Error("Profile update forbidden"), { status: 403 })
    )

    await expect(updateManagedUser(12, { firstName: "Linh" })).resolves.toEqual(
      { success: false, error: "Profile update forbidden" }
    )
  })

  it("localizes a transport failure", async () => {
    vi.mocked(fetchAuthenticated).mockRejectedValueOnce(
      new TypeError("fetch failed")
    )

    await expect(updateManagedUser(12, { firstName: "Linh" })).resolves.toEqual(
      { success: false, error: "Could not update profile." }
    )
  })

  it.each([
    { active: true, endpoint: "/users/12/activate" },
    { active: false, endpoint: "/users/12/deactivate" },
  ])(
    "uses the status endpoint and reads back active=$active",
    async ({ active, endpoint }) => {
      vi.mocked(fetchAuthenticated).mockResolvedValueOnce({
        id: 12,
        active,
      } as never)

      await expect(updateManagedUserStatus(12, active)).resolves.toEqual({
        success: true,
        data: { id: 12, active },
      })
      expect(fetchAuthenticated).toHaveBeenCalledWith(endpoint, {
        method: "PATCH",
      })
    }
  )

  it("repeats a status request through the same idempotent endpoint", async () => {
    vi.mocked(fetchAuthenticated)
      .mockResolvedValueOnce({ id: 12, active: false } as never)
      .mockResolvedValueOnce({ id: 12, active: false } as never)

    await updateManagedUserStatus(12, false)
    await updateManagedUserStatus(12, false)

    expect(fetchAuthenticated).toHaveBeenCalledTimes(2)
    expect(fetchAuthenticated).toHaveBeenNthCalledWith(
      1,
      "/users/12/deactivate",
      { method: "PATCH" }
    )
    expect(fetchAuthenticated).toHaveBeenNthCalledWith(
      2,
      "/users/12/deactivate",
      { method: "PATCH" }
    )
  })

  it("does not accept a status response without a boolean readback", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValueOnce({
      id: 12,
      active: "false",
    } as never)

    await expect(updateManagedUserStatus(12, false)).resolves.toEqual({
      success: false,
      error: "Could not update account access.",
    })
  })

  it("does not accept a status readback for another user", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValueOnce({
      id: 13,
      active: false,
    } as never)

    await expect(updateManagedUserStatus(12, false)).resolves.toEqual({
      success: false,
      error: "Could not update account access.",
    })
  })

  it("localizes the final active admin conflict", async () => {
    vi.mocked(fetchAuthenticated).mockRejectedValueOnce(
      Object.assign(
        new Error("At least one active ADMIN account must remain."),
        {
          status: 409,
          code: "LAST_ACTIVE_ADMIN_REQUIRED",
        }
      )
    )

    await expect(updateManagedUserStatus(12, false)).resolves.toEqual({
      success: false,
      error: "At least one active administrator account must remain.",
    })
  })

  it("does not report success when permission is denied", async () => {
    vi.mocked(fetchAuthenticated).mockRejectedValueOnce(
      Object.assign(new Error("Forbidden"), { status: 403, code: "FORBIDDEN" })
    )

    await expect(updateManagedUserStatus(12, true)).resolves.toEqual({
      success: false,
      error: "Could not update account access.",
    })
  })
})
