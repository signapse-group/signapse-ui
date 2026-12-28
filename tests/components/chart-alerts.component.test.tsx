// @vitest-environment jsdom
import { render, fireEvent, act, cleanup, screen } from "@testing-library/react"
import { vi, it, expect, afterEach } from "vitest"
import { syncAlertCrosshair } from "@/app/[lang]/(main)/market-charts/alerts/crosshair"
import type { Chart, TooltipFeatureStyle } from "klinecharts"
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
  const fine = singleRule({
    operator: "inside",
    lower: "5.201",
    upper: "5.204",
  })
  expect(leaves(shiftZone(fine, "first", 1, 2))[0]).toMatchObject({
    lower: "6.201",
    upper: "6.204",
  })
})
it("keeps a solid line and halo when a selected level becomes draggable", async () => {
  const axis = document.createElement("div")
  const commit = vi.fn()
  const chart = {
    getDom: () => axis,
    convertFromPixel: ([{ y }]: { y: number }[]) => [
      { value: (402 - y) / 100 },
    ],
    subscribeAction: vi.fn(),
    unsubscribeAction: vi.fn(),
    convertToPixel: () => [{ y: 100 }],
  } as unknown as Chart
  render(
    <LiveChartAlerts
      pane={document.createElement("div")}
      chart={chart}
      precision={2}
      ready={() => true}
      alerts={{
        lang: "en",
        rows: [
          {
            id: "level",
            name: "Coffee",
            asset: "COFFEE",
            source: "Spot",
            rule: singleRule({ operator: "touch", price: "3.02" }),
            status: "active",
            frequency: "once",
            cooldown: "off",
            telegram: false,
          },
        ],
        selected: "level",
        focus: vi.fn(),
        commit,
        change: vi.fn(),
        cancelPick: vi.fn(),
      }}
    />
  )
  const label = await screen.findByRole("button", {
    name: "Coffee",
    pressed: true,
  })
  expect(label).toHaveClass("ring-3")
  expect(label).not.toHaveClass("ring-offset-2")
  expect(axis.querySelector("button")).toBeNull()
  const price = axis.querySelector("span")!
  expect(price.textContent).toBe("3.02")
  expect(price.style.top).toBe("100px")
  const grip = screen.getByRole("button", { name: "Target price" })
  Object.assign(grip, {
    setPointerCapture: vi.fn(),
    hasPointerCapture: () => true,
  })
  const pointer = (event: string, y: number) =>
    fireEvent(grip, new MouseEvent(event, { bubbles: true, clientY: y }))
  pointer("pointerdown", 100)
  pointer("pointermove", 98)
  pointer("pointercancel", 98)
  pointer("pointerdown", 100)
  pointer("pointerup", 100)
  pointer("pointerdown", 100)
  pointer("pointermove", 99)
  pointer("pointermove", 97)
  expect(commit).not.toHaveBeenCalled()
  pointer("pointerup", 97)
  fireEvent.lostPointerCapture(grip)
  expect(commit).toHaveBeenCalledTimes(1)
  expect(leaves(commit.mock.calls[0][1])[0].price).toBe("3.05")
  commit.mockClear()
  fireEvent.keyDown(grip, { key: "ArrowUp" })
  expect(leaves(commit.mock.calls[0][1])[0].price).toBe("3.03")
  expect(label.parentElement?.parentElement).toHaveClass("border-solid")
})

