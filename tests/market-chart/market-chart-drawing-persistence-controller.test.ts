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
  drawingData = data
): MarketChartDrawingResponse {
  return { id, version, data: drawingData }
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

    expect(await queue.clearAll()).toEqual({ status: "conflict" })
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
})
