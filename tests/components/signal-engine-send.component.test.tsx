// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useState } from "react"

vi.mock("@/app/[lang]/(main)/market-charts/signal-engine-client", () => ({
  requestSignalEngineAssessment: vi.fn(),
}))
vi.mock("@/app/api/signal-engine/action", () => ({
  getSignalEngineTarget: vi.fn(),
  sendSignalEngineScenario: vi.fn(),
}))
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}))

import { SignalEnginePanel } from "@/app/[lang]/(main)/market-charts/signal-engine-panel"
import {
  SignalEngineSendProvider,
  SignalEngineSendStatus,
} from "@/app/[lang]/(main)/market-charts/signal-engine-send-context"
import { requestSignalEngineAssessment } from "@/app/[lang]/(main)/market-charts/signal-engine-client"
import {
  getSignalEngineTarget,
  sendSignalEngineScenario,
} from "@/app/api/signal-engine/action"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { vi as vietnamese } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { OverlayPortalContainerProvider } from "@/components/ui/overlay-portal-container"
import { toast } from "sonner"
import { signalEngineResponse } from "../fixtures/signal-engine"

const target = { destination: { id: 12, name: "Alerts" }, outputLanguage: "en" }
const sent = {
  outcome: "SENT" as const,
  destination: target.destination,
  scoredAt: "2026-12-01T12:00:00Z",
}
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
function panel(locale: "en" | "vi" = "en") {
  return (
    <LocalizationProvider
      locale={locale}
      dictionary={locale === "en" ? en : vietnamese}
    >
      <SignalEnginePanel
        workspaceId={7}
        assetId={101}
        symbol="BTC/USDT"
        timeframe="1m"
      />
    </LocalizationProvider>
  )
}
async function openPanel(locale: "en" | "vi" = "en") {
  render(<SignalEngineSendProvider>{panel(locale)}</SignalEngineSendProvider>)
  await act(async () => {})
}

