import { cache } from "react"

import { getMyWorkspaces } from "@/app/api/workspaces/action"
import {
  matchesCurrentWorkspace,
  resolveWorkspaceContext,
  type WorkspaceContext,
} from "@/app/lib/workspaces/active"
import type { WorkspaceResponse } from "@/app/lib/workspaces/definitions"

const PAGE_SIZE = 2000

const WORKSPACE_SEARCH = {
  filter: "",
  page: 0,
  size: PAGE_SIZE,
  sort: [{ field: "id", direction: "asc" as const }],
}

function unavailableContext(status: "denied" | "error"): WorkspaceContext {
  return { status, workspaces: [], currentWorkspace: null }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

interface WorkspacePageEnvelope {
  content: unknown[]
  number: number
  totalPages: number
  totalElements: number
  last: boolean
}

function isWorkspaceResponse(value: unknown): value is WorkspaceResponse {
  return (
    isRecord(value) &&
    Number.isInteger(value.id) &&
    (value.id as number) > 0 &&
    typeof value.name === "string" &&
    typeof value.currentWorkspace === "boolean"
  )
}

function isWorkspacePage(value: unknown): value is WorkspacePageEnvelope {
  return (
    isRecord(value) &&
    Array.isArray(value.content) &&
    Number.isInteger(value.number) &&
    Number.isInteger(value.totalPages) &&
    Number.isInteger(value.totalElements) &&
    typeof value.last === "boolean" &&
    typeof value.number === "number" &&
    typeof value.totalPages === "number" &&
    typeof value.totalElements === "number"
  )
}

function hasHttpStatus(error: unknown, status: number): boolean {
  return isRecord(error) && error.status === status
}

async function readAllWorkspaces(): Promise<WorkspaceResponse[]> {
  const workspaces: WorkspaceResponse[] = []
  const ids = new Set<number>()
  let page = 0
  let expectedTotalPages: number | null = null
  let expectedTotalElements: number | null = null

  while (true) {
    const response: unknown = await getMyWorkspaces({
      ...WORKSPACE_SEARCH,
      page,
    })

    if (!isWorkspacePage(response)) {
      throw new Error("Workspace response did not match the published contract")
    }

    if (
      response.number !== page ||
      response.totalPages < 0 ||
      response.totalElements < 0 ||
      (response.totalPages === 0 && response.totalElements !== 0) ||
      (response.totalPages > 0 && response.totalElements === 0) ||
      (expectedTotalPages !== null &&
        response.totalPages !== expectedTotalPages) ||
      (expectedTotalElements !== null &&
        response.totalElements !== expectedTotalElements)
    ) {
      throw new Error("Workspace response did not match the published contract")
    }

    expectedTotalPages ??= response.totalPages
    expectedTotalElements ??= response.totalElements

    const isLastPage =
      response.totalPages === 0 || page === response.totalPages - 1
    if (response.last !== isLastPage) {
      throw new Error("Workspace response did not match the published contract")
    }

    for (const workspace of response.content) {
      if (!isWorkspaceResponse(workspace) || ids.has(workspace.id)) {
        throw new Error(
          "Workspace response did not match the published contract"
        )
      }
      ids.add(workspace.id)
      workspaces.push(workspace)
    }

    if (response.last) break
    if (response.content.length === 0 || page + 1 >= response.totalPages) {
      throw new Error("Workspace response did not match the published contract")
    }

    page += 1
  }

  if (workspaces.length !== expectedTotalElements) {
    throw new Error("Workspace response did not match the published contract")
  }

  return workspaces
}

export async function readWorkspaceContext(
  canReadWorkspace: boolean
): Promise<WorkspaceContext> {
  if (!canReadWorkspace) return unavailableContext("denied")

  try {
    return resolveWorkspaceContext(await readAllWorkspaces())
  } catch (error: unknown) {
    return unavailableContext(hasHttpStatus(error, 403) ? "denied" : "error")
  }
}

export const getWorkspaceContext = cache(readWorkspaceContext)

export async function loadWorkspaceDataForCurrentContext<T>(
  workspaceId: number,
  canReadWorkspace: boolean,
  loadData: () => Promise<T>
): Promise<{ status: "current"; data: T } | { status: "changed" }> {
  const data = await loadData()
  const latestContext = await readWorkspaceContext(canReadWorkspace)

  return matchesCurrentWorkspace(latestContext, workspaceId)
    ? { status: "current", data }
    : { status: "changed" }
}

export async function getActiveWorkspaceForCurrentUser(): Promise<WorkspaceResponse | null> {
  const context = await getWorkspaceContext(true)
  if (context.status === "error" || context.status === "denied") {
    throw new Error("Could not read the current workspace")
  }

  return context.currentWorkspace
}
