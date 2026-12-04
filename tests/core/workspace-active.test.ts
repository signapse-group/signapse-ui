import { describe, expect, it } from "vitest"

import { resolveWorkspaceContext } from "@/app/lib/workspaces/active"
import type { WorkspaceResponse } from "@/app/lib/workspaces/definitions"

const workspaces: WorkspaceResponse[] = [
  {
    id: 1,
    name: "Workspace Alpha",
    currentWorkspace: false,
    createdDate: "2026-01-01T00:00:00Z",
    lastModifiedDate: "2026-01-01T00:00:00Z",
  },
  {
    id: 2,
    name: "Workspace Beta",
    currentWorkspace: true,
    createdDate: "2026-01-01T00:00:00Z",
    lastModifiedDate: "2026-01-01T00:00:00Z",
  },
]

describe("resolveWorkspaceContext", () => {
  it("uses only the workspace confirmed current by the API", () => {
    expect(resolveWorkspaceContext(workspaces)).toMatchObject({
      status: "ready",
      currentWorkspace: workspaces[1],
    })
  })

  it("uses a sole workspace when the API confirms it as current", () => {
    expect(resolveWorkspaceContext([workspaces[1]])).toMatchObject({
      status: "ready",
      currentWorkspace: workspaces[1],
    })
  })

  it("requires an explicit choice when multiple workspaces have no current", () => {
    const result = resolveWorkspaceContext(
      workspaces.map((workspace) => ({
        ...workspace,
        currentWorkspace: false,
      }))
    )

    expect(result.status).toBe("selection-required")
    expect(result.currentWorkspace).toBeNull()
  })

  it("confirms empty only for a successful empty result", () => {
    expect(resolveWorkspaceContext([])).toMatchObject({
      status: "empty",
      workspaces: [],
      currentWorkspace: null,
    })
  })

  it("rejects inconsistent current markers instead of choosing by order", () => {
    expect(
      resolveWorkspaceContext(
        workspaces.map((workspace) => ({
          ...workspace,
          currentWorkspace: true,
        }))
      ).status
    ).toBe("error")
  })

  it("does not infer current when a singleton is not confirmed by the API", () => {
    expect(
      resolveWorkspaceContext([{ ...workspaces[0], currentWorkspace: false }])
        .status
    ).toBe("error")
  })
})
