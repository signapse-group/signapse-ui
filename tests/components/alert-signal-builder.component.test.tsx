// @vitest-environment jsdom
import { useState } from "react"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import {
  Conditions,
  leaf,
  singleRule,
  type Rule,
  type Preview,
} from "@/app/[lang]/(main)/market-charts/alerts/conditions"
import { encodeRule } from "@/app/[lang]/(main)/market-charts/alerts/contract"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const mixed: Rule = {
  event: leaf({ id: "cross", operator: "crossAbove", price: "4500" }),
  logic: "AND",
  not: false,
  children: [
    {
      id: "recent",
      logic: "OR",
      not: false,
      children: [
        leaf({ id: "news", operator: "withinLast" }),
        leaf({ id: "calendar", operator: "recentlyReleased", duration: "10" }),
      ],
    },
    leaf({ id: "exclude", operator: "upcoming", duration: "30", not: true }),
  ],
}
function start(initial: Rule, serverField?: string, preview?: Preview) {
  vi.stubGlobal("PointerEvent", MouseEvent)
  let latest = initial
  function Editor() {
    const [value, change] = useState(initial)
    return (
      <Conditions
        value={value}
        lang="en"
        asset="XAUUSD"
        advancedEnabled
        onChange={(next) => {
          latest = next
          change(next)
        }}
        serverField={serverField}
        preview={preview}
      />
    )
  }
  render(<Editor />)
  return () => latest
}
const group = (name: string) => screen.getByRole("group", { name })
const button = (name: string) => screen.getByRole("button", { name })

it("retains the XAUUSD event, NOT and OR durations across a fifth leaf and limits nesting", () => {
  const draft = start(mixed)
  expect(screen.queryByLabelText("Negate C1")).toBeNull()
  expect(button("Negate C4")).toHaveAttribute("aria-pressed", "true")
  fireEvent.click(button("Add condition · Group C2, C3"))
  expect(button("Add condition")).toBeDisabled()
  expect(button("Group")).toBeDisabled()
  expect(
    within(group("Group C2, C3, C4")).queryByRole("button", { name: "Group" })
  ).toBeNull()
  fireEvent.click(button("Remove C4"))
  expect(encodeRule(draft())).toEqual(encodeRule(mixed))
})

it("links nested backend errors to just the affected duration and marks invalid groups", () => {
  start(mixed, "condition.state.children[0].children[1].condition.minutes", {
    time: "",
    rows: {},
    groups: {},
    status: "waiting",
    issue: "contradictory",
    invalidIds: ["recent", "news", "calendar"],
  })
  expect(group("Group C2, C3")).toHaveAccessibleDescription(/cannot/)
  expect(
    within(group("C3")).getByRole("combobox", { name: "Lookback" })
  ).toHaveAccessibleDescription("Check this value.")
  expect(
    within(group("C2")).getByRole("combobox", { name: "Lookback" })
  ).not.toHaveAttribute("aria-invalid", "true")
  expect(group("C4")).not.toHaveAttribute("aria-describedby")
})

it("allows a single NOT state, preserves data and warns only for duplicate siblings", () => {
  const draft = start(singleRule({ operator: "withinLast", duration: "37" }))
  fireEvent.click(button("Negate C1"))
  expect(encodeRule(draft())).toMatchObject({
    state: { children: [{ negated: true, condition: { minutes: 37 } }] },
  })
  fireEvent.click(button("Negate C1"))
  expect(encodeRule(draft())).toMatchObject({
    operator: "WITHIN_LAST",
    minutes: 37,
  })
  cleanup()
  const item = leaf({
    id: "a",
    operator: "upcoming",
    scope: "SELECTED_CURRENCIES",
    currencies: ["EUR", "USD"],
  })
  start({
    ...mixed,
    children: [
      mixed.children[0],
      item,
      { ...item, id: "b", currencies: ["USD", "EUR"] },
    ],
  })
  expect(screen.getAllByText(/Duplicate in this group/)).toHaveLength(1)
})

it.each([
  { logic: "OR", not: false },
  { logic: "AND", not: true },
] as const)(
  "prevents event promotion in a $logic group with NOT=$not",
  async ({ logic, not }) => {
    const user = userEvent.setup()
    const draft = start({
      logic,
      not,
      children: [
        leaf({ id: "news", operator: "withinLast" }),
        leaf({ id: "calendar", operator: "upcoming" }),
      ],
    })
    await user.click(
      within(group("C1")).getByRole("combobox", { name: "Operator" })
    )
    expect(
      await screen.findByRole("option", { name: "New event" })
    ).toHaveAttribute("aria-disabled", "true")
    await user.keyboard("{Escape}")
    expect(draft().event).toBeUndefined()
  }
)

it.each([
  ["newEvent", "at detection"],
  ["beforeRelease", "at the reminder time"],
  ["released", "when the first Actual arrives"],
] as const)(
  "describes %s evaluation without referring to price ticks",
  (operator, hint) => {
    start({ ...mixed, event: leaf({ id: "event", operator }) })
    expect(screen.getByText("Check filters " + hint)).toBeVisible()
  }
)
