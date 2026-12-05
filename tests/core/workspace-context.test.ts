import { beforeEach, describe, expect, it, vi } from "vitest"

const { getMyWorkspaces } = vi.hoisted(() => ({ getMyWorkspaces: vi.fn() }))

vi.mock("@/app/api/workspaces/action", () => ({ getMyWorkspaces }))

import type { Page } from "@/app/lib/definitions"
import { resolveWorkspaceContext } from "@/app/lib/workspaces/active"
import type { WorkspaceResponse } from "@/app/lib/workspaces/definitions"
import {
  loadWorkspaceDataForCurrentContext,
  readWorkspaceContext,
} from "@/app/lib/workspaces/current"

const firstWorkspace: WorkspaceResponse = {
  id: 1,
  name: "Workspace Alpha",
  currentWorkspace: true,
  createdDate: "2026-01-01T00:00:00Z",
  lastModifiedDate: "2026-01-01T00:00:00Z",
}

const secondWorkspace: WorkspaceResponse = {
  ...firstWorkspace,
  id: 2,
  name: "Workspace Beta",
  currentWorkspace: false,
}

function workspacePage(
  content: WorkspaceResponse[],
  options: {
    number?: number
    totalPages?: number
    totalElements?: number
    last?: boolean
  } = {}
): Page<WorkspaceResponse> {
  const number = options.number ?? 0
  const totalPages = options.totalPages ?? 1
  const totalElements = options.totalElements ?? content.length

  return {
    content,
    pageable: {
      pageNumber: number,
      pageSize: 2000,
      offset: number * 2000,
      paged: true,
      unpaged: false,
    },
    last: options.last ?? true,
    totalElements,
    totalPages,
    size: 2000,
    number,
    first: number === 0,
    numberOfElements: content.length,
    empty: content.length === 0,
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise
  })
  return { promise, resolve }
}

describe("readWorkspaceContext", () => {
  beforeEach(() => getMyWorkspaces.mockReset())

  it("does not read the list without workspace:read", async () => {
    await expect(readWorkspaceContext(false)).resolves.toMatchObject({
      status: "denied",
      workspaces: [],
      currentWorkspace: null,
    })
    expect(getMyWorkspaces).not.toHaveBeenCalled()
  })

  it("reports an empty result only after a complete successful response", async () => {
    getMyWorkspaces.mockResolvedValueOnce(workspacePage([], { totalPages: 0 }))

    await expect(readWorkspaceContext(true)).resolves.toMatchObject({
      status: "empty",
      workspaces: [],
      currentWorkspace: null,
    })
  })

  it("loads every reported page before resolving the current workspace", async () => {
    const firstPage = workspacePage(
      [
        { ...firstWorkspace, currentWorkspace: false },
        ...Array.from({ length: 1999 }, (_, index) => ({
          ...secondWorkspace,
          id: index + 2,
          currentWorkspace: false,
        })),
      ],
      { totalPages: 2, totalElements: 2001, last: false }
    )
    const lastWorkspace = {
      ...secondWorkspace,
      id: 2001,
      currentWorkspace: true,
    }
    const secondPage = workspacePage([lastWorkspace], {
      number: 1,
      totalPages: 2,
      totalElements: 2001,
    })
    getMyWorkspaces
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce(secondPage)

    const result = await readWorkspaceContext(true)

    expect(result.status).toBe("ready")
    expect(result.currentWorkspace).toEqual(lastWorkspace)
    expect(result.workspaces).toHaveLength(2001)
    expect(getMyWorkspaces).toHaveBeenNthCalledWith(1, {
      filter: "",
      page: 0,
      size: 2000,
      sort: [{ field: "id", direction: "asc" }],
    })
    expect(getMyWorkspaces).toHaveBeenNthCalledWith(2, {
      filter: "",
      page: 1,
      size: 2000,
      sort: [{ field: "id", direction: "asc" }],
    })
  })

  it("does not treat a partial page result as empty or ready", async () => {
    getMyWorkspaces
      .mockResolvedValueOnce(
        workspacePage([firstWorkspace], {
          totalPages: 2,
          totalElements: 2,
          last: false,
        })
      )
      .mockResolvedValueOnce(
        workspacePage([], {
          number: 1,
          totalPages: 2,
          totalElements: 2,
        })
      )

    await expect(readWorkspaceContext(true)).resolves.toMatchObject({
      status: "error",
      workspaces: [],
      currentWorkspace: null,
    })
  })

  it("distinguishes a permission response from a transport failure", async () => {
    getMyWorkspaces.mockRejectedValueOnce(
      Object.assign(new Error("forbidden"), { status: 403 })
    )
    await expect(readWorkspaceContext(true)).resolves.toMatchObject({
      status: "denied",
    })

    getMyWorkspaces.mockRejectedValueOnce(new Error("unavailable"))
    await expect(readWorkspaceContext(true)).resolves.toMatchObject({
      status: "error",
    })
  })

  it("reads the account's newly saved current workspace on a fresh load", async () => {
    getMyWorkspaces
      .mockResolvedValueOnce(workspacePage([firstWorkspace, secondWorkspace]))
      .mockResolvedValueOnce(
        workspacePage([
          { ...firstWorkspace, currentWorkspace: false },
          { ...secondWorkspace, currentWorkspace: true },
        ])
      )

    const firstRead = await readWorkspaceContext(true)
    const secondRead = await readWorkspaceContext(true)

    expect(firstRead.currentWorkspace?.id).toBe(firstWorkspace.id)
    expect(secondRead.currentWorkspace?.id).toBe(secondWorkspace.id)
  })

  it("drops an A-scoped response that finishes after the current workspace changes to B", async () => {
    const initialContext = resolveWorkspaceContext([
      firstWorkspace,
      secondWorkspace,
    ])
    expect(initialContext.currentWorkspace?.id).toBe(firstWorkspace.id)

    const lateResponse = deferred<{ workspaceId: number; summary: string }>()
    const loadData = vi.fn(() => lateResponse.promise)
    let latestWorkspaces = [firstWorkspace, secondWorkspace]
    getMyWorkspaces.mockImplementation(async () =>
      workspacePage(latestWorkspaces)
    )

    const resultPromise = loadWorkspaceDataForCurrentContext(
      firstWorkspace.id,
      true,
      loadData
    )

    expect(getMyWorkspaces).not.toHaveBeenCalled()
    latestWorkspaces = [
      { ...firstWorkspace, currentWorkspace: false },
      { ...secondWorkspace, currentWorkspace: true },
    ]
    lateResponse.resolve({
      workspaceId: firstWorkspace.id,
      summary: "Private data for workspace A",
    })

    await expect(resultPromise).resolves.toEqual({ status: "changed" })
    expect(getMyWorkspaces).toHaveBeenCalledOnce()
  })
})
