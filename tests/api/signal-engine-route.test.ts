import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/app/api/signal-engine/action", () => ({
  getSignalEngineAssessment: vi.fn(),
}))
vi.mock("@/app/lib/i18n/dictionaries", () => ({
  getDictionary: async () => ({
    marketCharts: { signalEngine: { error: "Could not load" } },
  }),
}))
vi.mock("@/app/lib/i18n/server", () => ({ getRequestLocale: async () => "vi" }))

import { getSignalEngineAssessment } from "@/app/api/signal-engine/action"
import { GET } from "@/app/api/signal-engine/assessments/route"
import { signalEngineResponse } from "../fixtures/signal-engine"

describe("Signal Engine browser route", () => {
  beforeEach(() => {
    vi.mocked(getSignalEngineAssessment).mockReset()
  })

  it("validates input, forwards cancellation, and allows a new context while an old request is pending", async () => {
    let finishOld!: (value: ReturnType<typeof signalEngineResponse>) => void
    vi.mocked(getSignalEngineAssessment)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishOld = resolve
          })
      )
      .mockResolvedValueOnce(signalEngineResponse(102, "1h"))
    const oldRequest = new NextRequest(
      "http://localhost/api/signal-engine/assessments?assetId=101&timeframe=1m&opening=true"
    )
    const old = GET(oldRequest)
    const next = await GET(
      new NextRequest(
        "http://localhost/api/signal-engine/assessments?assetId=102&timeframe=1h&opening=true"
      )
    )
    expect(next.status).toBe(200)
    expect(next.headers.get("Cache-Control")).toBe("no-store")
    expect(await next.json()).toEqual(signalEngineResponse(102, "1h"))
    expect(getSignalEngineAssessment).toHaveBeenCalledWith(
      { assetId: 101, timeframe: "1m", opening: true },
      oldRequest.signal
    )
    finishOld(signalEngineResponse())
    expect((await old).status).toBe(200)
    const invalid = await GET(
      new NextRequest(
        "http://localhost/api/signal-engine/assessments?assetId=101&timeframe=1m&opening=maybe"
      )
    )
    expect(invalid.status).toBe(400)
    expect(getSignalEngineAssessment).toHaveBeenCalledTimes(2)
  })

  it("preserves authorization failure without exposing backend details", async () => {
    const failure = Object.assign(new Error("private backend details"), {
      status: 403,
    })
    vi.mocked(getSignalEngineAssessment).mockRejectedValue(failure)
    const response = await GET(
      new NextRequest(
        "http://localhost/api/signal-engine/assessments?assetId=101&timeframe=1m&opening=false"
      )
    )
    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({ message: "Could not load" })
  })
})
