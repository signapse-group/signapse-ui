"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { getAllWorkspaceWatchlistAssets } from "@/app/api/watchlists/action"
import { fetchAuthenticated } from "@/app/api/auth/action"
import { ActionResult, Page, SearchParams } from "@/app/lib/definitions"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { hasPermission } from "@/app/lib/permissions"
import {
  getCurrentDashboardEntry,
  getCurrentPermissions,
} from "@/app/lib/permissions-server"
import { readWorkspaceContext } from "@/app/lib/workspaces/current"
import {
  InitialWorkspaceCreateRequest,
  InitialWorkspaceCreateResult,
  WorkspaceCreateRequest,
  WorkspaceResponse,
  WorkspaceUpdateRequest,
} from "@/app/lib/workspaces/definitions"
import { queryParamsToString } from "@/app/lib/utils"

const INITIAL_WATCHLIST_SEARCH: SearchParams = {
  filter: "",
  page: 0,
  size: 2000,
  sort: [{ field: "createdDate", direction: "desc" }],
}

const initialWorkspaceCreateRequestSchema = z.object({
  name: z.string().trim().min(1),
  assetIds: z
    .array(z.number().int().positive())
    .min(1)
    .refine((assetIds) => new Set(assetIds).size === assetIds.length),
  requestId: z.string().uuid(),
})

function isWorkspaceResponse(value: unknown): value is WorkspaceResponse {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "number" &&
    Number.isInteger(value.id) &&
    value.id > 0 &&
    "name" in value &&
    typeof value.name === "string" &&
    "currentWorkspace" in value &&
    typeof value.currentWorkspace === "boolean"
  )
}

function getHttpStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("status" in error)) {
    return undefined
  }

  return typeof error.status === "number" ? error.status : undefined
}

async function canCreateInitialWorkspace(): Promise<boolean> {
  const entry = await getCurrentDashboardEntry()
  if (entry.kind !== "ready" && entry.kind !== "dev-bypass") return false

  const permissions =
    entry.kind === "ready"
      ? entry.profile.permissions
      : await getCurrentPermissions()

  return (
    hasPermission(permissions, "workspace:read") &&
    hasPermission(permissions, "workspace:create") &&
    hasPermission(permissions, "watchlist:create") &&
    hasPermission(permissions, "watchlist:read") &&
    hasPermission(permissions, "asset:read")
  )
}

async function createInitialWorkspaceRequest(
  request: InitialWorkspaceCreateRequest
): Promise<InitialWorkspaceCreateResult> {
  const dictionary = await getServerDictionary()

  try {
    const workspace = await fetchAuthenticated<unknown>(
      "/me/workspaces?requestId=" + encodeURIComponent(request.requestId),
      {
        method: "POST",
        body: JSON.stringify({
          name: request.name,
          assetIds: request.assetIds,
        }),
      }
    )

    if (
      !isWorkspaceResponse(workspace) ||
      !workspace.currentWorkspace ||
      workspace.name !== request.name
    ) {
      return { status: "uncertain" }
    }

    revalidatePath("/", "layout")
    return { status: "created", workspace }
  } catch (error: unknown) {
    const status = getHttpStatus(error)
    if (status === undefined || status >= 500) {
      return { status: "uncertain" }
    }

    return {
      status: "failed",
      error:
        error instanceof Error
          ? error.message
          : dictionary.workspace.createError,
    }
  }
}

function sameAssetIds(first: number[], second: number[]): boolean {
  if (first.length !== second.length) return false
  const secondIds = new Set(second)
  return first.every((id) => secondIds.has(id))
}

async function matchesCurrentWorkspaceCreation(
  request: InitialWorkspaceCreateRequest
): Promise<WorkspaceResponse | null> {
  const context = await readWorkspaceContext(true)
  const currentWorkspace = context.currentWorkspace
  if (
    context.status !== "ready" ||
    !currentWorkspace ||
    currentWorkspace.name !== request.name
  ) {
    return null
  }

  const assets = await getAllWorkspaceWatchlistAssets(INITIAL_WATCHLIST_SEARCH)
  if (
    !Array.isArray(assets) ||
    !assets.every(
      (asset) => Number.isInteger(asset.assetId) && asset.assetId > 0
    )
  ) {
    throw new Error("Watchlist response did not match the published contract")
  }

  const latestContext = await readWorkspaceContext(true)
  if (
    latestContext.status !== "ready" ||
    latestContext.currentWorkspace?.id !== currentWorkspace.id
  ) {
    return null
  }

  return sameAssetIds(
    request.assetIds,
    assets.map((asset) => asset.assetId)
  )
    ? currentWorkspace
    : null
}

