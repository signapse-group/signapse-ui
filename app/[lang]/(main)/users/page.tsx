import { Suspense } from "react"
import { ListSkeleton } from "./page-skeleton"

import { getRoles } from "@/app/api/roles/action"
import { getUsers } from "@/app/api/user/action"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { parsePaginationQuery } from "@/app/lib/pagination/query"
import { hasPermission } from "@/app/lib/permissions"
import { getCurrentPermissions } from "@/app/lib/permissions-server"
import type { RoleResponse } from "@/app/lib/roles/definitions"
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
  if (!hasPermission(permissions, "role:update")) {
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

  if (!hasPermission(permissions, "user:search")) {
    return (
      <AccessDenied
        description={dictionary.users.accessDeniedDescription}
        permission="user:search"
      />
    )
  }

  return (
    <Suspense fallback={<ListSkeleton dictionary={dictionary} />}>
      <UserListContent searchParamsPromise={searchParams} />
    </Suspense>
  )
}

async function UserListContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const resolvedParams = await searchParamsPromise
  const { page, size } = parsePaginationQuery(resolvedParams)
  const permissions = await getCurrentPermissions()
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
    />
  )
}
