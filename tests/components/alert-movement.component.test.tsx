// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import {
  newerAlert,
  responseSchema,
  toRow,
} from "@/app/[lang]/(main)/market-charts/alerts/contract"
import { priceMarks } from "@/app/[lang]/(main)/market-charts/alerts/chart-alerts"
import { AlertItem } from "@/app/[lang]/(main)/market-charts/alerts/manager/alert-item"

const condition = {
  type: "PRICE_MOVEMENT",
  operator: "UP_BY",
  unit: "PERCENT",
  change: 2,
  minutes: 5,
}
const record = {
  id: 7,
  workspaceId: 2,
  assetId: 1,
  name: "Momentum",
  symbol: "SPY",
  source: "NYSE",
  condition,
  revision: 1,
  status: "ACTIVE",
  waitingReason: null,
  missingAt: null,
  baseAt: "2026-01-01T14:26:00Z",
  currentAt: "2026-01-01T14:31:00Z",
  basePrice: 100,
  currentPrice: 101.24,
  frequency: "EVERY_OCCURRENCE",
  cooldownMinutes: 15,
  cooldownUntil: null,
  expiration: "NEVER",
  expiresAt: null,
  inApp: true,
  telegram: false,
  createdDate: "2026-01-01T09:30:00Z",
  lastModifiedDate: null,
}
function snapshot(patch: Record<string, unknown> = {}) {
  return toRow(responseSchema.parse({ ...record, ...patch }))
}
function item(patch: Record<string, unknown> = {}, selected = true) {
  const row = snapshot(patch)
  expect(priceMarks(row.rule)).toEqual([])
  return (
    <AlertItem
      row={row}
      selected={selected}
      lang="en"
      onFocus={vi.fn()}
      onAction={vi.fn()}
    />
  )
}
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it.each([
  ["UP_BY", "PERCENT", 95140, 96320, 2, "+1.24%", "Waiting · 62%", "97,042.80"],
  ["DOWN_BY", "PERCENT", 100, 98, 2, "-2%", "Matched · 100%", "98.00"],
  ["DOWN_BY", "PERCENT", 100, 101, 2, "+1%", "Waiting · 0%", "98.00"],
  [
    "MOVES_BY",
    "PERCENT",
    100,
    97,
    2,
    "-3%",
    "Matched · 100%",
    "98.00 / 102.00",
  ],
  ["UP_BY", "QUOTE", 100, 101, 2, "+1", "Waiting · 50%", "102.00"],
  ["UP_BY", "PERCENT", 100, 101.9999, 2, "+2%", "Waiting · 100%", "102.00"],
  ["UP_BY", "QUOTE", 0.2, 0.3, 0.1, "+0.1", "Matched · 100%", "0.30"],
] as const)(
  "evaluates %s %s from %s to %s before display rounding",
  (operator, unit, basePrice, currentPrice, change, actual, result, target) => {
    const view = render(item({}, false))
    expect(screen.queryByRole("progressbar")).toBeNull()
    view.rerender(
      item({
        condition: { ...condition, operator, unit, change },
        basePrice,
        currentPrice,
      })
    )
    expect(screen.getByText(actual)).toBeVisible()
    expect(screen.getByRole("status")).toHaveTextContent(result)
    expect(screen.getAllByText(target)[0]).toBeVisible()
  }
)

it.each([1, 5, 15, 30, 60])(
  "only accepts an elapsed %i minute window",
  (minutes) => {
    const patch = {
      condition: { ...condition, minutes },
      currentAt: "2026-01-02T00:01:00Z",
    }
    const baseAt = new Date(
      Date.parse(patch.currentAt) - minutes * 60000
    ).toISOString()
    expect(snapshot({ ...patch, baseAt }).movement?.referenceTime).toBe(baseAt)
    expect(() => snapshot(patch)).toThrow()
  }
)

function combined(
  leaf: boolean,
  group: boolean,
  root: boolean,
  movement = condition
) {
  return {
    type: "COMBINED",
    state: {
      logic: "AND",
      negated: root,
      children: [
        {
          logic: "OR",
          negated: group,
          children: [{ condition: movement, negated: leaf }],
        },
      ],
    },
  }
}
it.each([
  [true, false, false, 101.24, "Matched"],
  [false, true, false, 102, "Not matched"],
  [false, false, true, 102.47, "Not matched"],
  [true, false, false, 101.9999, "Matched"],
  [true, true, false, 101.24, "Not matched"],
  [true, true, true, 101.24, "Matched"],
] as const)(
  "applies leaf/group/root NOT %s/%s/%s at %s, always hiding progress",
  (leaf, group, root, currentPrice, result) => {
    render(item({ condition: combined(leaf, group, root), currentPrice }))
    expect(screen.getByText(/^NOT/)).toBeVisible()
    expect(screen.getByRole("status")).toHaveTextContent(
      new RegExp("^" + result + "$")
    )
    expect(screen.queryByRole("progressbar")).toBeNull()
    expect(screen.getByText(/^\+/)).toBeVisible()
  }
)

