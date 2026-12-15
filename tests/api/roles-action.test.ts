import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  fetchAuthenticated: vi.fn(),
  getDictionary: vi.fn(),
  getRequestLocale: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock("@/app/api/auth/action", () => ({
  fetchAuthenticated: mocks.fetchAuthenticated,
}))
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }))
vi.mock("@/app/lib/i18n/dictionaries", () => ({
  getDictionary: mocks.getDictionary,
}))
vi.mock("@/app/lib/i18n/server", () => ({
  getRequestLocale: mocks.getRequestLocale,
}))

import {
  createRole,
  getRoleByKey,
  getRoles,
  updateRoleInformation,
  updateRolePermissions,
} from "@/app/api/roles/action"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import type { RoleResponse } from "@/app/lib/roles/definitions"

beforeEach(() => {
  vi.clearAllMocks()
  mocks.getDictionary.mockResolvedValue(en)
  mocks.getRequestLocale.mockResolvedValue("en")
})

describe("role read actions", () => {
  it("requests the list through the authenticated role endpoint", async () => {
    const roles: RoleResponse[] = []
    mocks.fetchAuthenticated.mockResolvedValue(roles)

    await expect(getRoles()).resolves.toBe(roles)
    expect(mocks.fetchAuthenticated).toHaveBeenCalledWith("/roles")
  })

  it("encodes the selected key and requests role detail through the authenticated API", async () => {
    const role = {
      id: 901,
      key: "READER/LOCAL",
      name: "Local reader",
      description: null,
      permissions: [],
    }
    mocks.fetchAuthenticated.mockResolvedValue(role)

    await expect(getRoleByKey("READER/LOCAL")).resolves.toBe(role)
    expect(mocks.fetchAuthenticated).toHaveBeenCalledWith(
      "/roles/READER%2FLOCAL"
    )
  })

  it("sends an empty permission set as a complete replacement", async () => {
    const role = {
      id: 901,
      key: "EMPTY_ROLE",
      name: "Empty role",
      description: null,
      permissions: [],
    }
    mocks.fetchAuthenticated.mockResolvedValue(role)

    await expect(
      updateRolePermissions("EMPTY_ROLE", { permissionKeys: [] })
    ).resolves.toEqual({ success: true, data: role })

    expect(mocks.fetchAuthenticated).toHaveBeenCalledWith(
      "/roles/EMPTY_ROLE/permissions",
      { method: "PUT", body: '{"permissionKeys":[]}' }
    )
  })

  it("rejects duplicate permission keys at the action boundary", async () => {
    await expect(
      updateRolePermissions("ROLE", {
        permissionKeys: ["asset:read", "asset:read"],
      })
    ).resolves.toEqual({
      success: false,
      error: "Could not update role permissions.",
    })
    expect(mocks.fetchAuthenticated).not.toHaveBeenCalled()
  })

  it("uses the localized fallback for transport errors", async () => {
    mocks.fetchAuthenticated.mockRejectedValue(new TypeError("fetch failed"))

    await expect(
      updateRolePermissions("ROLE", { permissionKeys: ["asset:read"] })
    ).resolves.toEqual({
      success: false,
      error: "Could not update role permissions.",
    })
  })

  it("preserves localized producer errors", async () => {
    mocks.fetchAuthenticated.mockRejectedValue(
      Object.assign(new Error("Role update is not allowed."), { status: 403 })
    )

    await expect(
      updateRolePermissions("ROLE", { permissionKeys: ["asset:read"] })
    ).resolves.toEqual({
      success: false,
      error: "Role update is not allowed.",
    })
  })
})

describe("createRole action", () => {
  const role: RoleResponse = {
    id: 903,
    key: "ROLE_RESEARCH_ANALYST",
    roleType: "CUSTOM",
    name: "Research Analyst",
    description: null,
    permissions: [],
  }

  it("sends the normalized creation data and revalidates Roles after success", async () => {
    mocks.fetchAuthenticated.mockResolvedValue(role)

    await expect(
      createRole({
        name: "  Research Analyst  ",
        description: "Research team",
      })
    ).resolves.toEqual({ success: true, data: role })

    expect(mocks.fetchAuthenticated).toHaveBeenCalledWith("/roles", {
      method: "POST",
      body: JSON.stringify({
        name: "Research Analyst",
        description: "Research team",
      }),
    })
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/roles")
  })

  it("rejects blank and overlong names before making a request", async () => {
    await expect(createRole({ name: "  " })).resolves.toEqual({
      success: false,
      error: en.roles.displayNameRequired,
    })
    await expect(createRole({ name: ` ${"R".repeat(255)}` })).resolves.toEqual({
      success: false,
      error: en.roles.displayNameTooLong,
    })

    expect(mocks.fetchAuthenticated).not.toHaveBeenCalled()
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })

  it("uses the active locale for client-side validation errors", async () => {
    mocks.getRequestLocale.mockResolvedValue("vi")
    mocks.getDictionary.mockResolvedValue(viDictionary)

    await expect(createRole({ name: "  " })).resolves.toEqual({
      success: false,
      error: viDictionary.roles.displayNameRequired,
    })
    expect(mocks.fetchAuthenticated).not.toHaveBeenCalled()
  })

  it.each([
    { status: 400, message: "Invalid role name", field: "name" },
    { status: 401, message: "Authentication required" },
    { status: 403, message: "Role create permission denied" },
    {
      status: 409,
      message: "A role with this display name already exists.",
      code: "ROLE_NAME_ALREADY_EXISTS",
      field: "name",
    },
    { status: 503, message: "Roles are temporarily unavailable" },
    { status: 500, message: "Could not create role" },
  ])(
    "returns the API error for HTTP $status without revalidating",
    async ({ status, message, code, field }) => {
      mocks.fetchAuthenticated.mockRejectedValue(
        Object.assign(new Error(message), { status, code })
      )

      await expect(createRole({ name: "Research Analyst" })).resolves.toEqual({
        success: false,
        error: message,
        ...(field ? { field } : {}),
      })

      expect(mocks.revalidatePath).not.toHaveBeenCalled()
    }
  )

  it("uses the localized fallback for transport errors", async () => {
    mocks.fetchAuthenticated.mockRejectedValue(new TypeError("fetch failed"))

    await expect(createRole({ name: "Research Analyst" })).resolves.toEqual({
      success: false,
      error: en.roles.createError,
    })
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })
})