describe("Signal Engine Telegram sending", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(requestSignalEngineAssessment)
      .mockReset()
      .mockResolvedValue(signalEngineResponse())
    vi.mocked(getSignalEngineTarget).mockReset().mockResolvedValue(target)
    vi.mocked(sendSignalEngineScenario).mockReset().mockResolvedValue(sent)
    vi.mocked(toast.success).mockReset()
    vi.mocked(toast.warning).mockReset()
    vi.mocked(toast.error).mockReset()
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it("sends the displayed Buy and Sell AI versions and suppresses duplicate pending clicks", async () => {
    const pending = deferred<typeof sent>()
    vi.mocked(sendSignalEngineScenario).mockReturnValueOnce(pending.promise)
    await openPanel()
    expect(getSignalEngineTarget).toHaveBeenCalledWith(7)
    expect(screen.getByText("Telegram · Alerts")).toBeInTheDocument()
    const buy = screen.getByRole("button", { name: /^Send Buy scenario/ })
    fireEvent.click(buy)
    fireEvent.click(buy)
    expect(sendSignalEngineScenario).toHaveBeenCalledTimes(1)
    expect(sendSignalEngineScenario).toHaveBeenCalledWith(
      {
        workspaceId: 7,
        assessmentId: 1,
        destinationId: 12,
        direction: "BUY",
      },
      "en"
    )
    await act(async () => pending.resolve(sent))
    fireEvent.click(screen.getByRole("button", { name: /^Send Sell scenario/ }))
    await act(async () => {})
    expect(sendSignalEngineScenario).toHaveBeenLastCalledWith(
      {
        workspaceId: 7,
        assessmentId: 1,
        destinationId: 12,
        direction: "SELL",
      },
      "en"
    )
    expect(toast.success).toHaveBeenCalledWith("Sent to Alerts.")
  })

  it("does not send again when the panel is turned off and back on while a send is pending", async () => {
    const pending = deferred<typeof sent>()
    vi.mocked(sendSignalEngineScenario).mockReturnValueOnce(pending.promise)
    function Workbench() {
      const [visible, setVisible] = useState(true)
      return (
        <SignalEngineSendProvider>
          <button onClick={() => setVisible((value) => !value)}>Engine</button>
          {visible ? panel() : null}
        </SignalEngineSendProvider>
      )
    }
    render(<Workbench />)
    await act(async () => {})
    fireEvent.click(screen.getByRole("button", { name: /^Send Buy scenario/ }))
    fireEvent.click(screen.getByRole("button", { name: "Engine" }))
    fireEvent.click(screen.getByRole("button", { name: "Engine" }))
    await act(async () => {})
    fireEvent.click(screen.getByRole("button", { name: /^Send Buy scenario/ }))
    expect(sendSignalEngineScenario).toHaveBeenCalledTimes(1)
    await act(async () => pending.resolve(sent))
  })

  it.each([false, true])(
    "renders both dialogs in the appropriate portal when fullscreen=%s",
    async (fullscreen) => {
      const surface = document.createElement("section")
      document.body.append(surface)
      render(
        <OverlayPortalContainerProvider value={fullscreen ? surface : null}>
          <SignalEngineSendProvider>{panel()}</SignalEngineSendProvider>
        </OverlayPortalContainerProvider>,
        { container: surface }
      )
      await act(async () => {})
      fireEvent.click(screen.getByRole("button", { name: "Edit Buy signal" }))
      const dialog = screen.getByRole("dialog", { name: "Edit Buy signal" })
      expect(surface.contains(dialog)).toBe(fullscreen)
      fireEvent.change(within(dialog).getByLabelText("SL"), {
        target: { value: "91" },
      })
      fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))
      const confirmation = screen.getByRole("alertdialog")
      expect(surface.contains(confirmation)).toBe(fullscreen)
      fireEvent.click(
        within(confirmation).getByRole("button", { name: "Keep editing" })
      )
      expect(within(dialog).getByLabelText("SL")).toHaveValue("91")
      fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))
      fireEvent.click(
        within(screen.getByRole("alertdialog")).getByRole("button", {
          name: "Discard changes",
        })
      )
      await act(async () => {})
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
      expect(
        screen.getByRole("button", { name: "Edit Buy signal" })
      ).toHaveFocus()
    }
  )

  it.each(["quick", "form"])(
    "shows the successful %s send and destination inside fullscreen",
    async (mode) => {
      const surface = document.createElement("section")
      document.body.append(surface)
      render(
        <OverlayPortalContainerProvider value={surface}>
          <SignalEngineSendProvider>
            <SignalEngineSendStatus />
            {panel()}
          </SignalEngineSendProvider>
        </OverlayPortalContainerProvider>,
        { container: surface }
      )
      await act(async () => {})
      if (mode === "quick") {
        fireEvent.click(
          screen.getByRole("button", { name: /^Send Buy scenario/ })
        )
      } else {
        fireEvent.click(screen.getByRole("button", { name: "Edit Buy signal" }))
        fireEvent.click(
          screen.getByRole("button", { name: "Send to Telegram" })
        )
      }
      await act(async () => {})
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
      expect(within(surface).getByText("Sent to Alerts.")).toBeInTheDocument()
    }
  )

  it("keeps the edited A snapshot while the chart updates to B and sends only the changed SL", async () => {
    const b = signalEngineResponse()
    b.assessment!.id = 2
    b.assessment!.pair.buy.score = 77
    b.assessment!.pair.buy.stopLoss = 80
    vi.mocked(requestSignalEngineAssessment)
      .mockResolvedValueOnce(signalEngineResponse())
      .mockResolvedValueOnce(b)
    await openPanel()
    fireEvent.click(screen.getByRole("button", { name: "Edit Buy signal" }))
    let dialog = within(screen.getByRole("dialog", { name: "Edit Buy signal" }))
    expect(dialog.getByLabelText("Entry low")).toHaveValue("100")
    expect(dialog.getByLabelText("TP")).toHaveValue("115")
    fireEvent.change(dialog.getByLabelText("SL"), {
      target: { value: "91.25" },
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    dialog = within(screen.getByRole("dialog", { name: "Edit Buy signal" }))
    expect(dialog.getByText(/new AI assessment/)).toBeInTheDocument()
    expect(dialog.getByLabelText("SL")).toHaveValue("91.25")
    expect(dialog.getByText(/0\/100/)).toBeInTheDocument()
    fireEvent.click(dialog.getByRole("button", { name: "Send to Telegram" }))
    await act(async () => {})
    expect(sendSignalEngineScenario).toHaveBeenCalledWith(
      {
        workspaceId: 7,
        assessmentId: 1,
        destinationId: 12,
        direction: "BUY",
        edit: { stopLoss: "91.25" },
      },
      "en"
    )
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Buy" })).toHaveTextContent(
      "77/100"
    )
    fireEvent.click(screen.getByRole("button", { name: /^Send Buy scenario/ }))
    await act(async () => {})
    expect(sendSignalEngineScenario).toHaveBeenLastCalledWith(
      { workspaceId: 7, assessmentId: 2, destinationId: 12, direction: "BUY" },
      "en"
    )
  })

  it("opens Sell confirmation mode, validates missing and unreadable fields on mode change, and retains the literal confirmation", async () => {
    await openPanel("vi")
    fireEvent.click(screen.getByRole("button", { name: "Chỉnh tín hiệu Sell" }))
    const dialog = within(
      screen.getByRole("dialog", { name: "Chỉnh tín hiệu Sell" })
    )
    expect(dialog.getByLabelText("Quy tắc xác nhận")).toHaveValue(
      "Candle closes below resistance"
    )
    expect(dialog.getByLabelText("Giá Sell tối thiểu")).toHaveValue("110")
    fireEvent.click(dialog.getByRole("button", { name: "Khi chạm vùng" }))
    expect(dialog.queryByLabelText("Quy tắc xác nhận")).not.toBeInTheDocument()
    fireEvent.click(dialog.getByRole("button", { name: "Chờ xác nhận giá" }))
    fireEvent.change(dialog.getByLabelText("Quy tắc xác nhận"), {
      target: { value: "" },
    })
    fireEvent.change(dialog.getByLabelText("SL"), {
      target: { value: "1,2,3" },
    })
    fireEvent.click(dialog.getByRole("button", { name: "Gửi tới Telegram" }))
    expect(dialog.getByText("Vui lòng nhập trường này.")).toBeInTheDocument()
    expect(dialog.getByText(/Giá không đọc được/)).toBeInTheDocument()
    expect(sendSignalEngineScenario).not.toHaveBeenCalled()
    fireEvent.change(dialog.getByLabelText("Quy tắc xác nhận"), {
      target: { value: "  Chờ nến đóng dưới 1,0870.  " },
    })
    fireEvent.change(dialog.getByLabelText("SL"), {
      target: { value: "1.090,5" },
    })
    fireEvent.click(dialog.getByRole("button", { name: "Gửi tới Telegram" }))
    await act(async () => {})
    expect(sendSignalEngineScenario).toHaveBeenCalledWith(
      {
        workspaceId: 7,
        assessmentId: 1,
        destinationId: 12,
        direction: "SELL",
        edit: {
          confirmation: "  Chờ nến đóng dưới 1,0870.  ",
          stopLoss: "1.090,5",
        },
      },
      "vi"
    )
  })

  it("keeps a draft after failure, unknown and destination change, then sends only after an explicit retry", async () => {
    vi.mocked(sendSignalEngineScenario)
      .mockResolvedValueOnce({ ...sent, outcome: "FAILED" })
      .mockResolvedValueOnce({ ...sent, outcome: "UNKNOWN" })
      .mockResolvedValueOnce({
        ...sent,
        outcome: "DESTINATION_CHANGED",
        destination: { id: 13, name: "Alerts" },
      })
      .mockResolvedValueOnce(sent)
    await openPanel()
    fireEvent.click(screen.getByRole("button", { name: "Edit Sell signal" }))
    const dialog = within(
      screen.getByRole("dialog", { name: "Edit Sell signal" })
    )
    fireEvent.change(dialog.getByLabelText("SL"), { target: { value: "99" } })
    for (const message of [
      /Could not send/,
      /result is unconfirmed/,
      /destination changed/,
    ]) {
      fireEvent.click(dialog.getByRole("button", { name: "Send to Telegram" }))
      await act(async () => {})
      expect(dialog.getByText(message)).toBeInTheDocument()
      expect(dialog.getByLabelText("SL")).toHaveValue("99")
    }
    expect(sendSignalEngineScenario).toHaveBeenCalledTimes(3)
    fireEvent.click(dialog.getByRole("button", { name: "Send to Telegram" }))
    await act(async () => {})
    expect(sendSignalEngineScenario).toHaveBeenLastCalledWith(
      expect.objectContaining({ destinationId: 13, edit: { stopLoss: "99" } }),
      "en"
    )
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("requires confirmation fields after switching Buy mode and blocks duplicate form submits while pending", async () => {
    const pending = deferred<typeof sent>()
    vi.mocked(sendSignalEngineScenario).mockReturnValueOnce(pending.promise)
    await openPanel()
    fireEvent.click(screen.getByRole("button", { name: "Edit Buy signal" }))
    const dialog = within(
      screen.getByRole("dialog", { name: "Edit Buy signal" })
    )
    fireEvent.click(
      dialog.getByRole("button", { name: "Wait for price confirmation" })
    )
    expect(dialog.getByLabelText("Observation low")).toHaveValue("100")
    fireEvent.click(dialog.getByRole("button", { name: "Send to Telegram" }))
    expect(dialog.getAllByText("Enter a value.")).toHaveLength(2)
    expect(dialog.getByLabelText("Confirmation rule")).toHaveFocus()
    fireEvent.change(dialog.getByLabelText("Confirmation rule"), {
      target: { value: "Close above 105" },
    })
    fireEvent.change(dialog.getByLabelText("Maximum Buy price"), {
      target: { value: "106" },
    })
    const submit = dialog.getByRole("button", { name: "Send to Telegram" })
    fireEvent.click(submit)
    fireEvent.click(submit)
    expect(sendSignalEngineScenario).toHaveBeenCalledTimes(1)
    expect(submit).toBeDisabled()
    expect(sendSignalEngineScenario).toHaveBeenCalledWith(
      expect.objectContaining({
        edit: {
          mode: "WATCH_ZONE",
          confirmation: "Close above 105",
          priceLimit: "106",
        },
      }),
      "en"
    )
    await act(async () => pending.resolve(sent))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("allows editing without a destination and requires an explicit choice to replace a dirty draft", async () => {
    const b = signalEngineResponse()
    b.assessment!.id = 2
    b.assessment!.pair.buy.stopLoss = 80
    vi.mocked(getSignalEngineTarget).mockResolvedValue({
      destination: null,
      outputLanguage: null,
    })
    vi.mocked(requestSignalEngineAssessment)
      .mockResolvedValueOnce(signalEngineResponse())
      .mockResolvedValueOnce(b)
    await openPanel()
    expect(
      screen.getByRole("button", { name: /^Send Buy scenario/ })
    ).toBeDisabled()
    fireEvent.click(screen.getByRole("button", { name: "Edit Buy signal" }))
    const dialog = within(
      screen.getByRole("dialog", { name: "Edit Buy signal" })
    )
    expect(
      dialog.getByRole("button", { name: "Send to Telegram" })
    ).toBeDisabled()
    fireEvent.change(dialog.getByLabelText("SL"), { target: { value: "91" } })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    fireEvent.click(
      dialog.getByRole("button", { name: "Switch to the latest version" })
    )
    const confirm = within(screen.getByRole("alertdialog"))
    fireEvent.click(confirm.getByRole("button", { name: "Discard changes" }))
    expect(dialog.getByLabelText("SL")).toHaveValue("80")
    expect(sendSignalEngineScenario).not.toHaveBeenCalled()
  })

  it("refreshes an unavailable target without losing the open draft", async () => {
    vi.mocked(getSignalEngineTarget)
      .mockResolvedValueOnce({ destination: null, outputLanguage: null })
      .mockResolvedValueOnce(target)
    await openPanel()
    fireEvent.click(screen.getByRole("button", { name: "Edit Buy signal" }))
    const dialog = within(
      screen.getByRole("dialog", { name: "Edit Buy signal" })
    )
    fireEvent.change(dialog.getByLabelText("SL"), { target: { value: "91" } })
    expect(
      dialog.getByRole("button", { name: "Send to Telegram" })
    ).toBeDisabled()
    fireEvent.click(dialog.getByRole("button", { name: "Try again" }))
    await act(async () => {})
    expect(dialog.getByText("Telegram · Alerts")).toBeInTheDocument()
    expect(dialog.getByLabelText("SL")).toHaveValue("91")
    expect(
      dialog.getByRole("button", { name: "Send to Telegram" })
    ).toBeEnabled()
  })
})
