import { Suspense } from "react"
import { ListSkeleton } from "./page-skeleton"

import {
  getAssignableUserRoles,
  getUsers,
  getUserRoleOptions,
} from "@/app/api/user/action"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { parsePaginationQuery } from "@/app/lib/pagination/query"
import { hasPermission } from "@/app/lib/permissions"
import { getCurrentPermissions } from "@/app/lib/permissions-server"
import type { UserRoleOption } from "@/app/lib/users/definitions"
import {
  USER_ROLE_ASSIGN_PERMISSION,
  USER_STATUS_UPDATE_PERMISSION,
  USER_UPDATE_PERMISSION,
  USER_VIEW_PERMISSION,
} from "@/app/lib/users/permissions"
import { firstQueryValue } from "@/app/lib/utils"
import { AccessDenied } from "@/components/access-denied"

import { UserListPage } from "./user-list"

interface PageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

async function getRoleOptions(): Promise<{
  roles: UserRoleOption[]
  rolesAvailable: boolean
}> {
  try {
    return { roles: await getUserRoleOptions(), rolesAvailable: true }
  } catch (error) {
    console.error("Failed to load user management roles:", error)
    return { roles: [], rolesAvailable: false }
  }
}

async function getAssignableRoleOptions(): Promise<{
  assignableRoles: UserRoleOption[]
  assignableRolesAvailable: boolean
}> {
  try {
    return {
      assignableRoles: await getAssignableUserRoles(),
      assignableRolesAvailable: true,
    }
  } catch (error) {
    console.error("Failed to load assignable user roles:", error)
    return { assignableRoles: [], assignableRolesAvailable: false }
  }
}

export default async function UsersPage({ searchParams }: PageProps) {
  const [permissions, dictionary] = await Promise.all([
    getCurrentPermissions(),
    getServerDictionary(),
  ])

  if (!hasPermission(permissions, USER_VIEW_PERMISSION)) {
    return (
      <AccessDenied
        description={dictionary.users.accessDeniedDescription}
        permission={USER_VIEW_PERMISSION}
      />
    )
  }

  return (
    <Suspense fallback={<ListSkeleton dictionary={dictionary} />}>
      <UserListContent
        searchParamsPromise={searchParams}
        permissions={permissions}
      />
    </Suspense>
  )
}

async function UserListContent({
  searchParamsPromise,
  permissions,
}: {
  searchParamsPromise: Promise<{ [key: string]: string | string[] | undefined }>
  permissions: string[]
}) {
  const resolvedParams = await searchParamsPromise
  const { page, size } = parsePaginationQuery(resolvedParams)
  const role = firstQueryValue(resolvedParams.roleId)
  const status = firstQueryValue(resolvedParams.active)
  const roleId = role ? Number(role) : undefined
  const canAssignRole = hasPermission(permissions, USER_ROLE_ASSIGN_PERMISSION)
  if (
    (role && (!/^[1-9]\d*$/.test(role) || !Number.isSafeInteger(roleId))) ||
    (status && status !== "true" && status !== "false")
  ) {
    throw new Error("Invalid user filters")
  }
  const [
    userPage,
    { roles, rolesAvailable },
    { assignableRoles, assignableRolesAvailable },
  ] = await Promise.all([
    getUsers({
      roleId,
      active: status ? status === "true" : undefined,
      q: firstQueryValue(resolvedParams.q),
      email: firstQueryValue(resolvedParams.email),
      page: page - 1,
      size,
      sort: [],
    }),
    getRoleOptions(),
    canAssignRole
      ? getAssignableRoleOptions()
      : Promise.resolve({
          assignableRoles: [] as UserRoleOption[],
          assignableRolesAvailable: false,
        }),
  ])

  return (
    <UserListPage
      userPage={userPage}
      roles={roles}
      rolesAvailable={rolesAvailable}
      assignableRoles={assignableRoles}
      assignableRolesAvailable={assignableRolesAvailable}
      canUpdateProfile={hasPermission(permissions, USER_UPDATE_PERMISSION)}
      canUpdateStatus={hasPermission(
        permissions,
        USER_STATUS_UPDATE_PERMISSION
      )}
      canAssignRole={canAssignRole}
    />
  )
}
