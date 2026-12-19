// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import {
  getMarketChartDrawingPersistenceMetadata,
  restoreMarketChartDrawingOverlayData,
} from "@/app/[lang]/(main)/market-charts/market-chart-drawing"
import { marketChartDrawingCreatedEventResponseSchema } from "@/app/lib/market-charts/definitions"
import trace from "../fixtures/monitoring-v2.json"
import {
  MonitoringPreview,
  reconcileSnapshot,
} from "../fixtures/signal-engine-monitoring"

vi.mock("klinecharts", () => ({ registerOverlay: vi.fn() }))
afterEach(cleanup)

// P2.0 test input from signapse-mdg/docs/fixtures/monitoring-v2.json.
// Only the test reads quotes. The dashboard consumes task snapshots from BE.
it("restores the saved H1 rectangle identity and rejects an unversioned selection", () => {
  const saved = marketChartDrawingCreatedEventResponseSchema.parse({
    workspaceId: 1,
    assetId: 2,
    timeframe: "1h",
    revision: 9,
    drawing: {
      id: "00000000-0000-4000-8000-000000000021",
      version: 3,
      createRequestId: null,
      data: {
        tool: "rectangle",
        points: [
          { timestamp: trace.events[0].ms - 7_200_000, price: 102 },
          { timestamp: trace.events[0].ms - 3_600_000, price: 100 },
        ],
        style: { color: "blue", size: 1 },
      },
    },
  })
  const overlay = restoreMarketChartDrawingOverlayData(saved.drawing)
  expect(overlay.extendData.tool).toBe("rectangle")
  expect(getMarketChartDrawingPersistenceMetadata(overlay.extendData)).toEqual({
    drawingId: saved.drawing.id,
    version: 3,
  })
  expect(
    getMarketChartDrawingPersistenceMetadata({
      ...overlay.extendData,
      version: undefined,
    })
  ).toBeNull()
})

it("preserves the observed entry across replay, a later exit and delivery uncertainty", () => {
  expect(trace.version).toBe(2)
  expect(trace.streamId).toBe("VantageMarkets-Live 13/XAUUSD/BID")
  expect(
    trace.events.map(({ seq, bid, baseline }) => [seq, bid, baseline])
  ).toEqual([
    [1, "101", true],
    [2, "99", true],
    [3, "99", true],
    [4, "99", false],
    [5, "101", false],
    [6, "99", false],
  ])
  // Oracle for the [100,102] ONCE task activated after seq 4. Snapshot
  // revisions are deliberately independent from market sequence numbers.
  const observed = trace.events[4]
  const armed = { revision: 10, status: "Waiting for Bid" }
  const event = `Completed · Bid ${observed.bid} at ${observed.eventTime}`
  const pending = { revision: 11, status: `${event} · Delivery pending` }
  const unknown = { revision: 12, status: `${event} · Delivery unknown` }
  const view = render(
    <MonitoringPreview snapshot={reconcileSnapshot(armed, unknown)} />
  )
  expect(screen.getByRole("status").textContent).toBe("Synchronizing")
  view.rerender(<MonitoringPreview snapshot={unknown} />)
  for (const replay of [armed, pending, unknown]) {
    view.rerender(
      <MonitoringPreview snapshot={reconcileSnapshot(unknown, replay)} />
    )
    expect(screen.getByRole("status").textContent).toBe(
      "Completed · Bid 101 at 2026-12-18T09:00:00.100Z · Delivery unknown"
    )
  }
})

it.each([
  ["history", "HISTORY_CHANGED"],
  ["transport", "TRANSPORT"],
  ["partial", "PARTIAL"],
  ["generation", "GENERATION"],
])(
  "keeps the %s gap visible when an older snapshot arrives",
  (name, reason) => {
    const scenario = trace.scenarios.find((item) => item.name === name)
    expect(scenario).toMatchObject({ bids: ["99", "101"], gap: reason })
    const armed = { revision: 10, status: "Waiting for Bid" }
    const blocked = { revision: 11, status: `Unknown · ${scenario?.gap}` }
    const view = render(
      <MonitoringPreview snapshot={reconcileSnapshot(armed, blocked)} />
    )
    expect(screen.getByRole("status").textContent).toBe(`Unknown · ${reason}`)
    view.rerender(
      <MonitoringPreview snapshot={reconcileSnapshot(blocked, armed)} />
    )
    expect(screen.getByRole("status").textContent).toBe(`Unknown · ${reason}`)
  }
)
