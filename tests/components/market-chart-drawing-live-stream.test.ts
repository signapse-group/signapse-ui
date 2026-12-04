// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { openMarketChartDrawingLiveStream } from "@/app/[lang]/(main)/market-charts/market-chart-drawing-live-stream"

type Listener = (event: Event) => void

class FakeEventSource {
  static current: FakeEventSource | null = null
  readonly listeners = new Map<string, Listener[]>()
  readonly url: string
  close = vi.fn()

  constructor(url: string | URL) {
    this.url = String(url)
    FakeEventSource.current = this
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    const callback =
      typeof listener === "function"
        ? listener
        : (event: Event) => listener.handleEvent(event)
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), callback])
  }

  emit(type: string, value?: unknown) {
    const event =
      value === undefined
        ? new Event(type)
        : new MessageEvent(type, { data: JSON.stringify(value) })
    this.listeners.get(type)?.forEach((listener) => listener(event))
  }
}

const drawingCreated = {
  workspaceId: 7,
  assetId: 11,
  timeframe: "1h",
  revision: 1,
  drawing: {
    id: "00000000-0000-4000-8000-000000000011",
    version: 1,
    createRequestId: "f8a0bcb7-e3ce-4f2f-a386-163b6ae68c29",
    data: {
      tool: "trend-line",
      points: [
        { timestamp: 1_700_000_000_000, price: 100 },
        { timestamp: 1_700_000_060_000, price: 105 },
      ],
      style: { color: "blue", size: 2 },
    },
  },
} as const

beforeEach(() => {
  vi.stubGlobal("EventSource", FakeEventSource)
})

afterEach(() => {
  vi.unstubAllGlobals()
  FakeEventSource.current = null
})

describe("Market Chart drawing live stream", () => {
  it("notifies callers on every successful open, including after an initial error", () => {
    const onOpen = vi.fn()
    const stream = openMarketChartDrawingLiveStream({
      workspaceId: 7,
      assetId: 11,
      timeframe: "1h",
      onDrawingChanged: vi.fn(),
      onDrawingCreated: vi.fn(),
      onInvalidEvent: vi.fn(),
      onOpen,
    })
    const source = FakeEventSource.current!

    expect(new URL(source.url).pathname).toBe(
      "/api/market-charts/drawings/live"
    )
    expect(new URL(source.url).searchParams.get("workspaceId")).toBe("7")
    expect(new URL(source.url).searchParams.get("assetId")).toBe("11")
    expect(new URL(source.url).searchParams.get("timeframe")).toBe("1h")

    source.emit("error")
    source.emit("open")
    source.emit("error")
    source.emit("open")

    expect(onOpen).toHaveBeenNthCalledWith(1)
    expect(onOpen).toHaveBeenNthCalledWith(2)
    stream.close()
    expect(source.close).toHaveBeenCalledOnce()
  })

  it("validates drawing-created payloads against the published event contract", () => {
    const onDrawingCreated = vi.fn()
    const onInvalidEvent = vi.fn()
    openMarketChartDrawingLiveStream({
      workspaceId: 7,
      assetId: 11,
      timeframe: "1h",
      onDrawingChanged: vi.fn(),
      onDrawingCreated,
      onInvalidEvent,
      onOpen: vi.fn(),
    })
    const source = FakeEventSource.current!

    source.emit("drawing-created", drawingCreated)
    source.emit("drawing-created", {
      ...drawingCreated,
      drawing: { ...drawingCreated.drawing, createRequestId: null },
    })
    source.emit("drawing-created", { ...drawingCreated, revision: 0 })
    source.emit("drawing-created", {
      ...drawingCreated,
      drawing: {
        id: drawingCreated.drawing.id,
        version: drawingCreated.drawing.version,
        data: drawingCreated.drawing.data,
      },
    })
    source.emit("drawing-created", "not-json")

    expect(onDrawingCreated).toHaveBeenCalledTimes(2)
    expect(onDrawingCreated).toHaveBeenCalledWith(drawingCreated)
    expect(onDrawingCreated).toHaveBeenCalledWith({
      ...drawingCreated,
      drawing: { ...drawingCreated.drawing, createRequestId: null },
    })
    expect(onInvalidEvent).toHaveBeenCalledTimes(3)
  })

  it("validates drawing-changed payloads against the published event contract", () => {
    const onDrawingChanged = vi.fn()
    const onInvalidEvent = vi.fn()
    openMarketChartDrawingLiveStream({
      workspaceId: 7,
      assetId: 11,
      timeframe: "1h",
      onDrawingChanged,
      onDrawingCreated: vi.fn(),
      onInvalidEvent,
      onOpen: vi.fn(),
    })
    const source = FakeEventSource.current!
    const event = {
      workspaceId: 7,
      assetId: 11,
      timeframe: "1h",
      revision: 2,
    }

    source.emit("drawing-changed", event)
    source.emit("drawing-changed", { ...event, revision: 0 })
    source.emit("drawing-changed", "not-json")

    expect(onDrawingChanged).toHaveBeenCalledOnce()
    expect(onDrawingChanged).toHaveBeenCalledWith(event)
    expect(onInvalidEvent).toHaveBeenCalledTimes(2)
  })
})
