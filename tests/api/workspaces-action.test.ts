import { beforeEach, describe, expect, it, vi } from "vitest"

const {
  fetchAuthenticated,
  getServerDictionary,
  getCurrentDashboardEntry,
  getCurrentPermissions,
  getAllWorkspaceWatchlistAssets,
  readWorkspaceContext,
  revalidatePath,
} = vi.hoisted(() => ({
  fetchAuthenticated: vi.fn(),
  getServerDictionary: vi.fn(),
  getCurrentDashboardEntry: vi.fn(),
  getCurrentPermissions: vi.fn(),
  getAllWorkspaceWatchlistAssets: vi.fn(),
  readWorkspaceContext: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock("@/app/api/auth/action", () => ({ fetchAuthenticated }))
vi.mock("@/app/lib/i18n/server", () => ({ getServerDictionary }))
vi.mock("@/app/lib/permissions-server", () => ({
  getCurrentDashboardEntry,
  getCurrentPermissions,
}))
vi.mock("@/app/lib/workspaces/current", () => ({ readWorkspaceContext }))
vi.mock("@/app/api/watchlists/action", () => ({
  getAllWorkspaceWatchlistAssets,
}))
vi.mock("next/cache", () => ({ revalidatePath }))

import {
  createWorkspace,
  createInitialWorkspace,
  reconcileInitialWorkspaceCreation,
  reconcileWorkspaceCreation,
  setCurrentWorkspace,
  updateWorkspace,
} from "@/app/api/workspaces/action"
import type { WorkspaceResponse } from "@/app/lib/workspaces/definitions"

const workspace: WorkspaceResponse = {
  id: 8,
  name: "Research",
  currentWorkspace: true,
  createdDate: "2026-01-01T00:00:00Z",
  lastModifiedDate: "2026-01-01T00:00:00Z",
}

describe("setCurrentWorkspace action", () => {
  beforeEach(() => {
    fetchAuthenticated.mockReset()
    getServerDictionary.mockReset().mockResolvedValue({
      workspace: { switchError: "Could not switch workspace." },
    })
    revalidatePath.mockReset()
  })

  it("uses the workspace:read API operation and returns only a confirmed selection", async () => {
    fetchAuthenticated.mockResolvedValueOnce(workspace)

    await expect(setCurrentWorkspace(workspace.id)).resolves.toEqual({
      success: true,
      data: workspace,
    })
    expect(fetchAuthenticated).toHaveBeenCalledWith(
      "/me/workspaces/8/set-current",
      { method: "PATCH" }
    )
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout")
  })

  it("keeps backend errors in the selected locale and does not revalidate", async () => {
    fetchAuthenticated.mockRejectedValueOnce(
      Object.assign(new Error("raw backend detail"), { status: 403 })
    )

    await expect(setCurrentWorkspace(workspace.id)).resolves.toEqual({
      success: false,
      error: "Could not switch workspace.",
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it("rejects a success response that does not confirm the requested current", async () => {
    fetchAuthenticated.mockResolvedValueOnce({
      ...workspace,
      currentWorkspace: false,
    })

    await expect(setCurrentWorkspace(workspace.id)).resolves.toEqual({
      success: false,
      error: "Could not switch workspace.",
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

describe("initial workspace creation action", () => {
  const request = {
    name: "Research",
    assetIds: [12, 5],
    requestId: "66c4e5a5-88cc-44d7-a17b-59b5b3d6bb8b",
  }
  const emptyContext = {
    status: "empty",
    workspaces: [],
    currentWorkspace: null,
  }

  beforeEach(() => {
    fetchAuthenticated.mockReset()
    getServerDictionary.mockReset().mockResolvedValue({
      workspace: {
        createError: "Could not create workspace.",
        createValidationError:
          "Workspace details are invalid or exceed the available limits.",
        switchError: "Could not switch workspace.",
        onboarding: {
          permissionDescription: "Workspace access is missing.",
          workspaceChanged: "The workspace list changed.",
        },
      },
    })
    getCurrentDashboardEntry.mockReset().mockResolvedValue({
      kind: "ready",
      profile: {
        permissions: [
          "workspace:read",
          "workspace:create",
          "watchlist:create",
          "watchlist:read",
          "asset:read",
        ],
      },
    })
    getCurrentPermissions.mockReset().mockResolvedValue([])
    getAllWorkspaceWatchlistAssets.mockReset().mockResolvedValue([])
    readWorkspaceContext.mockReset().mockResolvedValue(emptyContext)
    revalidatePath.mockReset()
  })

  it("posts the name and canonical asset IDs with the required requestId", async () => {
    fetchAuthenticated.mockResolvedValueOnce(workspace)

    await expect(createInitialWorkspace(request)).resolves.toEqual({
      status: "created",
      workspace,
    })
    expect(fetchAuthenticated).toHaveBeenCalledWith(
      "/me/workspaces?requestId=66c4e5a5-88cc-44d7-a17b-59b5b3d6bb8b",
      {
        method: "POST",
        body: JSON.stringify({ name: "Research", assetIds: [12, 5] }),
      }
    )
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout")
  })

  it("marks a lost response as uncertain so the UI reconciles before retrying", async () => {
    fetchAuthenticated.mockRejectedValueOnce(new TypeError("Network lost"))

    await expect(createInitialWorkspace(request)).resolves.toEqual({
      status: "uncertain",
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it("localizes validation errors without exposing backend response text", async () => {
    fetchAuthenticated.mockRejectedValueOnce(
      Object.assign(new Error("raw upstream quota detail"), {
        status: 400,
      })
    )

    await expect(createInitialWorkspace(request)).resolves.toEqual({
      status: "failed",
      error: "Workspace details are invalid or exceed the available limits.",
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it("replays the same request identity before reading back its created workspace", async () => {
    fetchAuthenticated.mockResolvedValueOnce(workspace)
    readWorkspaceContext.mockResolvedValue({
      status: "ready",
      workspaces: [workspace],
      currentWorkspace: workspace,
    })
    getAllWorkspaceWatchlistAssets.mockResolvedValue([
      { assetId: 5 },
      { assetId: 12 },
    ])

    await expect(reconcileInitialWorkspaceCreation(request)).resolves.toEqual({
      status: "created",
      workspace,
    })

    expect(readWorkspaceContext).toHaveBeenCalledTimes(2)
    expect(readWorkspaceContext).toHaveBeenNthCalledWith(1, true)
    expect(readWorkspaceContext).toHaveBeenNthCalledWith(2, true)
    expect(getAllWorkspaceWatchlistAssets).toHaveBeenCalledTimes(1)
    expect(fetchAuthenticated).toHaveBeenCalledWith(
      "/me/workspaces?requestId=66c4e5a5-88cc-44d7-a17b-59b5b3d6bb8b",
      {
        method: "POST",
        body: JSON.stringify({ name: "Research", assetIds: [12, 5] }),
      }
    )
  })

  it("does not match a different workspace by the same name and assets after a lost replay", async () => {
    const otherWorkspace = { ...workspace, id: 9 }
    readWorkspaceContext.mockResolvedValue({
      status: "ready",
      workspaces: [otherWorkspace],
      currentWorkspace: otherWorkspace,
    })
    getAllWorkspaceWatchlistAssets.mockResolvedValue([
      { assetId: 5 },
      { assetId: 12 },
    ])
    fetchAuthenticated.mockRejectedValueOnce(new TypeError("Network lost"))

    await expect(reconcileInitialWorkspaceCreation(request)).resolves.toEqual({
      status: "uncertain",
    })

    expect(fetchAuthenticated).toHaveBeenCalledWith(
      "/me/workspaces?requestId=66c4e5a5-88cc-44d7-a17b-59b5b3d6bb8b",
      {
        method: "POST",
        body: JSON.stringify({ name: "Research", assetIds: [12, 5] }),
      }
    )
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it("does not report success when the replayed workspace stops being current during readback", async () => {
    const otherWorkspace = { ...workspace, id: 9, name: "Other" }
    fetchAuthenticated.mockResolvedValueOnce(workspace)
    readWorkspaceContext
      .mockResolvedValueOnce({
        status: "ready",
        workspaces: [workspace, otherWorkspace],
        currentWorkspace: workspace,
      })
      .mockResolvedValueOnce({
        status: "ready",
        workspaces: [workspace, otherWorkspace],
        currentWorkspace: otherWorkspace,
      })
    getAllWorkspaceWatchlistAssets.mockResolvedValue([
      { assetId: 5 },
      { assetId: 12 },
    ])

    await expect(reconcileInitialWorkspaceCreation(request)).resolves.toEqual({
      status: "workspace-exists",
      error: "The workspace list changed.",
    })

    expect(fetchAuthenticated).toHaveBeenCalledTimes(1)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it("keeps the outcome uncertain when the identified workspace has a different saved watchlist", async () => {
    fetchAuthenticated.mockResolvedValueOnce(workspace)
    readWorkspaceContext.mockResolvedValue({
      status: "ready",
      workspaces: [workspace],
      currentWorkspace: workspace,
    })
    getAllWorkspaceWatchlistAssets.mockResolvedValue([{ assetId: 5 }])

    await expect(reconcileInitialWorkspaceCreation(request)).resolves.toEqual({
      status: "uncertain",
    })

    expect(readWorkspaceContext).toHaveBeenCalledTimes(2)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it("does not send a create request when a required permission is missing", async () => {
    getCurrentDashboardEntry.mockResolvedValueOnce({
      kind: "ready",
      profile: { permissions: ["workspace:read", "workspace:create"] },
    })

    await expect(createInitialWorkspace(request)).resolves.toEqual({
      status: "failed",
      error: "Workspace access is missing.",
    })
    expect(fetchAuthenticated).not.toHaveBeenCalled()
  })
})

describe("additional workspace creation action", () => {
  const request = {
    name: "Research",
    assetIds: [12, 5],
    requestId: "66c4e5a5-88cc-44d7-a17b-59b5b3d6bb8b",
  }
  const activeWorkspace: WorkspaceResponse = {
    ...workspace,
    id: 7,
    name: "Current",
    currentWorkspace: true,
  }
  const secondaryWorkspace: WorkspaceResponse = {
    ...workspace,
    currentWorkspace: true,
  }
  const readyContext = {
    status: "ready",
    workspaces: [activeWorkspace],
    currentWorkspace: activeWorkspace,
  }
  const createdContext = {
    status: "ready",
    workspaces: [activeWorkspace, secondaryWorkspace],
    currentWorkspace: secondaryWorkspace,
  }

  beforeEach(() => {
    fetchAuthenticated.mockReset()
    getServerDictionary.mockReset().mockResolvedValue({
      workspace: {
        createError: "Could not create workspace.",
        createValidationError:
          "Workspace details are invalid or exceed the available limits.",
        updateError: "Could not update workspace.",
        nameRequired: "Please enter a workspace name.",
        onboarding: {
          permissionDescription: "Workspace access is missing.",
          workspaceChanged: "The workspace list changed.",
        },
      },
    })
    getCurrentDashboardEntry.mockReset().mockResolvedValue({
      kind: "ready",
      profile: {
        permissions: [
          "workspace:read",
          "workspace:create",
          "workspace:update",
          "watchlist:create",
          "watchlist:read",
        ],
      },
    })
    getCurrentPermissions.mockReset().mockResolvedValue([])
    getAllWorkspaceWatchlistAssets
      .mockReset()
      .mockResolvedValue([{ assetId: 5 }, { assetId: 12 }])
    readWorkspaceContext.mockReset()
    revalidatePath.mockReset()
  })

  it("keeps a committed create successful when its watchlist changes before readback", async () => {
    fetchAuthenticated.mockResolvedValueOnce(secondaryWorkspace)
    readWorkspaceContext
      .mockResolvedValueOnce(readyContext)
      .mockResolvedValueOnce(createdContext)
      .mockResolvedValueOnce(createdContext)
    getAllWorkspaceWatchlistAssets.mockResolvedValueOnce([{ assetId: 99 }])

    await expect(createWorkspace(request)).resolves.toEqual({
      status: "created",
      workspace: secondaryWorkspace,
    })

    expect(fetchAuthenticated).toHaveBeenCalledWith(
      "/me/workspaces?requestId=66c4e5a5-88cc-44d7-a17b-59b5b3d6bb8b",
      {
        method: "POST",
        body: JSON.stringify({ name: "Research", assetIds: [12, 5] }),
      }
    )
    expect(fetchAuthenticated).toHaveBeenCalledOnce()
    expect(readWorkspaceContext).toHaveBeenCalledTimes(3)
    expect(getAllWorkspaceWatchlistAssets).not.toHaveBeenCalled()
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout")
  })

  it("reconciles a created workspace without requiring watchlist read permission", async () => {
    getCurrentDashboardEntry.mockResolvedValue({
      kind: "ready",
      profile: {
        permissions: ["workspace:read", "workspace:create", "watchlist:create"],
      },
    })
    fetchAuthenticated.mockResolvedValueOnce(secondaryWorkspace)
    readWorkspaceContext
      .mockResolvedValueOnce(createdContext)
      .mockResolvedValueOnce(createdContext)

    await expect(reconcileWorkspaceCreation(request)).resolves.toEqual({
      status: "created",
      workspace: secondaryWorkspace,
    })

    expect(getAllWorkspaceWatchlistAssets).not.toHaveBeenCalled()
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout")
  })

  it("replays the same request to verify the workspace after an uncertain response", async () => {
    fetchAuthenticated.mockResolvedValueOnce(secondaryWorkspace)
    readWorkspaceContext
      .mockResolvedValueOnce(createdContext)
      .mockResolvedValueOnce(createdContext)

    await expect(reconcileWorkspaceCreation(request)).resolves.toEqual({
      status: "created",
      workspace: secondaryWorkspace,
    })

    expect(fetchAuthenticated).toHaveBeenCalledWith(
      "/me/workspaces?requestId=66c4e5a5-88cc-44d7-a17b-59b5b3d6bb8b",
      {
        method: "POST",
        body: JSON.stringify({ name: "Research", assetIds: [12, 5] }),
      }
    )
    expect(fetchAuthenticated).toHaveBeenCalledOnce()
    expect(getAllWorkspaceWatchlistAssets).not.toHaveBeenCalled()
  })

  it("keeps an unsuccessful create replay uncertain instead of exposing an HTTP error", async () => {
    fetchAuthenticated.mockRejectedValueOnce(
      Object.assign(new Error("raw permission response"), { status: 403 })
    )

    await expect(reconcileWorkspaceCreation(request)).resolves.toEqual({
      status: "uncertain",
    })
    expect(fetchAuthenticated).toHaveBeenCalledOnce()
    expect(fetchAuthenticated).toHaveBeenCalledWith(
      "/me/workspaces?requestId=66c4e5a5-88cc-44d7-a17b-59b5b3d6bb8b",
      {
        method: "POST",
        body: JSON.stringify({ name: "Research", assetIds: [12, 5] }),
      }
    )
  })

  it.each([
    [400, "Workspace details are invalid or exceed the available limits."],
    [403, "Workspace access is missing."],
    [409, "Could not create workspace."],
  ])("uses safe localized copy for create HTTP %s", async (status, error) => {
    fetchAuthenticated.mockRejectedValueOnce(
      Object.assign(new Error("raw upstream response"), { status })
    )
    readWorkspaceContext.mockResolvedValueOnce(readyContext)

    await expect(createWorkspace(request)).resolves.toEqual({
      status: "failed",
      error,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it("confirms a replay without replacing a later current workspace", async () => {
    const createdButNotCurrent = {
      ...secondaryWorkspace,
      currentWorkspace: false,
    }
    const laterSelectionContext = {
      status: "ready",
      workspaces: [activeWorkspace, createdButNotCurrent],
      currentWorkspace: activeWorkspace,
    }
    fetchAuthenticated.mockResolvedValueOnce(createdButNotCurrent)
    readWorkspaceContext.mockResolvedValueOnce(laterSelectionContext)

    await expect(reconcileWorkspaceCreation(request)).resolves.toEqual({
      status: "created",
      workspace: createdButNotCurrent,
    })

    expect(fetchAuthenticated).toHaveBeenCalledOnce()
    expect(readWorkspaceContext).toHaveBeenCalledOnce()
    expect(getAllWorkspaceWatchlistAssets).not.toHaveBeenCalled()
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout")
  })

  it("keeps a later current workspace if the selection changes during readback", async () => {
    const createdButNotCurrent = {
      ...secondaryWorkspace,
      currentWorkspace: false,
    }
    const laterSelectionContext = {
      status: "ready",
      workspaces: [activeWorkspace, createdButNotCurrent],
      currentWorkspace: activeWorkspace,
    }
    fetchAuthenticated.mockResolvedValueOnce(secondaryWorkspace)
    readWorkspaceContext
      .mockResolvedValueOnce(readyContext)
      .mockResolvedValueOnce(createdContext)
      .mockResolvedValueOnce(laterSelectionContext)

    await expect(createWorkspace(request)).resolves.toEqual({
      status: "created",
      workspace: createdButNotCurrent,
    })

    expect(readWorkspaceContext).toHaveBeenCalledTimes(3)
    expect(getAllWorkspaceWatchlistAssets).not.toHaveBeenCalled()
  })

  it("does not create when the existing workspace context cannot be confirmed", async () => {
    readWorkspaceContext.mockResolvedValueOnce({
      status: "error",
      workspaces: [],
      currentWorkspace: null,
    })

    await expect(createWorkspace(request)).resolves.toEqual({
      status: "failed",
      error: "Could not create workspace.",
    })
    expect(fetchAuthenticated).not.toHaveBeenCalled()
  })

  it("requires both create permissions and validates a nonempty asset payload", async () => {
    getCurrentDashboardEntry.mockResolvedValueOnce({
      kind: "ready",
      profile: { permissions: ["workspace:read", "workspace:create"] },
    })

    await expect(createWorkspace(request)).resolves.toEqual({
      status: "failed",
      error: "Workspace access is missing.",
    })
    await expect(
      createWorkspace({ ...request, assetIds: [] })
    ).resolves.toEqual({
      status: "failed",
      error: "Could not create workspace.",
    })
    expect(fetchAuthenticated).not.toHaveBeenCalled()
  })
})

describe("workspace rename action", () => {
  const current: WorkspaceResponse = {
    ...workspace,
    id: 7,
    name: "Current",
    currentWorkspace: true,
  }
  const nonCurrent: WorkspaceResponse = {
    ...workspace,
    id: 8,
    currentWorkspace: false,
  }
  const renamed: WorkspaceResponse = { ...nonCurrent, name: "New research" }

  beforeEach(() => {
    fetchAuthenticated.mockReset()
    getServerDictionary.mockReset().mockResolvedValue({
      workspace: {
        updateError: "Could not update workspace.",
        nameRequired: "Please enter a workspace name.",
      },
    })
    getCurrentDashboardEntry.mockReset().mockResolvedValue({
      kind: "ready",
      profile: { permissions: ["workspace:read", "workspace:update"] },
    })
    readWorkspaceContext.mockReset()
    revalidatePath.mockReset()
  })

  it("updates and reads back the selected non-current ID without changing the current workspace", async () => {
    fetchAuthenticated.mockResolvedValueOnce(renamed)
    readWorkspaceContext
      .mockResolvedValueOnce({
        status: "ready",
        workspaces: [current, nonCurrent],
        currentWorkspace: current,
      })
      .mockResolvedValueOnce({
        status: "ready",
        workspaces: [current, renamed],
        currentWorkspace: current,
      })

    await expect(
      updateWorkspace(nonCurrent.id, { name: "New research" })
    ).resolves.toEqual({ success: true, data: renamed })

    expect(fetchAuthenticated).toHaveBeenCalledWith("/me/workspaces/8", {
      method: "PUT",
      body: JSON.stringify({ name: "New research" }),
    })
    expect(readWorkspaceContext).toHaveBeenCalledTimes(2)
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout")
  })

  it("rejects a response or readback for a different workspace and preserves the rename form", async () => {
    fetchAuthenticated.mockResolvedValueOnce({ ...renamed, id: 99 })
    readWorkspaceContext.mockResolvedValueOnce({
      status: "ready",
      workspaces: [current, nonCurrent],
      currentWorkspace: current,
    })

    await expect(
      updateWorkspace(nonCurrent.id, { name: "New research" })
    ).resolves.toEqual({ success: false, error: "Could not update workspace." })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it("rejects blank names and does not send an update", async () => {
    await expect(
      updateWorkspace(nonCurrent.id, { name: "   " })
    ).resolves.toEqual({
      success: false,
      error: "Please enter a workspace name.",
    })
    expect(fetchAuthenticated).not.toHaveBeenCalled()
  })

  it("returns a localized error when the rename request fails at the transport layer", async () => {
    readWorkspaceContext.mockResolvedValueOnce({
      status: "ready",
      workspaces: [current, nonCurrent],
      currentWorkspace: current,
    })
    fetchAuthenticated.mockRejectedValueOnce(new TypeError("fetch failed"))

    await expect(
      updateWorkspace(nonCurrent.id, { name: "New research" })
    ).resolves.toEqual({
      success: false,
      error: "Could not update workspace.",
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})
