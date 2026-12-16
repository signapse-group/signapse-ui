"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { getAllWorkspaceWatchlistAssets } from "@/app/api/watchlists/action"
import { fetchAuthenticated } from "@/app/api/auth/action"
import { ActionResult, Page, PageQuery } from "@/app/lib/definitions"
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
  WorkspaceCreationRequest,
  WorkspaceCreationResult,
  WorkspaceResponse,
  WorkspaceUpdateRequest,
} from "@/app/lib/workspaces/definitions"
import { buildPageParams } from "@/app/lib/utils"

const INITIAL_WATCHLIST_SEARCH: PageQuery = {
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

async function getDashboardPermissions() {
  const entry = await getCurrentDashboardEntry()
  if (entry.kind !== "ready" && entry.kind !== "dev-bypass") return null
  return entry.kind === "ready"
    ? entry.profile.permissions
    : getCurrentPermissions()
}

async function canCreateInitialWorkspace(): Promise<boolean> {
  const permissions = await getDashboardPermissions()
  return (
    permissions !== null &&
    hasPermission(permissions, "workspace:read") &&
    hasPermission(permissions, "workspace:create") &&
    hasPermission(permissions, "watchlist:create") &&
    hasPermission(permissions, "watchlist:read") &&
    hasPermission(permissions, "asset:read")
  )
}

async function canCreateWorkspace(): Promise<boolean> {
  const permissions = await getDashboardPermissions()
  return (
    permissions !== null &&
    hasPermission(permissions, "workspace:read") &&
    hasPermission(permissions, "workspace:create") &&
    hasPermission(permissions, "watchlist:create")
  )
}

async function canUpdateWorkspace(): Promise<boolean> {
  const permissions = await getDashboardPermissions()
  return (
    permissions !== null &&
    hasPermission(permissions, "workspace:read") &&
    hasPermission(permissions, "workspace:update")
  )
}

type InitialWorkspaceRequestResult =
  | { status: "response"; workspace: WorkspaceResponse }
  | { status: "failed"; error: string }
  | { status: "uncertain" }

async function requestInitialWorkspaceCreation(
  request: InitialWorkspaceCreateRequest,
  isReplay = false
): Promise<InitialWorkspaceRequestResult> {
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

    if (!isWorkspaceResponse(workspace) || workspace.name !== request.name) {
      return { status: "uncertain" }
    }

    return { status: "response", workspace }
  } catch (error: unknown) {
    const status = getHttpStatus(error)
    if (status === undefined || status >= 500 || isReplay) {
      // A failed replay cannot prove that the original request did not commit.
      return { status: "uncertain" }
    }

    return {
      status: "failed",
      error:
        status === 400
          ? dictionary.workspace.createValidationError
          : status === 403
            ? dictionary.workspace.onboarding.permissionDescription
            : dictionary.workspace.createError,
    }
  }
}

async function createInitialWorkspaceRequest(
  request: InitialWorkspaceCreateRequest
): Promise<InitialWorkspaceCreateResult> {
  const result = await requestInitialWorkspaceCreation(request)
  if (result.status !== "response") return result
  if (!result.workspace.currentWorkspace) return { status: "uncertain" }

  revalidatePath("/", "layout")
  return { status: "created", workspace: result.workspace }
}

function sameAssetIds(first: number[], second: number[]): boolean {
  if (first.length !== second.length) return false
  const secondIds = new Set(second)
  return first.every((id) => secondIds.has(id))
}

async function verifyReconciledWorkspaceCreation(
  request: InitialWorkspaceCreateRequest,
  workspace: WorkspaceResponse,
  workspaceChangedError: string,
  preserveCurrentSelection = false
): Promise<InitialWorkspaceCreateResult> {
  try {
    const context = await readWorkspaceContext(true)
    if (context.status === "error" || context.status === "denied") {
      return { status: "uncertain" }
    }
    if (context.status === "empty") return { status: "uncertain" }

    const findCreatedWorkspaceOutsideCurrent = (
      workspaceContext: typeof context
    ) => {
      if (workspaceContext.currentWorkspace?.id === workspace.id) return null
      return (
        workspaceContext.workspaces.find(
          (candidate) =>
            candidate.id === workspace.id && candidate.name === request.name
        ) ?? null
      )
    }
    const createdWorkspace = findCreatedWorkspaceOutsideCurrent(context)
    if (preserveCurrentSelection && createdWorkspace) {
      revalidatePath("/", "layout")
      return { status: "created", workspace: createdWorkspace }
    }

    if (
      context.status !== "ready" ||
      context.currentWorkspace?.id !== workspace.id ||
      context.currentWorkspace.name !== request.name
    ) {
      return { status: "workspace-exists", error: workspaceChangedError }
    }

    let assetsToVerify: Awaited<
      ReturnType<typeof getAllWorkspaceWatchlistAssets>
    > | null = null
    if (!preserveCurrentSelection) {
      // A later edit must not negate atomic creation of an additional workspace.
      const permissions = await getDashboardPermissions()
      if (permissions && hasPermission(permissions, "watchlist:read")) {
        assetsToVerify = await getAllWorkspaceWatchlistAssets(
          INITIAL_WATCHLIST_SEARCH
        )
        if (
          !Array.isArray(assetsToVerify) ||
          !assetsToVerify.every(
            (asset) => Number.isInteger(asset.assetId) && asset.assetId > 0
          )
        ) {
          return { status: "uncertain" }
        }
      }
    }

    const latestContext = await readWorkspaceContext(true)
    if (latestContext.status === "error" || latestContext.status === "denied") {
      return { status: "uncertain" }
    }
    if (latestContext.status === "empty") return { status: "uncertain" }

    const latestCreatedWorkspace =
      findCreatedWorkspaceOutsideCurrent(latestContext)
    if (preserveCurrentSelection && latestCreatedWorkspace) {
      revalidatePath("/", "layout")
      return { status: "created", workspace: latestCreatedWorkspace }
    }

    if (
      latestContext.status !== "ready" ||
      latestContext.currentWorkspace?.id !== workspace.id ||
      latestContext.currentWorkspace.name !== request.name
    ) {
      return { status: "workspace-exists", error: workspaceChangedError }
    }
    if (
      !preserveCurrentSelection &&
      assetsToVerify &&
      !sameAssetIds(
        request.assetIds,
        assetsToVerify.map((asset) => asset.assetId)
      )
    ) {
      return { status: "uncertain" }
    }
    revalidatePath("/", "layout")
    return { status: "created", workspace: latestContext.currentWorkspace }
  } catch {
    return { status: "uncertain" }
  }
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

  const replay = await requestInitialWorkspaceCreation(validRequest, true)
  if (replay.status !== "response") return replay

  return verifyReconciledWorkspaceCreation(
    validRequest,
    replay.workspace,
    dictionary.workspace.onboarding.workspaceChanged
  )
}

