// @vitest-environment jsdom

import { act, cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/app/[lang]/(main)/market-charts/signal-engine-client", () => ({
  requestSignalEngineAssessment: vi.fn(),
}))

import { SignalEnginePanel } from "@/app/[lang]/(main)/market-charts/signal-engine-panel"
import { requestSignalEngineAssessment } from "@/app/[lang]/(main)/market-charts/signal-engine-client"
import { vi as dictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { MarketChartTimeframe } from "@/app/lib/market-charts/definitions"
import type { SignalEnginePollResponse } from "@/app/lib/signal-engine/definitions"
import { signalEngineResponse } from "../fixtures/signal-engine"

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function panel(assetId = 101, timeframe: MarketChartTimeframe = "1m") {
  return (
    <LocalizationProvider locale="vi" dictionary={dictionary}>
      <SignalEnginePanel
        key={`${assetId}:${timeframe}`}
        assetId={assetId}
        symbol={assetId === 101 ? "BTC/USDT" : "XAUUSD"}
        timeframe={timeframe}
      />
    </LocalizationProvider>
  )
}

describe("Signal Engine panel", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(requestSignalEngineAssessment).mockReset()
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it("shows both complete scenarios, including zero and confirmation details", async () => {
    vi.mocked(requestSignalEngineAssessment).mockResolvedValue(
      signalEngineResponse()
    )
    const view = render(panel())
    await act(async () => {})
    const buy = within(screen.getByRole("region", { name: "Buy" }))
    const sell = within(screen.getByRole("region", { name: "Sell" }))
    expect(screen.getByRole("region", { name: "Buy" })).toHaveTextContent(
      "0/100"
    )
    expect(buy.getByText("Entry zone")).toBeInTheDocument()
    expect(buy.getByText("Enter at support")).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Sell" })).toHaveTextContent(
      "65/100"
    )
    expect(sell.getByText("Watch zone")).toBeInTheDocument()
    expect(sell.getByText("Candle closes below resistance")).toBeInTheDocument()
    expect(sell.getByText("Giá Sell tối thiểu")).toBeInTheDocument()
    expect(sell.getByText("Price falls below 110")).toBeInTheDocument()
    expect(sell.getByText("SL")).toBeInTheDocument()
    expect(sell.getByText("TP")).toBeInTheDocument()
    expect(screen.getByText(/BTC\/USDT.*1m.*Chấm lúc/)).toBeInTheDocument()
    const bars = view.container.querySelectorAll(
      '[aria-hidden="true"] > div > div'
    )
    expect(bars[0]).toHaveStyle({ width: "0%" })
    expect(bars[1]).toHaveStyle({ width: "65%" })
    expect(bars[0].parentElement).toHaveClass("justify-end")
    expect(bars[1].parentElement).toHaveClass("justify-start")
  })

  it("polls immediately and every 60 seconds, keeps the completed pair through pending, missing and error states, then replaces it", async () => {
    const initial = deferred<SignalEnginePollResponse>()
    const ready = signalEngineResponse()
    const updated = signalEngineResponse()
    updated.assessment!.pair.buy.score = 77
    updated.assessment!.pair.sell.score = 33
    vi.mocked(requestSignalEngineAssessment)
      .mockReturnValueOnce(initial.promise)
      .mockResolvedValueOnce(ready)
      .mockResolvedValueOnce({
        status: "UPDATING",
        assessment: null,
        missingInputs: [],
        errorCode: null,
      })
      .mockResolvedValueOnce({
        status: "INSUFFICIENT_DATA",
        assessment: null,
        missingInputs: ["TICK_SIZE"],
        errorCode: null,
      })
      .mockResolvedValueOnce({
        status: "ERROR",
        assessment: null,
        missingInputs: [],
        errorCode: "SIGNAL_ENGINE_ERROR",
      })
      .mockResolvedValueOnce(updated)
    const view = render(panel())
    expect(screen.getByText("Đang phân tích")).toBeInTheDocument()
    expect(requestSignalEngineAssessment).toHaveBeenNthCalledWith(
      1,
      {
        assetId: 101,
        timeframe: "1m",
        opening: true,
      },
      expect.any(AbortSignal)
    )
    await act(async () => {
      initial.resolve({
        status: "ANALYZING",
        assessment: null,
        missingInputs: [],
        errorCode: null,
      })
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(requestSignalEngineAssessment).toHaveBeenNthCalledWith(
      2,
      {
        assetId: 101,
        timeframe: "1m",
        opening: false,
      },
      expect.any(AbortSignal)
    )
    expect(screen.getByRole("region", { name: "Buy" })).toHaveTextContent(
      "0/100"
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(screen.getByText("Đang cập nhật")).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Buy" })).toHaveTextContent(
      "0/100"
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(screen.getByText(/Thiếu dữ liệu.*TICK_SIZE/)).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Sell" })).toHaveTextContent(
      "65/100"
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(
      screen.getByText(dictionary.marketCharts.signalEngine.error)
    ).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Buy" })).toHaveTextContent(
      "0/100"
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(screen.getByRole("region", { name: "Buy" })).toHaveTextContent(
      "77/100"
    )
    expect(screen.getByRole("region", { name: "Sell" })).toHaveTextContent(
      "33/100"
    )
    view.unmount()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000)
    })
    expect(requestSignalEngineAssessment).toHaveBeenCalledTimes(6)
  })

  it("shows the maximum Buy price for a confirmation scenario and retains data on a transport error", async () => {
    const ready = signalEngineResponse()
    ready.assessment!.pair.buy.entryCondition = {
      mode: "WATCH_ZONE",
      confirmation: "Candle closes above support",
      priceLimit: 108,
      skipCondition: "Price rises above 108",
      rationale: "Watch support",
    }
    vi.mocked(requestSignalEngineAssessment)
      .mockResolvedValueOnce(ready)
      .mockRejectedValueOnce(new Error("network"))
    render(panel())
    await act(async () => {})
    const buy = within(screen.getByRole("region", { name: "Buy" }))
    expect(buy.getByText("Watch zone")).toBeInTheDocument()
    expect(buy.getByText("Giá Buy tối đa")).toBeInTheDocument()
    expect(buy.getByText("Candle closes above support")).toBeInTheDocument()
    expect(buy.getByText("Price rises above 108")).toBeInTheDocument()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(
      screen.getByText(dictionary.marketCharts.signalEngine.error)
    ).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Buy" })).toHaveTextContent(
      "0/100"
    )
  })

  it("ignores responses from an old context and earlier overlapping polls", async () => {
    const old = deferred<SignalEnginePollResponse>()
    const olderPoll = deferred<SignalEnginePollResponse>()
    vi.mocked(requestSignalEngineAssessment)
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce(signalEngineResponse(102, "1h"))
      .mockReturnValueOnce(olderPoll.promise)
      .mockResolvedValueOnce(signalEngineResponse(102, "1h"))
    const view = render(panel())
    const oldSignal = vi.mocked(requestSignalEngineAssessment).mock.calls[0][1]
    view.rerender(panel(102, "1h"))
    expect(oldSignal.aborted).toBe(true)
    await act(async () => {})
    expect(requestSignalEngineAssessment).toHaveBeenNthCalledWith(
      2,
      {
        assetId: 102,
        timeframe: "1h",
        opening: true,
      },
      expect.any(AbortSignal)
    )
    await act(async () => {
      old.resolve(signalEngineResponse())
    })
    expect(screen.getByText(/XAUUSD.*1h/)).toBeInTheDocument()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000)
    })
    const stale = signalEngineResponse(102, "1h")
    stale.assessment!.pair.buy.score = 99
    await act(async () => {
      olderPoll.resolve(stale)
    })
    expect(screen.getByRole("region", { name: "Buy" })).toHaveTextContent(
      "0/100"
    )
  })

  it("cancels an in-flight request and timer when closed", async () => {
    const pending = deferred<SignalEnginePollResponse>()
    vi.mocked(requestSignalEngineAssessment).mockReturnValue(pending.promise)
    const view = render(panel())
    const signal = vi.mocked(requestSignalEngineAssessment).mock.calls[0][1]
    view.unmount()
    expect(signal.aborted).toBe(true)
    await act(async () => {
      pending.resolve(signalEngineResponse())
      await vi.advanceTimersByTimeAsync(120_000)
    })
    expect(requestSignalEngineAssessment).toHaveBeenCalledTimes(1)
  })
})
