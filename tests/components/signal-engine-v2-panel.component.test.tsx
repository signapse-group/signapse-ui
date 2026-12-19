// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { SignalV2Panel } from "@/app/[lang]/(main)/market-charts/signal-v2-panel"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { vi as vn } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
it.each(["vi", "en"] as const)(
  "uses explicit review and discards older SSE snapshots in %s",
  async (locale) => {
    const dictionary = locale === "vi" ? vn : en
    const t = dictionary.marketCharts.watchAlerts
    const empty = {
      stream: "BINANCE_SPOT/BTCUSDT/LAST",
      assessment: null,
      tasks: [],
      background: false,
      autoSend: false,
      target: null,
    }
    const http = vi
      .fn<(url: string, init?: RequestInit) => Promise<Response>>()
      .mockImplementation(async () => Response.json(empty))
    vi.stubGlobal("fetch", http)
    const streams: Feed[] = []
    class Feed extends EventTarget {
      constructor() {
        super()
        streams.push(this)
      }
      close = vi.fn()
      onerror = () => {}
      publish(
        version: number,
        thesis: string,
        generation = 2,
        available = false,
        pending = false
      ) {
        this.dispatchEvent(
          new MessageEvent("snapshot", {
            data: JSON.stringify({
              ...empty,
              manualSend: generation === 3 && !pending,
              target: { destination: "a".repeat(64), label: "Test", type: "PRIVATE" },
              assessment: {
                scope: "4be2db51-b6cc-4957-b0cc-a9d71b300a45",
                version,
                thesis,
                reason: thesis,
                generation,
                interruption:
                  generation === 2
                    ? {
                        inactiveSince: "2026-12-19T08:00:00Z",
                        reopened: "2026-12-19T10:00:00Z",
                        reviewedSince: false,
                      }
                    : null,
                entry: available
                  ? {
                      status: "AVAILABLE",
                      confirmed: new Date().toISOString(),
                      entryUntil: new Date(Date.now() + 3600000).toISOString(),
                      until: new Date(Date.now() + 14400000).toISOString(),
                      revision: 1,
                      lower: "46990",
                      upper: "47010",
                      stop: "46800",
                      targets: ["47500"],
                      lastObservation: new Date().toISOString(),
                    }
                  : null,
                scenarios: { BUY: "WAIT" },
                until: new Date(Date.now() + 90000).toISOString(),
                reviewed: version === 1 ? null : "2026-12-19T11:00:00Z",
                reviewState: pending ? "PENDING" : version === 1 ? "BLOCKED" : "COMMITTED",
                cutoff: "2026-12-19T11:00:00Z",
                tradeTime: "2026-12-19T10:59:59Z",
                capturedLast: "47286.89000000",
                assumptions: ["H1"],
                gate: "VERIFIED_AT_REVIEW",
                evidence: ["H1", "GATES"],
              },
            }),
          })
        )
      }
    }
    vi.stubGlobal("EventSource", Feed)
    const ui = render(
      <LocalizationProvider dictionary={dictionary} locale={locale}>
        <SignalV2Panel workspaceId={41} assetId={33} />
      </LocalizationProvider>
    )
    await waitFor(() => expect(streams).toHaveLength(1))
    const stream = streams[0]
    expect(http.mock.calls.map(([url]) => url)).toEqual([
      "/api/signal-engine/v2/snapshot?workspaceId=41&assetId=33",
      "/api/signal-engine/v2/OPEN",
    ])
    await act(async () => fireEvent.click(screen.getByText(t.initialize)))
    act(() => stream.publish(1, ""))
    expect(screen.getByText(t.reviewFailed)).toBeTruthy()
    await act(async () => fireEvent.click(screen.getByText(t.again)))
    act(() => {
      stream.publish(3, "Current")
      stream.publish(2, "Old")
    })
    expect(screen.getByText(/47286.89000000 USDT/)).toBeTruthy()
    const sendLabel = dictionary.marketCharts.signalEngine.send
    expect(screen.queryByText(sendLabel)).toBeNull()
    expect(screen.getByText("Current")).toBeTruthy()
    expect(screen.getByText(t.previousOnly)).toBeTruthy()
    fireEvent.click(screen.getByText(t.evidence))
    await waitFor(() =>
      expect(http.mock.calls.some(([url]) => url.endsWith("/EVIDENCE"))).toBe(
        true
      )
    )
    expect(screen.queryByText("Old")).toBeNull()
    await act(async () => fireEvent.click(screen.getByText(t.again)))
    act(() => {
      stream.publish(2, "New generation", 3, true)
      stream.publish(8, "Previous generation", 2)
    })
    expect(screen.getByText("New generation")).toBeTruthy()
    expect(screen.getByText(sendLabel)).toBeTruthy()
    expect(screen.queryByText("Previous generation")).toBeNull()
    expect(screen.getByText(/SL 46800/)).toBeTruthy()
    expect(
      screen.getByText(t.availability.AVAILABLE, { exact: false })
    ).toBeTruthy()
    act(() => stream.publish(3, "SUPPORTED", 3, true, true))
    expect(screen.getByText("SUPPORTED")).toBeTruthy()
    expect(screen.queryByText(sendLabel)).toBeNull()
    expect(screen.getByText(t.previousOnly)).toBeTruthy()
    expect(screen.getByText(t.reviewBusy)).toBeTruthy()
    expect(screen.queryByText(t.availability.AVAILABLE, { exact: false })).toBeNull()
    expect(screen.getByText(t.availability.UNKNOWN, { exact: false })).toBeTruthy()
    act(() => stream.publish(4, "Reviewed", 3, true))
    expect(screen.getByText(t.availability.AVAILABLE, { exact: false })).toBeTruthy()
    fireEvent.click(screen.getByText(sendLabel))
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Private draft" } })
    act(() => stream.publish(5, "Revised", 3, true))
    expect(screen.getByDisplayValue("Private draft")).toBeTruthy()
    expect(screen.getByText("v4 · Reviewed")).toBeTruthy()
    expect(screen.getByText("v5 · Revised")).toBeTruthy()
    const submit = screen.getByRole("button", { name: sendLabel }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)
    fireEvent.click(screen.getByRole("checkbox", { name: t.sendHistory }))
    expect(submit.disabled).toBe(false)
    http.mockResolvedValueOnce(Response.json({ status: "SENT" }))
    await act(async () => fireEvent.click(submit))
    const manual = http.mock.calls.filter(([url]) => url.endsWith("/manual"))
    expect(manual).toHaveLength(1)
    expect(JSON.parse(String(manual[0][1]?.body))).toMatchObject({
      version: 4,
      note: "Private draft",
      historical: true,
      confirmed: true,
      language: locale,
    })
    expect(screen.getByText("Revised")).toBeTruthy()
    http.mockResolvedValueOnce(new Response(null, { status: 403 }))
    await act(async () => stream.onerror())
    act(() => stream.publish(6, "Buffered after denial", 3, true))
    expect(screen.queryByText("Buffered after denial")).toBeNull()
    expect(screen.queryByText("Revised")).toBeNull()
    expect(
      screen.queryByText(t.availability.AVAILABLE, { exact: false })
    ).toBeNull()
    expect(screen.getByText(t.disconnected)).toBeTruthy()
    ui.unmount()
    expect(stream!.close).toHaveBeenCalledOnce()
    expect(
      http.mock.calls.slice(2).map(([url]) => url.split("/").at(-1))
    ).toEqual([
      "INITIALIZE",
      "ANALYZE_AGAIN",
      "EVIDENCE",
      "ANALYZE_AGAIN",
      "manual",
      "snapshot?workspaceId=41&assetId=33",
      "LEAVE",
    ])
  }
)