it.each(["DOWN_BY", "MOVES_BY"])(
  "keeps signed quote movement and thresholds for NOT %s",
  (operator) => {
    render(
      item({
        condition: combined(false, true, false, {
          ...condition,
          unit: "QUOTE",
          operator,
        }),
        currentPrice: 97,
      })
    )
    expect(screen.getByText("-3")).toBeVisible()
    expect(screen.getByText("Not matched")).toBeVisible()
    expect(
      screen.getByText(operator === "DOWN_BY" ? "98.00" : "98.00 / 102.00")
    ).toBeVisible()
  }
)

it("projects only real chart levels and zones, omitting Closes, NOT and movement", () => {
  const row = snapshot({
    condition: {
      type: "COMBINED",
      event: { type: "CANDLE_CLOSE", operator: "CLOSES", minutes: 1 },
      state: {
        logic: "AND",
        children: [
          {
            condition: {
              type: "PRICE_LEVEL",
              operator: "GREATER_THAN",
              price: 12,
            },
          },
          {
            logic: "OR",
            negated: true,
            children: [
              {
                condition: {
                  type: "PRICE_ZONE",
                  operator: "INSIDE",
                  lower: 15,
                  upper: 19,
                },
              },
              { condition },
            ],
          },
          {
            condition: {
              type: "PRICE_LEVEL",
              operator: "LESS_THAN",
              price: 21,
            },
            negated: true,
          },
        ],
      },
    },
  })
  expect(priceMarks(row.rule).map((x) => x.price)).toEqual([
    "12",
    "15",
    "19",
    "21",
  ])
  expect(row.movement).toBeUndefined()
})

it("keeps UNKNOWN through NOT, including invalid baselines, then recovers from current closes", () => {
  const rule = combined(true, false, false)
  const view = render(
    item({
      condition: rule,
      baseAt: null,
      currentAt: null,
      basePrice: null,
      currentPrice: null,
      waitingReason: "EXPECTED_END",
    })
  )
  expect(screen.queryByText(/UTC/)).toBeNull()
  expect(screen.getByText(/Candle close time unknown/)).toBeVisible()
  for (const basePrice of [null, 0, -1]) {
    view.rerender(item({ condition: rule, basePrice, currentPrice: 695 }))
    expect(screen.getByText("Waiting for data")).toBeVisible()
    expect(screen.getByText(/14:26 UTC/)).toBeVisible()
    expect(screen.getByText(/14:31 UTC/)).toBeVisible()
    expect(screen.getByText("Unavailable")).toBeVisible()
    expect(screen.getByText("695.00")).toBeVisible()
    expect(screen.queryByText(/matched|threshold price/i)).toBeNull()
  }
  view.rerender(item({ condition: rule, waitingReason: "CLOSE_UNAVAILABLE" }))
  expect(screen.queryByText("Matched")).toBeNull()
  view.rerender(item({ condition: rule }))
  expect(screen.getByText("Matched")).toBeVisible()
})

it("accepts a provider reset without carrying prices across sources or trading breaks", () => {
  const missing = snapshot({
    baseAt: "2026-01-01T12:56:00Z",
    currentAt: "2026-01-01T13:01:00Z",
    basePrice: null,
  })
  const current = snapshot()
  expect(newerAlert(current, missing)).toBe(current)
  const reset = snapshot({
    source: "New",
    baseAt: null,
    currentAt: null,
    basePrice: null,
    currentPrice: null,
  })
  expect(newerAlert(current, reset)).toBe(reset)
  expect(reset.movement).toMatchObject({ reference: null, latest: null })
})

it.each(["PAUSED", "COMPLETED", "EXPIRED"])(
  "hides tracking immediately on %s and resumes only on new data",
  (status) => {
    const view = render(item())
    expect(screen.getByText("+1.24%")).toBeVisible()
    const off = { status, waitingReason: "INITIAL" }
    view.rerender(item(off))
    expect(screen.queryByRole("progressbar")).toBeNull()
    expect(
      screen.queryByText(
        /Waiting|Matched|Reference|Latest close|Target price|1.24%/
      )
    ).toBeNull()
    expect(newerAlert(snapshot(), snapshot(off)).movement).toBeUndefined()
    view.rerender(item({ basePrice: null }))
    expect(screen.queryByText("+1.24%")).toBeNull()
    view.rerender(item({ currentPrice: 102.67 }))
    expect(screen.getByText("+2.67%")).toBeVisible()
  }
)

it.each(["ACTIVE", "PAUSED"])(
  "expires the original cooldown while %s without resuming",
  (status) => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-01-01T10:02:00Z"))
    const cooldownUntil = "2026-01-01T10:15:00Z"
    const view = render(item({ status: "PAUSED", cooldownUntil }))
    expect(screen.getByText(/Cooldown until.*GMT/)).toBeVisible()
    act(() => vi.advanceTimersByTime(3 * 60000))
    view.rerender(item({ status, cooldownUntil }))
    if (status === "ACTIVE")
      expect(screen.getByRole("progressbar")).toBeVisible()
    act(() => vi.advanceTimersByTime(10 * 60000 - 1))
    expect(screen.getByText(/Cooldown until/)).toBeVisible()
    act(() => vi.advanceTimersByTime(1))
    expect(screen.queryByText(/Cooldown until/)).toBeNull()
    expect(
      screen.getByText(status === "ACTIVE" ? "Active" : "Paused")
    ).toBeVisible()
  }
)
