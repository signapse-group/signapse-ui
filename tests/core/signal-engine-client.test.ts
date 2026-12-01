import { afterEach, describe, expect, it, vi } from "vitest"

import { requestSignalEngineAssessment } from "@/app/[lang]/(main)/market-charts/signal-engine-client"
import { signalEngineResponse } from "../fixtures/signal-engine"

describe("Signal Engine browser request", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("uses an abortable uncached request and validates the response", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify(signalEngineResponse()), { status: 200 })
      )
    vi.stubGlobal("fetch", fetchMock)
    const controller = new AbortController()
    await expect(
      requestSignalEngineAssessment(
        { assetId: 101, timeframe: "1m", opening: true },
        controller.signal
      )
    ).resolves.toEqual(signalEngineResponse())
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/signal-engine/assessments?assetId=101&timeframe=1m&opening=true",
      { cache: "no-store", signal: controller.signal }
    )
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 200 }))
    await expect(
      requestSignalEngineAssessment(
        { assetId: 101, timeframe: "1m", opening: false },
        controller.signal
      )
    ).rejects.toThrow()
  })
})