it("previews both bounds and the zone in picker mode without mutating the draft", async () => {
  const pane = document.createElement("div")
  const chart = {
    subscribeAction: vi.fn(),
    unsubscribeAction: vi.fn(),
    convertFromPixel: ([{ y }]: { y: number }[]) => [{ value: 200 - y }],
    convertToPixel: (points: { value: number }[]) =>
      points.map((p) => ({ y: 200 - p.value })),
  } as unknown as Chart
  const change = vi.fn(),
    cancelPick = vi.fn()
  const rule = singleRule({ operator: "inside", lower: "50", upper: "80" })
  render(
    <LiveChartAlerts
      pane={pane}
      chart={chart}
      precision={2}
      ready={() => true}
      alerts={{
        lang: "en",
        rows: [],
        selected: null,
        focus: vi.fn(),
        change,
        cancelPick,
        draft: {
          id: "new",
          name: "Zone",
          asset: "SOL",
          source: "Spot",
          rule,
          status: "active",
          frequency: "once",
          cooldown: "off",
          telegram: false,
        },
        pick: { id: "first", field: "lower" },
      }}
    />
  )
  const lower = await screen.findByRole("button", { name: "Lower bound" })
  const upper = screen.getByRole("button", { name: "Upper bound" })
  const zone = screen.getByRole("button", { name: "Zone" })
  function drag(handle: HTMLElement, from: number, to: number) {
    Object.assign(handle, {
      setPointerCapture: vi.fn(),
      hasPointerCapture: () => true,
    })
    fireEvent(
      handle,
      new MouseEvent("pointerdown", { bubbles: true, clientY: from })
    )
    fireEvent(
      handle,
      new MouseEvent("pointermove", { bubbles: true, clientY: to })
    )
    fireEvent.lostPointerCapture(handle)
  }
  drag(lower, 150, 145)
  drag(upper, 120, 116)
  drag(zone, 130, 120)
  expect(change).not.toHaveBeenCalled()
  expect(leaves(rule)[0]).toMatchObject({ lower: "50", upper: "80" })
  fireEvent.click(screen.getByRole("button", { name: "Apply" }))
  expect(leaves(change.mock.calls[0][0])[0]).toMatchObject({
    lower: "65.00",
    upper: "94.00",
  })
})
it("projects crosshair, right-click and hold from the current candle pane and ignores pans", () => {
  vi.useFakeTimers()
  const pane = document.createElement("div")
  Object.defineProperty(pane, "clientHeight", { value: 300 })
  let scale = 1
  const subscribeAction = vi.fn()
  const chart = {
    subscribeAction,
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
  expect(subscribeAction).toHaveBeenCalledWith(
    "onCrosshairFeatureClick",
    expect.any(Function)
  )
  const click = subscribeAction.mock.calls[0][1]
  const feature = { id: "create-price-alert" }
  const crosshair = { paneId: "candle_pane", y: 40 }
  act(() => {
    click({ feature: { id: "other" }, crosshair })
    click({ feature, crosshair: { ...crosshair, paneId: "volume" } })
    click({ feature, crosshair })
  })
  expect(screen.queryByRole("button", { name: /160.00/ })).toBeNull()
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

it("keeps one native create action and removes its hit target when disabled", () => {
  const features: TooltipFeatureStyle[] = []
  const chart = {
    getStyles: () => ({ crosshair: { horizontal: { features } } }),
    setStyles: (styles: {
      crosshair: { horizontal: { features: TooltipFeatureStyle[] } }
    }) => Object.assign(features, styles.crosshair.horizontal.features),
  } as unknown as Chart
  const palette = {
    axis: "#888",
    crosshairBackground: "#111",
    crosshairText: "#fff",
  }
  syncAlertCrosshair(chart, true, palette)
  syncAlertCrosshair(chart, true, palette)
  expect(features.map((f) => f.id)).toEqual(["create-price-alert"])
  syncAlertCrosshair(chart, false, palette)
  expect(features).toEqual([])
})

it.each(["en", "vi"] as const)(
  "selects a line or zone, isolates Delete and keeps separate edit and delete targets (%s)",
  async (lang) => {
    const pane = document.createElement("div")
    pane.setAttribute("role", "application")
    pane.tabIndex = 0
    document.body.appendChild(pane)
    const chart = {
      subscribeAction: vi.fn(),
      unsubscribeAction: vi.fn(),
      convertToPixel: () => [{ y: 2 }, { y: 150 }, { y: 90 }, { y: 60 }],
      convertFromPixel: () => [{ value: 20 }],
    } as unknown as Chart
    const a = {
      id: "1",
      version: 1,
      name: "A",
      asset: "BTC",
      status: "active",
      rule: singleRule({ operator: "touch", price: "40" }),
      frequency: "once",
      cooldown: "off",
      telegram: false,
    } as const
    const b = {
      ...a,
      id: "2",
      name: "B",
      rule: {
        logic: "AND" as const,
        not: false,
        children: [
          ...singleRule({
            id: "zone",
            operator: "inside",
            lower: "10",
            upper: "20",
          }).children,
          ...singleRule({ id: "line", operator: "gt", price: "25" }).children,
        ],
      },
    }
    const remove = vi.fn(),
      edit = vi.fn(),
      focus = vi.fn()
    let drawing = false
    const view = (selected: string | null) => (
      <LiveChartAlerts
        chart={chart}
        pane={pane}
        precision={2}
        ready={() => true}
        drawingSelected={() => drawing}
        alerts={{
          lang,
          rows: [a, b],
          selected,
          focus,
          edit,
          remove,
          commit: vi.fn(),
          change: vi.fn(),
          cancelPick: vi.fn(),
        }}
      />
    )
    const { rerender } = render(view(null), { container: pane })
    const label = await screen.findByRole("button", { name: "A" })
    const trash = () =>
      screen.queryByRole("button", {
        name: lang === "vi" ? "Xóa cảnh báo" : "Delete alert",
      })
    async function tap(y: number, end = y) {
      for (const [type, clientY] of [
        ["pointerdown", y],
        ["pointerup", end],
      ] as const)
        fireEvent(pane, new MouseEvent(type, { bubbles: true, clientY }))
      await act(async () => {
        await new Promise(requestAnimationFrame)
      })
    }
    const del = (target: HTMLElement, repeat = false) =>
      fireEvent.keyDown(target, { key: "Delete", repeat })
    pane.focus()
    fireEvent.mouseOver(label)
    del(pane)
    expect(trash()).toBeNull()
    await tap(2, 120)
    expect(focus).not.toHaveBeenCalled()
    await tap(2)
    expect(focus).toHaveBeenCalledWith(a)
    rerender(view(a.id))
    fireEvent.click(label)
    expect(label).toHaveFocus()
    del(label, true)
    const input = document.createElement("input")
    pane.appendChild(input)
    input.focus()
    del(input)
    del(pane)
    input.remove()
    const dialog = document.createElement("div")
    dialog.setAttribute("role", "dialog")
    document.body.appendChild(dialog)
    pane.focus()
    del(pane)
    dialog.remove()
    drawing = true
    del(pane)
    await tap(120)
    expect(focus).not.toHaveBeenCalledWith(b)
    drawing = false
    const grip = pane.querySelector<HTMLButtonElement>(
      "button[title].cursor-ns-resize"
    )!
    Object.assign(grip, { setPointerCapture: vi.fn() })
    fireEvent(grip, new MouseEvent("pointerdown", { bubbles: true }))
    grip.focus()
    del(grip)
    fireEvent.pointerCancel(grip)
    expect(remove).not.toHaveBeenCalled()
    pane.focus()
    del(pane)
    expect(remove).toHaveBeenCalledExactlyOnceWith(a)
    await tap(120)
    expect(focus).toHaveBeenLastCalledWith(b)
    rerender(view(b.id))
    fireEvent.click(trash()!)
    expect(remove).toHaveBeenLastCalledWith(b)
    expect(edit).not.toHaveBeenCalled()
    fireEvent.click(trash()!.previousElementSibling!)
    expect(edit).toHaveBeenCalledExactlyOnceWith(b)
    rerender(view(null))
    expect(trash()).toBeNull()
  }
)