export async function createInitialWorkspace(
  request: InitialWorkspaceCreateRequest
): Promise<InitialWorkspaceCreateResult> {
  const dictionary = await getServerDictionary()
  const parsedRequest = initialWorkspaceCreateRequestSchema.safeParse(request)
  if (!parsedRequest.success) {
    return { status: "failed", error: dictionary.workspace.createError }
  }
  const validRequest = parsedRequest.data

  if (!(await canCreateInitialWorkspace())) {
    return {
      status: "failed",
      error: dictionary.workspace.onboarding.permissionDescription,
    }
  }

  const context = await readWorkspaceContext(true)
  if (context.status === "error") {
    return {
      status: "failed",
      error: dictionary.workspace.onboarding.connectionDescription,
    }
  }
  if (context.status === "denied") {
    return {
      status: "failed",
      error: dictionary.workspace.onboarding.permissionDescription,
    }
  }
  if (context.status !== "empty") {
    return {
      status: "workspace-exists",
      error: dictionary.workspace.onboarding.workspaceChanged,
    }
  }

  return createInitialWorkspaceRequest({
    ...validRequest,
  })
}

export async function reconcileInitialWorkspaceCreation(
  request: InitialWorkspaceCreateRequest
): Promise<InitialWorkspaceCreateResult> {
  const dictionary = await getServerDictionary()
  const parsedRequest = initialWorkspaceCreateRequestSchema.safeParse(request)
  if (!parsedRequest.success) {
    return { status: "failed", error: dictionary.workspace.createError }
  }
  const validRequest = parsedRequest.data

  if (!(await canCreateInitialWorkspace())) {
    return {
      status: "uncertain",
    }
  }

  try {
    const matchingWorkspace =
      await matchesCurrentWorkspaceCreation(validRequest)
    if (matchingWorkspace) {
      revalidatePath("/", "layout")
      return { status: "created", workspace: matchingWorkspace }
    }
  } catch {
    return { status: "uncertain" }
  }

  const context = await readWorkspaceContext(true)
  if (context.status === "error" || context.status === "denied") {
    return { status: "uncertain" }
  }
  if (context.status !== "empty") {
    return {
      status: "workspace-exists",
      error: dictionary.workspace.onboarding.workspaceChanged,
    }
  }

  return createInitialWorkspaceRequest(validRequest)
}

export async function getMyWorkspaces(
  searchParams: SearchParams
): Promise<Page<WorkspaceResponse>> {
  return fetchAuthenticated<Page<WorkspaceResponse>>(
    `/me/workspaces?${queryParamsToString(searchParams)}`
  )
}

export async function createWorkspace(
  request: WorkspaceCreateRequest
): Promise<ActionResult<WorkspaceResponse>> {
  try {
    const workspace = await fetchAuthenticated<WorkspaceResponse>(
      "/me/workspaces",
      {
        method: "POST",
        body: JSON.stringify(request),
      }
    )
    revalidatePath("/", "layout")
    return { success: true, data: workspace }
  } catch (error: unknown) {
    const dictionary = await getServerDictionary()
    const errorMessage =
      error instanceof Error ? error.message : dictionary.workspace.createError
    return { success: false, error: errorMessage }
  }
}

export async function updateWorkspace(
  id: number,
  request: WorkspaceUpdateRequest
): Promise<ActionResult<WorkspaceResponse>> {
  try {
    const workspace = await fetchAuthenticated<WorkspaceResponse>(
      `/me/workspaces/${id}`,
      {
        method: "PUT",
        body: JSON.stringify(request),
      }
    )
    revalidatePath("/", "layout")
    return { success: true, data: workspace }
  } catch (error: unknown) {
    const dictionary = await getServerDictionary()
    const errorMessage =
      error instanceof Error ? error.message : dictionary.workspace.updateError
    return { success: false, error: errorMessage }
  }
}

export async function setCurrentWorkspace(
  id: number
): Promise<ActionResult<WorkspaceResponse>> {
  try {
    const workspace = await fetchAuthenticated<WorkspaceResponse>(
      `/me/workspaces/${id}/set-current`,
      {
        method: "PATCH",
      }
    )

    if (workspace.id !== id || !workspace.currentWorkspace) {
      const dictionary = await getServerDictionary()
      return { success: false, error: dictionary.workspace.switchError }
    }

    revalidatePath("/", "layout")
    return { success: true, data: workspace }
  } catch {
    const dictionary = await getServerDictionary()
    return { success: false, error: dictionary.workspace.switchError }
  }
}
