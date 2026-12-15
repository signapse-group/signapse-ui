import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getRoleByKey: vi.fn(),
  getPermissions: vi.fn(),
  getCurrentPermissions: vi.fn(),
  getRoles: vi.fn(),
  getServerDictionary: vi.fn(),
}))

vi.mock("@/app/api/roles/action", () => ({
  getRoleByKey: mocks.getRoleByKey,
  getPermissions: mocks.getPermissions,
  getRoles: mocks.getRoles,
}))
vi.mock("@/app/lib/permissions-server", () => ({
  getCurrentPermissions: mocks.getCurrentPermissions,
}))
vi.mock("@/app/lib/i18n/server", () => ({
  getServerDictionary: mocks.getServerDictionary,
}))

import RoleDetailRoute from "@/app/[lang]/(main)/roles/[roleKey]/page"
import CreateRolePage from "@/app/[lang]/(main)/roles/create/page"
import RolesPage from "@/app/[lang]/(main)/roles/page"
import { en } from "@/app/lib/i18n/dictionaries/en"
import type { RoleResponse } from "@/app/lib/roles/definitions"
import { ROLE_CREATE_PERMISSION } from "@/app/lib/roles/permissions"
import { RoleCreateForm } from "@/app/[lang]/(main)/roles/role-create-form"
import { RoleDetailPage } from "@/app/[lang]/(main)/roles/role-detail"
import { RoleListPage } from "@/app/[lang]/(main)/roles/role-list"
import { AccessDenied } from "@/components/access-denied"

const role: RoleResponse = {
  id: 901,
  key: "CONTENT_REVIEWER",
  roleType: "CUSTOM",
  name: "Content Reviewer",
  description: "Can review content.",
  permissions: [],
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.getServerDictionary.mockResolvedValue(en)
})

