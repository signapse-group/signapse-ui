import { Suspense } from "react"
import { ListSkeleton } from "./page-skeleton"

import { getRoles } from "@/app/api/roles/action"
import { getUsers } from "@/app/api/user/action"
import type { Page } from "@/app/lib/definitions"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { parsePaginationQuery } from "@/app/lib/pagination/query"
import { hasPermission } from "@/app/lib/permissions"
import { getCurrentPermissions } from "@/app/lib/permissions-server"
import type { RoleResponse } from "@/app/lib/roles/definitions"
import type {
  UserResponse,
  UserSearchResponse,
} from "@/app/lib/users/definitions"
import { buildFilterQuery } from "@/app/lib/utils"
import { AccessDenied } from "@/components/access-denied"

import { UserListPage } from "./user-list"

interface PageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

function buildClientPage(
  users: UserResponse[],
  page: number,
  size: number
): Page<UserResponse> {
  const totalElements = users.length
  const totalPages = totalElements > 0 ? Math.ceil(totalElements / size) : 0
  const pageIndex = Math.max(0, page - 1)
  const start = pageIndex * size
  const content = users.slice(start, start + size)

  return {
    content,
    empty: content.length === 0,
    first: pageIndex <= 0,
    last: totalPages === 0 || pageIndex >= totalPages - 1,
    number: pageIndex,
    numberOfElements: content.length,
    pageable: {
      offset: start,
      pageNumber: pageIndex,
      pageSize: size,
      paged: true,
      unpaged: false,
    },
    size,
    totalElements,
    totalPages,
  }
}

function isUserPageResponse(
  response: UserSearchResponse
): response is Page<UserResponse> {
  return !Array.isArray(response) && Array.isArray(response.content)
}

function normalizeUserPage(
  response: UserSearchResponse,
  page: number,
  size: number
) {
  return isUserPageResponse(response)
    ? response
    : buildClientPage(response, page, size)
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
  const { page: pageParam, size: sizeParam, ...filterParams } = resolvedParams
  const { page, size } = parsePaginationQuery({
    page: pageParam,
    size: sizeParam,
  })
  const filter = buildFilterQuery(filterParams)
  const permissions = await getCurrentPermissions()
  const userResponse = await getUsers({
    filter,
    page: page - 1,
    size,
    sort: [],
  })
  const { roles, rolesAvailable } = await getRoleOptions(permissions)
  const userPage = normalizeUserPage(userResponse, page, size)

  return (
    <UserListPage
      userPage={userPage}
      roles={roles}
      rolesAvailable={rolesAvailable}
    />
  )
}
