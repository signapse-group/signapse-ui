// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  AlertHistory,
  AlertNotifications,
  type HistoryTarget,
} from "@/app/[lang]/(main)/market-charts/alerts/history"
import {
  historyFixture,
  missedEvents,
} from "@/app/[lang]/(main)/market-charts/alerts/history/fixtures"

const workspace = "US Market Watch"
const fixture = (scenario: string) => historyFixture(scenario, "en", workspace)
const context = { workspace, lang: "en" } as const
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("Alert event snapshots", () => {
  it("opens the same original evidence after editing or deleting the alert", () => {
    for (const scenario of ["history-edited", "history-deleted"]) {
      render(<AlertHistory {...context} {...fixture(scenario)} />)
      expect(
        screen.getByRole("button", { expanded: true }).textContent
      ).toContain("97,000.00")
      expect(screen.getByText("Triggering tick · 98,100.00")).toBeTruthy()
      cleanup()
    }
  })
  it("retains crossing evidence and candle-close values", () => {
    const { events } = fixture("history")
    const { rerender } = render(
      <AlertHistory
        {...context}
        events={events}
        target={{ eventId: "cross" }}
      />
    )
    expect(screen.getByText("101.00 → 99.00")).toBeTruthy()
    rerender(
      <AlertHistory
        {...context}
        events={events}
        target={{ eventId: "close" }}
      />
    )
    expect(screen.getByText("C1 · Matched · 5m close 101.00")).toBeTruthy()
    expect(screen.getByText("C2 · Matched · Price 101.00")).toBeTruthy()
    expect(screen.getAllByText("10:05 UTC")).toHaveLength(2)
  })
  it("shows retries and cancellation by a newer successful delivery", () => {
    render(<AlertHistory {...context} {...fixture("history-retries")} />)
    expect(screen.getByText(/Retry intervals · 5s → 15s → 30s/)).toBeTruthy()
    expect(
      screen.getByText(/Cancelled · Newer event delivered for this alert/)
    ).toBeTruthy()
    expect(screen.getAllByText("Network timeout")).toHaveLength(2)
  })
  it("resets filters on a toast click, expands the selected event rather than the first with the same alert ID and scrolls to it", async () => {
    const user = userEvent.setup()
    const scroll = vi.fn()
    const { events } = fixture("toast")
    function Panel() {
      const [target, onOpen] = useState<HistoryTarget>()
      return (
        <>
          <AlertHistory {...context} events={events} target={target} />
          <AlertNotifications
            {...context}
            events={[events[2]]}
            onOpen={onOpen}
          />
        </>
      )
    }
    render(<Panel />)
    await user.click(screen.getByRole("combobox", { name: "Status" }))
    await user.click(await screen.findByRole("option", { name: "Suppressed" }))
    expect(screen.getByText("Cooldown · 4m remaining")).toBeTruthy()
    const prev = HTMLElement.prototype.scrollIntoView
    HTMLElement.prototype.scrollIntoView = scroll
    try {
      fireEvent.click(screen.getByText(/View details/))
      expect(
        screen.getByRole("combobox", { name: "Asset" }).textContent
      ).toContain("All Assets")
      expect(
        screen.getByRole("button", { expanded: true }).textContent
      ).toContain("15:40:00 UTC")
      expect(scroll).toHaveBeenCalledWith({ block: "start" })
    } finally {
      HTMLElement.prototype.scrollIntoView = prev
    }
  })
  it("never substitutes an event from another workspace", () => {
    const { events } = fixture("toast")
    render(
      <AlertHistory
        {...context}
        events={events.map((e) =>
          e.id === "original" ? { ...e, workspace: "Crypto Desk" } : e
        )}
        target={{ eventId: "original" }}
      />
    )
    expect(screen.getByRole("alert").textContent).toContain(
      "no longer available"
    )
    expect(screen.queryByRole("button", { expanded: true })).toBeNull()
  })
})

describe("Alert notifications", () => {
  it("leaves history intact when a toast is dismissed", () => {
    const { events, notices } = fixture("toast")
    const onOpen = vi.fn()
    render(
      <AlertNotifications
        {...context}
        events={[
          ...notices,
          { ...notices[0], id: "other", workspace: "Crypto Desk" },
        ]}
        onOpen={onOpen}
      />
    )
    fireEvent.click(screen.getByRole("button", { name: /Dismiss/ }))
    expect(screen.queryByText(/View details/)).toBeNull()
    expect(onOpen).not.toHaveBeenCalled()
    expect(events.map((e) => e.id)).toContain(notices[0].id)
  })
  it("pauses a single toast while hovered or focused and expires at 8 active seconds", () => {
    vi.useFakeTimers()
    const onOpen = vi.fn()
    render(
      <AlertNotifications
        {...context}
        events={fixture("toast").notices}
        onOpen={onOpen}
      />
    )
    const button = screen.getByRole("button", { name: /View details/ })
    const tick = (n: number) =>
      act(() => {
        vi.advanceTimersByTime(n)
      })
    tick(3000)
    fireEvent.mouseEnter(button)
    tick(9000)
    fireEvent.focus(button)
    fireEvent.mouseLeave(button)
    tick(9000)
    fireEvent.blur(button)
    tick(4999)
    expect(button.isConnected).toBe(true)
    tick(1)
    expect(button.isConnected).toBe(false)
    expect(onOpen).not.toHaveBeenCalled()
  })
  it("keeps the overflow summary until dismissed and ignores suppressed events", () => {
    vi.useFakeTimers()
    const onOpen = vi.fn()
    render(
      <AlertNotifications
        {...context}
        events={fixture("toast-group").notices}
        onOpen={onOpen}
      />
    )
    expect(screen.getAllByText(/View details/)).toHaveLength(3)
    act(() => {
      vi.advanceTimersByTime(9000)
    })
    expect(screen.queryByText(/View details/)).toBeNull()
    fireEvent.click(screen.getByText("+2 more alerts"))
    expect(onOpen).toHaveBeenCalledWith({})
  })
  it("includes only missed IDs then shows the entire history on demand", () => {
    const { events, notices } = fixture("missed")
    const onOpen = vi.fn()
    render(
      <AlertNotifications
        {...context}
        events={notices}
        missed
        onOpen={onOpen}
      />
    )
    fireEvent.click(screen.getByText("5 alerts triggered"))
    expect(onOpen).toHaveBeenCalledWith({ eventIds: notices.map((e) => e.id) })
    render(
      <AlertHistory
        {...context}
        events={events}
        target={onOpen.mock.calls[0][0]}
      />
    )
    expect(screen.getAllByRole("article")).toHaveLength(5)
    fireEvent.click(screen.getByText("Show all history"))
    expect(screen.getAllByRole("article")).toHaveLength(events.length)
  })
  it("excludes prior summaries, other-device receipts and other workspaces", () => {
    expect(fixture("missed-other-device").notices).toHaveLength(4)
    expect(fixture("missed-return").notices).toHaveLength(0)
    expect(fixture("missed-empty").notices).toHaveLength(0)
    expect(
      missedEvents(fixture("missed").events, "Crypto Desk", new Set())
    ).toHaveLength(0)
  })
})
