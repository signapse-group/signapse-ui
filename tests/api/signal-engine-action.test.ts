import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/app/api/auth/action", () => ({ fetchAuthenticated: vi.fn() }))
vi.mock("@/app/lib/i18n/dictionaries", () => ({
  getDictionary: async () => ({
    marketCharts: { signalEngine: { error: "Invalid response" } },
  }),
}))
vi.mock("@/app/lib/i18n/server", () => ({ getRequestLocale: async () => "vi" }))

import { fetchAuthenticated } from "@/app/api/auth/action"
import { getSignalEngineAssessment } from "@/app/api/signal-engine/action"
import { signalEngineResponse } from "../fixtures/signal-engine"

describe("Signal Engine action", () => {
  beforeEach(() => {
    vi.mocked(fetchAuthenticated).mockReset()
  })

  it("uses authenticated transport and serializes opening and ordinary polls", async () => {
    const response = signalEngineResponse()
    vi.mocked(fetchAuthenticated).mockResolvedValue(response)
    await expect(
      getSignalEngineAssessment({
        assetId: 101,
        timeframe: "1m",
        opening: true,
      })
    ).resolves.toEqual(response)
    await getSignalEngineAssessment({
      assetId: 101,
      timeframe: "1m",
      opening: false,
    })
    expect(fetchAuthenticated).toHaveBeenNthCalledWith(
      1,
      "/signal-engine/assessments?assetId=101&timeframe=1m&opening=true"
    )
    expect(fetchAuthenticated).toHaveBeenNthCalledWith(
      2,
      "/signal-engine/assessments?assetId=101&timeframe=1m&opening=false"
    )
  })

  it("accepts the old wire format and the new pair summary", async () => {
    const legacy = signalEngineResponse()
    const latest = signalEngineResponse()
    latest.assessment!.pair.schemaVersion = "SIGNAL_ENGINE_ASSESSMENT_V2"
    latest.assessment!.pair.summary = "Sell is stronger because of resistance."
    latest.assessment!.pair.sell.supportGrade = 15
    latest.assessment!.pair.sell.oppositionGrade = 5
    vi.mocked(fetchAuthenticated)
      .mockResolvedValueOnce({
        ...legacy,
        assessment: {
          ...legacy.assessment,
          pair: {
            ...legacy.assessment!.pair,
            buy: {
              ...legacy.assessment!.pair.buy,
              timeline: { supportGrade: 0, oppositionGrade: 0 },
              evidenceRefs: ["legacy"],
            },
          },
        },
      })
      .mockResolvedValueOnce(latest)
    const request = { assetId: 101, timeframe: "1m", opening: true } as const
    await expect(getSignalEngineAssessment(request)).resolves.toEqual(legacy)
    await expect(getSignalEngineAssessment(request)).resolves.toEqual(latest)
  })

  it("accepts nullable assessment and rejects malformed or mismatched pairs", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValueOnce({
      status: "INSUFFICIENT_DATA",
      assessment: null,
      missingInputs: ["TICK_SIZE"],
      errorCode: null,
    })
    await expect(
      getSignalEngineAssessment({
        assetId: 101,
        timeframe: "1m",
        opening: true,
      })
    ).resolves.toMatchObject({ status: "INSUFFICIENT_DATA" })
    const wrong = signalEngineResponse(102)
    vi.mocked(fetchAuthenticated)
      .mockResolvedValueOnce(wrong)
      .mockResolvedValueOnce({
        ...signalEngineResponse(),
        assessment: { ...signalEngineResponse().assessment, pair: null },
      })
    await expect(
      getSignalEngineAssessment({
        assetId: 101,
        timeframe: "1m",
        opening: true,
      })
    ).rejects.toThrow("Invalid response")
    await expect(
      getSignalEngineAssessment({
        assetId: 101,
        timeframe: "1m",
        opening: true,
      })
    ).rejects.toThrow("Invalid response")
    await expect(
      getSignalEngineAssessment({ assetId: 0, timeframe: "1m", opening: true })
    ).rejects.toThrow("Invalid response")
    expect(fetchAuthenticated).toHaveBeenCalledTimes(3)
  })

  it("does not treat READY without a completed pair as a successful assessment", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValue({
      status: "READY",
      assessment: null,
      missingInputs: [],
      errorCode: null,
    })
    await expect(
      getSignalEngineAssessment({
        assetId: 101,
        timeframe: "1m",
        opening: true,
      })
    ).rejects.toThrow("Invalid response")
  })
})
