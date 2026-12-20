import { NextRequest } from "next/server"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { GET, POST } from "@/app/api/watch-alerts/[[...action]]/route"
import WatchFixturePage from "@/app/[lang]/watch-fixture/page"
import { fetchAuthenticated } from "@/app/api/auth/action"
import {
  selectedRectangle,
  watchScope,
  watchTask,
  btcTask,
} from "../fixtures/watch-alerts"

vi.mock("@/app/api/auth/action", () => ({ fetchAuthenticated: vi.fn() }))
vi.mock("@/app/[lang]/watch-fixture/fixture-chart", () => ({
  FixtureChart: () => null,
}))
const backend = vi.mocked(fetchAuthenticated)
const origin = "http://127.0.0.1:58124"
const body = {
  ...watchScope,
  ...selectedRectangle,
  requestId: crypto.randomUUID(),
  language: "en",
  deadline: watchTask.deadline,
  destination: watchTask.destination,
}
function post(action: string, data: unknown, from = origin) {
  return POST(
    new NextRequest(origin + "/api/watch-alerts/" + action, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        host: "127.0.0.1:58124",
        origin: from,
      },
      body: JSON.stringify(data),
    }),
    { params: Promise.resolve({ action: [action] }) }
  )
}
function read(assetId = "1") {
  return GET(
    new NextRequest(
      origin +
        "/api/watch-alerts?workspaceId=1&assetId=" +
        assetId +
        "&owner=malicious"
    ),
    { params: Promise.resolve({}) }
  )
}
beforeEach(() => {
  vi.stubEnv("SIGNAPSE_AUTH_MODE", "disabled")
  vi.stubEnv("SIGNAPSE_E2E_MODE", "fixture")
  vi.stubEnv("SIGNAPSE_WATCH_ALERTS_FIXTURE", "1")
  vi.stubEnv("API_BASE_URL", "http://127.0.0.1:58123")
  vi.stubEnv("WATCH_FIXTURE_TOKEN", "local-test-only")
})
afterEach(() => vi.unstubAllEnvs())
it("loads only the requested fixture drawing set and never falls back to XAU on invalid asset input", async () => {
  for (const assetId of ["3", "", ["1", "2"]]) {
    await expect(
      WatchFixturePage({ searchParams: Promise.resolve({ assetId }) })
    ).rejects.toThrow()
  }
  expect(backend).not.toHaveBeenCalled()
  for (const assetId of [1, 2]) {
    backend.mockResolvedValueOnce({ revision: 1, drawings: [] })
    const page = await WatchFixturePage({
      searchParams: Promise.resolve(assetId === 1 ? {} : { assetId: "2" }),
    })
    expect(page.key).toBe(String(assetId))
    expect(backend).toHaveBeenLastCalledWith(
      `/watch-alerts/fixture-drawing?assetId=${assetId}`,
      expect.objectContaining({
        headers: { "X-Watch-Fixture": "local-test-only" },
        redirect: "error",
      })
    )
  }
})
it.each([
  ["NODE_ENV", "production"],
  ["WATCH_FIXTURE_TOKEN", ""],
  ["API_BASE_URL", "http://localhost:8000"],
  ["SIGNAPSE_WATCH_ALERTS_FIXTURE", "0"],
  ["SIGNAPSE_E2E_MODE", ""],
])(
  "refuses requests outside isolated fixture when %s changes",
  async (key, value) => {
    vi.stubEnv(key, value)
    expect((await read()).status).toBe(404)
    expect((await post("preview", body)).status).toBe(404)
    expect(backend).not.toHaveBeenCalled()
  }
)
it("uses only allowed GET keys, strips unknown payload keys and never returns the fixture secret", async () => {
  backend.mockResolvedValueOnce([{ ...watchTask, internal: "local-test-only" }])
  const response = await read()
  expect(response.headers.get("cache-control")).toBe("no-store")
  expect(await response.json()).toEqual([watchTask])
  expect(backend).toHaveBeenCalledWith(
    "/watch-alerts?workspaceId=1&assetId=1",
    expect.objectContaining({
      method: "GET",
      headers: { "X-Watch-Fixture": "local-test-only" },
      redirect: "error",
    })
  )
})
it("loads native H1 only for BTC and rejects an empty journal instead of drawing synthetic prices", async () => {
  vi.stubEnv("SIGNAPSE_WATCH_BTC_NATIVE", "1")
  const load = (assetId: string) =>
    WatchFixturePage({ searchParams: Promise.resolve({ assetId }) })
  const saved = { revision: 3, drawings: [] }
  const bars = [
    { time: "2026-12-19T07:00:00Z", open: 11, high: 14, low: 10, close: 13 },
  ]
  backend.mockResolvedValueOnce(saved)
  expect((await load("1")).props.native).toBeUndefined()
  backend.mockResolvedValueOnce(saved).mockResolvedValueOnce(bars)
  expect((await load("2")).props.native).toEqual(bars)
  expect(backend).toHaveBeenLastCalledWith(
    "/watch-alerts/fixture-btc-h1",
    expect.objectContaining({ cache: "no-store" })
  )
  backend.mockResolvedValueOnce(saved).mockResolvedValueOnce([])
  await expect(load("2")).rejects.toThrow()
})
it("rejects invalid drawing, destination, unsupported action, missing confirmation and foreign origin before BE", async () => {
  for (const input of [
    { ...body, version: 0 },
    { ...body, owner: 2 },
    { ...body, destination: "private" },
    { ...body, lower: "1" },
    { ...body, streamId: btcTask.streamId, priceBasis: "LAST" },
  ])
    expect((await post("preview", input)).status).toBe(400)
  expect((await post("create", body)).status).toBe(400)
  expect((await post("create", body, "http://example.com")).status).toBe(403)
  expect((await post("constructor", body)).status).toBe(404)
  expect(backend).not.toHaveBeenCalled()
})
it("forwards only a confirmed command, fails closed on malformed output and suppresses conflict details", async () => {
  backend.mockResolvedValueOnce(watchTask)
  const confirmed = { ...body, confirmed: true }
  expect(await (await post("create", confirmed)).json()).toEqual(watchTask)
  expect(backend).toHaveBeenCalledWith(
    "/watch-alerts/create",
    expect.objectContaining({ method: "POST" })
  )
  expect(JSON.parse(String(backend.mock.calls[0][1]?.body))).toEqual(confirmed)
  backend.mockResolvedValueOnce([{ ...watchTask, status: "PREVIEW" }])
  expect((await read()).status).toBe(502)
  backend.mockRejectedValueOnce(
    Object.assign(new Error("private"), { status: 409 })
  )
  const response = await post("create", confirmed)
  expect(response.status).toBe(409)
  expect(await response.text()).toBe("")
})
it("keeps Binance LAST separate from XAU BID across list, command and drawing impacts", async () => {
  expect((await read("3")).status).toBe(400)
  expect((await read("1&assetId=2")).status).toBe(400)
  expect(backend).not.toHaveBeenCalled()
  backend.mockResolvedValueOnce([btcTask])
  expect(await (await read("2")).json()).toEqual([btcTask])
  expect(backend).toHaveBeenCalledWith(
    "/watch-alerts?workspaceId=1&assetId=2",
    expect.anything()
  )
  for (const invalid of [
    watchTask,
    { ...btcTask, priceBasis: "BID" },
    { ...btcTask, streamId: watchTask.streamId },
    { ...btcTask, symbol: "XAU/USD" },
    { ...btcTask, streamId: undefined },
  ]) {
    backend.mockResolvedValueOnce([invalid])
    expect((await read("2")).status).toBe(502)
  }
  backend.mockResolvedValueOnce(btcTask)
  expect((await post("preview", body)).status).toBe(502)
  backend.mockResolvedValueOnce({
    tasks: [btcTask],
    unlinked: 0,
    canRetain: true,
  })
  expect(
    (await post("drawing-impact", { ...watchScope, setRevision: 1 })).status
  ).toBe(502)
})
it("reads approved pilot deliveries without allowing the browser to select the external route", async () => {
  backend.mockResolvedValueOnce([{ ...btcTask, destination: "private-test" }])
  const result = await read("2")
  expect(result.status).toBe(200)
  expect((await result.json())[0].destination).toBe("private-test")
  expect(
    (
      await post("create", {
        ...body,
        assetId: 2,
        destination: "private-test",
        confirmed: true,
      })
    ).status
  ).toBe(400)
  expect(backend).toHaveBeenCalledTimes(1)
})