it("releases exactly the late OPEN viewer after the panel is unmounted", async () => {
  const empty = {
    stream: "BINANCE_SPOT/BTCUSDT/LAST",
    assessment: null,
    tasks: [],
    background: false,
    autoSend: false,
    target: null,
  }
  let resolveOpen!: (response: Response) => void
  const delayed = new Promise<Response>((resolve) => {
    resolveOpen = resolve
  })
  const http = vi.fn((url: string, init?: RequestInit) =>
    url.endsWith("/OPEN") && init?.method === "POST"
      ? delayed
      : Promise.resolve(Response.json(empty))
  )
  vi.stubGlobal("fetch", http)
  const view = render(
    <LocalizationProvider dictionary={en} locale="en">
      <SignalV2Panel workspaceId={41} assetId={33} />
    </LocalizationProvider>
  )
  await waitFor(() => expect(http).toHaveBeenCalledTimes(2))
  view.unmount()
  await act(async () => resolveOpen(Response.json(empty)))
  await waitFor(() => expect(http).toHaveBeenCalledTimes(3))
  const [, open, leave] = http.mock.calls
  expect(leave[0]).toMatch(/\/LEAVE$/)
  expect(leave[1]?.keepalive).toBe(true)
  expect(JSON.parse(String(leave[1]?.body)).viewer).toBe(
    JSON.parse(String(open[1]?.body)).viewer
  )
})
