"use client"

import { useRouter } from "next/navigation"
import {
  Ellipsis,
  LoaderCircle,
  SquarePen,
  UserRoundCheck,
  UserRoundX,
  Users,
} from "lucide-react"
import { useState } from "react"

import { updateManagedUserStatus } from "@/app/api/user/action"
import type { Page } from "@/app/lib/definitions"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { RoleResponse } from "@/app/lib/roles/definitions"
import type { UserResponse } from "@/app/lib/users/definitions"
import {
  AppListToolbar,
  AppListToolbarLeading,
} from "@/components/app-list-toolbar"
import {
  AppListTable,
  AppListTableHead,
  AppListTableHeaderRow,
} from "@/components/app-list-table"
import { AppPaginationControls } from "@/components/app-pagination-controls"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DropdownMenuContentInOverlay } from "@/components/ui/dropdown-menu-content-in-overlay"
import {
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

import { UserFormDialog } from "./user-form-dialog"
import { UserSearch } from "./user-search"

interface UserListPageProps {
  roles: RoleResponse[]
  rolesAvailable: boolean
  canUpdateProfile: boolean
  canUpdateStatus: boolean
  canAssignRole: boolean
  userPage: Page<UserResponse>
}

function getDisplayName(user: UserResponse, fallback: string) {
  const displayName = [user.lastName, user.firstName]
    .filter(Boolean)
    .join(" ")
    .trim()
  return displayName || fallback
}

function getAvatarFallback(name: string, email: string) {
  const source = name || email
  const initials = source
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("")

  return initials || "U"
}

function getAvatarUrl(user: UserResponse) {
  return (
    user.mainImage?.urlThumbnail ??
    user.mainImage?.urlMedium ??
    user.mainImage?.urlOriginal ??
    ""
  )
}

export function UserListPage({
  roles,
  rolesAvailable,
  canUpdateProfile,
  canUpdateStatus,
  canAssignRole,
  userPage,
}: UserListPageProps) {
  const { dictionary } = useLocalization()
  const router = useRouter()
  const [selectedUser, setSelectedUser] = useState<UserResponse | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [statusReadback, setStatusReadback] = useState<{
    source: Page<UserResponse>
    users: UserResponse[]
  } | null>(null)
  const [pendingUserId, setPendingUserId] = useState<number | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [statusAnnouncement, setStatusAnnouncement] = useState("")
  const users =
    statusReadback?.source === userPage
      ? statusReadback.users
      : (userPage.content ?? [])

  function openUpdateDialog(user: UserResponse) {
    setSelectedUser(user)
    setDialogOpen(true)
  }

  async function updateStatus(user: UserResponse) {
    if (!canUpdateStatus || pendingUserId !== null) return

    setPendingUserId(user.id)
    setStatusError(null)
    setStatusAnnouncement(dictionary.users.statusUpdatePending)

    try {
      const result = await updateManagedUserStatus(user.id, !user.active)

      if (!result.success) {
        setStatusError(result.error)
        setStatusAnnouncement("")
        return
      }

      setStatusReadback((current) => {
        const currentUsers =
          current?.source === userPage
            ? current.users
            : (userPage.content ?? [])

        return {
          source: userPage,
          users: currentUsers.map((currentUser) =>
            currentUser.id === user.id
              ? { ...currentUser, active: result.data.active }
              : currentUser
          ),
        }
      })
      setStatusAnnouncement(
        result.data.active
          ? dictionary.users.statusUpdateActive
          : dictionary.users.statusUpdateInactive
      )
      router.refresh()
    } catch {
      setStatusError(dictionary.users.statusUpdateError)
      setStatusAnnouncement("")
    } finally {
      setPendingUserId(null)
    }
  }

  function renderAccessStatus(user: UserResponse) {
    const isPending = pendingUserId === user.id

    return (
      <div className="flex items-center gap-2" aria-busy={isPending}>
        <Badge
          variant="outline"
          className={
            user.active
              ? "bg-muted/50 font-normal"
              : "font-normal text-muted-foreground"
          }
        >
          <span className="sr-only">{dictionary.users.statusColumn}: </span>
          {user.active ? dictionary.users.active : dictionary.users.inactive}
        </Badge>
        {isPending ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <LoaderCircle
              aria-hidden="true"
              className="size-3.5 animate-spin"
            />
            {dictionary.users.statusUpdating}
          </span>
        ) : null}
      </div>
    )
  }

  function renderUserActions(user: UserResponse, displayName: string) {
    const canEdit = canUpdateProfile || canAssignRole

    if (!canEdit && !canUpdateStatus) return null

    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-11 md:size-7"
              disabled={pendingUserId !== null}
              aria-label={`${dictionary.users.actionsColumn}: ${displayName}`}
            />
          }
        >
          <Ellipsis aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContentInOverlay align="end" className="min-w-40">
          <DropdownMenuGroup>
            {canEdit ? (
              <DropdownMenuItem
                className="min-h-11 md:min-h-0"
                onClick={() => openUpdateDialog(user)}
              >
                <SquarePen data-icon="inline-start" aria-hidden="true" />
                {dictionary.users.edit}
              </DropdownMenuItem>
            ) : null}
            {canUpdateStatus ? (
              <DropdownMenuItem
                disabled={pendingUserId !== null}
                variant={user.active ? "destructive" : "default"}
                className="min-h-11 md:min-h-0"
                onClick={() => void updateStatus(user)}
              >
                {user.active ? (
                  <UserRoundX data-icon="inline-start" aria-hidden="true" />
                ) : (
                  <UserRoundCheck data-icon="inline-start" aria-hidden="true" />
                )}
                {user.active
                  ? dictionary.users.deactivateUser
                  : dictionary.users.activateUser}
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuGroup>
        </DropdownMenuContentInOverlay>
      </DropdownMenu>
    )
  }

  return (
    <div className="w-full">
      <AppListToolbar>
        <AppListToolbarLeading className="lg:items-start">
          <UserSearch />
        </AppListToolbarLeading>
      </AppListToolbar>

      {users.length > 0 ? (
        <>
          <div className="hidden md:block">
            <AppListTable>
              <Table>
                <TableHeader>
                  <AppListTableHeaderRow>
                    <AppListTableHead className="w-[34%]">
                      {dictionary.users.userColumn}
                    </AppListTableHead>
                    <AppListTableHead className="w-40">
                      {dictionary.users.phoneColumn}
                    </AppListTableHead>
                    <AppListTableHead className="w-40">
                      {dictionary.users.roleColumn}
                    </AppListTableHead>
                    <AppListTableHead className="w-36">
                      {dictionary.users.statusColumn}
                    </AppListTableHead>
                    <AppListTableHead className="w-48">
                      {dictionary.users.workspaceColumn}
                    </AppListTableHead>
                    <AppListTableHead className="w-28 text-center">
                      {dictionary.users.actionsColumn}
                    </AppListTableHead>
                  </AppListTableHeaderRow>
                </TableHeader>
                <TableBody>
                  {users.map((user) => {
                    const displayName = getDisplayName(
                      user,
                      dictionary.users.noName
                    )
                    const email = user.email || dictionary.users.noEmail

                    return (
                      <TableRow
                        key={user.id}
                        className="border-border transition-colors hover:bg-muted/50"
                      >
                        <TableCell className="align-top whitespace-normal">
                          <div className="flex min-w-0 items-center gap-3">
                            <Avatar className="size-9 rounded-lg">
                              <AvatarImage
                                src={getAvatarUrl(user)}
                                alt={displayName}
                              />
                              <AvatarFallback className="rounded-lg">
                                {getAvatarFallback(displayName, email)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex min-w-0 flex-col gap-1">
                              <span className="line-clamp-1 font-medium break-words text-foreground">
                                {displayName}
                              </span>
                              <span className="truncate text-xs text-muted-foreground">
                                {email}
                              </span>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="w-40 max-w-[10rem]">
                          <span className="block truncate text-sm">
                            {user.phone === null || user.phone === undefined
                              ? dictionary.users.noPhone
                              : String(user.phone)}
                          </span>
                        </TableCell>
                        <TableCell className="w-40 max-w-[10rem]">
                          {user.role_name ? (
                            <Badge variant="secondary" className="max-w-full">
                              <span className="truncate">{user.role_name}</span>
                            </Badge>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              {dictionary.users.noRole}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="w-36">
                          {renderAccessStatus(user)}
                        </TableCell>
                        <TableCell className="w-48 max-w-[12rem]">
                          <span className="block truncate text-sm text-muted-foreground">
                            {user.currentWorkspace?.name ||
                              dictionary.users.noWorkspace}
                          </span>
                        </TableCell>
                        <TableCell className="w-28 text-center">
                          <div className="flex justify-center">
                            {renderUserActions(user, displayName)}
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </AppListTable>
          </div>

          <ul
            className="mt-4 flex flex-col gap-3 md:hidden"
            aria-label={dictionary.users.userColumn}
          >
            {users.map((user) => {
              const displayName = getDisplayName(user, dictionary.users.noName)
              const email = user.email || dictionary.users.noEmail

              return (
                <li
                  key={user.id}
                  className="rounded-xl border border-border bg-card p-4"
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar className="size-9 shrink-0 rounded-lg">
                        <AvatarImage
                          src={getAvatarUrl(user)}
                          alt={displayName}
                        />
                        <AvatarFallback className="rounded-lg">
                          {getAvatarFallback(displayName, email)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex min-w-0 flex-col gap-1">
                        <span className="line-clamp-1 font-medium break-words text-foreground">
                          {displayName}
                        </span>
                        <span className="text-xs break-all text-muted-foreground">
                          {email}
                        </span>
                      </div>
                    </div>
                    {renderUserActions(user, displayName)}
                  </div>

                  <dl className="mt-4">
                    <div className="min-w-0">
                      <dt className="text-xs font-medium text-muted-foreground">
                        {dictionary.users.roleColumn}
                      </dt>
                      <dd className="mt-1 flex flex-wrap items-center gap-2">
                        {user.role_name ? (
                          <Badge variant="secondary">{user.role_name}</Badge>
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            {dictionary.users.noRole}
                          </span>
                        )}
                        {renderAccessStatus(user)}
                      </dd>
                    </div>
                    <div className="mt-4 min-w-0">
                      <dt className="text-xs font-medium text-muted-foreground">
                        {dictionary.users.phoneColumn}
                      </dt>
                      <dd className="mt-1 text-sm break-words">
                        {user.phone === null || user.phone === undefined
                          ? dictionary.users.noPhone
                          : String(user.phone)}
                      </dd>
                    </div>
                    <div className="mt-4 min-w-0">
                      <dt className="text-xs font-medium text-muted-foreground">
                        {dictionary.users.workspaceColumn}
                      </dt>
                      <dd className="mt-1 text-sm break-words text-muted-foreground">
                        {user.currentWorkspace?.name ||
                          dictionary.users.noWorkspace}
                      </dd>
                    </div>
                  </dl>
                </li>
              )
            })}
          </ul>
        </>
      ) : (
        <div className="mt-4 rounded-xl border border-border bg-card p-4">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Users />
            </EmptyMedia>
            <EmptyTitle>{dictionary.users.emptyTitle}</EmptyTitle>
            <EmptyDescription>
              {dictionary.users.emptyDescription}
            </EmptyDescription>
          </EmptyHeader>
        </div>
      )}

      <p
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {statusAnnouncement}
      </p>
      {statusError ? (
        <p
          className="mt-3 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          role="alert"
          aria-live="assertive"
        >
          {statusError}
        </p>
      ) : null}

      <AppPaginationControls page={userPage} className="mt-4" />

      <UserFormDialog
        open={dialogOpen}
        roles={roles}
        rolesAvailable={rolesAvailable}
        canUpdateProfile={canUpdateProfile}
        canAssignRole={canAssignRole}
        user={selectedUser}
        onOpenChange={(open) => {
          setDialogOpen(open)

          if (!open) {
            setSelectedUser(null)
          }
        }}
      />
    </div>
  )
}