export async function getMyWorkspaces(
  searchParams: PageQuery
): Promise<Page<WorkspaceResponse>> {
  return fetchAuthenticated<Page<WorkspaceResponse>>(
    `/me/workspaces?${buildPageParams(searchParams)}`
  )
}

export async function createWorkspace(
  request: WorkspaceCreationRequest
): Promise<WorkspaceCreationResult> {
  const dictionary = await getServerDictionary()
  const parsedRequest = initialWorkspaceCreateRequestSchema.safeParse(request)
  if (!parsedRequest.success) {
    return { status: "failed", error: dictionary.workspace.createError }
  }
  const validRequest = parsedRequest.data

  if (!(await canCreateWorkspace())) {
    return {
      status: "failed",
      error: dictionary.workspace.onboarding.permissionDescription,
    }
  }

  const context = await readWorkspaceContext(true)
  if (context.status !== "ready" || !context.currentWorkspace) {
    return {
      status: "failed",
      error:
        context.status === "error"
          ? dictionary.workspace.createError
          : dictionary.workspace.onboarding.workspaceChanged,
    }
  }

  const result = await requestInitialWorkspaceCreation(validRequest)
  if (result.status !== "response") return result

  return verifyReconciledWorkspaceCreation(
    validRequest,
    result.workspace,
    dictionary.workspace.onboarding.workspaceChanged,
    true
  )
}

export async function reconcileWorkspaceCreation(
  request: WorkspaceCreationRequest
): Promise<WorkspaceCreationResult> {
  const dictionary = await getServerDictionary()
  const parsedRequest = initialWorkspaceCreateRequestSchema.safeParse(request)
  if (!parsedRequest.success) {
    return { status: "failed", error: dictionary.workspace.createError }
  }
  const validRequest = parsedRequest.data

  if (!(await canCreateWorkspace())) return { status: "uncertain" }

  const replay = await requestInitialWorkspaceCreation(validRequest, true)
  if (replay.status !== "response") return replay

  return verifyReconciledWorkspaceCreation(
    validRequest,
    replay.workspace,
    dictionary.workspace.onboarding.workspaceChanged,
    true
  )
}

export async function updateWorkspace(
  id: number,
  request: WorkspaceUpdateRequest
): Promise<ActionResult<WorkspaceResponse>> {
  const dictionary = await getServerDictionary()
  const parsedId = z.number().int().positive().safeParse(id)
  const parsedRequest = z
    .object({ name: z.string().trim().min(1) })
    .safeParse(request)

  if (!parsedRequest.success) {
    return { success: false, error: dictionary.workspace.nameRequired }
  }
  if (!parsedId.success || !(await canUpdateWorkspace())) {
    return { success: false, error: dictionary.workspace.updateError }
  }

  const before = await readWorkspaceContext(true)
  const previousWorkspace = before.workspaces.find(
    (workspace) => workspace.id === parsedId.data
  )
  if (
    before.status === "error" ||
    before.status === "denied" ||
    before.status === "empty" ||
    !previousWorkspace
  ) {
    return { success: false, error: dictionary.workspace.updateError }
  }

  const previousCurrentId = before.currentWorkspace?.id ?? null

  try {
    const response = await fetchAuthenticated<unknown>(
      `/me/workspaces/${parsedId.data}`,
      {
        method: "PUT",
        body: JSON.stringify(parsedRequest.data),
      }
    )

    if (
      !isWorkspaceResponse(response) ||
      response.id !== parsedId.data ||
      response.name !== parsedRequest.data.name
    ) {
      return { success: false, error: dictionary.workspace.updateError }
    }

    const after = await readWorkspaceContext(true)
    const savedWorkspace = after.workspaces.find(
      (workspace) => workspace.id === parsedId.data
    )
    if (
      after.status === "error" ||
      after.status === "denied" ||
      after.status === "empty" ||
      !savedWorkspace ||
      savedWorkspace.name !== parsedRequest.data.name ||
      savedWorkspace.currentWorkspace !== previousWorkspace.currentWorkspace ||
      (after.currentWorkspace?.id ?? null) !== previousCurrentId
    ) {
      return { success: false, error: dictionary.workspace.updateError }
    }

    revalidatePath("/", "layout")
    return { success: true, data: savedWorkspace }
  } catch {
    return { success: false, error: dictionary.workspace.updateError }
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
