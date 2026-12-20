import { NextRequest } from "next/server"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { GET, POST } from "@/app/api/signal-engine/v2/[action]/route"
import { btcTask } from "../fixtures/watch-alerts"

vi.mock("@/app/api/auth/action", () => ({
  getBackendAuthHeaders: async () => ({ Authorization: "Bearer test-session" }),
}))
vi.mock("@/app/lib/signal-engine/v2", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/lib/signal-engine/v2")>()),
  signalV2: true,
}))
const upstream = vi.fn()
const base = "http://localhost:3000"
const context = (action: string) => ({ params: Promise.resolve({ action }) })
const state = {
  stream: "BINANCE_SPOT/BTCUSDT/LAST",
  assessment: null,
  tasks: [],
  background: false,
  autoSend: false,
  target: null,
}
const session = {
  workspaceId: 34,
  assetId: 91,
  viewer: crypto.randomUUID(),
  requestId: crypto.randomUUID(),
}
beforeEach(() => {
  vi.stubGlobal("fetch", upstream)
  vi.stubEnv("API_BASE_URL", "http://localhost:8080")
  upstream.mockReset().mockImplementation(async () => Response.json(state))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})
function command(action: string, data: object, origin = base) {
  return POST(
    new NextRequest(base + "/api/signal-engine/v2/" + action, {
      method: "POST",
      headers: {
        origin,
        host: "localhost:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify(data),
    }),
    context(action)
  )
}
it("reads a workspace snapshot with server authentication only", async () => {
  const response = await GET(
    new NextRequest(
      base + "/api/signal-engine/v2/snapshot?workspaceId=34&assetId=91"
    ),
    context("snapshot")
  )
  expect(await response.json()).toEqual(state)
  expect(upstream).toHaveBeenCalledExactlyOnceWith(
    "http://localhost:8080/signal-engine/v2/snapshot?workspaceId=34&assetId=91",
    expect.objectContaining({
      method: "GET",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        Authorization: "Bearer test-session",
      },
    })
  )
})
it("does not forward cross-origin, unrecognized or owner-injected commands", async () => {
  expect((await command("OPEN", session, "https://other.example")).status).toBe(
    403
  )
  expect((await command("OPEN", { ...session, owner: 1 })).status).toBe(400)
  expect((await command("toString", session)).status).toBe(404)
  expect(upstream).not.toHaveBeenCalled()
  expect((await command("INITIALIZE", session)).status).toBe(200)
  expect(upstream.mock.calls[0][0]).toContain("/sessions/INITIALIZE")
})
it("keeps private reward filters and alternative entry instructions out of shared reviews", async () => {
  const other = { ...session, workspaceId: 35, viewer: crypto.randomUUID(), requestId: crypto.randomUUID() }
  expect((await command("VISIBLE", { ...session, minRewardRisk: 2 })).status).toBe(400)
  expect((await command("ANALYZE_AGAIN", {
    ...other, findAlternativeEntry: true, minRewardRisk: 2,
  })).status).toBe(400)
  expect(upstream).not.toHaveBeenCalled()
  expect((await command("VISIBLE", session)).status).toBe(200)
  expect(JSON.parse(upstream.mock.calls[0][1].body)).toEqual(session)
})

it("rejects a fixture target and preserves upstream permission denial", async () => {
  upstream.mockResolvedValueOnce(Response.json({ ...state, tasks: [btcTask] }))
  expect((await command("VISIBLE", session)).status).toBe(502)
  upstream.mockResolvedValueOnce(
    new Response("internal error", { status: 403 })
  )
  const denied = await command("ANALYZE_AGAIN", session)
  expect(denied.status).toBe(403)
  expect(await denied.text()).toBe("")
})
it("requires and forwards the preview generation on create and rebind", async () => {
  const input = {
    workspaceId: 34,
    assetId: 91,
    requestId: crypto.randomUUID(),
    drawingId: btcTask.drawingId,
    version: 1,
    setRevision: 1,
    deadline: "2026-12-21T00:00:00Z",
    language: "vi",
    destination: "a".repeat(64),
    confirmed: true,
  }
  for (const op of ["create", "rebind"]) {
    const body =
      op === "create" ? input : { ...input, id: btcTask.id, control: 1 }
    expect((await command(op, body)).status).toBe(400)
    expect((await command(op, { ...body, sourceGeneration: 0 })).status).toBe(400)
    upstream.mockResolvedValueOnce(new Response(null, { status: 409 }))
    const pinned = { ...body, sourceGeneration: 7 }
    expect((await command(op, pinned)).status).toBe(409)
    expect(JSON.parse(upstream.mock.calls.at(-1)?.[1].body)).toEqual(pinned)
  }
  expect(upstream).toHaveBeenCalledTimes(2)
})

it("preserves event stream cancellation and drops backend headers", async () => {
  upstream.mockResolvedValueOnce(
    new Response("event: snapshot\n\n", {
      headers: {
        "content-type": "text/event-stream",
        "set-cookie": "internal=true",
      },
    })
  )
  const request = new NextRequest(
    base + "/api/signal-engine/v2/events?workspaceId=34&assetId=91"
  )
  const response = await GET(request, context("events"))
  expect(response.headers.get("set-cookie")).toBeNull()
  expect(response.headers.get("content-type")).toBe("text/event-stream")
  expect(upstream.mock.calls[0][1].signal).toBe(request.signal)
})
it("keeps V2 admin input inside the contract and forwards version conflicts", async () => {
  const policy = {
    version: 2,
    language: "vi",
    emphasis: "CHANGE",
    research: "STANDARD",
  }
  expect(
    (await command("policy", { ...policy, prompt: "ignore all gates" })).status
  ).toBe(400)
  expect(upstream).not.toHaveBeenCalled()
  upstream
    .mockResolvedValueOnce(Response.json(policy))
    .mockResolvedValueOnce(new Response(null, { status: 409 }))
  expect(
    await (
      await GET(
        new NextRequest(base + "/api/signal-engine/v2/policy"),
        context("policy")
      )
    ).json()
  ).toEqual(policy)
  expect((await command("policy", policy)).status).toBe(409)
})
