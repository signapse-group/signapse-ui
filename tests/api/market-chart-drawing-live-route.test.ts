import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { getBackendAuthHeaders, injectTraceContextForBackend } = vi.hoisted(
  () => ({
    getBackendAuthHeaders: vi.fn(async () => ({
      Authorization: "Bearer test-token",
    })),
    injectTraceContextForBackend: vi.fn((headers: Record<string, string>) => {
      headers["x-trace-id"] = "test-trace"
    }),
  })
)

vi.mock("@/app/api/auth/action", () => ({ getBackendAuthHeaders }))
vi.mock("@/app/lib/i18n/dictionaries", () => ({
  getDictionary: vi.fn(async () => ({
    marketCharts: {
      drawings: { loadError: "Could not load saved drawings." },
      validationInvalid: "The request is invalid.",
    },
  })),
}))
vi.mock("@/app/lib/i18n/server", () => ({
  getRequestLocale: vi.fn(async () => "en"),
}))
vi.mock("@/app/lib/observability/server", () => ({
  injectTraceContextForBackend,
}))

import { GET } from "@/app/api/market-charts/drawings/live/route"

describe("market chart drawing live route", () => {
  beforeEach(() => {
    vi.stubEnv("API_BASE_URL", "https://api.example.test")
    vi.stubGlobal("fetch", vi.fn())
    vi.mocked(getBackendAuthHeaders).mockClear()
    vi.mocked(injectTraceContextForBackend).mockClear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it("proxies the authenticated stream for the exact chart context", async () => {
    const eventText = 'event: drawing-created\ndata: {"revision":1}\n\n'
    const fetcher = vi.mocked(fetch).mockResolvedValue(
      new Response(eventText, {
        headers: {
          "Content-Type": "text/event-stream",
          Authorization: "Bearer fixture-upstream",
          "Set-Cookie": "upstream_session=fixture",
        },
      })
    )
    const request = new NextRequest(
      "http://localhost/api/market-charts/drawings/live?workspaceId=7&assetId=11&timeframe=1h"
    )

    const response = await GET(request)

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("text/event-stream")
    expect(response.headers.get("cache-control")).toBe("no-cache, no-transform")
    expect(response.headers.has("authorization")).toBe(false)
    expect(response.headers.has("set-cookie")).toBe(false)
    await expect(response.text()).resolves.toBe(eventText)
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.example.test/market-charts/workspaces/7/assets/11/timeframes/1h/drawings/events",
      expect.objectContaining({
        cache: "no-store",
        headers: expect.objectContaining({
          Accept: "text/event-stream, application/json",
          Authorization: "Bearer test-token",
          "x-trace-id": "test-trace",
        }),
        signal: request.signal,
      })
    )
  })

  it("rejects an invalid chart context before opening the backend stream", async () => {
    const response = await GET(
      new NextRequest(
        "http://localhost/api/market-charts/drawings/live?workspaceId=-1&assetId=11&timeframe=1h"
      )
    )

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      message: "The request is invalid.",
    })
    expect(fetch).not.toHaveBeenCalled()
  })

  it("hides backend details when the drawing stream cannot open", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response("private backend details", { status: 503 })
    )
    const response = await GET(
      new NextRequest(
        "http://localhost/api/market-charts/drawings/live?workspaceId=7&assetId=11&timeframe=1h"
      )
    )

    expect(response.status).toBe(503)
    await expect(response.json()).resolves.toEqual({
      message: "Could not load saved drawings.",
    })
  })
})
