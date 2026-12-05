import type { WorkspaceResponse } from "@/app/lib/workspaces/definitions"

export type WorkspaceContextStatus =
  "denied" | "error" | "empty" | "selection-required" | "ready"

export interface WorkspaceContext {
  status: WorkspaceContextStatus
  workspaces: WorkspaceResponse[]
  currentWorkspace: WorkspaceResponse | null
}

export function matchesCurrentWorkspace(
  context: WorkspaceContext,
  workspaceId: number
): boolean {
  return (
    context.status === "ready" && context.currentWorkspace?.id === workspaceId
  )
}

export function resolveWorkspaceContext(
  workspaces: WorkspaceResponse[]
): WorkspaceContext {
  if (workspaces.length === 0) {
    return { status: "empty", workspaces, currentWorkspace: null }
  }

  const currentWorkspaces = workspaces.filter(
    (workspace) => workspace.currentWorkspace
  )

  if (currentWorkspaces.length > 1) {
    return { status: "error", workspaces: [], currentWorkspace: null }
  }

  if (currentWorkspaces.length === 1) {
    return {
      status: "ready",
      workspaces,
      currentWorkspace: currentWorkspaces[0],
    }
  }

  if (workspaces.length === 1) {
    return { status: "error", workspaces: [], currentWorkspace: null }
  }

  return {
    status: "selection-required",
    workspaces,
    currentWorkspace: null,
  }
}
