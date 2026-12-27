// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  AlertManager,
  filterRows,
} from "@/app/[lang]/(main)/market-charts/alerts/manager"
import { managerFixture } from "@/app/[lang]/(main)/market-charts/alerts/manager/fixtures"
import { cloneDraft } from "@/app/[lang]/(main)/market-charts/alerts/lifecycle"
import {
  singleRule,
  leaf,
} from "@/app/[lang]/(main)/market-charts/alerts/conditions/model"

function setup(scenario: string) {
  const props = {
    ...managerFixture(scenario, "en"),
    lang: "en" as const,
    onFocus: vi.fn(),
    onFilter: vi.fn(),
    onAction: vi.fn(),
    onRetry: vi.fn(),
  }
  const { rerender } = render(<AlertManager {...props} />)
  return {
    props,
    refresh: () => rerender(<AlertManager {...props} />),
    user: userEvent.setup(),
  }
}

describe("Alert Manager", () => {
  afterEach(cleanup)
  it("keeps all conditions when cloning a mixed rule without reusing its revision or cooldown", async () => {
    const { props, user, refresh } = setup("manager")
    const row = props.rows[0]
    row.rule = {
      logic: "AND",
      not: false,
      event: leaf({ id: "C1", operator: "crossAbove", price: "4500" }),
      children: [
        {
          id: "g",
          logic: "OR",
          not: false,
          children: [
            leaf({ id: "C2", operator: "withinLast" }),
            leaf({ id: "C3", operator: "recentlyReleased", duration: "10" }),
          ],
        },
        leaf({ id: "C4", operator: "upcoming", duration: "30", not: true }),
      ],
    }
    row.version = 4
    row.waitingReason = "INITIAL"
    refresh()
    expect(
      screen.getByText(/Establishing the initial condition state/)
    ).toBeVisible()
    expect(screen.queryByText(/first reference price/)).toBeNull()
    row.waitingReason = "MISSING_DATA"
    row.cooldownUntil = new Date(Date.now() + 300000).toISOString()
    refresh()
    expect(
      screen.getByText(
        /AND \(Market Event · Within last 15m OR Recently released 10m .*\) AND NOT Upcoming 30m/
      )
    ).toBeVisible()
    expect(
      screen.getByText(/Event or calendar data is incomplete/)
    ).toBeVisible()
    await user.click(
      screen.getByRole("button", { name: "Duplicate " + row.name })
    )
    expect(props.onAction).toHaveBeenCalledWith("clone", row)
    expect(props.onFocus).not.toHaveBeenCalled()
    const draft = cloneDraft(row)
    expect(draft).toMatchObject({
      mode: "create",
      id: "new",
      rule: row.rule,
      asset: row.asset,
    })
    expect(draft).not.toHaveProperty("version")
    expect(draft).not.toHaveProperty("cooldownUntil")
  })
  it("filters independently of workspace quota and chart focus", async () => {
    const { props, user, refresh } = setup("manager")
    expect(screen.getByText("5 / 5")).toBeVisible()
    expect(screen.getAllByRole("listitem")).toHaveLength(6)
    await user.click(
      screen.getByRole("button", { name: "Manage active alerts" })
    )
    expect(props.onFilter).toHaveBeenCalledWith({
      asset: "all",
      status: "active",
    })
    props.filter = props.onFilter.mock.calls[0][0]
    refresh()
    expect(screen.getAllByRole("listitem")).toHaveLength(5)
    expect(screen.getByText("5 / 5")).toBeVisible()
    expect(props.onFocus).not.toHaveBeenCalled()
    await user.click(screen.getByRole("button", { name: "ETH resistance" }))
    expect(props.onFocus).toHaveBeenCalledWith(
      expect.objectContaining({ id: "eth" })
    )
    expect(props.onAction).not.toHaveBeenCalled()
    await user.click(
      screen.getByRole("button", { name: "Edit ETH resistance" })
    )
    expect(props.onAction).toHaveBeenCalledWith(
      "edit",
      expect.objectContaining({ id: "eth" })
    )
  })
  it("keeps removed assets discoverable", () => {
    const { rows } = managerFixture("manager", "en")
    expect(filterRows(rows, { asset: "AAPL", status: "paused" })).toMatchObject(
      [{ inWatchlist: false }]
    )
  })
  it("keeps the true overage and separate usage in the second workspace", () => {
    setup("all")
    expect(screen.getByText("10 / 5")).toBeVisible()
    expect(screen.getByText("Over limit by 5")).toBeVisible()
    expect(managerFixture("crypto", "en").usage).toEqual({
      workspace: "Crypto Desk",
      active: 3,
      limit: 5,
    })
  })
  it("shows directed progress, clamps, and renders both absolute targets", () => {
    const { props, refresh } = setup("movement")
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "62"
    )
    expect(screen.getByText("+1.24%")).toBeVisible()
    expect(screen.getByText("97,042.80")).toBeVisible()
    const row = props.rows[1]
    row.rule = singleRule({ operator: "down", change: "100", unit: "price" })
    refresh()
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "0"
    )
    row.rule = singleRule({ operator: "moves", change: "100", unit: "price" })
    refresh()
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "100"
    )
    expect(screen.getByText("95,040.00 / 95,240.00")).toBeVisible()
  })
  it.each([
    ["not-match", "Matched"],
    ["not-fail", "Not matched"],
  ])(
    "evaluates negated movement without progress for %s",
    (scenario, result) => {
      setup(scenario)
      expect(screen.getByText(result)).toBeVisible()
      expect(screen.queryByRole("progressbar")).toBeNull()
    }
  )
  it("retains the known close and exact missing timestamp", () => {
    setup("missing")
    expect(screen.getByText("14:26 UTC")).toBeVisible()
    expect(screen.getByText("Unavailable")).toBeVisible()
    expect(screen.getByText("695.00")).toBeVisible()
    expect(screen.queryByText("Target price")).toBeNull()
    expect(screen.queryByRole("progressbar")).toBeNull()
  })
  it.each(["paused", "completed", "expired"] as const)(
    "hides live details for %s",
    (status) => {
      const { props, refresh } = setup("movement")
      props.rows[1].status = status
      refresh()
      expect(screen.queryByText("Reference")).toBeNull()
      expect(screen.queryByRole("progressbar")).toBeNull()
    }
  )
  it("separates dismiss from reactivation", async () => {
    const { props, user } = setup("completed")
    await user.click(screen.getByRole("button", { name: "Dismiss" }))
    expect(props.onAction).toHaveBeenCalledWith(
      "dismiss",
      expect.objectContaining({ status: "completed" })
    )
  })
  it("shows Paused cooldown until the supplied time", async () => {
    const { props, user } = setup("paused-cooldown")
    expect(screen.getByText(/Cooldown until 16:16 UTC/)).toBeVisible()
    await user.click(
      screen.getByRole("button", { name: "Resume Breakout confirmation" })
    )
    expect(props.onAction).toHaveBeenCalledWith(
      "resume",
      expect.objectContaining({ cooldownUntil: "16:16 UTC" })
    )
  })
  it.each(["error", "unavailable"])(
    "allows recovery in %s state",
    async (state) => {
      const { props, user } = setup(state)
      await user.click(screen.getByRole("button", { name: "Try again" }))
      expect(props.onRetry).toHaveBeenCalledOnce()
    }
  )
  it("distinguishes an empty workspace from a filter with no results", () => {
    const { props, refresh } = setup("empty")
    expect(screen.getByText("No alerts yet")).toBeVisible()
    props.rows = managerFixture("manager", "en").rows
    props.filter.asset = "SPY"
    refresh()
    expect(screen.getByText("No alerts match your filters")).toBeVisible()
  })
  it("handles a negated parent group without progress", () => {
    const { props, refresh } = setup("not-match")
    const row = props.rows[1]
    row.rule = {
      logic: "AND",
      not: false,
      children: [
        {
          logic: "OR",
          id: "g1",
          not: true,
          children: [
            leaf({
              id: "x",
              operator: "up",
              not: false,
              interval: "5m",
              unit: "%",
              change: "2",
              price: "",
              lower: "",
              upper: "",
            }),
          ],
        },
      ],
    }
    refresh()
    expect(screen.getByText(/^NOT Up by/)).toBeVisible()
    expect(screen.queryByRole("progressbar")).toBeNull()
  })
  it("does not show rows on permission denial", () => {
    const { props, refresh } = setup("manager")
    props.state = "permission"
    refresh()
    expect(screen.queryByRole("listitem")).toBeNull()
    expect(screen.queryByText("5 / 5")).toBeNull()
  })
})
