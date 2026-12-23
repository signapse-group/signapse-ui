// @vitest-environment jsdom
import { render, fireEvent, act, cleanup, screen } from "@testing-library/react"
import { vi, it, expect, afterEach } from "vitest"
import type { Chart } from "klinecharts"
import {
  LiveChartAlerts,
  shiftZone,
} from "@/app/[lang]/(main)/market-charts/alerts/live-chart"
import {
  singleRule,
  leaves,
  validRule,
} from "@/app/[lang]/(main)/market-charts/alerts/conditions"
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
it("moves a whole zone without rounding away its width or hiding invalid boundaries", () => {
  const rule = singleRule({ operator: "enters", lower: "5.20", upper: "5.60" })
  expect(leaves(shiftZone(rule, "first", 1.233, 2))[0]).toMatchObject({
    lower: "6.43",
    upper: "6.83",
  })
  expect(validRule(shiftZone(rule, "first", -6, 2))).toBe(false)
})
it("projects crosshair, right-click and hold from the current candle pane and ignores pans", () => {
  vi.useFakeTimers()
  const pane = document.createElement("div")
  Object.defineProperty(pane, "clientHeight", { value: 300 })
  let scale = 1
  let crosshair: (data: unknown) => void = () => {}
  const chart = {
    subscribeAction: (_: string, cb: typeof crosshair) => {
      crosshair = cb
    },
    unsubscribeAction: vi.fn(),
    convertFromPixel: ([{ y }]: { y: number }[]) => [
      { value: (200 - y) * scale },
    ],
  } as unknown as Chart
  const create = vi.fn()
  render(
    <LiveChartAlerts
      pane={pane}
      chart={chart}
      precision={2}
      ready={() => true}
      alerts={{
        lang: "en",
        create,
        rows: [],
        selected: null,
        focus: vi.fn(),
        change: vi.fn(),
        cancelPick: vi.fn(),
      }}
    />
  )
  act(() => crosshair({ paneId: "candle_pane", y: 40 }))
  fireEvent.click(screen.getByRole("button", { name: /160.00/ }))
  scale = 2
  fireEvent.contextMenu(pane, { clientY: 90 })
  fireEvent.contextMenu(pane, { clientY: 250 })
  function touch(type: string, clientY: number) {
    const event = new MouseEvent(type, { clientY })
    Object.defineProperty(event, "pointerType", { value: "touch" })
    fireEvent(pane, event)
  }
  touch("pointerdown", 50)
  touch("pointermove", 70)
  act(() => vi.advanceTimersByTime(600))
  touch("pointerdown", 60)
  act(() => vi.advanceTimersByTime(600))
  expect(create.mock.calls).toEqual([["160.00"], ["220.00"], ["280.00"]])
})
