import { cache } from "react"
import { z } from "zod"

import { getMe } from "@/app/api/user/action"
import {
  getDevAuthPermissions,
  isDevAuthModeEnabled,
  isP0FixtureModeEnabled,
} from "@/app/lib/dev-auth-mode"
import { hasPermission } from "@/app/lib/permissions"

const dashboardProfileSchema = z
  .object({
    id: z.number().int().positive().optional(),
    email: z.string().refine((value) => value.trim().length > 0).optional(),
    firstName: z.string().nullable().optional(),
    lastName: z.string().nullable().optional(),
    currentWorkspace: z
      .object({
        id: z.number().int().positive().optional(),
        name: z.string().optional(),
      })
      .nullable()
      .optional()
      .transform((workspace) => {
        if (workspace?.id === undefined || workspace.name === undefined) {
          return null
        }

        return { id: workspace.id, name: workspace.name }
      }),
    preferredLanguage: z
      .object({
        id: z.number().int().optional(),
        isoCode: z.string().optional(),
        name: z.string().optional(),
      })
      .passthrough()
      .nullable(),
    // The gate cannot infer an empty permission set from an omitted field.
    permissions: z.array(z.string()),
  })
  .passthrough()

type DashboardProfile = z.infer<typeof dashboardProfileSchema>

export type DashboardEntryState =
  | "pending"
  | "connection-error"
  | "access-error"
  | "inactive"

export type DashboardEntryResult =
  | { kind: "ready"; profile: DashboardProfile }
  | { kind: "dev-bypass" }
  | { kind: DashboardEntryState }

function getErrorField(error: unknown, field: "status" | "code") {
  if (typeof error !== "object" || error === null) return undefined
  const value = (error as Record<string, unknown>)[field]
  return typeof value === (field === "status" ? "number" : "string")
    ? value
    : undefined
}

function isNetworkOrTimeoutError(error: unknown): boolean {
  if (error instanceof TypeError) return true
  if (typeof error !== "object" || error === null || !("name" in error)) {
    return false
  }

  return error.name === "AbortError" || error.name === "TimeoutError"
}

export const getCurrentDashboardEntry = cache(
  async (): Promise<DashboardEntryResult> => {
    if (isDevAuthModeEnabled()) return { kind: "dev-bypass" }

    try {
      const profile = dashboardProfileSchema.safeParse(await getMe())
      return profile.success
        ? { kind: "ready", profile: profile.data }
        : { kind: "access-error" }
    } catch (error) {
      const status = getErrorField(error, "status")
      const code = getErrorField(error, "code")

      if (status === 503 && code === "USER_PROVISIONING_PENDING") {
        return { kind: "pending" }
      }
      if (status === 403 && code === "USER_INACTIVE") {
        return { kind: "inactive" }
      }
      if (status === undefined && isNetworkOrTimeoutError(error)) {
        return { kind: "connection-error" }
      }

      return { kind: "access-error" }
    }
  }
)

export const getCurrentMe = cache(async (): Promise<DashboardProfile | null> => {
  if (isDevAuthModeEnabled()) {
    if (!isP0FixtureModeEnabled()) return null

    try {
      const profile = dashboardProfileSchema.safeParse(await getMe())
      return profile.success ? profile.data : null
    } catch {
      return null
    }
  }

  const result = await getCurrentDashboardEntry()
  return result.kind === "ready" ? result.profile : null
})

export const getCurrentWorkspaceSummary = cache(async () => {
  const me = await getCurrentMe()
  return me?.currentWorkspace ?? null
})

export const getCurrentWorkspaceId = cache(async (): Promise<number | null> => {
  const workspace = await getCurrentWorkspaceSummary()
  return workspace?.id ?? null
})

export const getCurrentPermissions = cache(async (): Promise<string[]> => {
  if (isDevAuthModeEnabled()) {
    if (isP0FixtureModeEnabled()) {
      const me = await getCurrentMe()
      return me?.permissions ?? []
    }
    return getDevAuthPermissions()
  }

  const result = await getCurrentDashboardEntry()
  return result.kind === "ready" ? result.profile.permissions : []
})

export async function userHasPermission(permission: string): Promise<boolean> {
  const permissions = await getCurrentPermissions()
  return hasPermission(permissions, permission)
}
