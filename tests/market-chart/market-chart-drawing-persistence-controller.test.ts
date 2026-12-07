import { describe, expect, it, vi } from "vitest"

import type {
  MarketChartDrawingData,
  MarketChartDrawingResponse,
  MarketChartDrawingSetResponse,
} from "@/app/lib/market-charts/definitions"
import {
  MarketChartDrawingPersistenceQueue,
  type MarketChartDrawingActionResult,
  type MarketChartDrawingPersistenceActions,
} from "@/app/[lang]/(main)/market-charts/market-chart-drawing-persistence"

const context = { workspaceId: 7, assetId: 11, timeframe: "1h" as const }
const data: MarketChartDrawingData = {
  tool: "trend-line",
  points: [
    { timestamp: 1_700_000_000_000, price: 100 },
    { timestamp: 1_700_000_060_000, price: 105 },
  ],
  style: { color: "blue", size: 2 },
}

function makeDrawing(
  id: string,
  version: number,
  drawingData = data,
  createRequestId: string | null = null
): MarketChartDrawingResponse {
  return {
    id,
    version,
    data: drawingData,
    createRequestId,
  } as MarketChartDrawingResponse
}

function makeSet(
  revision: number,
  drawings: MarketChartDrawingResponse[] = []
): MarketChartDrawingSetResponse {
  return { revision, drawings }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve: (value: T) => resolve(value) }
}

function makeQueue(
  overrides: Partial<MarketChartDrawingPersistenceActions> = {},
  requestIds = ["request-1", "request-2", "request-3"]
) {
  const actions: MarketChartDrawingPersistenceActions = {
    load: vi.fn(async () => ({ success: true as const, data: makeSet(0) })),
    create: vi.fn(async () => ({
      success: true as const,
      data: { drawingId: "drawing-1", version: 1, revision: 1 },
    })),
    update: vi.fn(async () => ({
      success: true as const,
      data: { drawingId: "drawing-1", version: 2, revision: 2 },
    })),
    delete: vi.fn(async () => ({
      success: true as const,
      data: { revision: 3 },
    })),
    clear: vi.fn(async () => ({
      success: true as const,
      data: { revision: 4 },
    })),
    ...overrides,
  }
  const onMetadataChange = vi.fn()
  const onReplaceDrawing = vi.fn()
  let requestIndex = 0
  const queue = new MarketChartDrawingPersistenceQueue(
    context,
    actions,
    { onMetadataChange, onReplaceDrawing },
    () => requestIds[requestIndex++] ?? `request-${requestIndex}`
  )

  return { actions, onMetadataChange, onReplaceDrawing, queue }
}

