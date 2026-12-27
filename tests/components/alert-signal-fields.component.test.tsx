// @vitest-environment jsdom
import { useState } from "react"
import { afterEach, expect, it, vi } from "vitest"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { ConditionFields } from "@/app/[lang]/(main)/market-charts/alerts/conditions/fields"
import {
  leaf,
  type Leaf,
} from "@/app/[lang]/(main)/market-charts/alerts/conditions/model"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function start(initial: Partial<Leaf>, hasEvent = false, serverField?: string) {
  vi.stubGlobal("PointerEvent", MouseEvent)
  const user = userEvent.setup()
  function Draft() {
    const [item, setItem] = useState(() => leaf(initial))
    return (
      <ConditionFields
        item={item}
        lang="en"
        simple={!hasEvent}
        currency="USD"
        allowEvent={!hasEvent}
        hasEvent={hasEvent}
        serverField={serverField}
        onChange={setItem}
        onPick={vi.fn()}
      />
    )
  }
  render(<Draft />)
  async function select(label: string, value: string) {
    await user.click(box(label))
    await user.click(await screen.findByRole("option", { name: value }))
    await waitFor(() => expect(box(label)).toHaveTextContent(value))
  }
  return { user, select }
}
const box = (name: string) => screen.getByRole("combobox", { name })
const button = (name: string) => screen.getByRole("button", { name })

it("restores focus from the type selector and retains price when switching to news and back", async () => {
  const { user, select } = start({ price: "4500" })
  box("Type").focus()
  await user.keyboard("{Enter}")
  expect(await screen.findAllByRole("option")).toHaveLength(6)
  await user.keyboard("{Escape}")
  await waitFor(() => expect(box("Type")).toHaveFocus())
  await select("Type", "Market Event")
  expect(box("Operator")).toHaveTextContent("New event")
  expect(screen.queryByRole("textbox")).toBeNull()
  expect(screen.queryByRole("button", { name: "Pick on chart" })).toBeNull()
  await select("Operator", "Within last")
  expect(box("Lookback")).toHaveTextContent("15 min")
  await user.click(box("Lookback"))
  expect(screen.getAllByRole("option").map((el) => el.textContent)).toEqual([
    "1 min",
    "5 min",
    "10 min",
    "15 min",
    "30 min",
    "1 h",
    "2 h",
    "4 h",
    "8 h",
    "12 h",
    "24 h",
    "Custom",
  ])
  await user.click(screen.getByRole("option", { name: "Custom" }))
  const custom = screen.getByRole("textbox", { name: "Lookback (min)" })
  await user.clear(custom)
  await user.type(custom, "1441")
  expect(custom).toHaveAccessibleDescription(/1 to 1440/)
  await user.clear(custom)
  await user.type(custom, "23")
  expect(screen.queryByRole("alert")).toBeNull()
  await select("Type", "Price level")
  expect(screen.getByRole("textbox")).toHaveValue("4500")
  await select("Type", "Market Event")
  await select("Operator", "Within last")
  expect(screen.getByRole("textbox")).toHaveValue("23")
})

it("preserves currencies, impacts and duration when switching calendar operators", async () => {
  const { user, select } = start({})
  await select("Type", "Economic Calendar")
  expect(box("Operator")).toHaveTextContent("Before release")
  expect(box("Currency")).toHaveTextContent("Related to asset")
  expect(button("High")).toHaveAttribute("aria-pressed", "true")
  await select("Remind me before release", "30 min")
  await user.click(button("High"))
  await select("Currency", "Selected currencies")
  expect(screen.getAllByRole("alert")).toHaveLength(2)
  await user.click(button("Medium"))
  await user.click(button("Low"))
  await user.click(button("Choose currencies"))
  await user.click(button("EUR"))
  await user.type(screen.getByRole("searchbox"), "vnd")
  await user.click(button("VND"))
  expect(screen.queryByRole("alert")).toBeNull()
  await select("Operator", "Released")
  expect(
    screen.queryByRole("combobox", { name: "Remind me before release" })
  ).toBeNull()
  await select("Operator", "Upcoming")
  expect(box("Within the next")).toHaveTextContent("30 min")
  await select("Operator", "Recently released")
  expect(box("Lookback")).toHaveTextContent("30 min")
  expect(button("EUR · VND")).toBeInTheDocument()
  expect(button("Medium")).toHaveAttribute("aria-pressed", "true")
  expect(button("Low")).toHaveAttribute("aria-pressed", "true")
})

it("allows one zero endpoint and validates the second without resetting the first", async () => {
  const { user, select } = start({ operator: "upcoming" })
  await select("Operator", "Event window")
  await select("Before", "0 min")
  expect(screen.queryByRole("alert")).toBeNull()
  await select("After", "0 min")
  expect(box("After")).toHaveAccessibleDescription(/greater than zero/)
  await select("After", "Custom")
  const field = screen.getByRole("textbox", { name: "After (min)" })
  await user.clear(field)
  await user.type(field, "17")
  expect(screen.queryByRole("alert")).toBeNull()
  expect(box("Before")).toHaveTextContent("0 min")
})

it("guides users towards state operators when C1 already supplies the trigger", async () => {
  const { user, select } = start({}, true)
  await select("Type", "Economic Calendar")
  expect(box("Operator")).toHaveTextContent("Upcoming")
  await user.click(box("Operator"))
  for (const name of ["Before release", "Released"]) {
    const option = screen.getByRole("option", { name })
    expect(option).toHaveAttribute("aria-disabled", "true")
    expect(option).toHaveAccessibleDescription(/C1 already sets the trigger/)
  }
  await user.keyboard("{Escape}")
  await select("Type", "Market Event")
  expect(box("Operator")).toHaveTextContent("Within last")
})

it("links the backend minutes validation error to the custom input", () => {
  start({ operator: "withinLast", duration: "42" }, false, "condition.minutes")
  expect(screen.getByRole("textbox")).toHaveAccessibleDescription(
    "Check this value."
  )
})