describe("updateRoleInformation action", () => {
  const role: RoleResponse = {
    id: 904,
    key: "RESEARCH_ANALYST",
    roleType: "CUSTOM",
    name: "Research Analyst",
    description: null,
    permissions: [],
  }

  it("sends only normalized role information and revalidates detail and list", async () => {
    mocks.fetchAuthenticated.mockResolvedValue(role)

    await expect(
      updateRoleInformation("RESEARCH/ANALYST", {
        name: "  Research Analyst  ",
        description: null,
      })
    ).resolves.toEqual({ success: true, data: role })

    expect(mocks.fetchAuthenticated).toHaveBeenCalledWith(
      "/roles/RESEARCH%2FANALYST",
      {
        method: "PUT",
        body: JSON.stringify({
          name: "Research Analyst",
          description: null,
        }),
      }
    )
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(1, "/roles")
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(
      2,
      "/roles/RESEARCH%2FANALYST"
    )
  })

  it("accepts the unchanged name", async () => {
    mocks.fetchAuthenticated.mockResolvedValue(role)

    await expect(
      updateRoleInformation("RESEARCH_ANALYST", {
        name: "Research Analyst",
        description: "Can review research.",
      })
    ).resolves.toEqual({ success: true, data: role })
  })

  it("rejects blank and overlong names before making a request", async () => {
    await expect(
      updateRoleInformation("RESEARCH_ANALYST", {
        name: "  ",
        description: null,
      })
    ).resolves.toEqual({
      success: false,
      error: en.roles.displayNameRequired,
      field: "name",
    })
    await expect(
      updateRoleInformation("RESEARCH_ANALYST", {
        name: "R".repeat(256),
        description: null,
      })
    ).resolves.toEqual({
      success: false,
      error: en.roles.displayNameTooLong,
      field: "name",
    })

    expect(mocks.fetchAuthenticated).not.toHaveBeenCalled()
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })

  it("uses the active locale for validation errors", async () => {
    mocks.getRequestLocale.mockResolvedValue("vi")
    mocks.getDictionary.mockResolvedValue(viDictionary)

    await expect(
      updateRoleInformation("RESEARCH_ANALYST", {
        name: " ",
        description: null,
      })
    ).resolves.toEqual({
      success: false,
      error: viDictionary.roles.displayNameRequired,
      field: "name",
    })
  })

  it.each([
    {
      status: 409,
      code: "ROLE_NAME_ALREADY_EXISTS",
      message: "A role with this display name already exists.",
      field: "name",
    },
    {
      status: 409,
      code: "ROLE_INFORMATION_IMMUTABLE",
      message: "System role information cannot be changed.",
    },
    { status: 400, message: "Role display name is required.", field: "name" },
    { status: 403, message: "Role update permission denied" },
    { status: 503, message: "Roles are temporarily unavailable" },
  ])(
    "returns the producer error for HTTP $status without claiming success",
    async ({ status, code, message, field }) => {
      mocks.fetchAuthenticated.mockRejectedValue(
        Object.assign(new Error(message), { status, code })
      )

      await expect(
        updateRoleInformation("RESEARCH_ANALYST", {
          name: "Research Analyst",
          description: null,
        })
      ).resolves.toEqual({
        success: false,
        error: message,
        ...(field ? { field } : {}),
      })
      expect(mocks.revalidatePath).not.toHaveBeenCalled()
    }
  )

  it("uses the localized fallback for transport errors", async () => {
    mocks.fetchAuthenticated.mockRejectedValue(new TypeError("fetch failed"))

    await expect(
      updateRoleInformation("RESEARCH_ANALYST", {
        name: "Research Analyst",
        description: null,
      })
    ).resolves.toEqual({
      success: false,
      error: en.roles.updateInformationError,
    })
  })
})
