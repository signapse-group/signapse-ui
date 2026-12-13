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
    },
  }),
}))

import { fetchAuthenticated } from "@/app/api/auth/action"
import { assignManagedUserRole, updateManagedUser } from "@/app/api/user/action"
import type { UpdateManagedUserRequest } from "@/app/lib/users/definitions"

beforeEach(() => vi.clearAllMocks())

describe("managed user actions", () => {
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
    vi.mocked(fetchAuthenticated).mockResolvedValueOnce({ id: 12 } as never)

    const result = await assignManagedUserRole(12, { roleId: 44 })

    expect(result.success).toBe(true)
    expect(fetchAuthenticated).toHaveBeenCalledWith("/users/12/role", {
      method: "PATCH",
      body: JSON.stringify({ roleId: 44 }),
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
})
