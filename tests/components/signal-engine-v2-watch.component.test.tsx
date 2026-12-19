// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { WatchAlerts } from "@/app/[lang]/(main)/market-charts/watch-alerts"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { btcTask } from "../fixtures/watch-alerts"

vi.mock("@/app/lib/signal-engine/v2", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/lib/signal-engine/v2")>()),
  signalV2: true,
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const task = { ...btcTask, destination: "1".repeat(64) }
const state = {
  stream: task.streamId,
  tasks: [task],
  background: true,
  autoSend: true,
  assessment: null,
  target: { label: "Test route", type: "PRIVATE", destination: task.destination },
}

async function open() {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(state))
  vi.stubGlobal("fetch", fetch)
  const streams: Feed[] = []
  class Feed extends EventTarget {
    constructor() {
      super()
      streams.push(this)
    }
    close() {}
    emit(data = state) {
      act(() => {
        this.dispatchEvent(new MessageEvent("snapshot", { data: JSON.stringify(data) }))
      })
    }
  }
  vi.stubGlobal("EventSource", Feed)
  const labels = en.marketCharts.watchAlerts
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <WatchAlerts
        scope={{ workspaceId: 1, assetId: 2 }}
        symbol="BTC/USDT"
        ref={null}
        getSelection={() => null}
        reload={async () => {}}
      />
    </LocalizationProvider>
  )
  const button = (name: string) => screen.getByRole("button", { name })
  fireEvent.click(button(labels.title))
  await screen.findByRole("button", { name: labels.pause })
  return { stream: streams[0], fetch, labels, button }
}

it("does not undo a newer control when an earlier snapshot arrives", async () => {
  const { stream, button, labels } = await open()
  stream.emit({ ...state, tasks: [{ ...task, control: 2, status: "PAUSED" }] })
  expect(button(labels.resume)).toBeTruthy()
  stream.emit()
  expect(button(labels.resume)).toBeTruthy()
})

it("keeps private tasks cleared after a 403 even if a buffered SSE arrives", async () => {
  const { stream, fetch, button, labels } = await open()
  fetch.mockResolvedValueOnce(new Response(null, { status: 403 }))
  fireEvent.click(button(labels.refresh))
  await screen.findByText(labels.denied)
  stream.emit()
  expect(screen.queryByRole("button", { name: labels.pause })).toBeNull()
  expect(screen.queryByText(/Test route/)).toBeNull()
  fetch.mockResolvedValueOnce(Response.json(state))
  fireEvent.click(button(labels.refresh))
  await screen.findByRole("button", { name: labels.pause })
  stream.emit({ ...state, tasks: [] })
  expect(button(labels.pause)).toBeTruthy()
})
