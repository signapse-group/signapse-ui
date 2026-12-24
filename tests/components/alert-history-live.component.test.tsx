// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, it, expect, vi } from "vitest"
import { LiveHistory } from "@/app/[lang]/(main)/market-charts/alerts/history/live"
import { readHistory } from "@/app/[lang]/(main)/market-charts/alerts/history/action"
import { eventSchema } from "@/app/[lang]/(main)/market-charts/alerts/history/contract"
import { toEvent } from "@/app/[lang]/(main)/market-charts/alerts/history/snapshot"
import { deliverySchema } from "@/app/[lang]/(main)/market-charts/alerts/history/contract"
import { deliveryDetails } from "@/app/[lang]/(main)/market-charts/alerts/history/delivery"
vi.mock("@/app/[lang]/(main)/telegram/use-price-route", () => ({
  usePriceRoute: () => ({}),
}))
import { AlertInbox } from "@/app/[lang]/(main)/market-charts/alerts/history/inbox"
import { NextRequest } from "next/server"
import { GET, POST } from "@/app/api/alert-notifications/route"

const { me, request } = vi.hoisted(() => ({ me: vi.fn(), request: vi.fn() }))
vi.mock("@/app/lib/permissions-server", () => ({ getCurrentMe: me }))
vi.mock("@/app/api/auth/action", () => ({
  fetchAuthenticatedWithStatus: request,
}))
const owner = { workspaceId: 2, userId: 10 }
const scope = { ...owner, lang: "en", workspace: "Desk" } as const
const eventId = "86d90a03-9c9a-49bf-b45c-f450bf336e32"
const second = "86d90a03-9c9a-49bf-b45c-f450bf336e33"
const original = {
  eventId,
  workspaceId: 2,
  alertId: 7,
  assetId: 1,
  symbol: "BTC/USDT",
  source: "BINANCE_SPOT",
  name: "BTC",
  revision: 1,
  condition: { type: "PRICE_LEVEL", operator: "CROSSES_BELOW", price: 100 },
  frequency: "EVERY_OCCURRENCE",
  cooldownMinutes: 5,
  expiration: "NEVER",
  telegram: false,
  marketTime: "2026-01-01T10:02:00Z",
  processedAt: "2026-01-01T10:02:00.1Z",
  outcome: "TRIGGERED",
  reason: "MATCHED",
  anchor: "TICK",
  previous: 101,
  previousAt: "2026-01-01T10:01:57Z",
  current: 99,
  inAppStatus: "RECEIVED",
  telegramStatus: "OFF",
}
beforeEach(() => {
  me.mockResolvedValue({
    id: 10,
    currentWorkspace: { id: 2 },
    permissions: ["market-chart:read", "watchlist:read"],
  })
})
it("reads the exact Telegram attempt log and honours the producer countdown and cancellation", async () => {
  const processedAt = "2026-01-01T10:02:00Z"
  const nextAttemptAt = "2026-01-01T10:03:00Z"
  const record = {
    eventId,
    status: "RETRYING",
    nextAttemptAt,
    cancellationReason: null,
    attempts: [
      {
        attempt: 1,
        startedAt: "2026-01-01T10:02:00.1Z",
        finishedAt: "2026-01-01T10:02:01Z",
        error: "RATE_LIMITED",
        retryAt: nextAttemptAt,
      },
    ],
  }
  const retry = deliveryDetails(
    deliverySchema.parse(record),
    processedAt,
    "en",
    Date.parse(processedAt) + 10000
  )
  expect(retry).toMatchObject({
    nextWaitSeconds: 50,
    queued: "100 ms",
    intervals: [59],
    attempts: [{ duration: "900 ms", error: "Rate limited" }],
  })
  for (const status of ["OFF", "PENDING", "SENT", "FAILED"]) {
    const result = deliveryDetails(
      deliverySchema.parse({ ...record, status, nextAttemptAt: null }),
      processedAt,
      "en",
      0
    )
    expect(result.status).toBe(status.toLowerCase())
    expect(result.nextWaitSeconds).toBeUndefined()
  }
  request.mockImplementation(async (url: string) =>
    url.endsWith("/telegram")
      ? {
          status: 200,
          data: {
            ...record,
            nextAttemptAt: null,
            status: "CANCELLED",
            cancellationReason: "NEWER_SENT",
          },
        }
      : {
          status: 200,
          data: [{ ...original, telegram: true, telegramStatus: "RETRYING" }],
        }
  )
  render(<LiveHistory {...scope} />)
  fireEvent.click(await screen.findByText("BTC"))
  expect(
    await screen.findByText(/Cancelled · Newer event delivered/)
  ).toBeTruthy()
  expect(request.mock.calls.at(-1)?.[0]).toBe(
    "/market-charts/workspaces/2/alerts/history/" + eventId + "/telegram"
  )
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.resetAllMocks()
})
it("forwards only cursor/owner scoped notifications and uses distinct realtime, claim and display operations", async () => {
  const url = "http://localhost/api/alert-notifications?workspaceId=2&userId=10"
  const base = "/market-charts/workspaces/2/alerts/notifications"
  request.mockResolvedValueOnce({
    status: 200,
    data: { cursor: 5, events: [original] },
  })
  expect((await GET(new NextRequest(url + "&after=4&q=other"))).status).toBe(
    200
  )
  expect(request.mock.calls[0][0]).toBe(base + "?after=4")
  request.mockResolvedValueOnce({
    status: 200,
    data: { cursor: 5, events: [{ ...original, workspaceId: 5 }] },
  })
  expect((await GET(new NextRequest(url + "&after=4"))).status).toBe(502)
  const post = (body: unknown, site = "same-origin") =>
    POST(
      new NextRequest(url, {
        method: "POST",
        headers: { "Sec-Fetch-Site": site, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
    )
  expect((await post({ eventId }, "cross-site")).status).toBe(403)
  request.mockResolvedValue({ status: 204 })
  for (const [body, suffix] of [
    [{ through: 5 }, "/missed?through=5"],
    [{ eventId }, "/" + eventId + "/received"],
    [{ summaryId: second }, "/missed/" + second + "/displayed"],
  ] as const) {
    expect((await post(body)).status).toBe(204)
    expect(request.mock.calls.at(-1)?.[0]).toBe(base + suffix)
  }
})
it("receives five triggers once in foreground, collapses overflow and never replays after switching tabs", async () => {
  vi.useFakeTimers()
  const focused = vi.spyOn(document, "hasFocus").mockReturnValue(false)
  const events = Array.from({ length: 5 }, (_, i) => ({
    ...original,
    eventId: eventId.slice(0, -1) + i,
  }))
  const ack: string[] = []
  const transport = vi.fn(async (url: string, init: RequestInit) => {
    if (init.body) {
      const body = JSON.parse(String(init.body))
      if (body.eventId) ack.push(body.eventId)
      return new Response(null, { status: 204 })
    }
    if (!url.includes("&after")) return Response.json({ cursor: 7, events: [] })
    return Response.json({ cursor: 12, events })
  })
  vi.stubGlobal("fetch", transport)
  render(<AlertInbox {...scope} />)
  expect(transport).not.toHaveBeenCalled()
  focused.mockReturnValue(true)
  await act(async () => {
    window.dispatchEvent(new Event("focus"))
    await vi.advanceTimersByTimeAsync(650)
  })
  expect(screen.getAllByText(/View details/)).toHaveLength(3)
  expect(screen.getByText("+2 more alerts")).toBeTruthy()
  expect(ack).toEqual(events.map((e) => e.eventId))
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000)
  })
  expect(ack).toHaveLength(5)
  act(() => {
    window.dispatchEvent(new Event("blur"))
  })
  expect(screen.queryByText(/View details/)).toBeNull()
  await act(async () => {
    window.dispatchEvent(new Event("focus"))
    await vi.advanceTimersByTimeAsync(650)
  })
  expect(screen.queryByText(/View details/)).toBeNull()
  expect(ack).toHaveLength(5)
})
it("claims through the initial cursor and confirms the fixed summary upon display before click", async () => {
  vi.spyOn(document, "hasFocus").mockReturnValue(true)
  const sent: unknown[] = []
  request.mockResolvedValue({ status: 200, data: [original] })
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    if (!init.body) return Response.json({ cursor: 42, events: [] })
    const body = JSON.parse(String(init.body))
    sent.push(body)
    if (body.through)
      return Response.json({
        summaryId: second,
        count: 1,
        eventIds: [eventId],
        reservedUntil: new Date(Date.now() + 30000).toISOString(),
      })
    return new Response(null, { status: 204 })
  })
  render(<AlertInbox {...scope} />)
  await screen.findByText("1 alert triggered")
  expect(sent).toEqual([{ through: 42 }, { summaryId: second }])
  await screen.findByText(/1 asset · Desk/)
  const open = vi.fn((e: Event) => e.preventDefault())
  window.addEventListener("alert-history-open", open, { once: true })
  fireEvent.click(screen.getByText("1 alert triggered"))
  expect(open.mock.calls[0][0]).toMatchObject({
    detail: { ...owner, target: { eventIds: [eventId] } },
  })
})
it("validates the workspace, session owner, permission and evidence before exposing history", async () => {
  const query = { page: 0, outcome: "ALL" } as const
  for (const other of [
    { ...owner, userId: 11 },
    { ...owner, workspaceId: 1 },
  ]) {
    expect(await readHistory(other, query)).toEqual({ kind: "permission" })
  }
  me.mockResolvedValueOnce({
    id: 10,
    currentWorkspace: { id: 2 },
    permissions: ["market-chart:read"],
  })
  expect(await readHistory(owner, query)).toEqual({ kind: "permission" })
  expect(request).not.toHaveBeenCalled()
  request.mockResolvedValueOnce({
    status: 200,
    data: [{ ...original, workspaceId: 1 }],
  })
  expect(await readHistory(owner, query)).toEqual({ kind: "permission" })
  request.mockResolvedValueOnce({
    status: 200,
    data: [{ ...original, previous: undefined }],
  })
  expect(await readHistory(owner, query)).toEqual({ kind: "error" })
})
it("keeps server cooldown and immutable event-time evidence for combined rules", () => {
  const suppressed = eventSchema.parse({
    ...original,
    outcome: "SUPPRESSED",
    inAppStatus: "SUPPRESSED",
    reason: "COOLDOWN",
    remainingMicros: 180000000,
  })
  expect(toEvent(suppressed, "Desk", "en").reason).toContain("3m")
  const close = eventSchema.parse({
    ...original,
    current: 101,
    anchor: "CANDLE_CLOSE",
    marketTime: "2026-01-01T10:05:00Z",
    condition: {
      type: "COMBINED",
      event: { type: "CANDLE_CLOSE", operator: "CLOSES", minutes: 5 },
      state: {
        logic: "AND",
        children: [
          {
            condition: {
              type: "PRICE_LEVEL",
              operator: "GREATER_THAN",
              price: 100,
            },
          },
        ],
      },
    },
    filter: {
      id: "C2",
      beforeNot: "TRUE",
      value: "TRUE",
      children: [],
      measurement: {
        kind: "PRICE_LEVEL",
        operator: "GT",
        at: "2026-01-01T10:05:00Z",
        actual: 101,
      },
    },
  })
  const event = toEvent(close, "Desk", "en")
  expect(event.evidence).toHaveLength(2)
  for (const line of event.evidence) {
    expect(line).toContain("101.00")
    expect(line).toContain("10:05:00 UTC")
  }
})
it("addresses exact history outside the first page, drops chart filters and never substitutes another trigger", async () => {
  request.mockImplementation(async (url: string) =>
    url.endsWith(eventId)
      ? { status: 200, data: original }
      : { status: 200, data: [{ ...original, eventId: second, current: 98 }] }
  )
  render(
    <LiveHistory
      {...scope}
      chartAsset="ETH"
      chartId={44}
      target={{ eventId }}
    />
  )
  expect(
    (await screen.findByRole("button", { expanded: true })).textContent
  ).toContain("101.00 → 99.00")
  expect(request.mock.calls[0][0]).toBe(
    "/market-charts/workspaces/2/alerts/history?page=0&size=50&outcome=TRIGGERED"
  )
  expect(request.mock.calls[1][0]).toBe(
    "/market-charts/workspaces/2/alerts/history/" + eventId
  )
  request.mockImplementation(async (url: string) =>
    url.endsWith(eventId)
      ? { status: 404 }
      : { status: 200, data: [original, { ...original, eventId: second }] }
  )
  window.dispatchEvent(new Event("alert-history-refresh"))
  expect((await screen.findByRole("alert")).textContent).toContain(
    "no longer available"
  )
  expect(screen.queryByRole("button", { expanded: true })).toBeNull()
})
it("scopes fixed ID pages, resets to all, and ignores delayed results after workspace changes", async () => {
  request.mockResolvedValue({ status: 200, data: [original] })
  const view = render(
    <LiveHistory {...scope} target={{ eventIds: [eventId, second] }} />
  )
  await screen.findByText("BTC")
  expect(request.mock.calls[0][0]).toContain(
    "eventIds=" + eventId + "&eventIds=" + second
  )
  let resolve: (value: unknown) => void = () => {}
  request.mockReturnValueOnce(
    new Promise((r) => {
      resolve = r
    })
  )
  fireEvent.click(screen.getByText("Show all history"))
  await waitFor(() => expect(request.mock.calls[1][0]).toMatch(/outcome=ALL$/))
  view.rerender(<LiveHistory {...scope} workspaceId={9} />)
  await screen.findByRole("alert")
  resolve({ status: 200, data: [original] })
  expect(screen.queryByText("BTC")).toBeNull()
})
