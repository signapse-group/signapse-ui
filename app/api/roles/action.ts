"use server"

import { revalidatePath } from "next/cache"

import { fetchAuthenticated } from "@/app/api/auth/action"
import { ActionResult } from "@/app/lib/definitions"
import { getDictionary } from "@/app/lib/i18n/dictionaries"
import { getRequestLocale } from "@/app/lib/i18n/server"
import {
  createRoleRequestSchema,
  type PermissionResponse,
  type RoleResponse,
  type CreateRoleRequest,
  type UpdateRoleInformationRequest,
  type UpdateRolePermissionsRequest,
  updateRoleInformationRequestSchema,
  updateRolePermissionsRequestSchema,
} from "@/app/lib/roles/definitions"

export async function getRoles(): Promise<RoleResponse[]> {
  return fetchAuthenticated<RoleResponse[]>("/roles")
}

export async function getRoleByKey(roleKey: string): Promise<RoleResponse> {
  return fetchAuthenticated<RoleResponse>(
    `/roles/${encodeURIComponent(roleKey)}`
  )
}

export async function createRole(
  request: CreateRoleRequest
): Promise<ActionResult<RoleResponse> & { field?: "name" }> {
  const dictionary = await getDictionary(await getRequestLocale())
  const parsed = createRoleRequestSchema.safeParse(request)

  if (!parsed.success) {
    const nameIssue = parsed.error.issues.find(
      (issue) => issue.path[0] === "name"
    )

    return {
      success: false,
      error:
        nameIssue?.code === "too_big"
          ? dictionary.roles.displayNameTooLong
          : nameIssue
            ? dictionary.roles.displayNameRequired
            : dictionary.roles.createError,
    }
  }

  try {
    const data = await fetchAuthenticated<RoleResponse>("/roles", {
      method: "POST",
      body: JSON.stringify(parsed.data),
    })

    revalidatePath("/roles")

    return { success: true, data }
  } catch (error: unknown) {
    const isNameError =
      error instanceof Error &&
      "status" in error &&
      typeof error.status === "number" &&
      (error.status === 400 ||
        (error.status === 409 &&
          "code" in error &&
          error.code === "ROLE_NAME_ALREADY_EXISTS"))

    return {
      success: false,
      error:
        error instanceof Error &&
        "status" in error &&
        typeof error.status === "number"
          ? error.message
          : dictionary.roles.createError,
      ...(isNameError ? { field: "name" as const } : {}),
    }
  }
}

export async function updateRoleInformation(
  roleKey: string,
  request: UpdateRoleInformationRequest
): Promise<ActionResult<RoleResponse> & { field?: "name" }> {
  const dictionary = await getDictionary(await getRequestLocale())
  const parsedRequest = updateRoleInformationRequestSchema.safeParse(request)
  if (!parsedRequest.success) {
    const nameIssue = parsedRequest.error.issues.find(
      (issue) => issue.path[0] === "name"
    )

    return {
      success: false,
      error:
        nameIssue?.code === "too_big"
          ? dictionary.roles.displayNameTooLong
          : nameIssue
            ? dictionary.roles.displayNameRequired
            : dictionary.roles.updateInformationError,
      ...(nameIssue ? { field: "name" as const } : {}),
    }
  }

  try {
    const data = await fetchAuthenticated<RoleResponse>(
      `/roles/${encodeURIComponent(roleKey)}`,
      {
        method: "PUT",
        body: JSON.stringify(parsedRequest.data),
      }
    )

    revalidatePath("/roles")
    revalidatePath(`/roles/${encodeURIComponent(roleKey)}`)

    return { success: true, data }
  } catch (error: unknown) {
    const status =
      error instanceof Error &&
      "status" in error &&
      typeof error.status === "number"
        ? error.status
        : undefined
    const isNameError =
      status === 400 ||
      (status === 409 &&
        error instanceof Error &&
        "code" in error &&
        error.code === "ROLE_NAME_ALREADY_EXISTS")

    return {
      success: false,
      error:
        status !== undefined && error instanceof Error
          ? error.message
          : dictionary.roles.updateInformationError,
      ...(isNameError ? { field: "name" as const } : {}),
    }
  }
}

export async function getPermissions(): Promise<PermissionResponse[]> {
  return fetchAuthenticated<PermissionResponse[]>("/permissions")
}

export async function updateRolePermissions(
  roleKey: string,
  request: UpdateRolePermissionsRequest
): Promise<ActionResult<RoleResponse>> {
  const parsedRequest = updateRolePermissionsRequestSchema.safeParse(request)
  if (!parsedRequest.success) {
    const dictionary = await getDictionary(await getRequestLocale())
    return { success: false, error: dictionary.roles.updateError }
  }

  try {
    const data = await fetchAuthenticated<RoleResponse>(
      `/roles/${encodeURIComponent(roleKey)}/permissions`,
      {
        method: "PUT",
        body: JSON.stringify(parsedRequest.data),
      }
    )

    revalidatePath("/roles")

    return { success: true, data }
  } catch (error: unknown) {
    const dictionary = await getDictionary(await getRequestLocale())

    return {
      success: false,
      error:
        error instanceof Error &&
        "status" in error &&
        typeof error.status === "number"
          ? error.message
          : dictionary.roles.updateError,
    }
  }
}
