import { getRoles } from "@/app/api/roles/action"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { hasPermission } from "@/app/lib/permissions"
import { getCurrentPermissions } from "@/app/lib/permissions-server"
import {
  ROLE_CREATE_PERMISSION,
  ROLE_READ_PERMISSION,
} from "@/app/lib/roles/permissions"
import type { RoleResponse } from "@/app/lib/roles/definitions"
import { AccessDenied } from "@/components/access-denied"

import { RoleListPage } from "./role-list"

export default async function RolesPage() {
  const [currentPermissions, dictionary] = await Promise.all([
    getCurrentPermissions(),
    getServerDictionary(),
  ])

  const canReadRoles = hasPermission(currentPermissions, ROLE_READ_PERMISSION)
  const canCreateRoles = hasPermission(
    currentPermissions,
    ROLE_CREATE_PERMISSION
  )

  if (!canReadRoles && !canCreateRoles) {
    return (
      <AccessDenied
        heading={dictionary.roles.pageTitle}
        title={dictionary.errors.accessDeniedTitle}
        description={dictionary.roles.accessDeniedDescription}
        permission={ROLE_READ_PERMISSION}
      />
    )
  }

  let roles: RoleResponse[] | undefined
  if (canReadRoles) {
    try {
      roles = await getRoles()
    } catch (error) {
      const status =
        error instanceof Error &&
        "status" in error &&
        typeof error.status === "number"
          ? error.status
          : undefined

      if (status === 403) {
        return (
          <AccessDenied
            heading={dictionary.roles.pageTitle}
            title={dictionary.errors.accessDeniedTitle}
            description={dictionary.roles.accessDeniedDescription}
            permission={ROLE_READ_PERMISSION}
          />
        )
      }

      throw error
    }
  }

  return <RoleListPage roles={roles} canCreate={canCreateRoles} />
}
