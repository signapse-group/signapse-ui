import { Suspense } from "react"
import { ListSkeleton } from "./page-skeleton"

import { getRoles } from "@/app/api/roles/action"
import { getUsers } from "@/app/api/user/action"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { parsePaginationQuery } from "@/app/lib/pagination/query"
import { hasPermission } from "@/app/lib/permissions"
import { getCurrentPermissions } from "@/app/lib/permissions-server"
import { ROLE_READ_PERMISSION } from "@/app/lib/roles/permissions"
import type { RoleResponse } from "@/app/lib/roles/definitions"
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

async function getRoleOptions(permissions: string[]): Promise<{
  roles: RoleResponse[]
  rolesAvailable: boolean
}> {
  if (
    !hasPermission(permissions, USER_ROLE_ASSIGN_PERMISSION) ||
    !hasPermission(permissions, ROLE_READ_PERMISSION)
  ) {
    return { roles: [], rolesAvailable: false }
  }

  try {
    return { roles: await getRoles(), rolesAvailable: true }
  } catch (error) {
    console.error("Failed to load user management roles:", error)
    return { roles: [], rolesAvailable: false }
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
  const userPage = await getUsers({
    q: firstQueryValue(resolvedParams.q),
    email: firstQueryValue(resolvedParams.email),
    page: page - 1,
    size,
    sort: [],
  })
  const { roles, rolesAvailable } = await getRoleOptions(permissions)

  return (
    <UserListPage
      userPage={userPage}
      roles={roles}
      rolesAvailable={rolesAvailable}
      canUpdateProfile={hasPermission(permissions, USER_UPDATE_PERMISSION)}
      canUpdateStatus={hasPermission(
        permissions,
        USER_STATUS_UPDATE_PERMISSION
      )}
      canAssignRole={hasPermission(permissions, USER_ROLE_ASSIGN_PERMISSION)}
    />
  )
}