describe("market chart drawing save queue", () => {
  it("hydrates the active queue when the mount effect is cleaned up and replayed", async () => {
    const older =
      deferred<MarketChartDrawingActionResult<MarketChartDrawingSetResponse>>()
    const drawing = makeDrawing("drawing-1", 1)
    const { queue } = makeQueue({
      load: vi
        .fn()
        .mockReturnValueOnce(older.promise)
        .mockResolvedValueOnce({ success: true, data: makeSet(2, [drawing]) }),
    })

    const firstLoad = queue.load()
    queue.dispose()
    queue.activate()
    await queue.load()

    older.resolve({ success: true, data: makeSet(1) })
    await firstLoad
    expect(queue.getSnapshot()).toMatchObject({
      loadState: "ready",
      revision: 2,
      drawings: [drawing],
      hydrationVersion: 1,
      hasSavedChanges: false,
    })

    queue.save("new-overlay", data, null)
    await vi.waitFor(() =>
      expect(queue.getSnapshot()).toMatchObject({
        hasSavedChanges: true,
        isSaving: false,
      })
    )
  })

  it("keeps chart loading independent from a failed drawing load and retries it", async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce({ success: false as const, error: "offline" })
      .mockResolvedValueOnce({ success: true as const, data: makeSet(6) })
    const { queue } = makeQueue({ load })

    await queue.load()
    expect(queue.getSnapshot()).toMatchObject({
      loadState: "error",
      loadError: "offline",
    })

    await queue.load()
    expect(queue.getSnapshot()).toMatchObject({
      loadState: "ready",
      revision: 6,
      hydrationVersion: 1,
    })
  })

  it("ignores an older load response when a newer reload has completed", async () => {
    const older =
      deferred<MarketChartDrawingActionResult<MarketChartDrawingSetResponse>>()
    const newer =
      deferred<MarketChartDrawingActionResult<MarketChartDrawingSetResponse>>()
    const load = vi
      .fn()
      .mockReturnValueOnce(older.promise)
      .mockReturnValueOnce(newer.promise)
    const { queue } = makeQueue({ load })

    const firstLoad = queue.load()
    const secondLoad = queue.load()
    newer.resolve({ success: true, data: makeSet(8) })
    await secondLoad
    older.resolve({ success: true, data: makeSet(4) })
    await firstLoad

    expect(queue.getSnapshot()).toMatchObject({
      loadState: "ready",
      revision: 8,
      hydrationVersion: 1,
    })
  })

  it("deduplicates drawing-changed revisions and only applies a set caught up to the latest revision", async () => {
    const older =
      deferred<MarketChartDrawingActionResult<MarketChartDrawingSetResponse>>()
    const behindLatest =
      deferred<MarketChartDrawingActionResult<MarketChartDrawingSetResponse>>()
    const latest =
      deferred<MarketChartDrawingActionResult<MarketChartDrawingSetResponse>>()
    const saved = makeDrawing("drawing-1", 1)
    const load = vi
      .fn()
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(1, [saved]),
      })
      .mockReturnValueOnce(older.promise)
      .mockReturnValueOnce(behindLatest.promise)
      .mockReturnValueOnce(latest.promise)
    const { actions, queue } = makeQueue({ load })
    await queue.load()

    const revisionTwo = { ...context, revision: 2 }
    expect(queue.acceptChangedDrawing(revisionTwo)).toBe(true)
    expect(queue.acceptChangedDrawing(revisionTwo)).toBe(false)
    expect(queue.acceptChangedDrawing({ ...context, revision: 3 })).toBe(true)
    expect(queue.acceptChangedDrawing({ ...context, revision: 2 })).toBe(false)
    expect(
      queue.acceptChangedDrawing({ ...context, assetId: 12, revision: 4 })
    ).toBe(false)

    behindLatest.resolve({ success: true, data: makeSet(2, [saved]) })
    await vi.waitFor(() => expect(actions.load).toHaveBeenCalledTimes(4))
    latest.resolve({ success: true, data: makeSet(3) })
    await vi.waitFor(() =>
      expect(queue.getSnapshot()).toMatchObject({
        revision: 3,
        drawings: [],
      })
    )

    older.resolve({ success: true, data: makeSet(2, [saved]) })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(queue.getSnapshot()).toMatchObject({
      revision: 3,
      drawings: [],
    })
  })

  it("catches up when a local save response is newer than an unhandled remote change", async () => {
    const drawingX = makeDrawing("drawing-x", 1)
    const drawingY = makeDrawing("drawing-y", 1)
    const updatedX = makeDrawing("drawing-x", 2, {
      ...data,
      style: { color: "rose", size: 3 },
    })
    const updatedY = makeDrawing("drawing-y", 2, {
      ...data,
      style: { color: "emerald", size: 4 },
    })
    const updateResponse = deferred<
      MarketChartDrawingActionResult<{
        drawingId: string
        version: number
        revision: number
      }>
    >()
    const load = vi
      .fn()
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(1, [drawingX, drawingY]),
      })
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(3, [updatedX, updatedY]),
      })
    const update = vi.fn(() => updateResponse.promise)
    const { queue } = makeQueue({ load, update })
    await queue.load()

    queue.save(
      "overlay-x",
      { ...data, style: { color: "rose", size: 3 } },
      {
        drawingId: drawingX.id,
        version: drawingX.version,
      }
    )
    await vi.waitFor(() => expect(update).toHaveBeenCalledOnce())
    updateResponse.resolve({
      success: true,
      data: { drawingId: drawingX.id, version: updatedX.version, revision: 3 },
    })
    await vi.waitFor(() =>
      expect(queue.getSnapshot()).toMatchObject({
        revision: 3,
        hasUnsavedChanges: false,
      })
    )

    expect(queue.acceptChangedDrawing({ ...context, revision: 2 })).toBe(true)
    await vi.waitFor(() =>
      expect(queue.getSnapshot().drawings).toContainEqual(updatedY)
    )
    expect(queue.getSnapshot().drawings).toContainEqual(updatedX)
    expect(load).toHaveBeenCalledTimes(2)
  })

  it("keeps a newer remote deletion when an older local update succeeds", async () => {
    const drawingX = makeDrawing("drawing-x", 1)
    const drawingY = makeDrawing("drawing-y", 1)
    const updatedY = makeDrawing("drawing-y", 2, {
      ...data,
      style: { color: "emerald", size: 4 },
    })
    const localData = {
      ...data,
      style: { color: "rose" as const, size: 3 as const },
    }
    const updateResponse = deferred<
      MarketChartDrawingActionResult<{
        drawingId: string
        version: number
        revision: number
      }>
    >()
    const load = vi
      .fn()
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(1, [drawingX, drawingY]),
      })
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(3, [updatedY]),
      })
    const update = vi.fn(() => updateResponse.promise)
    const { queue } = makeQueue({ load, update })
    await queue.load()

    queue.save("overlay-x", localData, {
      drawingId: drawingX.id,
      version: drawingX.version,
    })
    await vi.waitFor(() => expect(update).toHaveBeenCalledOnce())

    expect(queue.acceptChangedDrawing({ ...context, revision: 3 })).toBe(true)
    await vi.waitFor(() => expect(queue.getSnapshot().revision).toBe(3))

    updateResponse.resolve({
      success: true,
      data: { drawingId: drawingX.id, version: 2, revision: 2 },
    })
    await vi.waitFor(() =>
      expect(queue.getSnapshot().conflict).toMatchObject({
        overlayId: "overlay-x",
        drawingId: drawingX.id,
        localData,
        latestDrawing: null,
        latestLoaded: true,
      })
    )

    await queue.resolveConflict("overlay-x", "use-latest")
    expect(queue.getSnapshot()).toMatchObject({
      revision: 3,
      drawings: [updatedY],
      hasUnsavedChanges: false,
    })
  })

  it("reconciles an older update already present in a newer drawing set", async () => {
    const drawingX = makeDrawing("drawing-x", 1)
    const drawingY = makeDrawing("drawing-y", 1)
    const localData = {
      ...data,
      style: { color: "rose" as const, size: 3 as const },
    }
    const updatedX = makeDrawing(drawingX.id, 2, localData)
    const updatedY = makeDrawing("drawing-y", 2, {
      ...data,
      style: { color: "emerald", size: 4 },
    })
    const updateResponse = deferred<
      MarketChartDrawingActionResult<{
        drawingId: string
        version: number
        revision: number
      }>
    >()
    const load = vi
      .fn()
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(1, [drawingX, drawingY]),
      })
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(3, [updatedX, updatedY]),
      })
    const update = vi.fn(() => updateResponse.promise)
    const { queue } = makeQueue({ load, update })
    await queue.load()

    queue.save("overlay-x", localData, {
      drawingId: drawingX.id,
      version: drawingX.version,
    })
    await vi.waitFor(() => expect(update).toHaveBeenCalledOnce())
    expect(queue.acceptChangedDrawing({ ...context, revision: 3 })).toBe(true)
    await vi.waitFor(() => expect(queue.getSnapshot().revision).toBe(3))

    updateResponse.resolve({
      success: true,
      data: { drawingId: drawingX.id, version: 2, revision: 2 },
    })
    await vi.waitFor(() =>
      expect(queue.getSnapshot()).toMatchObject({
        revision: 3,
        drawings: [updatedX, updatedY],
        hasUnsavedChanges: false,
        conflict: null,
      })
    )
  })

  it("keeps a newer remote drawing when an older local delete succeeds", async () => {
    const drawing = makeDrawing("drawing-x", 1)
    const updated = makeDrawing("drawing-x", 3, {
      ...data,
      style: { color: "emerald", size: 4 },
    })
    const deleteResponse =
      deferred<MarketChartDrawingActionResult<{ revision: number }>>()
    const load = vi
      .fn()
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(1, [drawing]),
      })
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(3, [updated]),
      })
    const remove = vi.fn(() => deleteResponse.promise)
    const { queue } = makeQueue({ load, delete: remove })
    await queue.load()

    queue.remove("overlay-x", data, {
      drawingId: drawing.id,
      version: drawing.version,
    })
    await vi.waitFor(() => expect(remove).toHaveBeenCalledOnce())

    expect(queue.acceptChangedDrawing({ ...context, revision: 3 })).toBe(true)
    await vi.waitFor(() => expect(queue.getSnapshot().revision).toBe(3))

    deleteResponse.resolve({ success: true, data: { revision: 2 } })
    await vi.waitFor(() =>
      expect(queue.getSnapshot().conflict).toMatchObject({
        overlayId: "overlay-x",
        drawingId: drawing.id,
        localData: null,
        latestDrawing: updated,
        latestLoaded: true,
        isDeletion: true,
      })
    )

    await queue.resolveConflict("overlay-x", "use-latest")
    expect(queue.getSnapshot()).toMatchObject({
      revision: 3,
      drawings: [updated],
      hasUnsavedChanges: false,
    })
  })

  it("merges a created event that arrives while the initial set is loading", async () => {
    const drawing = makeDrawing("00000000-0000-4000-8000-000000000002", 1)
    const initialLoad =
      deferred<MarketChartDrawingActionResult<MarketChartDrawingSetResponse>>()
    const load = vi
      .fn()
      .mockReturnValueOnce(initialLoad.promise)
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(1, [drawing]),
      })
    const { queue } = makeQueue({ load })
    const pendingLoad = queue.load()

    queue.acceptCreatedDrawing({ ...context, revision: 1, drawing })
    initialLoad.resolve({ success: true, data: makeSet(0) })
    await pendingLoad

    expect(load).toHaveBeenCalledTimes(2)
    expect(queue.getSnapshot()).toMatchObject({
      loadState: "ready",
      revision: 1,
      drawings: [drawing],
    })
  })

  it("confirms conversation drawings from the saved set and deduplicates concurrent results and SSE", async () => {
    const drawing = makeDrawing("00000000-0000-4000-8000-000000000012", 1)
    const initialLoad =
      deferred<MarketChartDrawingActionResult<MarketChartDrawingSetResponse>>()
    const currentLoad =
      deferred<MarketChartDrawingActionResult<MarketChartDrawingSetResponse>>()
    const load = vi
      .fn()
      .mockReturnValueOnce(initialLoad.promise)
      .mockReturnValueOnce(currentLoad.promise)
    const { actions, queue } = makeQueue({ load })
    const pendingLoad = queue.load()

    const refresh = queue.refreshFromConversationResult([drawing])
    await queue.refreshFromConversationResult([drawing])
    expect(load).toHaveBeenCalledTimes(2)
    expect(queue.getSnapshot().drawings).toEqual([])
    initialLoad.resolve({ success: true, data: makeSet(0) })
    await pendingLoad
    expect(queue.getSnapshot().drawings).toEqual([])

    expect(
      queue.acceptCreatedDrawing({ ...context, revision: 1, drawing })
    ).toBe(true)
    currentLoad.resolve({ success: true, data: makeSet(1, [drawing]) })
    await refresh
    expect(queue.getSnapshot()).toMatchObject({
      revision: 1,
      drawings: [drawing],
    })
    expect(
      queue.acceptCreatedDrawing({ ...context, revision: 1, drawing })
    ).toBe(false)
    await queue.refreshFromConversationResult([drawing])
    expect(load).toHaveBeenCalledTimes(2)
    expect(actions.create).not.toHaveBeenCalled()
  })

  it("cannot resurrect a deleted drawing when an old conversation result is restored", async () => {
    const drawing = makeDrawing("00000000-0000-4000-8000-000000000012", 1)
    const lateReload =
      deferred<MarketChartDrawingActionResult<MarketChartDrawingSetResponse>>()
    const load = vi
      .fn()
      .mockResolvedValueOnce({ success: true, data: makeSet(1, [drawing]) })
      .mockResolvedValueOnce({ success: true, data: makeSet(2) })
      .mockReturnValueOnce(lateReload.promise)
      .mockResolvedValueOnce({ success: true, data: makeSet(2) })
    const { actions, queue } = makeQueue({ load })
    await queue.load()
    await queue.load()
    expect(queue.getSnapshot().drawings).toEqual([])

    const refresh = queue.refreshFromConversationResult([drawing])
    expect(queue.getSnapshot().drawings).toEqual([])
    lateReload.resolve({ success: true, data: makeSet(1, [drawing]) })
    await refresh

    expect(queue.getSnapshot()).toMatchObject({ revision: 2, drawings: [] })
    expect(load).toHaveBeenCalledTimes(4)
    expect(actions.create).not.toHaveBeenCalled()
  })

  it("deduplicates a local create event and preserves the newer set revision", async () => {
    const drawing = makeDrawing(
      "00000000-0000-4000-8000-000000000003",
      1,
      data,
      "request-1"
    )
    const createResponse = deferred<
      MarketChartDrawingActionResult<{
        drawingId: string
        version: number
        revision: number
      }>
    >()
    const create = vi.fn(() => createResponse.promise)
    const { queue } = makeQueue({ create })

    queue.save("overlay-local", data, null)
    queue.acceptCreatedDrawing({ ...context, revision: 2, drawing })
    expect(queue.getSnapshot().drawings).toEqual([drawing])
    const hydrationVersion = queue.getSnapshot().hydrationVersion
    expect(
      queue.acceptCreatedDrawing({ ...context, revision: 2, drawing })
    ).toBe(false)

    createResponse.resolve({
      success: true,
      data: { drawingId: drawing.id, version: drawing.version, revision: 1 },
    })
    await vi.waitFor(() =>
      expect(queue.getSnapshot().hasUnsavedChanges).toBe(false)
    )

    expect(queue.getSnapshot().drawings).toEqual([drawing])
    expect(queue.getSnapshot().revision).toBe(2)
    expect(queue.getSnapshot().hydrationVersion).toBe(hydrationVersion + 1)
  })

  it("correlates a late local create event before catching up on its older revision", async () => {
    const localDrawing = makeDrawing(
      "00000000-0000-4000-8000-000000000010",
      1,
      data,
      "request-1"
    )
    const remoteDrawing = makeDrawing(
      "00000000-0000-4000-8000-000000000011",
      1,
      {
        ...data,
        style: { color: "red", size: 2 },
      }
    )
    const catchUp =
      deferred<MarketChartDrawingActionResult<MarketChartDrawingSetResponse>>()
    const createResponse = deferred<
      MarketChartDrawingActionResult<{
        drawingId: string
        version: number
        revision: number
      }>
    >()
    const load = vi
      .fn()
      .mockResolvedValueOnce({ success: true as const, data: makeSet(0) })
      .mockReturnValueOnce(catchUp.promise)
    const create = vi.fn(() => createResponse.promise)
    const { onMetadataChange, queue } = makeQueue({ load, create })

    await queue.load()
    queue.save("overlay-local", data, null)
    queue.acceptCreatedDrawing({
      ...context,
      revision: 2,
      drawing: remoteDrawing,
    })

    expect(
      queue.acceptCreatedDrawing({
        ...context,
        revision: 1,
        drawing: localDrawing,
      })
    ).toBe(false)
    expect(onMetadataChange).toHaveBeenCalledWith("overlay-local", {
      drawingId: localDrawing.id,
      version: localDrawing.version,
    })
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2))

    catchUp.resolve({
      success: true,
      data: makeSet(2, [localDrawing, remoteDrawing]),
    })
    await vi.waitFor(() =>
      expect(queue.getSnapshot().drawings).toEqual([
        localDrawing,
        remoteDrawing,
      ])
    )

    createResponse.resolve({
      success: true,
      data: {
        drawingId: localDrawing.id,
        version: localDrawing.version,
        revision: 1,
      },
    })
    await vi.waitFor(() =>
      expect(queue.getSnapshot().hasUnsavedChanges).toBe(false)
    )
    expect(onMetadataChange).toHaveBeenCalledWith("overlay-local", {
      drawingId: localDrawing.id,
      version: localDrawing.version,
    })
    expect(queue.getSnapshot().drawings).toHaveLength(2)
  })

  it("correlates a pending create from its request ID in catch-up", async () => {
    const localDrawing = makeDrawing(
      "00000000-0000-4000-8000-000000000012",
      1,
      data,
      "request-1"
    )
    const olderRemoteDrawing = makeDrawing(
      "00000000-0000-4000-8000-000000000013",
      1,
      { ...data, style: { color: "emerald", size: 2 } }
    )
    const newerRemoteDrawing = makeDrawing(
      "00000000-0000-4000-8000-000000000014",
      1,
      { ...data, style: { color: "orange", size: 2 } }
    )
    const createResponse = deferred<
      MarketChartDrawingActionResult<{
        drawingId: string
        version: number
        revision: number
      }>
    >()
    const load = vi
      .fn()
      .mockResolvedValueOnce({ success: true as const, data: makeSet(0) })
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(3, [
          localDrawing,
          olderRemoteDrawing,
          newerRemoteDrawing,
        ]),
      })
    const create = vi.fn(() => createResponse.promise)
    const { onMetadataChange, queue } = makeQueue({ load, create })

    await queue.load()
    queue.save("overlay-local", data, null)
    expect(
      queue.acceptCreatedDrawing({
        ...context,
        revision: 3,
        drawing: newerRemoteDrawing,
      })
    ).toBe(true)
    expect(
      queue.acceptCreatedDrawing({
        ...context,
        revision: 2,
        drawing: olderRemoteDrawing,
      })
    ).toBe(false)

    await vi.waitFor(() => {
      expect(load).toHaveBeenCalledTimes(2)
      expect(queue.getSnapshot().drawings).toEqual([
        localDrawing,
        olderRemoteDrawing,
        newerRemoteDrawing,
      ])
    })
    const hydrationVersion = queue.getSnapshot().hydrationVersion

    expect(
      queue.acceptCreatedDrawing({
        ...context,
        revision: 1,
        drawing: localDrawing,
      })
    ).toBe(false)
    expect(onMetadataChange).toHaveBeenCalledWith("overlay-local", {
      drawingId: localDrawing.id,
      version: localDrawing.version,
    })
    expect(queue.getSnapshot().hydrationVersion).toBe(hydrationVersion)

    createResponse.resolve({
      success: true,
      data: {
        drawingId: localDrawing.id,
        version: localDrawing.version,
        revision: 1,
      },
    })
    await vi.waitFor(() =>
      expect(queue.getSnapshot().hasUnsavedChanges).toBe(false)
    )
    expect(onMetadataChange).toHaveBeenCalledWith("overlay-local", {
      drawingId: localDrawing.id,
      version: localDrawing.version,
    })
    expect(queue.getSnapshot().drawings).toHaveLength(3)
  })

  it("keeps equal-data catch-up records distinct until the POST identifies the local create", async () => {
    const remoteDrawing = makeDrawing(
      "00000000-0000-4000-8000-000000000015",
      1,
      data,
      "request-remote"
    )
    const localDrawing = makeDrawing(
      "00000000-0000-4000-8000-000000000017",
      1,
      data,
      "request-1"
    )
    const catchUp =
      deferred<MarketChartDrawingActionResult<MarketChartDrawingSetResponse>>()
    const createResponse = deferred<
      MarketChartDrawingActionResult<{
        drawingId: string
        version: number
        revision: number
      }>
    >()
    const load = vi
      .fn()
      .mockResolvedValueOnce({ success: true as const, data: makeSet(0) })
      .mockReturnValueOnce(catchUp.promise)
    const create = vi.fn(() => createResponse.promise)
    const { onMetadataChange, queue } = makeQueue({ load, create })

    await queue.load()
    queue.save("overlay-local", data, null)
    const catchUpLoad = queue.load({ hydrate: false, silent: true })
    catchUp.resolve({ success: true, data: makeSet(1, [remoteDrawing]) })
    await catchUpLoad

    expect(onMetadataChange).not.toHaveBeenCalled()
    expect(queue.getSnapshot()).toMatchObject({
      drawings: [remoteDrawing],
      hasUnsavedChanges: true,
      isSaving: true,
    })

    createResponse.resolve({
      success: true,
      data: {
        drawingId: localDrawing.id,
        version: localDrawing.version,
        revision: 1,
      },
    })
    await vi.waitFor(() =>
      expect(queue.getSnapshot().hasUnsavedChanges).toBe(false)
    )

    expect(onMetadataChange).toHaveBeenCalledWith("overlay-local", {
      drawingId: localDrawing.id,
      version: localDrawing.version,
    })
    expect(queue.getSnapshot().drawings).toEqual([remoteDrawing, localDrawing])
  })

  it("keeps an equal-data remote drawing visible while deleting a pending local create", async () => {
    const remoteDrawing = makeDrawing(
      "00000000-0000-4000-8000-000000000016",
      1,
      data,
      "request-remote"
    )
    const localDrawing = makeDrawing(
      "00000000-0000-4000-8000-000000000018",
      1,
      data,
      "request-1"
    )
    const createResponse = deferred<
      MarketChartDrawingActionResult<{
        drawingId: string
        version: number
        revision: number
      }>
    >()
    const load = vi
      .fn()
      .mockResolvedValueOnce({ success: true as const, data: makeSet(0) })
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(1, [remoteDrawing]),
      })
    const create = vi.fn(() => createResponse.promise)
    const remove = vi.fn(async () => ({
      success: true as const,
      data: { revision: 2 },
    }))
    const { onMetadataChange, queue } = makeQueue({
      load,
      create,
      delete: remove,
    })

    await queue.load()
    queue.save("overlay-local", data, null)
    queue.remove("overlay-local", data, null)
    expect(queue.getSnapshot().drawings).toEqual([])

    queue.acceptCreatedDrawing({
      ...context,
      revision: 1,
      drawing: remoteDrawing,
    })
    expect(queue.getSnapshot().drawings).toEqual([remoteDrawing])

    await queue.load({ hydrate: false, silent: true })
    expect(onMetadataChange).not.toHaveBeenCalled()
    expect(queue.getSnapshot()).toMatchObject({
      drawings: [remoteDrawing],
      hasUnsavedChanges: true,
      isSaving: true,
    })

    createResponse.resolve({
      success: true,
      data: {
        drawingId: localDrawing.id,
        version: localDrawing.version,
        revision: 1,
      },
    })
    await vi.waitFor(() => {
      expect(remove).toHaveBeenCalledOnce()
      expect(queue.getSnapshot().hasUnsavedChanges).toBe(false)
    })

    expect(onMetadataChange).toHaveBeenCalledWith("overlay-local", {
      drawingId: localDrawing.id,
      version: localDrawing.version,
    })
    expect(remove).toHaveBeenCalledWith(
      expect.objectContaining({ drawingId: localDrawing.id })
    )
    expect(queue.getSnapshot().drawings).toEqual([remoteDrawing])
  })

  it("reconciles out-of-order create events and does not restore a later deletion", async () => {
    const olderDrawing = makeDrawing("00000000-0000-4000-8000-000000000008", 1)
    const newerDrawing = makeDrawing("00000000-0000-4000-8000-000000000009", 1)
    const load = vi
      .fn()
      .mockResolvedValueOnce({ success: true as const, data: makeSet(0) })
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(2, [olderDrawing, newerDrawing]),
      })
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(3, [newerDrawing]),
      })
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(3, [newerDrawing]),
      })
    const { queue } = makeQueue({ load })

    await queue.load()
    expect(
      queue.acceptCreatedDrawing({
        ...context,
        revision: 2,
        drawing: newerDrawing,
      })
    ).toBe(true)
    expect(queue.getSnapshot().drawings).toEqual([newerDrawing])

    expect(
      queue.acceptCreatedDrawing({
        ...context,
        revision: 1,
        drawing: olderDrawing,
      })
    ).toBe(false)
    await vi.waitFor(() =>
      expect(queue.getSnapshot().drawings).toEqual([olderDrawing, newerDrawing])
    )

    await queue.load({ hydrate: false, silent: true })
    expect(queue.getSnapshot().drawings).toEqual([newerDrawing])
    expect(
      queue.acceptCreatedDrawing({
        ...context,
        revision: 1,
        drawing: olderDrawing,
      })
    ).toBe(false)
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(4))
    expect(queue.getSnapshot().drawings).toEqual([newerDrawing])
  })

  it("does not apply an old chart response or event after the queue is disposed", async () => {
    const drawing = makeDrawing("00000000-0000-4000-8000-000000000004", 1)
    const pendingLoad =
      deferred<MarketChartDrawingActionResult<MarketChartDrawingSetResponse>>()
    const { queue } = makeQueue({ load: vi.fn(() => pendingLoad.promise) })
    const load = queue.load()

    queue.dispose()
    expect(
      queue.acceptCreatedDrawing({ ...context, revision: 1, drawing })
    ).toBe(false)
    pendingLoad.resolve({ success: true, data: makeSet(1, [drawing]) })
    await load

    expect(queue.getSnapshot()).toMatchObject({
      revision: null,
      drawings: [],
      hydrationVersion: 0,
    })
  })

  it("silently reconciles a set without overwriting unsaved edits or restoring a local delete", async () => {
    const original = makeDrawing("00000000-0000-4000-8000-000000000005", 1)
    const locallyDeleted = makeDrawing(
      "00000000-0000-4000-8000-000000000006",
      1
    )
    const remote = makeDrawing("00000000-0000-4000-8000-000000000007", 1)
    const latestOriginal = makeDrawing(original.id, 2, {
      ...data,
      style: { color: "rose", size: 4 },
    })
    const load = vi
      .fn()
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(2, [original, locallyDeleted]),
      })
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(4, [latestOriginal, locallyDeleted, remote]),
      })
    const { queue } = makeQueue({
      load,
      update: vi.fn(async () => ({
        success: false as const,
        error: "offline",
      })),
      delete: vi.fn(async () => ({
        success: false as const,
        error: "offline",
      })),
    })
    await queue.load()
    const localEdit = {
      ...data,
      style: { color: "amber" as const, size: 5 as const },
    }

    queue.save("overlay-edited", localEdit, {
      drawingId: original.id,
      version: original.version,
    })
    queue.remove("overlay-deleted", locallyDeleted.data, {
      drawingId: locallyDeleted.id,
      version: locallyDeleted.version,
    })
    await vi.waitFor(() =>
      expect(queue.getSnapshot().hasUnsavedChanges).toBe(true)
    )

    await queue.load({ hydrate: false, silent: true })

    expect(queue.getSnapshot()).toMatchObject({
      loadState: "ready",
      revision: 4,
      hasUnsavedChanges: true,
      drawings: [{ id: original.id, version: 1, data: localEdit }, remote],
    })
  })

  it("keeps the existing snapshot visible during silent catch-up and reports a failed read", async () => {
    const saved = makeDrawing("00000000-0000-4000-8000-000000000008", 1)
    const backgroundLoad =
      deferred<MarketChartDrawingActionResult<MarketChartDrawingSetResponse>>()
    const load = vi
      .fn()
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(1, [saved]),
      })
      .mockReturnValueOnce(backgroundLoad.promise)
    const { queue } = makeQueue({ load })
    await queue.load()

    const pending = queue.load({ hydrate: false, silent: true })
    expect(queue.getSnapshot()).toMatchObject({
      loadState: "ready",
      drawings: [saved],
    })
    backgroundLoad.resolve({ success: false, error: "offline" })
    await pending

    expect(queue.getSnapshot()).toMatchObject({
      loadState: "error",
      loadError: "offline",
      drawings: [saved],
    })
  })

  it("retries an uncertain create with the same request and then saves newer edits", async () => {
    const create = vi
      .fn()
      .mockResolvedValueOnce({
        success: false as const,
        error: "offline",
      })
      .mockResolvedValueOnce({
        success: true as const,
        data: { drawingId: "drawing-1", version: 1, revision: 1 },
      })
    const update = vi.fn(async () => ({
      success: true as const,
      data: { drawingId: "drawing-1", version: 2, revision: 2 },
    }))
    const { onMetadataChange, queue } = makeQueue({ create, update })
    const editedData = {
      ...data,
      style: { color: "violet" as const, size: 4 as const },
    }

    queue.save("overlay-1", data, null)
    await vi.waitFor(() =>
      expect(queue.getSnapshot().saveError).toBe("offline")
    )
    queue.save("overlay-1", editedData, null)
    await queue.retry()
    await vi.waitFor(() =>
      expect(queue.getSnapshot().hasUnsavedChanges).toBe(false)
    )

    expect(create).toHaveBeenCalledTimes(2)
    expect(create.mock.calls[0]?.[0]).toEqual(create.mock.calls[1]?.[0])
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      requestId: "request-1",
      data,
    })
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        drawingId: "drawing-1",
        expectedVersion: 1,
        requestId: "request-2",
        data: editedData,
      })
    )
    expect(onMetadataChange).toHaveBeenCalledWith("overlay-1", {
      drawingId: "drawing-1",
      version: 1,
    })
  })

  it("reloads a conflicting edit and rebases only after an explicit choice", async () => {
    const latestData = {
      ...data,
      style: { color: "rose" as const, size: 3 as const },
    }
    const latest = makeDrawing("drawing-1", 2, latestData)
    const update = vi
      .fn()
      .mockResolvedValueOnce({
        success: false as const,
        error: "conflict",
        code: "DRAWING_VERSION_CONFLICT",
      })
      .mockResolvedValueOnce({
        success: true as const,
        data: { drawingId: "drawing-1", version: 3, revision: 5 },
      })
    const load = vi.fn(async () => ({
      success: true as const,
      data: makeSet(5, [latest]),
    }))
    const { actions, onMetadataChange, queue } = makeQueue({ load, update })
    await queue.load()
    const localData = {
      ...data,
      style: { color: "amber" as const, size: 5 as const },
    }

    queue.save("overlay-1", localData, { drawingId: "drawing-1", version: 1 })
    await vi.waitFor(() =>
      expect(queue.getSnapshot().conflict?.latestDrawing?.version).toBe(2)
    )

    expect(queue.getSnapshot().conflict).toMatchObject({
      localData,
      latestDrawing: latest,
    })
    expect(update).toHaveBeenCalledTimes(1)
    await queue.resolveConflict("overlay-1", "keep-local")
    await vi.waitFor(() =>
      expect(queue.getSnapshot().hasUnsavedChanges).toBe(false)
    )

    expect(update.mock.calls[1]?.[0]).toMatchObject({
      drawingId: "drawing-1",
      expectedVersion: 2,
      requestId: "request-2",
      data: localData,
    })
    expect(onMetadataChange).toHaveBeenLastCalledWith("overlay-1", {
      drawingId: "drawing-1",
      version: 3,
    })
    expect(actions.load).toHaveBeenCalledTimes(2)
  })

  it("keeps a local delete and retries it with the original request ID", async () => {
    const drawing = makeDrawing("drawing-1", 2)
    const remove = vi
      .fn()
      .mockResolvedValueOnce({ success: false as const, error: "offline" })
      .mockResolvedValueOnce({ success: true as const, data: { revision: 4 } })
    const { queue } = makeQueue(
      {
        load: vi.fn(async () => ({
          success: true as const,
          data: makeSet(3, [drawing]),
        })),
        delete: remove,
      },
      ["delete-request", "unused"]
    )
    await queue.load()

    queue.remove("overlay-1", data, { drawingId: drawing.id, version: 2 })
    await vi.waitFor(() =>
      expect(queue.getSnapshot().saveError).toBe("offline")
    )
    expect(queue.getSnapshot().hasUnsavedChanges).toBe(true)
    await queue.retry()

    expect(remove).toHaveBeenCalledTimes(2)
    expect(remove.mock.calls[0]?.[0]).toEqual(remove.mock.calls[1]?.[0])
    expect(remove.mock.calls[0]?.[0]).toMatchObject({
      drawingId: drawing.id,
      expectedVersion: 2,
      requestId: "delete-request",
    })
    expect(queue.getSnapshot().hasUnsavedChanges).toBe(false)
  })

  it("reloads and requires a new confirmation after a clear-all conflict", async () => {
    const clear = vi
      .fn()
      .mockResolvedValueOnce({
        success: false as const,
        error: "changed",
        code: "DRAWING_SET_CONFLICT",
      })
      .mockResolvedValueOnce({
        success: true as const,
        data: { revision: 9 },
      })
    const load = vi
      .fn()
      .mockResolvedValueOnce({ success: true as const, data: makeSet(2) })
      .mockResolvedValueOnce({ success: true as const, data: makeSet(8) })
    const { queue } = makeQueue({ clear, load })
    await queue.load()

    expect(await queue.clearAll()).toEqual({ status: "conflict", revision: 8 })
    expect(queue.getSnapshot()).toMatchObject({
      revision: 8,
      clearNeedsReconfirmation: true,
      hydrationVersion: 2,
    })
    expect(await queue.clearAll()).toEqual({ status: "saved" })

    expect(clear.mock.calls[0]?.[0]).toMatchObject({
      expectedRevision: 2,
      requestId: "request-1",
    })
    expect(clear.mock.calls[1]?.[0]).toMatchObject({
      expectedRevision: 8,
      requestId: "request-2",
    })
    expect(queue.getSnapshot()).toMatchObject({
      revision: 9,
      drawings: [],
      clearNeedsReconfirmation: false,
    })
  })

  it("does not let an older successful clear response erase a newer drawing set", async () => {
    const clearResponse =
      deferred<MarketChartDrawingActionResult<{ revision: number }>>()
    const saved = makeDrawing("drawing-1", 1)
    const newer = makeDrawing("drawing-2", 1)
    const load = vi
      .fn()
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(1, [saved]),
      })
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(3, [newer]),
      })
    const clear = vi.fn(() => clearResponse.promise)
    const { actions, queue } = makeQueue({ clear, load })
    await queue.load()

    const pendingClear = queue.clearAll()
    queue.acceptChangedDrawing({ ...context, revision: 3 })
    await vi.waitFor(() =>
      expect(queue.getSnapshot()).toMatchObject({
        revision: 3,
        drawings: [newer],
      })
    )

    clearResponse.resolve({ success: true, data: { revision: 2 } })
    expect(await pendingClear).toEqual({ status: "saved" })
    expect(actions.clear).toHaveBeenCalledWith(
      expect.objectContaining({ expectedRevision: 1 })
    )
    expect(queue.getSnapshot()).toMatchObject({
      revision: 3,
      drawings: [newer],
    })
  })

  it("reconciles a delayed clear response after a newer drawing-created event", async () => {
    const clearResponse =
      deferred<MarketChartDrawingActionResult<{ revision: number }>>()
    const existingOne = makeDrawing("drawing-1", 1)
    const existingTwo = makeDrawing("drawing-2", 1)
    const createdAfterClear = makeDrawing("drawing-3", 1)
    const load = vi
      .fn()
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(1, [existingOne, existingTwo]),
      })
      .mockResolvedValueOnce({
        success: true as const,
        data: makeSet(3, [createdAfterClear]),
      })
    const clear = vi.fn(() => clearResponse.promise)
    const { actions, queue } = makeQueue({ clear, load })
    await queue.load()

    const pendingClear = queue.clearAll()
    expect(
      queue.acceptCreatedDrawing({
        ...context,
        revision: 3,
        drawing: createdAfterClear,
      })
    ).toBe(true)
    expect(queue.getSnapshot().drawings).toEqual([
      existingOne,
      existingTwo,
      createdAfterClear,
    ])

    clearResponse.resolve({ success: true, data: { revision: 2 } })
    expect(await pendingClear).toEqual({ status: "saved" })

    expect(actions.load).toHaveBeenCalledTimes(2)
    expect(queue.getSnapshot()).toMatchObject({
      revision: 3,
      drawings: [createdAfterClear],
    })
  })
})