describe("role page permission gates", () => {
  it.each([{ permissions: ["role:update"] }, { permissions: [] }])(
    "does not request role data without role:read when permissions are %j",
    async ({ permissions }) => {
      mocks.getCurrentPermissions.mockResolvedValue(permissions)

      const rolesPage = await RolesPage()
      const detailPage = await RoleDetailRoute({
        params: Promise.resolve({ roleKey: role.key }),
      })

      expect(mocks.getRoles).not.toHaveBeenCalled()
      expect(mocks.getRoleByKey).not.toHaveBeenCalled()
      expect(mocks.getPermissions).not.toHaveBeenCalled()
      expect(rolesPage.type).toBe(AccessDenied)
      expect(rolesPage.props.action).toBeUndefined()
      expect(detailPage.type).toBe("div")
      expect(detailPage.props.className).toContain("max-w-2xl")
      expect(detailPage.props.children.type).toBe(AccessDenied)
    }
  )

  it("loads list and direct detail data for a role:read caller", async () => {
    mocks.getCurrentPermissions.mockResolvedValue(["role:read"])
    mocks.getRoles.mockResolvedValue([role])
    mocks.getRoleByKey.mockResolvedValue(role)

    const rolesPage = await RolesPage()
    const detailPage = await RoleDetailRoute({
      params: Promise.resolve({ roleKey: role.key }),
    })

    expect(mocks.getRoles).toHaveBeenCalledOnce()
    expect(mocks.getRoleByKey).toHaveBeenCalledWith(role.key)
    expect(mocks.getPermissions).not.toHaveBeenCalled()
    expect(rolesPage.type).toBe(RoleListPage)
    expect(rolesPage.props.canCreate).toBe(false)
    expect(detailPage.type).toBe(RoleDetailPage)
    expect(detailPage.props.canEditRoleInformation).toBe(false)
  })

  it("shows the list and create entry to a role:read and role:create caller", async () => {
    mocks.getCurrentPermissions.mockResolvedValue(["role:read", "role:create"])
    mocks.getRoles.mockResolvedValue([role])

    const rolesPage = await RolesPage()

    expect(mocks.getRoles).toHaveBeenCalledOnce()
    expect(rolesPage.type).toBe(RoleListPage)
    expect(rolesPage.props).toMatchObject({ roles: [role], canCreate: true })
  })

  it("loads the catalog only for a role:read and role:update caller", async () => {
    const catalog = [
      {
        id: 1,
        key: "asset:read",
        name: "Read assets",
        description: null,
      },
    ]
    mocks.getCurrentPermissions.mockResolvedValue(["role:read", "role:update"])
    mocks.getRoleByKey.mockResolvedValue(role)
    mocks.getPermissions.mockResolvedValue(catalog)

    const detailPage = await RoleDetailRoute({
      params: Promise.resolve({ roleKey: role.key }),
    })

    expect(mocks.getRoleByKey).toHaveBeenCalledWith(role.key)
    expect(mocks.getPermissions).toHaveBeenCalledOnce()
    expect(detailPage.type).toBe(RoleDetailPage)
    expect(detailPage.props).toMatchObject({
      role,
      permissionCatalog: catalog,
      canEditPermissions: true,
      canEditRoleInformation: true,
    })
  })

  it.each([
    { label: "SYSTEM", candidate: { ...role, roleType: "SYSTEM" } },
    {
      label: "missing roleType",
      candidate: { ...role, roleType: undefined } as unknown as RoleResponse,
    },
    {
      label: "an unknown roleType",
      candidate: { ...role, roleType: "UNKNOWN" } as unknown as RoleResponse,
    },
  ])("keeps role information read-only for $label", async ({ candidate }) => {
    mocks.getCurrentPermissions.mockResolvedValue(["role:read", "role:update"])
    mocks.getRoleByKey.mockResolvedValue(candidate)
    mocks.getPermissions.mockResolvedValue([])

    const detailPage = await RoleDetailRoute({
      params: Promise.resolve({ roleKey: candidate.key }),
    })

    expect(detailPage.type).toBe(RoleDetailPage)
    expect(detailPage.props.canEditRoleInformation).toBe(false)
  })

  it("keeps ADMIN read-only and does not request the permission catalog", async () => {
    const adminRole = { ...role, key: "ADMIN", name: "Admin" }
    mocks.getCurrentPermissions.mockResolvedValue(["role:read", "role:update"])
    mocks.getRoleByKey.mockResolvedValue(adminRole)

    const detailPage = await RoleDetailRoute({
      params: Promise.resolve({ roleKey: adminRole.key }),
    })

    expect(mocks.getPermissions).not.toHaveBeenCalled()
    expect(detailPage.type).toBe(RoleDetailPage)
    expect(detailPage.props.canEditPermissions).toBe(false)
  })

  it("does not request the catalog when an inactive user's role read is rejected", async () => {
    const forbidden = Object.assign(new Error("inactive"), { status: 403 })
    mocks.getCurrentPermissions.mockResolvedValue(["role:read", "role:update"])
    mocks.getRoleByKey.mockRejectedValue(forbidden)

    const detailPage = await RoleDetailRoute({
      params: Promise.resolve({ roleKey: role.key }),
    })

    expect(mocks.getPermissions).not.toHaveBeenCalled()
    expect(detailPage.type).toBe("div")
    expect(detailPage.props.children.type).toBe(AccessDenied)
  })

  it("shows the create entry without requesting roles for a role:create-only caller", async () => {
    mocks.getCurrentPermissions.mockResolvedValue(["role:create"])

    const rolesPage = await RolesPage()
    const createPage = await CreateRolePage()

    expect(mocks.getRoles).not.toHaveBeenCalled()
    expect(rolesPage.type).toBe(RoleListPage)
    expect(rolesPage.props).toMatchObject({
      roles: undefined,
      canCreate: true,
    })
    expect(createPage.type).toBe("div")
    expect(createPage.props.children[1].type).toBe(RoleCreateForm)
  })

  it.each([
    { permissions: ["role:read"] },
    { permissions: ["role:update"] },
    { permissions: [] },
  ])(
    "denies direct create access without role:create when permissions are %j",
    async ({ permissions }) => {
      mocks.getCurrentPermissions.mockResolvedValue(permissions)

      const createPage = await CreateRolePage()

      expect(createPage.type).toBe(AccessDenied)
      expect(createPage.props.permission).toBe(ROLE_CREATE_PERMISSION)
    }
  )
})
