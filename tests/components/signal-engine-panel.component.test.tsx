// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/app/[lang]/(main)/market-charts/signal-engine-client", () => ({
  requestSignalEngineAssessment: vi.fn(),
}))

import { SignalEnginePanel } from "@/app/[lang]/(main)/market-charts/signal-engine-panel"
import { SignalEngineSendProvider } from "@/app/[lang]/(main)/market-charts/signal-engine-send-context"
import { requestSignalEngineAssessment } from "@/app/[lang]/(main)/market-charts/signal-engine-client"
import { en as englishDictionary } from "@/app/lib/i18n/dictionaries/en"
import { vi as dictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { MarketChartTimeframe } from "@/app/lib/market-charts/definitions"
import type { SignalEnginePollResponse } from "@/app/lib/signal-engine/definitions"
import { signalEngineResponse } from "../fixtures/signal-engine"

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

function panel(
  assetId = 101,
  timeframe: MarketChartTimeframe = "1m",
  locale: "en" | "vi" = "vi"
) {
  return (
    <LocalizationProvider
      locale={locale}
      dictionary={locale === "vi" ? dictionary : englishDictionary}
    >
      <SignalEngineSendProvider>
        <SignalEnginePanel
          key={`${assetId}:${timeframe}`}
          assetId={assetId}
          symbol={assetId === 101 ? "BTC/USDT" : "XAUUSD"}
          timeframe={timeframe}
        />
      </SignalEngineSendProvider>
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
    const zonePrices = buy.getByText("Entry zone").nextElementSibling!
    expect(
      Array.from(zonePrices.children, (price) => price.textContent)
    ).toEqual(["100", "105"])
    expect(zonePrices).toHaveTextContent(/^100105$/)
    expect(buy.getByText("TP")).toBeVisible()
    expect(buy.queryByText("Enter at support")).not.toBeInTheDocument()
    const buyConditions = buy.getByRole("button", {
      name: dictionary.marketCharts.signalEngine.buyConditions,
    })
    expect(buyConditions).toHaveTextContent("Điều kiện vào")
    expect(buyConditions).toHaveClass("w-full")
    expect(buyConditions.previousElementSibling).toContainElement(
      buy.getByText("TP")
    )
    fireEvent.click(buyConditions)
    expect(buyConditions).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByText("Enter at support")).toBeInTheDocument()
    fireEvent.click(buyConditions)
    expect(screen.getByRole("region", { name: "Sell" })).toHaveTextContent(
      "65/100"
    )
    expect(sell.getByText("Watch zone")).toBeInTheDocument()
    const sellConditions = sell.getByRole("button", {
      name: dictionary.marketCharts.signalEngine.sellConditions,
    })
    expect(sellConditions).toHaveAttribute("aria-expanded", "false")
    expect(
      sell.queryByText("Candle closes below resistance")
    ).not.toBeInTheDocument()
    fireEvent.click(sellConditions)
    expect(sellConditions).toHaveAttribute("aria-expanded", "true")
    expect(
      screen.getByText("Candle closes below resistance")
    ).toBeInTheDocument()
    expect(screen.getByText("Giá Sell tối thiểu")).toBeInTheDocument()
    expect(screen.getByText("Price falls below 110")).toBeInTheDocument()
    expect(sell.getByText("SL")).toBeInTheDocument()
    expect(sell.getByText("TP")).toBeInTheDocument()
    const metadata = view.container.querySelector(
      "[data-slot=card-description]"
    )
    expect(metadata).toHaveTextContent(/BTC\/USDT.*1m.*Chấm lúc \d/)
    expect(metadata).not.toHaveTextContent("Chấm lúc lúc")
    const bars = view.container.querySelectorAll(
      '[aria-hidden="true"] > div > div'
    )
    expect(bars[0]).toHaveStyle({ width: "0%" })
    expect(bars[1]).toHaveStyle({ width: "65%" })
    expect(bars[0].parentElement).toHaveClass("justify-end")
    expect(bars[1].parentElement).toHaveClass("justify-start")

    const details = screen.getByRole("button", {
      name: dictionary.marketCharts.signalEngine.details,
    })
    const content = document.getElementById(
      details.getAttribute("aria-controls")!
    )
    expect(details).toHaveAttribute("aria-expanded", "false")
    expect(content).toHaveClass("max-md:hidden")
    fireEvent.click(details)
    expect(details).toHaveAttribute("aria-expanded", "true")
    expect(content).not.toHaveClass("max-md:hidden")
    fireEvent.click(details)
    expect(details).toHaveAttribute("aria-expanded", "false")
    expect(content).toHaveClass("max-md:hidden")
  })

  it("switches the conditions and full summary to the route locale for the same assessment", async () => {
    const response = signalEngineResponse()
    const pair = response.assessment!.pair
    pair.summary = "Sell is stronger because of resistance."
    const buy = {
      rationale: "Giá đang gần hỗ trợ.",
      basisRationale: "Giá đã phản ứng tại hỗ trợ.",
      entryRationale: "Vào lệnh tại hỗ trợ.",
      confirmation: null,
      skipCondition: "Bỏ qua khi hỗ trợ bị phá.",
    }
    pair.vietnamese = {
      summary: "Bán mạnh hơn vì giá gặp kháng cự.",
      buy,
      sell: { ...buy, confirmation: "Chờ nến đóng dưới kháng cự." },
    }
    vi.mocked(requestSignalEngineAssessment).mockResolvedValue(response)
    const view = render(panel())
    await act(async () => {})
    fireEvent.click(
      screen.getByRole("button", {
        name: dictionary.marketCharts.signalEngine.buyConditions,
      })
    )
    expect(screen.getByText(buy.entryRationale)).toBeInTheDocument()
    fireEvent.click(
      screen.getByRole("button", {
        name: dictionary.marketCharts.signalEngine.buyConditions,
      })
    )
    const explanationButton = screen.getByRole("button", {
      name: dictionary.marketCharts.signalEngine.scoreExplanation,
    })
    fireEvent.click(explanationButton)
    const localized = screen.getByText(pair.vietnamese.summary)
    expect(localized).not.toHaveClass("overflow-y-auto")

    view.rerender(panel(101, "1m", "en"))
    expect(screen.getByText(pair.summary)).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Sell" })).toHaveTextContent(
      "65/100"
    )
    expect(requestSignalEngineAssessment).toHaveBeenCalledTimes(1)
    fireEvent.click(
      screen.getByRole("button", {
        name: englishDictionary.marketCharts.signalEngine.scoreExplanation,
      })
    )
    fireEvent.click(
      screen.getByRole("button", {
        name: englishDictionary.marketCharts.signalEngine.buyConditions,
      })
    )
    expect(
      screen.getByText(pair.buy.entryCondition.rationale)
    ).toBeInTheDocument()
  })

  it("opens the full score explanation when the info button is hovered", async () => {
    vi.useRealTimers()
    const response = signalEngineResponse()
    response.assessment!.pair.summary =
      "Buy is stronger because of support. Sellers have not invalidated the zone."
    vi.mocked(requestSignalEngineAssessment).mockResolvedValue(response)
    render(panel())
    await act(async () => {})
    const trigger = screen.getByRole("button", {
      name: dictionary.marketCharts.signalEngine.scoreExplanation,
    })
    await userEvent.hover(trigger)
    expect(
      await screen.findByText(response.assessment!.pair.summary)
    ).toBeVisible()
  })

  it("shows a shared score explanation only for the displayed assessment", async () => {
    const legacy = signalEngineResponse()
    const current = signalEngineResponse()
    current.assessment!.pair.summary = "Sell is stronger because of resistance."
    const replacement = signalEngineResponse()
    replacement.assessment!.id = 2
    replacement.assessment!.pair.summary = "Buy is stronger because of the EMA."
    vi.mocked(requestSignalEngineAssessment)
      .mockResolvedValueOnce(legacy)
      .mockResolvedValueOnce(current)
      .mockResolvedValueOnce({
        ...legacy,
        assessment: null,
        status: "UPDATING",
      })
      .mockResolvedValueOnce(replacement)
      .mockResolvedValueOnce(signalEngineResponse(102, "1h"))
    const view = render(panel())
    await act(async () => {})
    const name = dictionary.marketCharts.signalEngine.scoreExplanation
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument()
    await act(async () => vi.advanceTimersByTimeAsync(60_000))
    fireEvent.click(screen.getByRole("button", { name }))
    const popup = screen.getByText(
      current.assessment!.pair.summary
    ).parentElement!
    expect(popup).toHaveTextContent(current.assessment!.pair.summary)

    await act(async () => vi.advanceTimersByTimeAsync(60_000))
    expect(popup).toHaveTextContent(current.assessment!.pair.summary)

    await act(async () => vi.advanceTimersByTimeAsync(60_000))
    expect(popup).toHaveTextContent(replacement.assessment!.pair.summary)

    view.rerender(panel(102, "1h"))
    await act(async () => {})
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument()
  })

  it("polls immediately and every 60 seconds, keeps the completed pair through pending, missing and error states, then replaces it", async () => {
    const initial = deferred<SignalEnginePollResponse>()
    const ready = signalEngineResponse()
    const summary = "The assessment shows support for Buy."
    ready.assessment!.pair.summary = summary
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
    const infoTrigger = screen.getByRole("button", {
      name: dictionary.marketCharts.signalEngine.scoreExplanation,
    })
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
    const previousAssessment = screen.getByRole("button", {
      name: dictionary.marketCharts.signalEngine.lastAssessment,
    })
    expect(previousAssessment).toBe(infoTrigger)
    expect(previousAssessment).toBeVisible()
    expect(previousAssessment).toHaveTextContent(/^$/)
    expect(
      screen.queryByText(/Thiếu dữ liệu.*TICK_SIZE/)
    ).not.toBeInTheDocument()
    fireEvent.click(previousAssessment)
    const previousDetails = screen.getByRole("dialog", {
      name: dictionary.marketCharts.signalEngine.scoreExplanation,
    })
    expect(previousDetails).toHaveTextContent(/Thiếu dữ liệu.*TICK_SIZE/)
    expect(previousDetails).toHaveTextContent(summary)
    expect(previousDetails.textContent!.indexOf(summary)).toBeLessThan(
      previousDetails.textContent!.indexOf(
        dictionary.marketCharts.signalEngine.lastAssessment
      )
    )
    expect(screen.getByRole("region", { name: "Sell" })).toHaveTextContent(
      "65/100"
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(
      screen.getByRole("dialog", {
        name: dictionary.marketCharts.signalEngine.scoreExplanation,
      })
    ).toHaveTextContent(dictionary.marketCharts.signalEngine.error)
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
    fireEvent.click(
      buy.getByRole("button", {
        name: dictionary.marketCharts.signalEngine.buyConditions,
      })
    )
    expect(screen.getByText("Giá Buy tối đa")).toBeInTheDocument()
    expect(screen.getByText("Candle closes above support")).toBeInTheDocument()
    expect(screen.getByText("Price rises above 108")).toBeInTheDocument()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    fireEvent.click(
      screen.getByRole("button", {
        name: dictionary.marketCharts.signalEngine.lastAssessment,
      })
    )
    expect(
      screen.getByRole("dialog", {
        name: dictionary.marketCharts.signalEngine.lastAssessment,
      })
    ).toHaveTextContent(dictionary.marketCharts.signalEngine.error)
    expect(screen.getByRole("region", { name: "Buy" })).toHaveTextContent(
      "0/100"
    )
  })

  it("reports a late timeout before the first assessment and recovers on the next poll", async () => {
    const first = deferred<SignalEnginePollResponse>()
    const next = deferred<SignalEnginePollResponse>()
    vi.mocked(requestSignalEngineAssessment)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(next.promise)
    render(panel())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(requestSignalEngineAssessment).toHaveBeenCalledTimes(2)
    await act(async () => {
      first.reject(new Error("timeout"))
    })
    expect(
      screen.getByText(dictionary.marketCharts.signalEngine.error)
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("region", { name: "Buy" })
    ).not.toBeInTheDocument()

    await act(async () => {
      next.resolve(signalEngineResponse())
    })
    expect(
      screen.queryByText(dictionary.marketCharts.signalEngine.error)
    ).not.toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Buy" })).toHaveTextContent(
      "0/100"
    )
    expect(screen.getByRole("region", { name: "Sell" })).toHaveTextContent(
      "65/100"
    )
  })

  it("explains recovery in English after a timeout and retries while open", async () => {
    vi.mocked(requestSignalEngineAssessment)
      .mockRejectedValueOnce(new Error("timeout"))
      .mockResolvedValueOnce(signalEngineResponse())
    render(
      <LocalizationProvider locale="en" dictionary={englishDictionary}>
        <SignalEngineSendProvider>
          <SignalEnginePanel assetId={101} symbol="BTC/USDT" timeframe="1m" />
        </SignalEngineSendProvider>
      </LocalizationProvider>
    )
    await act(async () => {})
    expect(screen.getAllByRole("status")[0]).toHaveTextContent(
      "Could not load Signal Engine scenarios. The panel retries every 60 seconds while open; turn Signal Engine off and on to retry now."
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(requestSignalEngineAssessment).toHaveBeenCalledTimes(2)
    expect(screen.getAllByRole("status")[0]).toBeEmptyDOMElement()
    expect(screen.getByRole("region", { name: "Buy" })).toHaveTextContent(
      "0/100"
    )
    expect(screen.getByRole("region", { name: "Sell" })).toHaveTextContent(
      "65/100"
    )
  })

  it("keeps the completed pair after a late timeout and replaces it on recovery", async () => {
    const slow = deferred<SignalEnginePollResponse>()
    const next = deferred<SignalEnginePollResponse>()
    const updated = signalEngineResponse()
    updated.assessment!.pair.buy.score = 77
    updated.assessment!.pair.sell.score = 33
    vi.mocked(requestSignalEngineAssessment)
      .mockResolvedValueOnce(signalEngineResponse())
      .mockReturnValueOnce(slow.promise)
      .mockReturnValueOnce(next.promise)
    render(panel())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000)
    })
    expect(requestSignalEngineAssessment).toHaveBeenCalledTimes(3)
    await act(async () => {
      slow.reject(new Error("timeout"))
    })
    fireEvent.click(
      screen.getByRole("button", {
        name: dictionary.marketCharts.signalEngine.lastAssessment,
      })
    )
    expect(
      screen.getByRole("dialog", {
        name: dictionary.marketCharts.signalEngine.lastAssessment,
      })
    ).toHaveTextContent(dictionary.marketCharts.signalEngine.error)
    expect(screen.getByRole("region", { name: "Buy" })).toHaveTextContent(
      "0/100"
    )
    expect(screen.getByRole("region", { name: "Sell" })).toHaveTextContent(
      "65/100"
    )
    await act(async () => {
      next.resolve(updated)
    })
    expect(
      screen.queryByText(dictionary.marketCharts.signalEngine.error)
    ).not.toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Buy" })).toHaveTextContent(
      "77/100"
    )
    expect(screen.getByRole("region", { name: "Sell" })).toHaveTextContent(
      "33/100"
    )
  })

  it("ignores a late failure after a newer poll or chart context has completed", async () => {
    const older = deferred<SignalEnginePollResponse>()
    const oldContext = deferred<SignalEnginePollResponse>()
    vi.mocked(requestSignalEngineAssessment)
      .mockReturnValueOnce(older.promise)
      .mockResolvedValueOnce(signalEngineResponse())
      .mockReturnValueOnce(oldContext.promise)
      .mockResolvedValueOnce(signalEngineResponse(102, "1h"))
    const view = render(panel())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
      older.reject(new Error("timeout"))
    })
    expect(
      screen.queryByText(dictionary.marketCharts.signalEngine.error)
    ).not.toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Buy" })).toHaveTextContent(
      "0/100"
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    const oldSignal = vi.mocked(requestSignalEngineAssessment).mock.calls[2][1]
    view.rerender(panel(102, "1h"))
    expect(oldSignal.aborted).toBe(true)
    await act(async () => {
      oldContext.reject(new Error("timeout"))
    })
    expect(screen.getByText(/XAUUSD.*1h/)).toBeInTheDocument()
    expect(
      screen.queryByText(dictionary.marketCharts.signalEngine.error)
    ).not.toBeInTheDocument()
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
