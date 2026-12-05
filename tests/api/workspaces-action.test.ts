import { beforeEach, describe, expect, it, vi } from "vitest"

const { fetchAuthenticated, getServerDictionary, revalidatePath } = vi.hoisted(
  () => ({
    fetchAuthenticated: vi.fn(),
    getServerDictionary: vi.fn(),
    revalidatePath: vi.fn(),
  })
)

vi.mock("@/app/api/auth/action", () => ({ fetchAuthenticated }))
vi.mock("@/app/lib/i18n/server", () => ({ getServerDictionary }))
vi.mock("next/cache", () => ({ revalidatePath }))

import { setCurrentWorkspace } from "@/app/api/workspaces/action"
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
