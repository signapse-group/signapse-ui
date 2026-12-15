"use server"

import { revalidatePath } from "next/cache"

import { fetchAuthenticated } from "@/app/api/auth/action"
import { ActionResult } from "@/app/lib/definitions"
import { getDictionary } from "@/app/lib/i18n/dictionaries"
import { getRequestLocale } from "@/app/lib/i18n/server"
import {
  AssignManagedUserRoleRequest,
  BackendMeResponse,
  UpdateManagedUserRequest,
  UpdateUserProfileRequest,
  UserQuery,
  UserRoleOption,
  UserResponse,
  UserSearchResponse,
} from "@/app/lib/users/definitions"
import { buildKeywordParams } from "@/app/lib/utils"

function getUserActionErrorMessage(error: unknown, fallback: string) {
  if (
    error instanceof Error &&
    "status" in error &&
    typeof error.status === "number"
  ) {
    return error.message
  }

  return fallback
}

function validateUserRoleOptions(options: unknown): UserRoleOption[] {
  if (
    !Array.isArray(options) ||
    !options.every(
      (role) =>
        Number.isSafeInteger(role?.id) &&
        role.id > 0 &&
        typeof role.name === "string"
    )
  ) {
    throw new Error("Invalid user role options")
  }

  return options.map(({ id, name }) => ({ id, name }))
}

export async function getMe(): Promise<BackendMeResponse> {
  return fetchAuthenticated<BackendMeResponse>("/me")
}

export async function getUserRoleOptions(): Promise<UserRoleOption[]> {
  return validateUserRoleOptions(
    await fetchAuthenticated<unknown>("/users/role-options")
  )
}

export async function getAssignableUserRoles(): Promise<UserRoleOption[]> {
  return validateUserRoleOptions(
    await fetchAuthenticated<unknown>("/roles/assignable")
  )
}

export async function getUsers(
  request: UserQuery
): Promise<UserSearchResponse> {
  const query = buildKeywordParams(request)
  if (request.email) query.set("email", request.email)
  if (request.roleId !== undefined) query.set("roleId", String(request.roleId))
  if (request.active !== undefined) query.set("active", String(request.active))
  return fetchAuthenticated<UserSearchResponse>(`/users?${query}`)
}

export async function updateManagedUser(
  id: number,
  request: UpdateManagedUserRequest
): Promise<ActionResult<UserResponse>> {
  const dictionary = await getDictionary(await getRequestLocale())
  const body = {
    ...(request.firstName !== undefined && { firstName: request.firstName }),
    ...(request.lastName !== undefined && { lastName: request.lastName }),
    ...(request.birthday !== undefined && { birthday: request.birthday }),
    ...(request.phone !== undefined && { phone: request.phone }),
  }

  if (Object.keys(body).length === 0) {
    return { success: false, error: dictionary.users.noProfileChanges }
  }

  try {
    const user = await fetchAuthenticated<UserResponse>(
      `/users/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify(body),
      }
    )

    revalidatePath("/users")

    return { success: true, data: user }
  } catch (error: unknown) {
    return {
      success: false,
      error: getUserActionErrorMessage(
        error,
        dictionary.users.profileUpdateError
      ),
    }
  }
}

export async function assignManagedUserRole(
  id: number,
  request: AssignManagedUserRoleRequest
): Promise<ActionResult<UserResponse>> {
  try {
    const user = await fetchAuthenticated<UserResponse>(
      `/users/${encodeURIComponent(id)}/role`,
      {
        method: "PATCH",
        body: JSON.stringify({ roleId: request.roleId }),
      }
    )

    if (
      typeof user.role_name !== "string" ||
      !user.role_name.trim() ||
      !Array.isArray(user.permissions) ||
      !user.permissions.every((permission) => typeof permission === "string") ||
      typeof user.active !== "boolean"
    ) {
      const dictionary = await getDictionary(await getRequestLocale())
      return { success: false, error: dictionary.users.roleUpdateError }
    }

    revalidatePath("/users")

    return { success: true, data: user }
  } catch (error: unknown) {
    const dictionary = await getDictionary(await getRequestLocale())

    return {
      success: false,
      error: getUserActionErrorMessage(error, dictionary.users.roleUpdateError),
    }
  }
}

export async function updateManagedUserStatus(
  id: number,
  active: boolean
): Promise<ActionResult<UserResponse>> {
  try {
    const user = await fetchAuthenticated<UserResponse>(
      `/users/${encodeURIComponent(id)}/${active ? "activate" : "deactivate"}`,
      { method: "PATCH" }
    )

    if (user?.id !== id || typeof user?.active !== "boolean") {
      throw new Error("Status response did not match the requested user")
    }

    revalidatePath("/users")

    return { success: true, data: user }
  } catch (error: unknown) {
    const dictionary = await getDictionary(await getRequestLocale())
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? error.code
        : undefined

    return {
      success: false,
      error:
        code === "LAST_ACTIVE_ADMIN_REQUIRED"
          ? dictionary.users.lastActiveAdminRequired
          : dictionary.users.statusUpdateError,
    }
  }
}

export async function updateMyProfile(
  request: UpdateUserProfileRequest
): Promise<ActionResult<BackendMeResponse>> {
  try {
    const profile = await fetchAuthenticated<BackendMeResponse>("/me", {
      method: "PATCH",
      body: JSON.stringify(request),
    })

    revalidatePath("/account")
    revalidatePath("/", "layout")

    return { success: true, data: profile }
  } catch (error: unknown) {
    const dictionary = await getDictionary(await getRequestLocale())
    const errorMessage =
      error instanceof Error
        ? error.message
        : dictionary.accountProfile.updateError

    return { success: false, error: errorMessage }
  }
}
